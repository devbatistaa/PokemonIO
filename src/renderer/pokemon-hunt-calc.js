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

  const BOLAS_CAPTURA_MULT = { 1: 1, 2: 1.5, 3: 2, 4: 2.5, 5: 4 };
  const CHANCE_SHINY_BASE = 1 / 24000;

  const FATOR_RARIDADE_CAP = {
    COMMON: 1.0,
    UNCOMMON: 0.82,
    RARE: 0.64,
    EPIC: 0.45,
    MYTHIC: 0.30,
    MYTHICAL: 0.30,
    LEGENDARY: 0.25
  };

  function estimarChanceCapturaEspecie(esp, nivelHunt, ballId = 4) {
    const multBola = BOLAS_CAPTURA_MULT[Number(ballId)] || 2.5;
    const nv = Math.max(1, Number(nivelHunt) || 1);
    let baseChance = 0.25;
    if (esp && Number(esp.catchRate) > 0) {
      baseChance = (Number(esp.catchRate) / 255) * 0.45;
    } else if (esp && esp.evolvesToId) {
      baseChance = 0.28;
    } else if (nv >= 400) {
      baseChance = 0.18;
    }
    const rar = String(esp?.raridade || esp?.rarity || '').toUpperCase();
    const fatorRar = FATOR_RARIDADE_CAP[rar] ?? 1.0;
    // Calibrado pelas taxas reais do servidor (~3% no Nv 1.000 e ~1,5% no Nv 2.000 com Ultra Ball)
    const fatorNivel = nv <= 50 ? 1 : Math.max(0.015, Math.min(1, 1 / (1 + ((nv / 80) ** 1.15))));
    return Math.min(0.98, Math.max(0.004 * multBola, baseChance * fatorRar * fatorNivel * multBola));
  }

  // Multiplicador sazonal do Tipo do Dia:
  // Se quem ataca é do Tipo do Dia: causa 2× de dano.
  // Se quem defende é do Tipo do Dia: recebe 1/4 do dano (2× defesa e 2× vida).
  // Com Shield do Novato, os selvagens não recebem o bônus de ataque nem de defesa; apenas os do jogador.
  function multDanoSazonal(tipoDoDia, tiposAtacante, tiposDefensor, opcoes = {}) {
    if (!tipoDoDia) return 1;
    const tUpper = String(tipoDoDia).toUpperCase();
    const shield = Boolean(opcoes && opcoes.shieldNovato);
    const ignoraAtaque = shield && Boolean(opcoes.atacanteEhSelvagem);
    const ignoraDefesa = shield && Boolean(opcoes.defensorEhSelvagem);
    const ataca = !ignoraAtaque && tiposAtacante && tiposAtacante.some((t) => String(t).toUpperCase() === tUpper) ? 2 : 1;
    const apanha = !ignoraDefesa && tiposDefensor && tiposDefensor.some((t) => String(t).toUpperCase() === tUpper) ? 4 : 1;
    return ataca / apanha;
  }

  function xpDoNivel(n) {
    const nv = Math.max(1, Number(n) || 1);
    if (nv <= 150) {
      return Math.floor((6 * nv * nv) / 10) + 8;
    }
    if (nv <= 550) {
      // De 150 (13.508) a 550 (19.508) conforme tabela real de espécies em creatures.json
      return Math.round(13508 + (19508 - 13508) * ((nv - 150) / 400));
    }
    if (nv <= 600) {
      // De 550 (19.508) a 600 (216.008 para megas e lendários)
      return Math.round(19508 + (216008 - 19508) * ((nv - 550) / 50));
    }
    return Math.round(216008 * Math.sqrt(nv / 600));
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

  function extrairStatsReais(pk) {
    if (!pk) return null;
    const s = pk.stats || pk.status || pk.currentStats || pk.atributos;
    if (s && typeof s === 'object') {
      const atk = Number(s.atk ?? s.attack);
      const def = Number(s.def ?? s.defense);
      const speed = Number(s.speed ?? s.spd ?? s.velocidade);
      if (atk > 0 && def > 0 && speed > 0) {
        return {
          hp: Number(s.hp ?? pk.hp ?? 80),
          atk,
          def,
          spAtk: Number(s.spAtk ?? s.spatk ?? s.specialAttack ?? atk),
          spDef: Number(s.spDef ?? s.spdef ?? s.specialDefense ?? def),
          speed
        };
      }
    }
    const atk = Number(pk.atk ?? pk.attack);
    const def = Number(pk.def ?? pk.defense);
    const speed = Number(pk.speed ?? pk.spd ?? pk.velocidade);
    if (atk > 0 && def > 0 && speed > 0) {
      return {
        hp: Number(pk.hp ?? 80),
        atk,
        def,
        spAtk: Number(pk.spAtk ?? pk.spatk ?? pk.specialAttack ?? atk),
        spDef: Number(pk.spDef ?? pk.spdef ?? pk.specialDefense ?? def),
        speed
      };
    }
    return null;
  }

  function calcularStatsNivel(pk, nivelAlvo = null, basesFallback = null) {
    const nivel = Number(nivelAlvo ?? pk.nivel ?? pk.level) || 100;
    const nivelPk = Number(pk.nivel ?? pk.level) || 100;
    const reais = extrairStatsReais(pk);

    // 1. Prioriza os atributos reais do Pokémon do jogador (refino, potência, treino, IVs)
    if (reais) {
      if (!nivelAlvo || nivelAlvo === nivelPk) {
        const hpBase = reais.hp;
        return {
          hp: hpBase,
          atk: reais.atk,
          def: reais.def,
          spAtk: reais.spAtk,
          spDef: reais.spDef,
          speed: reais.speed,
          hpCombate: Number(pk.hpCombate ?? pk.maxHp ?? pk.hpMax) || Math.max(REGRAS.hpCombateMin, Math.round(hpBase * REGRAS.hpCombateMult)),
          ivs: pk.ivs || null,
          usouStatsReais: true
        };
      }
      // Se simulando projeção de nível (ex: Trilha de Up), escala a partir dos atributos reais
      const fatorEscala = nivel / Math.max(1, nivelPk);
      const hpBase = Math.round(reais.hp * fatorEscala);
      return {
        hp: hpBase,
        atk: Math.round(reais.atk * fatorEscala),
        def: Math.round(reais.def * fatorEscala),
        spAtk: Math.round(reais.spAtk * fatorEscala),
        spDef: Math.round(reais.spDef * fatorEscala),
        speed: Math.round(reais.speed * Math.sqrt(fatorEscala)),
        hpCombate: Math.max(REGRAS.hpCombateMin, Math.round(hpBase * REGRAS.hpCombateMult)),
        ivs: pk.ivs || null,
        usouStatsReais: true
      };
    }

    // 2. Fallback baseado em bases de catálogo e fórmula de nascimento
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
    stats.ivs = ivs;
    stats.usouStatsReais = false;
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
    if (efet <= 0) return 0;
    const base = (((2 * nivelAtq) / 5 + 2) * power * Math.max(1, statAtk)) / Math.max(1, statDef) / 50 + 2;
    return Math.max(1, base * (stab ? REGRAS.stab : 1) * efet * REGRAS.randMedio * multSazonal);
  }

  // Simula a luta contra um monstro selvagem até o abate
  function simularLutaMonstro(pkStats, pkNivel, pkTipos, golpesPk, espSelvagem, nivelHunt, tabelaTipos, diagonal, tipoDoDia, opcoes = {}) {
    const tiposAlvo = espSelvagem.tipos || [espSelvagem.type1, espSelvagem.type2].filter(Boolean);
    const stSelv = statsSelvagem(espSelvagem, nivelHunt);
    const shieldNovato = Boolean(opcoes && opcoes.shieldNovato);
    const multEu = multDanoSazonal(tipoDoDia, pkTipos, tiposAlvo, { shieldNovato, defensorEhSelvagem: true });
    const multMob = multDanoSazonal(tipoDoDia, tiposAlvo, pkTipos, { shieldNovato, atacanteEhSelvagem: true });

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
        const stab = pkTipos.some((t) => String(t).toUpperCase() === String(g.type).toUpperCase());
        const ef = efetividadeTipos(g.type, tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
        const d = calcularDano(pkNivel, Math.max(REGRAS.poderMinimo, Number(g.power) || 40), atqStat, defStat, stab, amplificarHunt(ef), multEu);
        const cdS = Math.max(REGRAS.pisoCdMs, (Number(g.cooldownMs) || 2000) - speedIv * REGRAS.msPorIvSpd) / 1000;
        return { nome: g.name, d, cdS, ef, tipo: g.type };
      });

    const golpesImunes = golpes.filter((g) => g.ef === 0);
    const pctGolpesImunes = golpes.length ? (golpesImunes.length / golpes.length) : 0;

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
    const atqInvStat = pkStats.spAtk > pkStats.atk ? pkStats.spAtk : pkStats.atk;
    const defInvStat = pkStats.spAtk > pkStats.atk ? stSelv.spDef : stSelv.def;
    const investida = {
      nome: 'Investida',
      d: calcularDano(pkNivel, REGRAS.investidaPower, atqInvStat, defInvStat, true, amplificarHunt(efInv), multEu),
      cdS: cdInvS,
      ef: efInv
    };
    const imuneAInvestida = efInv === 0;

    // Avalia a efetividade ofensiva real: quando há lista de golpes, considera só os golpes que realmente competem no dano principal.
    let melhorEfMob = efInv;
    if (golpes.length > 0) {
      const maxDanoGolpe = Math.max(investida.d, ...golpes.map((g) => g.d), 0);
      const corte = maxDanoGolpe * 0.65;
      const competitivos = golpes.filter((g) => g.d > 0 && g.d >= corte);
      if (competitivos.length > 0) {
        melhorEfMob = Math.max(
          investida.d >= corte ? efInv : 0,
          ...competitivos.map((g) => g.ef)
        );
      }
    } else {
      const tiposOfensivos = Array.from(new Set(pkTipos.filter(Boolean).map((t) => String(t).toUpperCase())));
      for (const tAtq of tiposOfensivos) {
        const ef = efetividadeTipos(tAtq, tiposAlvo[0], tiposAlvo[1] || null, tabelaTipos, diagonal);
        if (ef > melhorEfMob) melhorEfMob = ef;
      }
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
    let ttk = Number.isFinite(t) && ataques < 50 ? Math.max(0.4, t) : Infinity;
    if (opcoes && opcoes.usarAoe && Number.isFinite(ttk) && ttk > REGRAS.ttkMinimo) {
      ttk = Math.max(REGRAS.ttkMinimo, Math.round((ttk / 1.85) * 100) / 100);
    }

    // Ameaça do monstro selvagem
    const golpesSelv = (espSelvagem.attacks || []).filter((a) => (Number(a.learnLevel) || 1) <= nivelHunt);
    const danosInimigos = golpesSelv.map((a) => {
      const fisico = a.category !== 'SPECIAL';
      const atqStat = fisico ? stSelv.atk : stSelv.spAtk;
      const defStat = fisico ? pkStats.def : pkStats.spDef;
      const stab = tiposAlvo.some((t) => String(t).toUpperCase() === String(a.type).toUpperCase());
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
      imuneAInvestida,
      pctGolpesImunes,
      temGolpeImune: pctGolpesImunes > 0,
      ehDoTipoDoDia: Boolean(tipoDoDia && tiposAlvo.some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase()))
    };
  }

  // Simula uma Hunt inteira para o Pokémon avaliado usando combate real turno a turno
  function simularHunt(pk, hunt, ctx = {}, opcoes = {}) {
    const nivelHunt = Number(hunt.nivel ?? hunt.level) || 1;
    const nivelTreinador = Number(ctx.nivelTreinador) || 0;
    const nivelPk = Number(opcoes.nivelSimulado ?? pk.nivel ?? pk.level) || 100;
    const nivelMaximoPermitido = Number(opcoes.nivelMaximoPermitido ?? (opcoes.simularTrilha ? nivelPk : (nivelTreinador > 0 ? Math.min(nivelPk, nivelTreinador) : nivelPk)));

    // Trava de Nível: a hunt só é liberada se o Treinador tem acesso E o monstro da hunt não supera o nível do Pokémon
    // No PokeIdle, se nivelHunt > pk.nivel, o Pokémon toma penalidade brutal de XP (ex: ganha míseros 18 XP)
    const liberadaTreinador = (nivelTreinador === 0 || nivelHunt <= nivelTreinador) && Boolean(hunt.liberada !== false);
    const bloqueadaPorNivelPk = nivelHunt > nivelMaximoPermitido;
    const liberada = liberadaTreinador && !bloqueadaPorNivelPk;
    const tipoDoDia = ctx.diaSazonal?.tipo || ctx.tipoDoDia || null;
    const tabelaTipos = ctx.tabelaTipos || {};
    const diagonal = ctx.diagonal || {};

    const pkStats = calcularStatsNivel(pk, nivelPk);
    const pkTipos = (pk.tipos && pk.tipos.length) ? pk.tipos : [pk.type1, pk.type2, pk.tipo1, pk.tipo2].filter(Boolean);
    const golpesPk = pk.attacks || [];

    const especies = (hunt.especies || []).filter((e) => e && (Number(e.pontos) || 0) > 0);
    const totalPontos = especies.reduce((acc, e) => acc + (Number(e.pontos) || 1), 0) || 1;
    const getTiposMob = (e) => (e.tipos && e.tipos.length) ? e.tipos : [e.type1, e.type2].filter(Boolean);

    const shieldNovato = Boolean(ctx.shieldNovato || opcoes.shieldNovato);
    const usarAoe = Boolean(ctx.usarAoe ?? opcoes.usarAoe);

    // 1. Perigo Sazonal: se a hunt possui qualquer monstro que seja do Tipo do Dia
    // Monstros selvagens sazonais dão 2x dano e recebem 1/4 dano (salvo quando Shield do Novato está ativo)
    const temPerigoSazonal = Boolean(
      !shieldNovato && tipoDoDia && especies.some((e) => getTiposMob(e).some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase()))
    );

    // 2. Benefício Sazonal: se o jogador é do Tipo do Dia (causa 2x de dano e recebe 1/4 do dano)
    const beneficioSazonal = Boolean(
      tipoDoDia && pkTipos.some((t) => String(t).toUpperCase() === String(tipoDoDia).toUpperCase())
    );

    // 3. Vantagem elemental média e detecção de fraquezas 4x
    // Recalcula SEMPRE baseado no Pokémon avaliado e suas tipagens reais
    let vantagem = 1;
    if (pkTipos.length && especies.length && totalPontos > 0) {
      let soma = 0;
      for (const e of especies) {
        const mobTipos = getTiposMob(e);
        if (!mobTipos.length) continue;
        const melhor = Math.max(...pkTipos.map((t) => efetividadeTipos(t, mobTipos[0], mobTipos[1] || null, tabelaTipos, diagonal)));
        soma += amplificarHunt(melhor) * (Number(e.pontos) || 1);
      }
      vantagem = Math.round((soma / totalPontos) * 100) / 100;
    } else if (typeof hunt.vantagem === 'number') {
      vantagem = hunt.vantagem;
    }

    // 4. Simulação Real de Combate contra cada espécie da Hunt
    let somaTtk = 0;
    let somaDanoPorAbate = 0;
    let maxHitInimigo = 0;
    let temMonstroInviavel = false;
    let maxPctGolpesImunes = 0;
    let somaEfMax = 0;
    let maxEfMob = 1;
    let peso4x = 0;
    let pesoSuperEfetivo = 0;

    if (especies.length > 0) {
      for (const esp of especies) {
        const peso = (Number(esp.pontos) || 1) / totalPontos;
        const sim = simularLutaMonstro(pkStats, nivelPk, pkTipos, golpesPk, esp, nivelHunt, tabelaTipos, diagonal, tipoDoDia, {
          shieldNovato,
          usarAoe
        });

        const mobEf = sim.melhorEf || 1;
        somaEfMax += mobEf * peso;
        if (mobEf > maxEfMob) maxEfMob = mobEf;
        if (mobEf >= 4) peso4x += peso;
        if (mobEf >= 2) pesoSuperEfetivo += peso;

        if (sim.pctGolpesImunes > maxPctGolpesImunes) {
          maxPctGolpesImunes = sim.pctGolpesImunes;
        }

        if (!Number.isFinite(sim.ttk) || sim.ttk > 120 || sim.melhorEf <= 0) {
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
    const msOndaEfetivo = usarAoe ? REGRAS.msOnda * 0.85 : REGRAS.msOnda;
    const tempoPorAbate = somaTtk + (msOndaEfetivo / 1000); // TTK + transição de onda
    const kph = tempoPorAbate > 0 ? Math.round(3600 / tempoPorAbate) : 0;

    // 5. XP/hora com multiplicadores reais da conta (VIP, Guild, Loja)
    const multXpPk = Number(ctx.multXpPk) || 1;
    const multXpTr = Number(ctx.multXpTr) || 1;

    let xpPokemonH = 0;
    let xpPokemonBrutoH = 0;
    let xpTreinadorH = 0;
    let xpTreinadorBrutoH = 0;

    // Se a telemetria forneceu dados reais de XP e abates do jogo (hunt.xpPkH e hunt.killsH),
    // o valor de hunt.xpPkH vindo do hunt-analyser já contém os multiplicadores reais da conta (VIP, Guild, Boosts).
    // O XP efetivo por abate já com bônus é (hunt.xpPkH / hunt.killsH).
    // Multiplicamos pelo kph simulado do pokémon sem reaplicar multXpPk para não duplicar o multiplicador.
    if (Number(hunt.xpPkH) > 0 && Number(hunt.killsH) > 0) {
      const xpPkPorAbate = Number(hunt.xpPkH) / Number(hunt.killsH);
      xpPokemonH = Math.round(xpPkPorAbate * kph);
      xpPokemonBrutoH = Math.round(xpPokemonH / Math.max(1, multXpPk));
    } else {
      const xpBase = xpDoNivel(nivelHunt);
      xpPokemonBrutoH = Math.round(xpBase * kph);
      xpPokemonH = Math.round(xpPokemonBrutoH * multXpPk);
    }

    if (Number(hunt.xpTrH) > 0 && Number(hunt.killsH) > 0) {
      const xpTrPorAbate = Number(hunt.xpTrH) / Number(hunt.killsH);
      xpTreinadorH = Math.round(xpTrPorAbate * kph);
      xpTreinadorBrutoH = Math.round(xpTreinadorH / Math.max(1, multXpTr));
    } else {
      const xpBase = xpDoNivel(nivelHunt);
      xpTreinadorBrutoH = Math.round(xpBase * 0.5 * kph);
      xpTreinadorH = Math.round(xpTreinadorBrutoH * multXpTr);
    }

    const bonusXpPkPct = Math.round((Math.max(1, multXpPk) - 1) * 1000) / 10;
    const bonusXpTrPct = Math.round((Math.max(1, multXpTr) - 1) * 1000) / 10;

    // Monstro/Espécie alvo principal da hunt
    const alvoPrincipal = (hunt.especies || []).slice().sort((a, b) => (Number(b.pontos) || 0) - (Number(a.pontos) || 0))[0] || null;
    const alvoNome = alvoPrincipal ? (alvoPrincipal.nome || alvoPrincipal.name || '') : '';
    const alvoDex = alvoPrincipal ? Number(alvoPrincipal.pokeId) : null;

    // 6. Ouro bruto, custo real de poções e lucro líquido
    const farmEventoPct = Number(ctx.farmEventoPct) || Number(ctx.bonusLootPct) || 0;
    const ouroBase = (Number(hunt.goldH) > 0 && Number(hunt.killsH) > 0)
      ? (Number(hunt.goldH) / Number(hunt.killsH))
      : ouroDoAbate(nivelHunt, farmEventoPct);
    const ouroBrutoH = Math.round(ouroBase * kph);
    const custoPocoesH = Math.round(somaDanoPorAbate * kph * REGRAS.custoPocaoPorHp);
    const ouroLiquidoH = ouroBrutoH - custoPocoesH;

    // 7. Risco e Perigo de 1-Hit Kill
    const hpCombate = Math.max(1, pkStats.hpCombate);
    const hitPctMax = Math.round((maxHitInimigo / hpCombate) * 100) / 100;
    const umHit = hitPctMax >= 0.85 || temMonstroInviavel || (temPerigoSazonal && hitPctMax >= 0.45);

    // 8. Score de Eficiência de Farm XP (prioriza 4× como ideal absoluto, 1-hit kills ultra rápidos e zero poções)
    let multScoreXp = 1;
    if (tem4x) {
      // 4× Fraqueza Dupla dá 5.5× de dano amplificado: prioridade massiva sobre hunts neutras
      multScoreXp += (pct4x >= 0.75 ? 3.5 : (2.0 * pct4x));
    } else if (pctSuperEfetivo >= 0.75) {
      multScoreXp += 0.8;
    } else if (pctSuperEfetivo > 0) {
      multScoreXp += (0.4 * pctSuperEfetivo);
    }

    if (efetividadeMedia < 0.9) {
      multScoreXp *= 0.25; // Penalidade forte para desvantagem elemental
    }

    if (ttk <= 0.6) {
      multScoreXp += 0.35;
    } else if (ttk <= 0.8) {
      multScoreXp += 0.20;
    } else if (ttk > 2.5) {
      multScoreXp *= 0.5;
    }

    // Perigo Sazonal: monstro selvagem do Tipo do Dia dá 2x dano e tem 4x vida efetiva
    if (temPerigoSazonal) {
      multScoreXp *= 0.02; // Quase anula para nunca figurar no topo
    }

    // Benefício Sazonal: jogador é do Tipo do Dia (dá 2x dano e toma 1/4 dano)
    if (beneficioSazonal) {
      multScoreXp *= 1.6;
    }

    // Penalidade se há monstros com imunidade a golpes do Pokémon (ex: Normal vs Ghost)
    if (maxPctGolpesImunes >= 0.5) {
      multScoreXp *= 0.1; // Se metade dos golpes falham, derruba para não recomendar
    } else if (maxPctGolpesImunes > 0) {
      multScoreXp *= (1 - maxPctGolpesImunes * 0.6);
    }

    if (bloqueadaPorNivelPk) {
      multScoreXp = 0;
    }

    // PENALIDADE SEVERA DE POÇÕES E DANO RECEBIDO:
    // Uma rota de farm que drena vida e queima poções não é sustentável.
    const danoRelativoHp = somaDanoPorAbate / hpCombate;
    const pctGastoPocao = custoPocoesH / Math.max(1, ouroBrutoH);
    if (somaDanoPorAbate > 0) {
      if (danoRelativoHp > 0.04 || pctGastoPocao > 0.05) {
        // Reduz drasticamente a pontuação de rotas onde você toma dano e queima poções
        const fatorDano = Math.max(0.05, 1 - (danoRelativoHp * 6));
        const fatorPocao = Math.max(0.05, 1 - (pctGastoPocao * 5));
        multScoreXp *= (fatorDano * fatorPocao);
      } else {
        multScoreXp *= Math.max(0.65, 1 - pctGastoPocao * 2);
      }
    }
    const scoreXp = Math.round(xpPokemonH * multScoreXp);

    // 9. Shiny/h (capturas por hora com a bola escolhida × chance 1/24.000) & Fragmento de Ovo Shiny/h
    const ballId = Number(ctx.ballId ?? opcoes.ballId) || 4;
    const captureBoostMult = Math.max(1, Number(ctx.captureBoostMult) || 1);
    const shinyBoostMult = Math.max(1, Number(ctx.shinyBoostMult) || 1);
    let chanceCapMedia = 0;
    let pesoComShiny = 0;
    if (especies.length > 0) {
      for (const esp of especies) {
        const peso = (Number(esp.pontos) || 1) / totalPontos;
        const cEsp = estimarChanceCapturaEspecie(esp, nivelHunt, ballId) * captureBoostMult;
        chanceCapMedia += Math.min(0.99, cEsp) * peso;
        if (esp.hasShiny !== false) pesoComShiny += peso;
      }
    } else {
      chanceCapMedia = estimarChanceCapturaEspecie(null, nivelHunt, ballId) * captureBoostMult;
      pesoComShiny = 1;
    }
    const capturasH = Math.round(kph * chanceCapMedia * 10) / 10;
    const shinyVistoH = kph > 0 && pesoComShiny > 0
      ? Math.round((kph * pesoComShiny * CHANCE_SHINY_BASE * shinyBoostMult) * 100000) / 100000
      : 0;
    const horasPorShinyVisto = shinyVistoH > 0 ? Math.round((1 / shinyVistoH) * 10) / 10 : null;
    const shinyH = shinyVistoH > 0
      ? Math.round((shinyVistoH * chanceCapMedia) * 1_000_000) / 1_000_000
      : 0;
    const horasPorShiny = shinyH > 0 ? Math.round((1 / shinyH) * 10) / 10 : null;

    const raroOvo = (hunt.raros || []).find((r) => {
      const nm = String(r.n || '').toLowerCase();
      return nm.includes('ovo shiny') || nm.includes('egg fragment');
    });
    let chanceOvo = raroOvo ? Number(raroOvo.chance) || 0 : 0;
    if (!chanceOvo && ['unova', 'kalos', 'alola', 'galar', 'paldea'].includes(String(hunt.regiao || '').toLowerCase()) && nivelHunt >= 5000) {
      // Chance base do jogo a partir de Unova (de 1/150.000 no Nv 5.000 até ~1/66.964 no topo)
      const prog = Math.min(1, Math.max(0, (nivelHunt - 5000) / 70000));
      const inv = 150000 - (150000 - 66964) * prog;
      chanceOvo = 1 / Math.max(60000, inv);
    }
    const fragOvoH = chanceOvo > 0 && kph > 0 ? Math.round((kph * chanceOvo) * 100000) / 100000 : 0;
    const horasPorFragOvo = fragOvoH > 0 ? Math.round((1 / fragOvoH) * 10) / 10 : null;

    return {
      slug: hunt.slug,
      nome: hunt.nome || hunt.slug,
      area: hunt.area || '',
      regiao: hunt.regiao || '',
      nivel: nivelHunt,
      alvoNome: alvoNome || hunt.nome || hunt.slug,
      alvoDex,
      alvoPrincipal,
      liberada,
      bloqueadaPorNivelPk,
      inviavel: !kph || temMonstroInviavel,
      temMonstroInviavel,
      maxPctGolpesImunes: Math.round(maxPctGolpesImunes * 100) / 100,
      kph,
      ttk,
      hitMax: Math.round(hitPctMax * 100),
      hitPctMax,
      umHit,
      danoPorAbate: Math.round(somaDanoPorAbate),
      xpPokemonH,
      xpPokemonBrutoH,
      bonusXpPkPct,
      multXpPk,
      xpTreinadorH,
      xpTreinadorBrutoH,
      bonusXpTrPct,
      ouroBrutoH,
      ouroLiquidoH,
      custoPocoesH,
      capturasH,
      shinyVistoH,
      horasPorShinyVisto,
      shinyH,
      horasPorShiny,
      fragOvoH,
      horasPorFragOvo,
      usouAoe: usarAoe,
      shieldNovato,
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
      usouStatsReais: Boolean(pkStats.usouStatsReais),
      statsUsados: pkStats,
      especies: hunt.especies,
      raros: hunt.raros || []
    };
  }

  // Simula todas as hunts para o Pokémon
  function simularTodasHunts(pk, hunts = [], ctx = {}, opcoes = {}) {
    if (!pk || !hunts.length) return [];
    return hunts
      .map((h) => simularHunt(pk, h, ctx, opcoes))
      .filter((h) => !h.inviavel);
  }

  // Filtra e ranqueia o Top 3 para XP e Top 3 para Ouro respeitando:
  // 1. Nível máximo compatível com o Pokémon avaliado (nivelHunt <= pk.nivel)
  // 2. Tipo do Dia (exclui perigo sazonal de mobs do Tipo do Dia)
  // 3. Tipo do Pokémon avaliado (fraquezas e vantagens reais)
  // 4. Fator de dano ideal SEMPRE 4x (prioridade Tier 1 absoluta)
  function obterRecomendacoesTop(huntsSimuladas = []) {
    const liberadas = huntsSimuladas.filter((h) => h.liberada && !h.inviavel && !h.bloqueadaPorNivelPk);
    const base = liberadas.length ? liberadas : huntsSimuladas.filter((h) => !h.inviavel && !h.bloqueadaPorNivelPk);

    // 1. Exclui estritamente perigo sazonal (monstro do Tipo do Dia) e 1-hit kill
    // Monstro do Tipo do Dia tem 2x dano e 1/4 dano sofrido - drena ouro com poções e atrasa farm.
    const semPerigo = base.filter((h) => !h.perigoSazonal && !h.umHit);
    const fonte = semPerigo.length ? semPerigo : base.filter((h) => !h.umHit);

    // Ordenadores
    const ordenarXp = (lista) => lista.slice().sort((a, b) =>
      (b.scoreXp ?? b.xpPokemonH) - (a.scoreXp ?? a.xpPokemonH) ||
      (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0) ||
      (b.ouroLiquidoH ?? 0) - (a.ouroLiquidoH ?? 0)
    );

    const ordenarOuro = (lista) => lista.slice().sort((a, b) => {
      const bonusA = a.tem4x ? 1.35 : (a.pctSuperEfetivo >= 0.5 ? 1.15 : 1.0);
      const bonusB = b.tem4x ? 1.35 : (b.pctSuperEfetivo >= 0.5 ? 1.15 : 1.0);
      return ((b.ouroLiquidoH || 0) * bonusB) - ((a.ouroLiquidoH || 0) * bonusA) ||
        (b.ouroLiquidoH || 0) - (a.ouroLiquidoH || 0) ||
        (b.scoreXp ?? b.xpPokemonH) - (a.scoreXp ?? a.xpPokemonH);
    });

    // 2. Classificação em Tiers por Fator de Dano (4× SEMPRE ideal):
    // Tier 1: Fraqueza Dupla 4× (fator de dano ideal, 5.5× amplificado)
    // Tier 2: Super Efetivo 2×
    // Tier 3: Neutro / Outras rotas
    const tier4x = fonte.filter((h) => h.tem4x && (h.pct4x >= 0.20 || h.efetividadeMax >= 4));
    const tier2x = fonte.filter((h) => !tier4x.includes(h) && (h.pctSuperEfetivo >= 0.35 || h.efetividadeMax >= 2));
    const tierOutros = fonte.filter((h) => !tier4x.includes(h) && !tier2x.includes(h));

    // Filtro de relevância para XP: não sugerir hunts com XP insignificante (< 5% do máximo) se houver opções no tier
    const maxXp = Math.max(...fonte.map((h) => h.xpPokemonH || 0), 1);
    const filtroRelevanteXp = (h) => (h.xpPokemonH || 0) >= Math.max(100, maxXp * 0.05);

    const rel4x = tier4x.filter(filtroRelevanteXp);
    const candidatas4x = rel4x.length ? rel4x : tier4x;

    const rel2x = tier2x.filter(filtroRelevanteXp);
    const candidatas2x = rel2x.length ? rel2x : tier2x;

    const ord4xXp = ordenarXp(candidatas4x);
    const ord2xXp = ordenarXp(candidatas2x);
    const ordOutrosXp = ordenarXp(tierOutros);

    // Top XP: Prioridade absoluta para Tier 1 (4x) > Tier 2 (2x) > Tier 3 (Neutro)
    const topXp = [...ord4xXp, ...ord2xXp, ...ordOutrosXp].slice(0, 3);
    const topXp4x = ord4xXp.slice(0, 3);
    const topXp2x = ord2xXp.slice(0, 3);
    const poolGeral = [...topXp4x, ...topXp2x];
    const unicasGeral = Array.from(new Map(poolGeral.map((h) => [h.slug || h.nome, h])).values());
    const topXpGeral = (unicasGeral.length ? unicasGeral : ordOutrosXp)
      .slice()
      .sort((a, b) =>
        (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0) ||
        (b.scoreXp ?? 0) - (a.scoreXp ?? 0) ||
        (b.ouroLiquidoH ?? 0) - (a.ouroLiquidoH ?? 0)
      )
      .slice(0, 3);

    // Para Ouro: Apenas rotas rentáveis (ouro líquido > 0), separando 4x, 2x e Top Geral ordenado pelo maior Lucro Líquido/h real
    const rentaveis = fonte.filter((h) => (h.ouroLiquidoH || 0) > 0);
    const rTier4x = rentaveis.filter((h) => h.tem4x && (h.pct4x >= 0.20 || h.efetividadeMax >= 4));
    const rTier2x = rentaveis.filter((h) => !rTier4x.includes(h) && (h.pctSuperEfetivo >= 0.35 || h.efetividadeMax >= 2));
    const rTierOutros = rentaveis.filter((h) => !rTier4x.includes(h) && !rTier2x.includes(h));

    const ord4xOuro = ordenarOuro(rTier4x);
    const ord2xOuro = ordenarOuro(rTier2x);
    const ordOutrosOuro = ordenarOuro(rTierOutros);

    const topOuro4x = ord4xOuro.slice(0, 3);
    const topOuro2x = ord2xOuro.slice(0, 3);
    const poolOuroGeral = [...topOuro4x, ...topOuro2x, ...ordOutrosOuro.slice(0, 3)];
    const unicasOuroGeral = Array.from(new Map(poolOuroGeral.map((h) => [h.slug || h.nome, h])).values());
    const topOuroGeral = unicasOuroGeral
      .slice()
      .sort((a, b) =>
        (b.ouroLiquidoH || 0) - (a.ouroLiquidoH || 0) ||
        (b.kph || 0) - (a.kph || 0) ||
        (b.xpPokemonH || 0) - (a.xpPokemonH || 0)
      )
      .slice(0, 3);

    const topOuro = topOuroGeral;

    return { topXp, topOuro, topXp4x, topXp2x, topXpGeral, topOuro4x, topOuro2x, topOuroGeral };
  }

  // Ranqueia as melhores hunts da Outland para farm de drops raros (Tokens, Fragmentos e Osso do Sacrifício)
  // Na Outland todas as hunts são Nv 150; o que maximiza os drops raros por hora é a taxa de abates/h (kph)
  // combinada com segurança (sem 1-hit / sem queimar poções) e lucro líquido.
  function obterRecomendacoesOutland(simuladas = [], opcoes = {}) {
    const outlandMult = Math.max(1, Number(opcoes.outlandMult) || 1);
    const farmEventoPct = Math.max(0, Number(opcoes.farmEventoPct) || 0);
    const multDrops = outlandMult * (1 + farmEventoPct / 100);

    const daOutland = simuladas.filter((h) => h && (h.area === 'outland' || h.regiao === 'outland') && h.liberada && !h.inviavel);
    if (!daOutland.length) {
      return { topOutlandGeral: [], topOutland4x: [], topOutland2x: [], totalOutland: 0 };
    }

    const seguras = daOutland.filter((h) => !h.perigoSazonal && !h.umHit);
    const semHit = daOutland.filter((h) => !h.umHit);
    const pool = seguras.length ? seguras : (semHit.length ? semHit : daOutland);

    const pontuarOutland = (h) => {
      let score = Number(h.kph) || 0;
      if ((h.pctGastoPocao || 0) > 0.15 || (h.danoRelativoHp || 0) > 0.1) score *= 0.4;
      if (h.beneficioSazonal) score *= 1.1;
      return score;
    };

    const ordenar = (arr) => arr.slice().sort((a, b) =>
      pontuarOutland(b) - pontuarOutland(a) ||
      (b.kph || 0) - (a.kph || 0) ||
      (b.ouroLiquidoH || 0) - (a.ouroLiquidoH || 0)
    );

    const enriquecer = (h) => {
      const kph = Number(h.kph) || 0;
      const multEvento = 1 + farmEventoPct / 100;
      const buscarChanceRaro = (padraoBase, ...termos) => {
        const item = (h.raros || []).find((r) => {
          const nome = String(r.n || '').toLowerCase();
          return termos.some((t) => nome.includes(t));
        });
        if (item && Number(item.chance) > 0) return Number(item.chance) * multEvento;
        return padraoBase * multDrops;
      };
      const resumoDrop = (chance) => {
        const c = Math.max(0, Number(chance) || 0);
        const porHora = kph * c;
        return {
          chance: c,
          pct: Math.round(c * 10000000) / 100000,
          umEm: c > 0 ? Math.round(1 / c) : null,
          porHora: Math.round(porHora * 10000) / 10000,
          horasPorDrop: porHora > 0 ? Math.round((1 / porHora) * 10) / 10 : null
        };
      };

      const token = resumoDrop(buscarChanceRaro(0.0001, 'token'));
      const bike = resumoDrop(buscarChanceRaro(0.000004, 'bicicleta', 'bike'));
      const chave = resumoDrop(buscarChanceRaro(0.000004, 'chave'));
      const shiny = resumoDrop(buscarChanceRaro(0.000004, 'shiny'));
      const osso = resumoDrop(buscarChanceRaro(0.000004, 'osso'));

      return {
        ...h,
        outlandMult,
        tokensPorHora: Math.round(token.porHora * 1000) / 1000,
        horasPorToken: token.horasPorDrop,
        horasPorFragmento: bike.horasPorDrop,
        dropsOutland: { token, bike, chave, shiny, osso }
      };
    };

    const topOutland4x = ordenar(pool.filter((h) => h.tem4x)).slice(0, 3).map(enriquecer);
    const topOutland2x = ordenar(pool.filter((h) => !h.tem4x && (h.pctSuperEfetivo || 0) > 0)).slice(0, 3).map(enriquecer);
    const topOutlandGeral = ordenar(pool).slice(0, 3).map(enriquecer);

    return {
      topOutlandGeral,
      topOutland4x,
      topOutland2x,
      totalOutland: daOutland.length
    };
  }

  function xpTotalAteNivel(n) {
    const nv = Math.max(1, Number(n) || 1);
    return Math.round(0.8 * (nv ** 3) + 20 * (nv ** 2));
  }

  function estimarXpEntreNiveis(nvInicio, nvFim) {
    return Math.max(1, xpTotalAteNivel(nvFim) - xpTotalAteNivel(nvInicio));
  }

  function formatarTempoEtapa(horas) {
    if (!horas || !Number.isFinite(horas) || horas <= 0) return '—';
    const minutosTotais = Math.round(horas * 60);
    if (minutosTotais < 60) return `~${minutosTotais} min`;
    const h = Math.floor(minutosTotais / 60);
    const m = minutosTotais % 60;
    return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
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

      // Simula o Pokémon no nível deste degrau, liberando apenas hunts com nivelHunt <= nvInicio
      // (para nunca sugerir caça em nível superior ao Pokémon, o que geraria penalidade no jogo).
      const ctxEtapa = {
        ...ctx,
        nivelTreinador: Number(ctx.nivelTreinador) || 0,
        simularTrilha: true
      };
      const simuladas = simularTodasHunts(pk, todasHunts, ctxEtapa, { nivelSimulado: nvInicio, nivelMaximoPermitido: nvInicio });
      const { topXp } = obterRecomendacoesTop(simuladas);

      if (topXp.length) {
        const melhor = topXp[0];
        const xpEtapa = estimarXpEntreNiveis(nvInicio, nvFim);
        const horasEtapa = (melhor.xpPokemonH > 0 && xpEtapa > 0) ? (xpEtapa / melhor.xpPokemonH) : 0;
        const tempoEstimado = formatarTempoEtapa(horasEtapa);

        if (melhor.slug === ultimaHuntSlug && etapas.length > 0) {
          etapas[etapas.length - 1].nivelFim = nvFim;
          etapas[etapas.length - 1].xpEtapa += xpEtapa;
          const hTotal = etapas[etapas.length - 1].xpPokemonH > 0 ? (etapas[etapas.length - 1].xpEtapa / etapas[etapas.length - 1].xpPokemonH) : 0;
          etapas[etapas.length - 1].tempoEstimado = formatarTempoEtapa(hTotal);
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
            alvoNome: melhor.alvoNome || melhor.nome,
            alvoDex: melhor.alvoDex,
            ttk: melhor.ttk,
            xpPokemonBrutoH: melhor.xpPokemonBrutoH,
            xpPokemonH: melhor.xpPokemonH,
            bonusXpPct: melhor.bonusXpPkPct,
            ouroLiquidoH: melhor.ouroLiquidoH,
            hitPctMax: melhor.hitPctMax,
            tem4x: melhor.tem4x,
            pct4x: melhor.pct4x,
            vantagemRotulo: melhor.vantagemRotulo,
            xpEtapa,
            tempoEstimado,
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
    extrairStatsReais,
    calcularStatsNivel,
    calcularDano,
    simularLutaMonstro,
    simularHunt,
    simularTodasHunts,
    obterRecomendacoesTop,
    obterRecomendacoesOutland,
    gerarTrilhaDeUp,
    multDanoSazonal,
    estimarChanceCapturaEspecie,
    amplificarHunt,
    efetividadeTipos,
    estimarXpEntreNiveis,
    formatarTempoEtapa
  };
});
