const fs = require('fs');
const path = require('path');

const c1 = JSON.parse(fs.readFileSync('src/creatures.json', 'utf8')).creatures;
const c2 = JSON.parse(fs.readFileSync('src/creatures-novos.json', 'utf8')).creatures;

const porId = new Map();
for (const l of [c1, c2]) {
  for (const c of l || []) {
    const id = Number(c.pokeId);
    if (id >= 1 && id <= 1025 && c.name && !porId.has(id)) {
      porId.set(id, {
        id,
        nome: c.name,
        tipos: [c.type1, c.type2].filter(Boolean),
        baseHp: c.baseHp || 0,
        baseAtk: c.baseAtk || 0,
        baseDef: c.baseDef || 0,
        baseSpAtk: c.baseSpAtk || 0,
        baseSpDef: c.baseSpDef || 0,
        baseSpeed: c.baseSpeed || 0,
        evolvesToId: (c.evolvesToId && c.evolvesToId < 3000) ? c.evolvesToId : 0,
        evolveLevel: c.evolveLevel || null
      });
    }
  }
}

// Extract EVOLUCOES_RAMIFICADAS
const sRam = fs.readFileSync('src/evolucoes-ramificadas.mjs', 'utf8');
const matchRam = sRam.match(/export const EVOLUCOES_RAMIFICADAS = (\{[\s\S]*?\n\};)/);
const fnRam = new Function('const EVOLUCOES_RAMIFICADAS = ' + matchRam[1] + ' return EVOLUCOES_RAMIFICADAS;');
const ram = fnRam();

// Extract MEGAS
const sMega = fs.readFileSync('src/megas.mjs', 'utf8');
const m1Match = sMega.match(/export const MEGAS = (\[[\s\S]*?\n\];)/);
const m2Match = sMega.match(/export const MEGAS_SEGUNDAS = (\[[\s\S]*?\n\];)/);
const fnMega = new Function('const MEGAS = ' + m1Match[1] + ' const MEGAS_SEGUNDAS = ' + m2Match[1] + ' return { MEGAS, MEGAS_SEGUNDAS };');
const { MEGAS, MEGAS_SEGUNDAS } = fnMega();

const megasPorDex = {};
for (const m of [...MEGAS, ...MEGAS_SEGUNDAS]) {
  const id = m.segunda ? 9000 + m.dex : 3000 + m.dex;
  if (!megasPorDex[m.dex]) megasPorDex[m.dex] = [];
  megasPorDex[m.dex].push({
    id,
    dex: m.dex,
    nome: m.nome,
    pedra: m.pedra,
    tipos: m.tipos,
    bases: m.bases
  });
}

// Build paisDe
const paisDe = new Map();
const ligar = (de, para) => {
  if (!de || !para || de === para) return;
  if (!paisDe.has(para)) paisDe.set(para, new Set());
  paisDe.get(para).add(de);
};

for (const esp of porId.values()) {
  if (esp.evolvesToId) ligar(esp.id, esp.evolvesToId);
}

for (const [deStr, lista] of Object.entries(ram)) {
  const de = Number(deStr);
  if (de >= 1 && de <= 1025) {
    for (const item of lista) {
      if (item.para >= 1 && item.para <= 1025) ligar(de, item.para);
    }
  }
}

function basesDe(esp) {
  if (!esp) return null;
  return { hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef, spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed };
}

// Compute ancestrais for every species
for (const esp of porId.values()) {
  const vistos = new Set([esp.id]);
  const anteriores = [];
  let camada = [...(paisDe.get(esp.id) || [])];
  for (let passos = 1; passos <= 10 && camada.length; passos++) {
    const proxima = [];
    for (const id of camada) {
      if (vistos.has(id)) continue;
      vistos.add(id);
      const b = basesDe(porId.get(id));
      if (b && Object.values(b).every(v => v > 0)) {
        anteriores.push({ id, passos, bases: b });
      }
      for (const pai of (paisDe.get(id) || [])) proxima.push(pai);
    }
    camada = proxima;
  }
  if (anteriores.length) esp.notaAncestrais = anteriores;
}

