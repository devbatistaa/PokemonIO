// Motor de Simulação de Combate, Cálculo de Farm (XP/h e Ouro Líquido) e Trilha de Up
// Compatível com Node.js (CommonJS) e navegador (window.PokemonHuntCalc).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PokemonHuntCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGRAS = {
    randMedio: 0.925,
    stab: 1.5,
    gapJogadorMs: 900,
    gapSelvagemS: 1.4,
    investidaPower: 30,
    investidaCdMs: 2000,
    pisoCdMs: 400,
    msPorIvSpd: 10,
    hpCombateMult: 12,
    hpCombateMin: 24,
    ivSelvagemMedio: 16,
    poderMinimo: 15,
    multHpSelvagem: 5,
    multDanoSelvagem: 1.8,
    ttkMinimo: 0.4,
    msOnda: 1800,
    tempoCaminhadaPadrao: 3.33,
    custoPocaoPorHp: 0.40 // Custo real de poção por ponto de vida no PokeIdle
  };

  const AMPLIFICADA = new Map([
    [0, 0], [0.25, 0.167], [0.5, 0.333], [1, 1], [2, 2.5], [4, 5.5]
  ]);

  function amplificarHunt(v) {
    return AMPLIFICADA.get(Math.round(v * 100) / 100) ?? (v === 0 || v === 1 ? v : v > 1 ? 1 + (v - 1) * 1.5 : v / 1.5);
  }

  const TABELA_TIPOS_PADRAO = {
    NORMAL: { ROCK: 0.5, GHOST: 0, STEEL: 0.5 },
    FIRE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 2, BUG: 2, ROCK: 0.5, DRAGON: 0.5, STEEL: 2 },
    WATER: { FIRE: 2, WATER: 0.5, GRASS: 0.5, GROUND: 2, ROCK: 2, DRAGON: 0.5 },
    ELECTRIC: { WATER: 2, ELECTRIC: 0.5, GRASS: 0.5, GROUND: 0, FLYING: 2, DRAGON: 0.5 },
    GRASS: { FIRE: 0.5, WATER: 2, GRASS: 0.5, POISON: 0.5, GROUND: 2, FLYING: 0.5, BUG: 0.5, ROCK: 2, DRAGON: 0.5, STEEL: 0.5 },
    ICE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 0.5, GROUND: 2, FLYING: 2, DRAGON: 2, STEEL: 0.5 },
    FIGHTING: { NORMAL: 2, ICE: 2, POISON: 0.5, FLYING: 0.5, PSYCHIC: 0.5, BUG: 0.5, ROCK: 2, GHOST: 0, DARK: 2, STEEL: 2, FAIRY: 0.5 },
    POISON: { GRASS: 2, POISON: 0.5, GROUND: 0.5, ROCK: 0.5, GHOST: 0.5, STEEL: 0, FAIRY: 2 },
    GROUND: { FIRE: 2, ELECTRIC: 2, GRASS: 0.5, POISON: 2, FLYING: 0, BUG: 0.5, ROCK: 2, STEEL: 2 },
    FLYING: { ELECTRIC: 0.5, GRASS: 2, FIGHTING: 2, BUG: 2, ROCK: 0.5, STEEL: 0.5 },
    PSYCHIC: { FIGHTING: 2, POISON: 2, PSYCHIC: 0.5, DARK: 0, STEEL: 0.5 },
    BUG: { FIRE: 0.5, GRASS: 2, FIGHTING: 0.5, POISON: 0.5, FLYING: 0.5, PSYCHIC: 2, GHOST: 0.5, DARK: 2, STEEL: 0.5, FAIRY: 0.5 },
    ROCK: { FIRE: 2, ICE: 2, FIGHTING: 0.5, GROUND: 0.5, FLYING: 2, BUG: 2, STEEL: 0.5 },
    GHOST: { NORMAL: 0, PSYCHIC: 2, GHOST: 2, DARK: 0.5 },
    DRAGON: { DRAGON: 2, STEEL: 0.5, FAIRY: 0 },
    DARK: { FIGHTING: 0.5, PSYCHIC: 2, GHOST: 2, DARK: 0.5, FAIRY: 0.5 },
    STEEL: { FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, ICE: 2, ROCK: 2, STEEL: 0.5, FAIRY: 2 },
    FAIRY: { FIRE: 0.5, FIGHTING: 2, POISON: 0.5, DRAGON: 2, DARK: 2, STEEL: 0.5 }
  };

  const DIAGONAL_PADRAO = {
    FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, GRASS: 0.5, ICE: 0.5, POISON: 0.5, PSYCHIC: 0.5, DARK: 0.5, STEEL: 0.5,
    GHOST: 2, DRAGON: 2
  };

  function efetividadeTipos(atq, def1, def2, tabelaTipos = {}, diagonal = {}) {
    const tab = (tabelaTipos && Object.keys(tabelaTipos).length) ? tabelaTipos : TABELA_TIPOS_PADRAO;
    const diag = (diagonal && Object.keys(diagonal).length) ? diagonal : DIAGONAL_PADRAO;
    const linha = tab[String(atq).toUpperCase()] || {};
    const contra = (def) => {
      const d = String(def).toUpperCase();
      const a = String(atq).toUpperCase();
      if (d === a) return diag[a] ?? 1;
      return linha[d] ?? 1;
    };
    let v = contra(def1);
    if (def2 && def2 !== def1) v *= contra(def2);
    return v;
  }

  // Multiplicador sazonal do Tipo do Dia:
  // Se quem ataca é do Tipo do Dia: causa 2× de dano.
  // Se quem defende é do Tipo do Dia: recebe 1/4 do dano (2× defesa e 2× vida).
  function multDanoSazonal(tipoDoDia, tiposAtacante, tiposDefensor) {
    if (!tipoDoDia) return 1;
    const tUpper = String(tipoDoDia).toUpperCase();
    const ataca = tiposAtacante && tiposAtacante.some((t) => String(t).toUpperCase() === tUpper) ? 2 : 1;
    const apanha = tiposDefensor && tiposDefensor.some((t) => String(t).toUpperCase() === tUpper) ? 4 : 1;
    return ataca / apanha;
  }

  function xpDoNivel(n) {
    const nv = Math.max(1, Number(n) || 1);
    return nv <= 150 ? Math.floor((6 * nv * nv) / 10) + 8 : Math.round(13500 * (nv / 150) ** 1.25);
  }

  const EXPOENTE_OURO_KILL = Math.log(6000 / 36) / Math.log(5000);
  const TETO_OURO_KILL = Math.round(36 * 25000 ** EXPOENTE_OURO_KILL);
  function ouroPorKillDoNivel(n) {
    const nv = Math.max(1, Number(n) || 1);
    return Math.min(TETO_OURO_KILL, Math.max(1, Math.round(36 * (nv ** EXPOENTE_OURO_KILL))));
  }

  function ouroDoAbate(nivel, farmPct = 0) {
    const base = ouroPorKillDoNivel(nivel);
    const rendaAlvo = Math.round((nivel <= 25000 ? base : 15776 * (nivel / 25000) ** 0.30) * 1.15);
    const lootBase = Math.max(0, rendaAlvo - base);
    const loot = Math.round(lootBase * (1 + (Number(farmPct) || 0) / 100));
    return base + loot;
  }

  const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const EXPO_QUALIDADE = { hp: 0.95, atk: 0.8, def: 0.8, spAtk: 0.8, spDef: 0.8, speed: 0.95 };
  const BONUS_POTENCIA = [0, 0.05, 0.1, 0.25, 1];

  function calcularStatsNivel(pk, nivelAlvo = null, basesFallback = null) {
    const nivel = Number(nivelAlvo ?? pk.nivel ?? pk.level) || 100;
    if (pk.stats && (!nivelAlvo || nivelAlvo === (pk.nivel ?? pk.level))) {
      const hpBase = Number(pk.stats.hp) || 80;
      return {
        hp: hpBase,
        atk: Number(pk.stats.atk) || 80,
        def: Number(pk.stats.def) || 80,
        spAtk: Number(pk.stats.spAtk) || 80,
        spDef: Number(pk.stats.spDef) || 80,
        speed: Number(pk.stats.speed) || 80,
        hpCombate: Number(pk.maxHp ?? pk.hpMax) || Math.max(REGRAS.hpCombateMin, Math.round(hpBase * REGRAS.hpCombateMult))
      };
    }

    const b = pk.bases || basesFallback || { hp: 80, atk: 80, def: 80, spAtk: 80, spDef: 80, speed: 80 };
    const ivs = pk.ivs || { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 };
    const q = Math.min(1.8, Math.max(0.8, Number(pk.quality ?? pk.qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(pk.potencia) || 1)));
    const multP = 1 + (BONUS_POTENCIA[p - 1] ?? 0);
    const mult = multP * (pk.shiny ? 3 : 1);
    const fatorNivel = nivel / 100;

    const stats = {};
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k]) || 16;
      const baseStat = Number(b[k] ?? b['base' + k.charAt(0).toUpperCase() + k.slice(1)]) || 80;
      stats[k] = Math.round((baseStat + 2 * v) * fatorNivel * (q ** EXPO_QUALIDADE[k]) * mult);
    }
    stats.hpCombate = Math.max(REGRAS.hpCombateMin, Math.round(stats.hp * REGRAS.hpCombateMult));
    return stats;
  }

  function statsSelvagem(esp, nivelHunt, iv = REGRAS.ivSelvagemMedio) {
    const n = Math.max(1, Number(nivelHunt) || 1);
    const b = (k) => Number(esp[k] ?? esp['base' + k.charAt(0).toUpperCase() + k.slice(1)]) || 80;
    const hp = ((b('hp') + 2 * iv) * n) / 100;
    const atk = ((b('atk') + 2 * iv) * n) / 100;
    const def = ((b('def') + 2 * iv) * n) / 100;
    const spAtk = ((b('spAtk') + 2 * iv) * n) / 100;
    const spDef = ((b('spDef') + 2 * iv) * n) / 100;
    const speed = ((b('speed') + 2 * iv) * n) / 100;
    const hpCombate = Math.max(REGRAS.hpCombateMin, Math.round(hp * REGRAS.hpCombateMult)) * REGRAS.multHpSelvagem;
    return { hp, atk, def, spAtk, spDef, speed, hpCombate };
  }

  function calcularDano(nivelAtq, power, statAtk, statDef, stab, efet, multSazonal = 1) {
    const base = (((2 * nivelAtq) / 5 + 2) * power * Math.max(1, statAtk)) / Math.max(1, statDef) / 50 + 2;
    return Math.max(1, base * (stab ? REGRAS.stab : 1) * efet * REGRAS.randMedio * multSazonal);
  }

  // Simula a luta contra um monstro selvagem até o abate
  function simularLutaMonstro(pkStats, pkNivel, pkTipos, golpesPk, espSelvagem, nivelHunt, tabelaTipos, diagonal, tipoDoDia) {
    const tiposAlvo = espSelvagem.tipos || [espSelvagem.type1, espSelvagem.type2].filter(Boolean);
    const stSelv = statsSelvagem(espSelvagem, nivelHunt);
    const multEu = multDanoSazonal(tipoDoDia, pkTipos, tiposAlvo);
    const multMob = multDanoSazonal(tipoDoDia, tiposAlvo, pkTipos);

    const speedIv = Number(pkStats.ivs?.speed ?? 16);
    const gapS = Math.max(REGRAS.pisoCdMs, REGRAS.gapJogadorMs - speedIv * REGRAS.msPorIvSpd) / 1000;
    const cdInvS = Math.max(REGRAS.pisoCdMs, REGRAS.investidaCdMs - speedIv * REGRAS.msPorIvSpd) / 1000;

    // Prepara os golpes utilizáveis pelo jogador
    const golpes = (golpesPk || [])
      .filter((g) => (Number(g.learnLevel) || 1) <= pkNivel)
      .map((g) => {
        const fisico = g.category !== 'SPECIAL';
        const atqStat = fisico ? pkStats.atk : pkStats.spAtk;
        const defStat = fisico ? stSelv.def : stSelv.spDef;
        const stab = pkTipos.includes(g.type);
        const ef = efetividadeTipos(g.type, tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
        const d = calcularDano(pkNivel, Math.max(REGRAS.poderMinimo, Number(g.power) || 40), atqStat, defStat, stab, amplificarHunt(ef), multEu);
        const cdS = Math.max(REGRAS.pisoCdMs, (Number(g.cooldownMs) || 2000) - speedIv * REGRAS.msPorIvSpd) / 1000;
        return { nome: g.name, d, cdS };
      });

    // Investida padrão: escolhe o tipo mais vantajoso entre os tipos nativos do jogador
    let tipoInv = pkTipos[0] || 'NORMAL';
    let efInv = efetividadeTipos(tipoInv, tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
    for (let k = 1; k < pkTipos.length; k++) {
      const efCand = efetividadeTipos(pkTipos[k], tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
      if (efCand > efInv) {
        efInv = efCand;
        tipoInv = pkTipos[k];
      }
    }
    const investida = {
      nome: 'Investida',
      d: calcularDano(pkNivel, REGRAS.investidaPower, pkStats.atk, stSelv.def, true, amplificarHunt(efInv), multEu),
      cdS: cdInvS
    };

    // Avalia a maior efetividade ofensiva do jogador contra este monstro (tipos nativos + golpes)
    const tiposOfensivos = Array.from(new Set([...pkTipos, ...(golpesPk || []).map((g) => g.type)].filter(Boolean)));
    let melhorEfMob = efInv;
    for (const tAtq of tiposOfensivos) {
      const ef = efetividadeTipos(tAtq, tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
      if (ef > melhorEfMob) melhorEfMob = ef;
    }

    // TTK: Simulação turno a turno
    const hpAlvo = stSelv.hpCombate;
    const ordem = golpes.map((_, i) => i).filter((i) => golpes[i].d > 0).sort((a, b) => golpes[b].d - golpes[a].d);
    const pronto = golpes.map(() => 0);
    let proxInv = 0;
    let t = 0;
    let danoCausado = 0;
    let ataques = 0;

    while (danoCausado < hpAlvo && ataques < 50) {
      ataques++;
      let i = -1;
      for (const j of ordem) {
        if (pronto[j] <= t) { i = j; break; }
      }
      if (i >= 0) {
        danoCausado += golpes[i].d;
        pronto[i] = t + golpes[i].cdS;
        t += gapS;
      } else if (investida.d > 0 && proxInv <= t) {
        danoCausado += investida.d;
        proxInv = t + investida.cdS;
        t += gapS;
      } else {
        let prox = investida.d > 0 ? proxInv : Infinity;
        for (const j of ordem) if (pronto[j] < prox) prox = pronto[j];
        if (!Number.isFinite(prox)) { t = Infinity; break; }
        t = Math.max(t, prox);
      }
    }
    const ttk = Number.isFinite(t) && ataques < 50 ? Math.max(0.4, t) : Infinity;

    // Ameaça do monstro selvagem
    const golpesSelv = (espSelvagem.attacks || []).filter((a) => (Number(a.learnLevel) || 1) <= nivelHunt);
    const danosInimigos = golpesSelv.map((a) => {
      const fisico = a.category !== 'SPECIAL';
      const atqStat = fisico ? stSelv.atk : stSelv.spAtk;
      const defStat = fisico ? pkStats.def : pkStats.spDef;
      const stab = tiposAlvo.includes(a.type);
      const ef = efetividadeTipos(a.type, pkTipos[0], pkTipos[1] || null, tabelaTipos, diagonal);
      return calcularDano(nivelHunt, Math.max(REGRAS.poderMinimo, Number(a.power) || 40), atqStat, defStat, stab, amplificarHunt(ef), multMob) * REGRAS.multDanoSelvagem;
    });

    const maxEfSelv = tiposAlvo.length ? Math.max(...tiposAlvo.map((t) => efetividadeTipos(t, pkTipos[0], pkTipos[1] || null, tabelaTipos, diagonal))) : 1;
    const danoInvSelv = calcularDano(nivelHunt, REGRAS.investidaPower, stSelv.atk, pkStats.def, true, amplificarHunt(maxEfSelv), multMob) * REGRAS.multDanoSelvagem;

    const listaDanos = danosInimigos.length ? [...danosInimigos, danoInvSelv] : [danoInvSelv];
    const hitMax = Math.max(...listaDanos);
    const danoMedioGolpe = listaDanos.reduce((acc, x) => acc + x, 0) / listaDanos.length;
    const dps = danoMedioGolpe / REGRAS.gapSelvagemS;

    // Se o jogador abate o monstro em 1 único golpe (ttk <= 0.8s), o monstro não tem tempo de revidar (0 dano sofrido).
    // Se o monstro sobrevive ao primeiro golpe, ele desfere ataques a cada 1.4s.
    const danoPorAbate = Number.isFinite(ttk)
      ? (ttk <= 0.8 ? 0 : danoMedioGolpe * Math.max(1, Math.ceil(ttk / REGRAS.gapSelvagemS)))
      : Infinity;

    return {
      ttk,
      hitMax,
      dps,
      danoPorAbate,
      hpSelvagem: hpAlvo,
      melhorEf: melhorEfMob,
      tipoInv,
      ehDoTipoDoDia: tipoDoDia && tiposAlvo.some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase())
    };
  }

  // Simula uma Hunt inteira para o Pokémon avaliado usando combate real turno a turno
  function simularHunt(pk, hunt, ctx = {}, opcoes = {}) {
    const nivelHunt = Number(hunt.nivel ?? hunt.level) || 1;
    const nivelTreinador = Number(ctx.nivelTreinador) || 0;
    const liberada = opcoes.simularTrilha
      ? (nivelTreinador === 0 || nivelHunt <= nivelTreinador)
      : ((nivelTreinador === 0 || nivelHunt <= nivelTreinador) && Boolean(hunt.liberada !== false));
    const tipoDoDia = ctx.diaSazonal?.tipo || ctx.tipoDoDia || null;
    const tabelaTipos = ctx.tabelaTipos || {};
    const diagonal = ctx.diagonal || {};

    const nivelPk = Number(opcoes.nivelSimulado ?? pk.nivel ?? pk.level) || 100;
    const pkStats = calcularStatsNivel(pk, nivelPk);
    const pkTipos = pk.tipos || [];
    const golpesPk = pk.attacks || [];

    const especies = (hunt.especies || []).filter((e) => e && (Number(e.pontos) || 0) > 0);
    const totalPontos = especies.reduce((acc, e) => acc + (Number(e.pontos) || 1), 0) || 1;

    // 1. Perigo Sazonal: se a hunt possui qualquer monstro que seja do Tipo do Dia
    // Monstros selvagens sazonais dão 2x dano e recebem 1/4 dano (são esponjas de dano e quebram o lucro com poções)
    const temPerigoSazonal = Boolean(
      tipoDoDia && especies.some((e) => (e.tipos || []).some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase()))
    );

    // 2. Benefício Sazonal: se o jogador é do Tipo do Dia
    const beneficioSazonal = Boolean(
      tipoDoDia && pkTipos.some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase())
    );

    // 3. Vantagem elemental média e detecção de fraquezas 4x
    let vantagem = 1;
    if (typeof hunt.vantagem === 'number') {
      vantagem = hunt.vantagem;
    } else if (pkTipos.length && especies.length && totalPontos > 0) {
      let soma = 0;
      for (const e of especies) {
        if (!e.tipos || !e.tipos.length) continue;
        const melhor = Math.max(...pkTipos.map((t) => efetividadeTipos(t, e.tipos[0], e.tipos[1] || null, tabelaTipos, diagonal)));
        soma += amplificarHunt(melhor) * (Number(e.pontos) || 1);
      }
      vantagem = Math.round((soma / totalPontos) * 100) / 100;
    }

    // 4. Simulação Real de Combate contra cada espécie da Hunt
    let somaTtk = 0;
    let somaDanoPorAbate = 0;
    let maxHitInimigo = 0;
    let temMonstroInviavel = false;
    let somaEfMax = 0;
    let maxEfMob = 1;
    let peso4x = 0;
    let pesoSuperEfetivo = 0;

    if (especies.length > 0) {
      for (const esp of especies) {
        const peso = (Number(esp.pontos) || 1) / totalPontos;
        const sim = simularLutaMonstro(pkStats, nivelPk, pkTipos, golpesPk, esp, nivelHunt, tabelaTipos, diagonal, tipoDoDia);

        const mobEf = sim.melhorEf || 1;
        somaEfMax += mobEf * peso;
        if (mobEf > maxEfMob) maxEfMob = mobEf;
        if (mobEf >= 4) peso4x += peso;
        if (mobEf >= 2) pesoSuperEfetivo += peso;

        if (!Number.isFinite(sim.ttk) || sim.ttk > 120) {
          temMonstroInviavel = true;
          somaTtk += 120 * peso;
          somaDanoPorAbate += (pkStats.hpCombate * 2) * peso;
        } else {
          // TTK efetivo respeita o mínimo de combate/animação real do jogo (~0.4s para 1-hit kill)
          const ttkEfetivo = Math.max(REGRAS.ttkMinimo, sim.ttk);
          somaTtk += ttkEfetivo * peso;
          somaDanoPorAbate += Math.max(0, sim.danoPorAbate) * peso;
        }

        if (sim.hitMax > maxHitInimigo) {
          maxHitInimigo = sim.hitMax;
        }
      }
    } else {
      // Fallback para hunts sem espécies (fixtures/mocks)
      somaTtk = REGRAS.ttkMinimo;
      somaDanoPorAbate = 0;
      maxHitInimigo = 0;
    }

    const tem4x = peso4x > 0;
    const pct4x = Math.round(peso4x * 100) / 100;
    const pctSuperEfetivo = Math.round(pesoSuperEfetivo * 100) / 100;
    const efetividadeMax = maxEfMob;
    const efetividadeMedia = Math.round(somaEfMax * 100) / 100;

    let vantagemRotulo = 'Neutro (1×)';
    if (pct4x >= 0.75) {
      vantagemRotulo = '💥 4× Fraqueza Dupla (Dominante)';
    } else if (pct4x > 0) {
      vantagemRotulo = `💥 4× Fraqueza Dupla (${Math.round(pct4x * 100)}% dos spawns)`;
    } else if (pctSuperEfetivo >= 0.75) {
      vantagemRotulo = '⚡ 2× Super Efetivo';
    } else if (pctSuperEfetivo > 0) {
      vantagemRotulo = `⚡ 2× Parcial (${Math.round(pctSuperEfetivo * 100)}% dos spawns)`;
    } else if (efetividadeMedia < 0.9) {
      vantagemRotulo = `▼ Pouco Efetivo (${efetividadeMedia}×)`;
    }

    const ttk = Math.round(somaTtk * 10) / 10;
    const tempoPorAbate = somaTtk + (REGRAS.msOnda / 1000); // TTK + transição de onda
    const kph = tempoPorAbate > 0 ? Math.round(3600 / tempoPorAbate) : 0;

    // 5. XP/hora com multiplicadores reais da conta (VIP, Guild, Loja)
    const multXpPk = Number(ctx.multXpPk) || 1;
    const multXpTr = Number(ctx.multXpTr) || 1;
    const xpBase = xpDoNivel(nivelHunt);
    const xpPokemonH = Math.round(xpBase * kph * multXpPk);
    const xpTreinadorH = Math.round(xpBase * 0.5 * kph * multXpTr);

    // 6. Ouro bruto, custo real de poções e lucro líquido
    const farmEventoPct = Number(ctx.farmEventoPct) || Number(ctx.bonusLootPct) || 0;
    const ouroBase = ouroDoAbate(nivelHunt, farmEventoPct);
    const ouroBrutoH = Math.round(ouroBase * kph);
    const custoPocoesH = Math.round(somaDanoPorAbate * kph * REGRAS.custoPocaoPorHp);
    const ouroLiquidoH = ouroBrutoH - custoPocoesH;

    // 7. Risco e Perigo de 1-Hit Kill
    const hpCombate = Math.max(1, pkStats.hpCombate);
    const hitPctMax = Math.round((maxHitInimigo / hpCombate) * 100) / 100;
    const umHit = hitPctMax >= 0.85 || temMonstroInviavel || (temPerigoSazonal && hitPctMax >= 0.45);

    // 8. Score de Eficiência de Farm XP (prioriza 4×, 1-hit kills ultra rápidos e zero poções)
    let multScoreXp = 1;
    if (tem4x) {
      multScoreXp += pct4x >= 0.75 ? 0.45 : (0.25 * pct4x);
    } else if (pctSuperEfetivo >= 0.75) {
      multScoreXp += 0.15;
    }
    if (ttk <= 0.6) {
      multScoreXp += 0.20;
    }

    // PENALIDADE SEVERA DE POÇÕES E DANO RECEBIDO:
    // Uma rota de farm que drena vida e queima poções não é sustentável.
    const danoRelativoHp = somaDanoPorAbate / hpCombate;
    const pctGastoPocao = custoPocoesH / Math.max(1, ouroBrutoH);
    if (somaDanoPorAbate > 0) {
      if (danoRelativoHp > 0.04 || pctGastoPocao > 0.05) {
        // Reduz drasticamente a pontuação de rotas onde você toma dano e queima poções
        const fatorDano = Math.max(0.08, 1 - (danoRelativoHp * 6));
        const fatorPocao = Math.max(0.08, 1 - (pctGastoPocao * 5));
        multScoreXp *= (fatorDano * fatorPocao);
      } else {
        multScoreXp *= Math.max(0.65, 1 - pctGastoPocao * 2);
      }
    }
    const scoreXp = Math.round(xpPokemonH * multScoreXp);

    return {
      slug: hunt.slug,
      nome: hunt.nome || hunt.slug,
      area: hunt.area || '',
      regiao: hunt.regiao || '',
      nivel: nivelHunt,
      liberada,
      inviavel: !kph || temMonstroInviavel,
      kph,
      ttk,
      hitMax: Math.round(hitPctMax * 100),
      hitPctMax,
      umHit,
      danoPorAbate: Math.round(somaDanoPorAbate),
      xpPokemonH,
      xpTreinadorH,
      ouroBrutoH,
      ouroLiquidoH,
      custoPocoesH,
      perigoSazonal: temPerigoSazonal,
      beneficioSazonal,
      vantagem,
      tem4x,
      pct4x,
      pctSuperEfetivo,
      efetividadeMax,
      efetividadeMedia,
      vantagemRotulo,
      scoreXp,
      hpJogador: hpCombate,
      danoRelativoHp: Math.round(danoRelativoHp * 100) / 100,
      pctGastoPocao: Math.round(pctGastoPocao * 100) / 100,
      especies: hunt.especies
    };
  }

  // Simula todas as hunts para o Pokémon
  function simularTodasHunts(pk, hunts = [], ctx = {}, opcoes = {}) {
    if (!pk || !hunts.length) return [];
    return hunts
      .map((h) => simularHunt(pk, h, ctx, opcoes))
      .filter((h) => !h.inviavel);
  }

  // Filtra e ranqueia o Top 3 para XP e Top 3 para Ouro
  function obterRecomendacoesTop(huntsSimuladas = []) {
    const liberadas = huntsSimuladas.filter((h) => h.liberada && !h.inviavel);
    const base = liberadas.length ? liberadas : huntsSimuladas.filter((h) => !h.inviavel);

    // Top XP: Sem perigo sazonal, sem 1-hit kill, E COM GASTO MÍNIMO DE POÇÕES (farm limpo e sustentável)
    // 1º Nível: Rotas verdadeiramente limpas (dano <= 5 HP ou <= 4% da vida, gasto de poção <= 6% do ouro)
    const limpasXp = base.filter((h) =>
      !h.perigoSazonal &&
      !h.umHit &&
      h.custoPocoesH <= Math.max(2500, h.ouroBrutoH * 0.06) &&
      (h.danoPorAbate <= ((h.hpJogador || 1000) * 0.04) || h.danoPorAbate <= 5) &&
      h.ouroLiquidoH > 0 &&
      h.hitPctMax < 0.35
    );
    const candidatasXp = limpasXp.length >= 3
      ? limpasXp
      : base.filter((h) => !h.perigoSazonal && !h.umHit && h.ouroLiquidoH > 0 && h.hitPctMax < 0.55);
    const segurasXp = candidatasXp.length >= 3 ? candidatasXp : base.filter((h) => !h.perigoSazonal && !h.umHit && h.ouroLiquidoH >= 0);
    const topXp = (segurasXp.length ? segurasXp : base.filter((h) => !h.perigoSazonal))
      .sort((a, b) => (b.scoreXp ?? b.xpPokemonH) - (a.scoreXp ?? a.xpPokemonH) || b.xpPokemonH - a.xpPokemonH || b.ouroLiquidoH - a.ouroLiquidoH)
      .slice(0, 3);

    // Top Ouro: Foco absoluto em LUCRO LÍQUIDO REAL (> 0), sem queimar poções, sem monstros do Tipo do Dia.
    // Hunts com 4x ou 1-hit kill tomam 0 dano e não gastam poções, potencializando lucro líquido.
    const rentaveisOuro = base.filter((h) => !h.perigoSazonal && !h.umHit && h.ouroLiquidoH > 0 && h.hitPctMax <= 0.65);
    const candidatasOuro = rentaveisOuro.length >= 3 ? rentaveisOuro : base.filter((h) => !h.perigoSazonal && h.ouroLiquidoH > 0);
    const topOuro = (candidatasOuro.length ? candidatasOuro : base.filter((h) => h.ouroLiquidoH > 0))
      .sort((a, b) => (b.tem4x ? b.ouroLiquidoH * 1.1 : b.ouroLiquidoH) - (a.tem4x ? a.ouroLiquidoH * 1.1 : a.ouroLiquidoH) || b.ouroLiquidoH - a.ouroLiquidoH || b.xpPokemonH - a.xpPokemonH)
      .slice(0, 3);

    return { topXp, topOuro };
  }

  // Gera uma trilha de progressão de nível do nível atual até a meta
  function gerarTrilhaDeUp(pk, todasHunts = [], metaNivel, ctx = {}) {
    const nivelAtual = Number(pk.nivel ?? pk.level) || 1;
    const meta = Number(metaNivel) || Math.min(1000, nivelAtual + 150);

    if (meta <= nivelAtual) {
      return {
        pokemonId: pk.id,
        pokemonNome: pk.nome,
        nivelAtual,
        metaNivel: meta,
        etapas: [],
        jaAlcancou: true
      };
    }

    // Determina os checkpoints dinâmicos de nível para simulação da escada
    const checkpoints = [nivelAtual];
    const diff = meta - nivelAtual;
    const numDegraus = Math.min(8, Math.max(3, Math.ceil(diff / 100)));
    const passo = Math.max(20, Math.round(diff / numDegraus));
    let n = nivelAtual + passo;

    while (n < meta - 15) {
      checkpoints.push(n);
      n += passo;
    }
    if (!checkpoints.includes(meta)) checkpoints.push(meta);

    const etapas = [];
    let ultimaHuntSlug = null;

    for (let idx = 0; idx < checkpoints.length - 1; idx++) {
      const nvInicio = checkpoints[idx];
      const nvFim = checkpoints[idx + 1];

      // Simula o Pokémon no nível deste degrau, liberando hunts compatíveis com a etapa projetada
      const ctxEtapa = {
        ...ctx,
        nivelTreinador: Math.max(Number(ctx.nivelTreinador) || 0, nvFim),
        simularTrilha: true
      };
      const simuladas = simularTodasHunts(pk, todasHunts, ctxEtapa, { nivelSimulado: nvInicio, simularTrilha: true });
      const { topXp } = obterRecomendacoesTop(simuladas);

      if (topXp.length) {
        const melhor = topXp[0];
        // Evita criar etapas redundantes se a melhor hunt for idêntica à anterior
        if (melhor.slug === ultimaHuntSlug && etapas.length > 0) {
          etapas[etapas.length - 1].nivelFim = nvFim;
        } else {
          ultimaHuntSlug = melhor.slug;
          etapas.push({
            etapa: etapas.length + 1,
            nivelInicio: nvInicio,
            nivelFim: nvFim,
            huntSlug: melhor.slug,
            huntNome: melhor.nome,
            huntNivel: melhor.nivel,
            regiao: melhor.regiao,
            ttk: melhor.ttk,
            xpPokemonH: melhor.xpPokemonH,
            ouroLiquidoH: melhor.ouroLiquidoH,
            hitPctMax: melhor.hitPctMax,
            tem4x: melhor.tem4x,
            pct4x: melhor.pct4x,
            vantagemRotulo: melhor.vantagemRotulo,
            atual: melhor.slug === (ctx.huntAtualSlug || '')
          });
        }
      }
    }

    return {
      pokemonId: pk.id,
      pokemonNome: pk.nome,
      nivelAtual,
      metaNivel: meta,
      etapas,
      jaAlcancou: false
    };
  }

  return {
    REGRAS,
    xpDoNivel,
    ouroPorKillDoNivel,
    ouroDoAbate,
    calcularStatsNivel,
    simularLutaMonstro,
    simularHunt,
    simularTodasHunts,
    obterRecomendacoesTop,
    gerarTrilhaDeUp,
    multDanoSazonal,
    amplificarHunt,
    efetividadeTipos
  };
});