// Convert species into a compact map
const compactEspecies = {};
for (const esp of porId.values()) {
  compactEspecies[esp.id] = {
    id: esp.id,
    nome: esp.nome,
    tipos: esp.tipos,
    baseHp: esp.baseHp,
    baseAtk: esp.baseAtk,
    baseDef: esp.baseDef,
    baseSpAtk: esp.baseSpAtk,
    baseSpDef: esp.baseSpDef,
    baseSpeed: esp.baseSpeed,
    evolvesToId: esp.evolvesToId,
    ancestrais: (esp.notaAncestrais || []).map(a => ({ id: a.id, passos: a.passos, bases: a.bases }))
  };
}

// Generate src/pokemon-calc.js
const code = `// Módulo universal de cálculo de notas, projeção de evoluções, Megas e vocação (Farm vs PvP).
// Compatível com Node.js (CommonJS) e navegador (window.PokemonCalc).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PokemonCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const EXPO_QUALIDADE = { hp: 0.95, atk: 0.8, def: 0.8, spAtk: 0.8, spDef: 0.8, speed: 0.95 };
  const BONUS_POTENCIA = [0, 0.05, 0.1, 0.25, 1];
  const multPotencia = (n) => 1 + (BONUS_POTENCIA[(Math.round(n) || 1) - 1] ?? 0);
  const multDeNascenca = (potencia, shiny) => multPotencia(potencia) * (shiny ? 3 : 1);
  const REF_BASE = { hp: 80, atk: 80, def: 80, spAtk: 80, spDef: 80, speed: 80 };
  const GANHO_MIN_EVOLUCAO = 0.1;
  const NOTA_MINIMA_VALE_A_PENA = 3.5;

  const EVOLUCOES_RAMIFICADAS = ${JSON.stringify(ram)};
  const MEGAS_POR_DEX = ${JSON.stringify(megasPorDex)};
  const ESPECIES = ${JSON.stringify(compactEspecies)};

  function basesDe(bases) {
    const b = bases || REF_BASE;
    return {
      hp: b.hp ?? b.baseHp ?? REF_BASE.hp,
      atk: b.atk ?? b.baseAtk ?? REF_BASE.atk,
      def: b.def ?? b.baseDef ?? REF_BASE.def,
      spAtk: b.spAtk ?? b.baseSpAtk ?? REF_BASE.spAtk,
      spDef: b.spDef ?? b.baseSpDef ?? REF_BASE.spDef,
      speed: b.speed ?? b.baseSpeed ?? REF_BASE.speed,
    };
  }

  function ivsDeSoma(soma) {
    const s = Math.min(192, Math.max(6, Math.round(Number(soma) || 6)));
    const med = Math.floor(s / 6);
    const rest = s - med * 6;
    const ivs = Object.fromEntries(STAT_KEYS.map((k) => [k, med]));
    for (let i = 0; i < rest; i++) ivs[STAT_KEYS[i % 6]]++;
    return ivs;
  }

  function somaStatsNascimento({ ivs: ivsRaw, iv, qualidade, potencia, shiny = false, bases }) {
    const b = basesDe(bases);
    const ivs = ivsRaw || (iv != null ? ivsDeSoma(iv) : ivsDeSoma(6));
    const q = Math.min(1.8, Math.max(0.8, Number(qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(potencia) || 1)));
    const mult = multDeNascenca(p, shiny);
    let soma = 0;
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k]) || 1;
      soma += Math.round((b[k] + 2 * v) * (q ** EXPO_QUALIDADE[k]) * mult);
    }
    return soma;
  }

  function calcularStatsNivel({ ivs: ivsRaw, iv, qualidade, potencia, shiny = false, bases, nivel = 100 }) {
    const b = basesDe(bases);
    const ivs = ivsRaw || (iv != null ? ivsDeSoma(iv) : ivsDeSoma(6));
    const q = Math.min(1.8, Math.max(0.8, Number(qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(potencia) || 1)));
    const mult = multDeNascenca(p, shiny);
    const fatorNivel = (Number(nivel) || 100) / 100;
    const stats = {};
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k]) || 1;
      stats[k] = Math.round((b[k] + 2 * v) * fatorNivel * (q ** EXPO_QUALIDADE[k]) * mult);
    }
    return stats;
  }

  function limitesForca({ bases } = {}) {
    const minIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 1]));
    const maxIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 32]));
    const min = somaStatsNascimento({ ivs: minIvs, qualidade: 0.8, potencia: 1, shiny: false, bases });
    const max = somaStatsNascimento({ ivs: maxIvs, qualidade: 1.8, potencia: 5, shiny: true, bases });
    return { min: Math.max(1, min), max: Math.max(min + 1, max) };
  }

  function notaDeForca(soma, limites) {
    const { min, max } = limites;
    const s = Math.min(max, Math.max(min, Number(soma) || min));
    if (max <= min) return 0;
    const lo = Math.log(min);
    const hi = Math.log(max);
    const bruta = (10 * (Math.log(Math.max(1, s)) - lo)) / (hi - lo);
    return Math.round(Math.min(10, Math.max(0, bruta)) * 1000) / 1000;
  }

  function scoreForca(params, { limitesRef = false } = {}) {
    const limites = limitesRef ? limitesForca() : limitesForca(params);
    return Math.min(1, Math.max(0, notaDeForca(somaStatsNascimento(params), limites) / 10));
  }

  function limitesScoreEspecie(bases) {
    const b = basesDe(bases);
    const minIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 1]));
    const maxIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 32]));
    const min = scoreForca({ ivs: minIvs, qualidade: 0.8, potencia: 1, shiny: false, bases: b }, { limitesRef: true });
    const max = scoreForca({ ivs: maxIvs, qualidade: 1.8, potencia: 5, shiny: true, bases: b }, { limitesRef: true });
    return { min, max: Math.max(min, max) };
  }

  function notaDeScore(score, limites) {
    const { min, max } = limites;
    const s = Math.min(max, Math.max(min, Number(score) || min));
    if (max <= min) return 0;
    return Math.round(((10 * (s - min)) / (max - min)) * 1000) / 1000;
  }

  function calcularNota({ ivs, iv, qualidade, potencia, shiny = false, bases, basesAncestrais = [] }) {
    const b = basesDe(bases);
    const limitesScore = limitesScoreEspecie(b);
    const score = scoreForca({ ivs, iv, qualidade, potencia, shiny, bases: b }, { limitesRef: true });
    let nota = notaDeScore(score, limitesScore);
    for (const { bases: bAnc, passos } of basesAncestrais || []) {
      const bNormal = basesDe(bAnc);
      const scoreAnc = scoreForca({ ivs, iv, qualidade, potencia, shiny, bases: bNormal }, { limitesRef: true });
      const notaAnc = notaDeScore(scoreAnc, limitesScoreEspecie(bNormal));
      const piso = Math.min(10, notaAnc + (Number(passos) || 1) * GANHO_MIN_EVOLUCAO);
      if (piso > nota) nota = piso;
    }
    return Math.round(nota * 1000) / 1000;
  }

  function classificarVocacao(bases) {
    const b = basesDe(bases);
    const dano = Math.max(b.atk, b.spAtk);
    const defesas = b.def + b.spDef;
    const bst = b.hp + b.atk + b.def + b.spAtk + b.spDef + b.speed;

    // Versátil: alto BST e tanto dano quanto bulk são expressivos
    if (bst >= 525 && dano >= 95 && b.hp >= 75 && defesas >= 155) {
      return {
        tag: 'versatil',
        titulo: '⚔️ Versátil (Farm & PvP)',
        desc: 'Excelente equilíbrio de dano e durabilidade. Muito forte em qualquer modo de jogo.'
      };
    }

    // Farm: alta velocidade e forte foco ofensivo
    if (b.speed >= 90 && dano >= 95) {
      return {
        tag: 'farm',
        titulo: '⚡ Especialista em Farm (Hunts)',
        desc: 'Alta velocidade e dano rápido. Limpa ondas de monstros com agilidade para maximizar abates/h.'
      };
    }

    // PvP / Boss: sobrevivência pesada
    if ((b.hp >= 75 && defesas >= 170) || (defesas >= 200) || (b.speed <= 65 && defesas >= 160)) {
      return {
        tag: 'pvp',
        titulo: '🛡️ Especialista em PvP & Bosses',
        desc: 'Grande resistência física e especial. Aguenta trocas duras de dano e sobrevive a golpes super efetivos.'
      };
    }

    // Heurística secundária:
    if (dano >= b.def && b.speed >= 75) {
      return {
        tag: 'farm',
        titulo: '⚡ Bom para Farm',
        desc: 'Foco ofensivo e ritmo veloz para avançar em hunts.'
      };
    }

    return {
      tag: 'pvp',
      titulo: '🛡️ Bom para PvP / Tanque',
      desc: 'Mais focado em aguentar dano e sobrevivência.'
    };
  }

  function obterDestinosEvolucao(speciesId) {
    const esp = ESPECIES[speciesId];
    if (!esp) return [];
    const saida = [];
    const add = (para) => {
      if (para && para > 0 && para < 3000 && !saida.includes(para) && ESPECIES[para]) {
        saida.push(para);
      }
    };
    if (EVOLUCOES_RAMIFICADAS[speciesId]) {
      for (const r of EVOLUCOES_RAMIFICADAS[speciesId]) add(r.para);
    }
    if (esp.evolvesToId) add(esp.evolvesToId);
    return saida;
  }

  function obterFormasFinais(speciesId) {
    const esp = ESPECIES[speciesId];
    if (!esp) return [];
    const vistos = new Set();
    const finais = new Map();

    function dfs(currId, ehRaiz) {
      if (vistos.has(currId)) return;
      vistos.add(currId);
      const dests = obterDestinosEvolucao(currId);
      if (dests.length === 0) {
        finais.set(currId, ESPECIES[currId]);
        return;
      }
      for (const d of dests) {
        dfs(d, false);
      }
    }

    dfs(speciesId, true);
    return [...finais.values()];
  }

  function avaliarPokemon(pk) {
    if (!pk) return null;
    const speciesId = Number(pk.speciesId || pk.id || 1);
    const esp = ESPECIES[speciesId] || null;
    const qualidade = Number(pk.quality ?? pk.qualidade) || 1;
    const potencia = Number(pk.potencia) || 1;
    const shiny = Boolean(pk.shiny || pk.isShiny);
    const ivs = pk.ivs || (pk.iv != null ? ivsDeSoma(pk.iv) : null);
    const ivTotal = pk.iv ?? (ivs ? Object.values(ivs).reduce((a, b) => a + Number(b || 0), 0) : null);

    const basesAtuais = esp ? {
      hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef,
      spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed
    } : null;
    const notaAtual = pk.nota != null && Number(pk.nota) > 0
      ? Number(pk.nota)
      : (basesAtuais ? calcularNota({ ivs, iv: ivTotal, qualidade, potencia, shiny, bases: basesAtuais, basesAncestrais: esp?.ancestrais }) : 0);

    const formasFinaisRaw = obterFormasFinais(speciesId);
    const formasFinais = formasFinaisRaw.map((f) => {
      const basesFinais = {
        hp: f.baseHp, atk: f.baseAtk, def: f.baseDef,
        spAtk: f.baseSpAtk, spDef: f.baseSpDef, speed: f.baseSpeed
      };
      const notaFinal = calcularNota({
        ivs,
        iv: ivTotal,
        qualidade,
        potencia,
        shiny,
        bases: basesFinais,
        basesAncestrais: f.ancestrais
      });
      const stats100 = calcularStatsNivel({
        ivs,
        iv: ivTotal,
        qualidade,
        potencia,
        shiny,
        bases: basesFinais,
        nivel: 100
      });
      const valeAPena = notaFinal >= NOTA_MINIMA_VALE_A_PENA;

      // Cálculo de Megas para esta forma final
      const listaMegasRaw = MEGAS_POR_DEX[f.id] || [];
      const ancestraisParaMega = [
        { bases: basesFinais, passos: 1 },
        ...(f.ancestrais || []).map((a) => ({ bases: a.bases, passos: a.passos + 1 }))
      ];

      const megas = listaMegasRaw.map((m) => {
        const notaMega = calcularNota({
          ivs,
          iv: ivTotal,
          qualidade,
          potencia,
          shiny,
          bases: m.bases,
          basesAncestrais: ancestraisParaMega
        });
        const statsMega100 = calcularStatsNivel({
          ivs,
          iv: ivTotal,
          qualidade,
          potencia,
          shiny,
          bases: m.bases,
          nivel: 100
        });
        return {
          id: m.id,
          dex: m.dex,
          nome: m.nome,
          pedra: m.pedra,
          tipos: m.tipos,
          bases: m.bases,
          notaMega,
          stats100: statsMega100
        };
      });

      const vocacao = classificarVocacao(basesFinais);

      return {
        speciesId: f.id,
        nome: f.nome,
        tipos: f.tipos,
        bases: basesFinais,
        notaFinal,
        valeAPena,
        ganhoNota: Math.round((notaFinal - notaAtual) * 1000) / 1000,
        stats100,
        megas,
        vocacao
      };
    });

    formasFinais.sort((a, b) => b.notaFinal - a.notaFinal);
    const melhorFormaFinal = formasFinais[0] || {
      speciesId,
      nome: esp?.nome || pk.nome || 'Pokémon',
      tipos: esp?.tipos || [],
      bases: basesAtuais,
      notaFinal: notaAtual,
      valeAPena: notaAtual >= NOTA_MINIMA_VALE_A_PENA,
      ganhoNota: 0,
      megas: [],
      vocacao: classificarVocacao(basesAtuais || REF_BASE)
    };

    const ehFormaFinal = formasFinais.length === 1 && formasFinais[0].speciesId === speciesId;
    const valeAPena = melhorFormaFinal.notaFinal >= NOTA_MINIMA_VALE_A_PENA;

    return {
      id: pk.id,
      speciesId,
      nome: pk.nome || esp?.nome || 'Pokémon',
      nivel: pk.nivel || pk.level || 1,
      qualidade,
      potencia,
      shiny,
      ivs,
      ivTotal,
      slot: pk.slot != null ? pk.slot : null,
      naEquipe: pk.slot != null,
      notaAtual: Math.round(notaAtual * 1000) / 1000,
      ehFormaFinal,
      formasFinais,
      melhorFormaFinal,
      notaFinal: melhorFormaFinal.notaFinal,
      valeAPena,
      contaIndex: pk.contaIndex,
      contaNome: pk.contaNome,
      megas: melhorFormaFinal.megas || [],
      temMega: (melhorFormaFinal.megas || []).length > 0,
      vocacao: melhorFormaFinal.vocacao
    };
  }

  return {
    STAT_KEYS,
    NOTA_MINIMA_VALE_A_PENA,
    ESPECIES,
    EVOLUCOES_RAMIFICADAS,
    MEGAS_POR_DEX,
    basesDe,
    ivsDeSoma,
    somaStatsNascimento,
    calcularStatsNivel,
    scoreForca,
    limitesScoreEspecie,
    calcularNota,
    classificarVocacao,
    obterDestinosEvolucao,
    obterFormasFinais,
    avaliarPokemon
  };
});
`;

fs.writeFileSync('src/pokemon-calc.js', code);
fs.writeFileSync('src/renderer/pokemon-calc.js', code);
console.log('Saved src/pokemon-calc.js & src/renderer/pokemon-calc.js (bytes:', code.length, ')');
