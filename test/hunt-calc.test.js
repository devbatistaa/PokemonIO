const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const huntCalc = require('../src/renderer/pokemon-hunt-calc.js');

describe('Cálculo de Hunts e Fraqueza Dupla (4×)', () => {
  test('Deve calcular corretamente efetividade 4× para ataques de Fogo e Terra', () => {
    // Fogo contra Bug/Steel (Ex: Forretress, Scizor)
    const efFogoBugSteel = huntCalc.efetividadeTipos('FIRE', 'BUG', 'STEEL');
    assert.equal(efFogoBugSteel, 4);

    // Fogo contra Grass/Steel (Ex: Ferrothorn)
    const efFogoGrassSteel = huntCalc.efetividadeTipos('FIRE', 'GRASS', 'STEEL');
    assert.equal(efFogoGrassSteel, 4);

    // Terra contra Electric/Steel (Ex: Magneton, Magnezone)
    const efTerraElecSteel = huntCalc.efetividadeTipos('GROUND', 'ELECTRIC', 'STEEL');
    assert.equal(efTerraElecSteel, 4);

    // Terra contra Rock/Steel (Ex: Aggron, Bastiodon)
    const efTerraRockSteel = huntCalc.efetividadeTipos('GROUND', 'ROCK', 'STEEL');
    assert.equal(efTerraRockSteel, 4);

    // Terra contra Fire/Rock (Ex: Magcargo)
    const efTerraFireRock = huntCalc.efetividadeTipos('GROUND', 'FIRE', 'ROCK');
    assert.equal(efTerraFireRock, 4);

    // Fogo ou Terra contra Elétrico Puro
    const efFogoElec = huntCalc.efetividadeTipos('FIRE', 'ELECTRIC', null);
    const efTerraElec = huntCalc.efetividadeTipos('GROUND', 'ELECTRIC', null);
    assert.equal(efFogoElec, 1);
    assert.equal(efTerraElec, 2);
  });

  test('Multiplicador amplificado de 4× no PokeIdle deve ser 5.5× de dano', () => {
    assert.equal(huntCalc.amplificarHunt(4), 5.5);
    assert.equal(huntCalc.amplificarHunt(2), 2.5);
    assert.equal(huntCalc.amplificarHunt(1), 1);
  });

  test('Investida de Pokémon Fogo/Terra contra Elétrico deve escolher Terra (2×) e não Fogo (1×)', () => {
    const pkStats = { atk: 120, spAtk: 120, def: 80, spDef: 80, speed: 60, hpCombate: 1000, ivs: { speed: 16 } };
    const espSelvagem = {
      nome: 'Electabuzz',
      tipos: ['ELECTRIC'],
      baseHp: 65, baseAtk: 83, baseDef: 57, baseSpAtk: 95, baseSpDef: 85, baseSpeed: 105
    };

    const sim = huntCalc.simularLutaMonstro(pkStats, 100, ['FIRE', 'GROUND'], [], espSelvagem, 50, {}, {}, null);
    // Deve escolher GROUND para a investida
    assert.equal(sim.tipoInv, 'GROUND');
    assert.equal(sim.melhorEf, 2);
  });

  test('Investida de Pokémon Fogo/Terra contra Electric/Steel deve atingir 4× de efetividade', () => {
    const pkStats = { atk: 150, spAtk: 150, def: 100, spDef: 100, speed: 60, hpCombate: 1200, ivs: { speed: 16 } };
    const espMagneton = {
      nome: 'Magneton',
      tipos: ['ELECTRIC', 'STEEL'],
      baseHp: 50, baseAtk: 60, baseDef: 95, baseSpAtk: 120, baseSpDef: 70, baseSpeed: 70
    };

    const sim = huntCalc.simularLutaMonstro(pkStats, 100, ['FIRE', 'GROUND'], [], espMagneton, 50, {}, {}, null);
    assert.equal(sim.tipoInv, 'GROUND');
    assert.equal(sim.melhorEf, 4);
  });

  test('simularHunt deve identificar tem4x, pct4x e rotulo de fraqueza dupla', () => {
    const pk = {
      id: 1,
      nome: 'Camerupt',
      nivel: 100,
      tipos: ['FIRE', 'GROUND'],
      stats: { hp: 100, atk: 250, def: 90, spAtk: 250, spDef: 90, speed: 60, hpCombate: 1500 },
      attacks: [{ name: 'Earthquake', type: 'GROUND', power: 120, category: 'PHYSICAL', cooldownMs: 1500 }]
    };

    const huntCom4x = {
      slug: 'usina-magneton',
      nome: 'Usina Abandonada',
      regiao: 'kanto',
      nivel: 30,
      especies: [
        {
          pokeId: 82,
          nome: 'Magneton',
          tipos: ['ELECTRIC', 'STEEL'],
          pontos: 100,
          baseHp: 50, baseAtk: 60, baseDef: 70, baseSpAtk: 90, baseSpDef: 70, baseSpeed: 70
        }
      ]
    };

    const res = huntCalc.simularHunt(pk, huntCom4x, {}, {});
    assert.equal(res.tem4x, true);
    assert.equal(res.pct4x, 1);
    assert.equal(res.efetividadeMax, 4);
    assert.ok(res.vantagemRotulo.includes('4× Fraqueza Dupla'));
    assert.ok(res.ttk <= 1.0, `TTK esperado <= 1.0s para 1-hit kill, mas foi ${res.ttk}`);
    assert.ok(res.scoreXp > res.xpPokemonH, 'scoreXp deve receber multiplicador de prioridade por 4x');
  });

  test('obterRecomendacoesTop deve priorizar rota 4× de abate rápido sobre rota 2× de nível mais alto', () => {
    const pk = {
      id: 1,
      nome: 'Camerupt',
      nivel: 100,
      tipos: ['FIRE', 'GROUND'],
      stats: { hp: 100, atk: 150, def: 90, spAtk: 150, spDef: 90, speed: 60, hpCombate: 1500 },
      attacks: [{ name: 'Earthquake', type: 'GROUND', power: 100, category: 'PHYSICAL', cooldownMs: 1500 }]
    };

    // Hunt A: Elétrico Puro Nv 60 (2x de dano de Terra, leva 2 golpes)
    const huntEletrico = {
      slug: 'usina-eletrica',
      nome: 'Usina Elétrica',
      regiao: 'kanto',
      nivel: 60,
      liberada: true,
      especies: [
        {
          pokeId: 125,
          nome: 'Electabuzz',
          tipos: ['ELECTRIC'],
          pontos: 100,
          baseHp: 80, baseAtk: 100, baseDef: 90, baseSpAtk: 100, baseSpDef: 90, baseSpeed: 105
        }
      ]
    };

    // Hunt B: Electric/Steel Nv 55 (4x de dano de Terra, 1-hit kill instantâneo em 0.4s)
    const huntMagneton = {
      slug: 'mina-aco',
      nome: 'Mina de Ferro',
      regiao: 'kanto',
      nivel: 55,
      liberada: true,
      especies: [
        {
          pokeId: 82,
          nome: 'Magneton',
          tipos: ['ELECTRIC', 'STEEL'],
          pontos: 100,
          baseHp: 50, baseAtk: 60, baseDef: 70, baseSpAtk: 90, baseSpDef: 70, baseSpeed: 70
        }
      ]
    };

    const simEletrico = huntCalc.simularHunt(pk, huntEletrico, {}, {});
    const simMagneton = huntCalc.simularHunt(pk, huntMagneton, {}, {});

    assert.equal(simEletrico.tem4x, false);
    assert.equal(simMagneton.tem4x, true);

    const { topXp } = huntCalc.obterRecomendacoesTop([simEletrico, simMagneton]);
    assert.equal(topXp[0].slug, 'mina-aco', 'A rota com fraqueza 4× deve ser a #1 para XP e farm');
  });

  test('gerarTrilhaDeUp deve incluir atributos 4× nas etapas', () => {
    const pk = {
      id: 1,
      nome: 'Camerupt',
      nivel: 30,
      tipos: ['FIRE', 'GROUND'],
      stats: { hp: 100, atk: 120, def: 80, spAtk: 120, spDef: 80, speed: 60, hpCombate: 1000 },
      attacks: [{ name: 'Flame Wheel', type: 'FIRE', power: 60, category: 'PHYSICAL', cooldownMs: 1500 }]
    };

    const todasHunts = [
      {
        slug: 'floresta-paras',
        nome: 'Floresta dos Cogumelos',
        regiao: 'kanto',
        nivel: 35,
        liberada: true,
        especies: [
          {
            pokeId: 47,
            nome: 'Parasect',
            tipos: ['BUG', 'GRASS'], // Fraqueza 4× a Fogo!
            pontos: 100,
            baseHp: 60, baseAtk: 95, baseDef: 80, baseSpAtk: 60, baseSpDef: 80, baseSpeed: 30
          }
        ]
      }
    ];

    const trilha = huntCalc.gerarTrilhaDeUp(pk, todasHunts, 80, {});
    assert.ok(trilha.etapas.length > 0);
    assert.equal(trilha.etapas[0].tem4x, true);
    assert.ok(trilha.etapas[0].vantagemRotulo.includes('4×'));
  });

  test('Deve desqualificar rota que cause dano pesado e gasto de poções (ex: Snover com revide) em favor de rota limpa', () => {
    const pk = {
      id: 1,
      nome: 'Camerupt',
      nivel: 100,
      tipos: ['FIRE', 'GROUND'],
      stats: { hp: 100, atk: 150, def: 80, spAtk: 150, spDef: 80, speed: 40, hpCombate: 1000 },
      attacks: [{ name: 'Flame Burst', type: 'FIRE', power: 70, category: 'SPECIAL', cooldownMs: 2000 }]
    };

    // Hunt A: Snover Nv 55 (4x Fraqueza a Fogo, porém Snover sobrevive à 1ª investida e contra-ataca com dano pesado)
    const huntSnover = {
      slug: 'rota-neve-snover',
      nome: 'Rota Nevada',
      nivel: 55,
      liberada: true,
      especies: [
        {
          pokeId: 459,
          nome: 'Snover',
          tipos: ['GRASS', 'ICE'],
          pontos: 100,
          baseHp: 90, baseAtk: 92, baseDef: 85, baseSpAtk: 92, baseSpDef: 85, baseSpeed: 40,
          attacks: [{ name: 'Razor Leaf', type: 'GRASS', power: 55, category: 'PHYSICAL', learnLevel: 1 }]
        }
      ]
    };

    // Hunt B: Paras Nv 40 (4x Fraqueza a Fogo, 1-hit kill instantâneo em 0.4s com 0 dano recebido)
    const huntParas = {
      slug: 'caverna-paras',
      nome: 'Caverna dos Cogumelos',
      nivel: 40,
      liberada: true,
      especies: [
        {
          pokeId: 46,
          nome: 'Paras',
          tipos: ['BUG', 'GRASS'],
          pontos: 100,
          baseHp: 35, baseAtk: 70, baseDef: 55, baseSpAtk: 45, baseSpDef: 55, baseSpeed: 25
        }
      ]
    };

    const simSnover = huntCalc.simularHunt(pk, huntSnover, {}, {});
    const simParas = huntCalc.simularHunt(pk, huntParas, {}, {});

    assert.ok(simParas.danoPorAbate <= 5, 'Paras deve ser 1-hit kill com dano mínimo ou zero');
    assert.ok(simSnover.custoPocoesH > simParas.custoPocoesH, 'Snover deve ter custo de poções muito maior');

    const { topXp } = huntCalc.obterRecomendacoesTop([simSnover, simParas]);
    assert.equal(topXp[0].slug, 'caverna-paras', 'Top XP deve ser a rota limpa com zero poções, rejeitando a rota com prejuízo');
  });

  test('obterRecomendacoesTop deve excluir hunts com monstros do Tipo do Dia (perigo sazonal) mesmo com nível mais alto', () => {
    const pk = {
      id: 1,
      nome: 'Meganium',
      nivel: 100,
      tipos: ['GRASS'],
      stats: { hp: 100, atk: 120, def: 100, spAtk: 140, spDef: 100, speed: 80, hpCombate: 1200 },
      attacks: [{ name: 'Solar Beam', type: 'GRASS', power: 120, category: 'SPECIAL', cooldownMs: 1500 }]
    };

    // Hunt A: Nv 120, monstros do tipo FLYING (Hoje é o Tipo do Dia FLYING!)
    // Monstros ganham 2x de ataque e 1/4 dano sofrido (perigo sazonal crítico)
    const huntVoadorSazonal = {
      slug: 'ninho-pidgeot',
      nome: 'Ninho dos Pássaros',
      nivel: 120,
      liberada: true,
      especies: [
        {
          pokeId: 18,
          nome: 'Pidgeot',
          tipos: ['NORMAL', 'FLYING'],
          pontos: 100,
          baseHp: 83, baseAtk: 80, baseDef: 75, baseSpAtk: 70, baseSpDef: 70, baseSpeed: 101,
          attacks: [{ name: 'Wing Attack', type: 'FLYING', power: 60, category: 'PHYSICAL', learnLevel: 1 }]
        }
      ]
    };

    // Hunt B: Nv 90, monstros de Terra/Pedra (4x fraqueza a Grass, seguro e limpo)
    const huntGolem = {
      slug: 'caverna-golem',
      nome: 'Caverna Pedregosa',
      nivel: 90,
      liberada: true,
      especies: [
        {
          pokeId: 76,
          nome: 'Golem',
          tipos: ['ROCK', 'GROUND'],
          pontos: 100,
          baseHp: 80, baseAtk: 120, baseDef: 130, baseSpAtk: 55, baseSpDef: 65, baseSpeed: 45
        }
      ]
    };

    const ctx = { diaSazonal: { tipo: 'FLYING' } };
    const simVoador = huntCalc.simularHunt(pk, huntVoadorSazonal, ctx, {});
    const simGolem = huntCalc.simularHunt(pk, huntGolem, ctx, {});

    assert.equal(simVoador.perigoSazonal, true, 'Hunt de Pidgeot no dia FLYING deve ser marcada como perigo sazonal');
    assert.equal(simGolem.perigoSazonal, false);
    assert.equal(simGolem.tem4x, true, 'Golem tem fraqueza dupla 4x a Grass');

    const { topXp, topOuro } = huntCalc.obterRecomendacoesTop([simVoador, simGolem]);
    assert.equal(topXp[0].slug, 'caverna-golem', 'Top XP deve ser Caverna Pedregosa, excluindo a rota com perigo sazonal');
    assert.ok(!topXp.some((h) => h.slug === 'ninho-pidgeot'), 'Ninho dos Pássaros não deve aparecer nas recomendações de Top XP');
  });

  test('simularHunt com benefício sazonal (Pokémon do Tipo do Dia) deve dobrar dano e aumentar eficiência', () => {
    const pkGrama = {
      id: 1,
      nome: 'Meganium',
      nivel: 100,
      tipos: ['GRASS'],
      stats: { hp: 100, atk: 100, def: 100, spAtk: 150, spDef: 100, speed: 80, hpCombate: 1200 },
      attacks: [{ name: 'Energy Ball', type: 'GRASS', power: 90, category: 'SPECIAL', cooldownMs: 1500 }]
    };

    const huntAgua = {
      slug: 'lago-seaking',
      nome: 'Lago das Carpas',
      nivel: 80,
      liberada: true,
      especies: [
        {
          pokeId: 119,
          nome: 'Seaking',
          tipos: ['WATER'],
          pontos: 100,
          baseHp: 80, baseAtk: 92, baseDef: 65, baseSpAtk: 65, baseSpDef: 80, baseSpeed: 68
        }
      ]
    };

    // Dia neutro vs Dia de Grama (Tipo do Dia = GRASS)
    const simNormal = huntCalc.simularHunt(pkGrama, huntAgua, {}, {});
    const simSazonal = huntCalc.simularHunt(pkGrama, huntAgua, { diaSazonal: { tipo: 'GRASS' } }, {});

    assert.equal(simNormal.beneficioSazonal, false);
    assert.equal(simSazonal.beneficioSazonal, true);
    assert.ok(simSazonal.scoreXp > simNormal.scoreXp, 'Score de XP deve ser muito maior no dia do tipo do Pokémon');
  });

  test('simularHunt deve recalcular vantagem com base no Pokémon avaliado e ignorar cache legado', () => {
    const pkAgua = {
      id: 2,
      nome: 'Blastoise',
      nivel: 100,
      tipos: ['WATER'],
      stats: { hp: 100, atk: 100, def: 100, spAtk: 120, spDef: 100, speed: 80, hpCombate: 1200 },
      attacks: [{ name: 'Surf', type: 'WATER', power: 90, category: 'SPECIAL', cooldownMs: 1500 }]
    };

    // Hunt com vantagem legada/antiga de 3.0 gravada no objeto (de outro pokemon)
    const huntFogo = {
      slug: 'vulcao',
      nome: 'Vulcão Magmático',
      nivel: 50,
      vantagem: 0.5, // Cache antigo desatualizado
      especies: [
        {
          pokeId: 38,
          nome: 'Ninetales',
          tipos: ['FIRE'],
          pontos: 100,
          baseHp: 73, baseAtk: 76, baseDef: 75, baseSpAtk: 81, baseSpDef: 100, baseSpeed: 100
        }
      ]
    };

    const sim = huntCalc.simularHunt(pkAgua, huntFogo, {}, {});
    // Water contra Fire amplificado no PokeIdle é 2.5x
    assert.equal(sim.vantagem, 2.5, 'Vantagem calculada dinamicamente deve ser 2.5x para Water contra Fire');
    assert.equal(sim.pctSuperEfetivo, 1);
  });

  test('Fator de Dano ideal SEMPRE 4x: rotas 4x devem ser priorizadas como Tier 1 no Top XP', () => {
    const pk = {
      id: 1,
      nome: 'Meganium',
      nivel: 100,
      tipos: ['GRASS'],
      stats: { hp: 100, atk: 150, def: 100, spAtk: 250, spDef: 100, speed: 80, hpCombate: 1500 },
      attacks: [{ name: 'Giga Drain', type: 'GRASS', power: 90, category: 'SPECIAL', cooldownMs: 1500 }]
    };

    // Hunt Neutra de Nv 65 (1x dano)
    const huntNeutra = {
      slug: 'campo-normal',
      nome: 'Campo Aberto',
      nivel: 65,
      liberada: true,
      especies: [
        {
          pokeId: 20,
          nome: 'Raticate',
          tipos: ['NORMAL'],
          pontos: 100,
          baseHp: 45, baseAtk: 60, baseDef: 50, baseSpAtk: 40, baseSpDef: 50, baseSpeed: 70
        }
      ]
    };

    // Hunt 2x de Nv 60 (2x dano de Grass em Water)
    const huntSuper = {
      slug: 'rio-seaking',
      nome: 'Rio Cristalino',
      nivel: 60,
      liberada: true,
      especies: [
        {
          pokeId: 119,
          nome: 'Seaking',
          tipos: ['WATER'],
          pontos: 100,
          baseHp: 50, baseAtk: 60, baseDef: 50, baseSpAtk: 50, baseSpDef: 50, baseSpeed: 60
        }
      ]
    };

    // Hunt 4x de Nv 55 (4x dano de Grass em Water/Ground)
    const hunt4x = {
      slug: 'pantano-quagsire',
      nome: 'Pântano dos Quagsires',
      nivel: 55,
      liberada: true,
      especies: [
        {
          pokeId: 195,
          nome: 'Quagsire',
          tipos: ['WATER', 'GROUND'],
          pontos: 100,
          baseHp: 50, baseAtk: 60, baseDef: 50, baseSpAtk: 50, baseSpDef: 50, baseSpeed: 35
        }
      ]
    };

    const simN = huntCalc.simularHunt(pk, huntNeutra, {}, {});
    const sim2 = huntCalc.simularHunt(pk, huntSuper, {}, {});
    const sim4 = huntCalc.simularHunt(pk, hunt4x, {}, {});

    assert.equal(sim4.tem4x, true);
    assert.equal(sim2.tem4x, false);

    const { topXp } = huntCalc.obterRecomendacoesTop([simN, sim2, sim4]);
    assert.equal(topXp[0].slug, 'pantano-quagsire', 'A rota com fraqueza 4x deve ser a Top #1 absoluta');
    assert.equal(topXp[1].slug, 'rio-seaking', 'A rota 2x deve ser a Top #2');
    assert.equal(topXp[2].slug, 'campo-normal', 'A rota neutra 1x deve ficar em último');
  });

  test('calcularDano deve retornar 0 absoluto para ataques imunes (efetividade <= 0)', () => {
    // Normal contra Fantasma = 0
    const danoNormalFantasma = huntCalc.calcularDano(100, 100, 200, 100, true, 0, 1);
    assert.equal(danoNormalFantasma, 0, 'Golpe com efetividade 0 deve causar 0 de dano');

    // Elétrico contra Terra = 0
    const danoElecTerra = huntCalc.calcularDano(100, 100, 200, 100, true, 0, 1);
    assert.equal(danoElecTerra, 0);

    // Dano normal (> 0) continua funcionando
    const danoNeutro = huntCalc.calcularDano(100, 100, 200, 100, true, 1, 1);
    assert.ok(danoNeutro > 0);
  });

  test('Obstagoon (Dark/Normal) contra Shuppet (Ghost): golpes normais causam 0 dano e são ignorados', () => {
    const pkStats = { atk: 180, spAtk: 120, def: 150, spDef: 140, speed: 120, hpCombate: 2000, ivs: { speed: 16 } };
    const golpesPk = [
      { name: 'Tackle', type: 'NORMAL', power: 56, category: 'PHYSICAL', cooldownMs: 2000, learnLevel: 1 },
      { name: 'Hyper Voice', type: 'NORMAL', power: 120, category: 'SPECIAL', cooldownMs: 3000, learnLevel: 1 },
      { name: 'Crunch', type: 'DARK', power: 72, category: 'PHYSICAL', cooldownMs: 2500, learnLevel: 1 },
      { name: 'Foul Play', type: 'DARK', power: 120, category: 'PHYSICAL', cooldownMs: 3500, learnLevel: 1 }
    ];
    const espShuppet = {
      nome: 'Shuppet',
      tipos: ['GHOST'],
      baseHp: 44, baseAtk: 75, baseDef: 35, baseSpAtk: 63, baseSpDef: 33, baseSpeed: 45
    };

    const sim = huntCalc.simularLutaMonstro(pkStats, 345, ['DARK', 'NORMAL'], golpesPk, espShuppet, 500, {}, {}, null);

    // Investida deve escolher DARK (2x) e não NORMAL (0x)
    assert.equal(sim.tipoInv, 'DARK');
    assert.equal(sim.imuneAInvestida, false);
    // 2 de 4 golpes são NORMAL (50% de imunidade)
    assert.equal(sim.pctGolpesImunes, 0.5);
    assert.equal(sim.temGolpeImune, true);
  });

  test('obterRecomendacoesTop NÃO deve sugerir hunt com nível superior ao do Pokémon (ex: Shuppet Nv 500 para Obstagoon Nv 345)', () => {
    const pk = {
      id: 862,
      nome: 'Obstagoon',
      nivel: 345,
      tipos: ['DARK', 'NORMAL'],
      stats: { hp: 1500, atk: 2500, def: 1800, spAtk: 1200, spDef: 1600, speed: 1400, hpCombate: 18000 },
      attacks: [
        { name: 'Close Combat', type: 'FIGHTING', power: 120, category: 'PHYSICAL', cooldownMs: 1500, learnLevel: 1 },
        { name: 'Endless Hollow', type: 'DARK', power: 600, category: 'PHYSICAL', cooldownMs: 3000, learnLevel: 1 }
      ]
    };

    // Hunt A: Shuppet Nv 500 (Treinador Nv 550 tem acesso, mas Pokémon é Nv 345)
    const huntShuppet500 = {
      slug: 'torre-shuppet-500',
      nome: 'Torre Perdida',
      nivel: 500,
      liberada: true,
      especies: [
        {
          pokeId: 353,
          nome: 'Shuppet',
          tipos: ['GHOST'],
          pontos: 100,
          baseHp: 44, baseAtk: 75, baseDef: 35, baseSpAtk: 63, baseSpDef: 33, baseSpeed: 45
        }
      ]
    };

    // Hunt B: Houndoom Nv 320 (Pokémon Nv 345 tem nível para caçar perfeitamente)
    const huntAdequada = {
      slug: 'caverna-houndoom-320',
      nome: 'Caverna Ardente',
      nivel: 320,
      liberada: true,
      especies: [
        {
          pokeId: 229,
          nome: 'Houndoom',
          tipos: ['DARK', 'FIRE'],
          pontos: 100,
          baseHp: 75, baseAtk: 90, baseDef: 50, baseSpAtk: 110, baseSpDef: 80, baseSpeed: 95
        }
      ]
    };

    const ctx = { nivelTreinador: 550 };
    const simShuppet = huntCalc.simularHunt(pk, huntShuppet500, ctx, {});
    const simHoundoom = huntCalc.simularHunt(pk, huntAdequada, ctx, {});

    // Shuppet Nv 500 deve estar bloqueada por nível do Pokémon
    assert.equal(simShuppet.bloqueadaPorNivelPk, true, 'Hunt Nv 500 deve ser marcada como bloqueadaPorNivelPk');
    assert.equal(simShuppet.liberada, false, 'Hunt Nv 500 não deve ser liberada para um Pokémon Nv 345');

    // Houndoom Nv 320 está liberada
    assert.equal(simHoundoom.bloqueadaPorNivelPk, false);
    assert.equal(simHoundoom.liberada, true);

    const { topXp, topOuro } = huntCalc.obterRecomendacoesTop([simShuppet, simHoundoom]);

    // Top XP e Top Ouro NUNCA devem incluir a hunt Nv 500
    assert.equal(topXp.length, 1);
    assert.equal(topXp[0].slug, 'caverna-houndoom-320');
    assert.equal(topOuro[0].slug, 'caverna-houndoom-320');
  });

  test('Pokémon puramente Normal (ex: Snorlax) contra Fantasma tem dano 0 e rota se torna inviável', () => {
    const pkStats = { atk: 180, spAtk: 100, def: 120, spDef: 150, speed: 50, hpCombate: 3000, ivs: { speed: 16 } };
    const golpesPk = [
      { name: 'Body Slam', type: 'NORMAL', power: 85, category: 'PHYSICAL', cooldownMs: 2000, learnLevel: 1 },
      { name: 'Hyper Beam', type: 'NORMAL', power: 150, category: 'PHYSICAL', cooldownMs: 5000, learnLevel: 1 }
    ];
    const espGhost = {
      nome: 'Gastly',
      tipos: ['GHOST', 'POISON'],
      baseHp: 30, baseAtk: 35, baseDef: 30, baseSpAtk: 100, baseSpDef: 35, baseSpeed: 80
    };

    const sim = huntCalc.simularLutaMonstro(pkStats, 100, ['NORMAL'], golpesPk, espGhost, 50, {}, {}, null);

    // Investida é Normal e dá 0 de dano
    assert.equal(sim.imuneAInvestida, true);
    // Todos os golpes são Normal e dão 0 de dano
    assert.equal(sim.pctGolpesImunes, 1.0);
    // TTK deve ser infinito pois é impossível abater o fantasma
    assert.equal(Number.isFinite(sim.ttk), false);
  });

  test('simularHunt com telemetria (Pupitar 380 com 73M xpPkH e 1600 killsH) não deve duplicar multXpPk e deve estimar ~73M', () => {
    const pk = {
      id: 154,
      nome: 'Meganium',
      nivel: 748,
      tipos: ['GRASS'],
      stats: { hp: 2000, atk: 1800, def: 2000, spAtk: 2200, spDef: 2000, speed: 1800, hpCombate: 24000 },
      attacks: [
        { name: 'Solar Beam', type: 'GRASS', power: 120, category: 'SPECIAL', cooldownMs: 2000, learnLevel: 1 },
        { name: 'Giga Drain', type: 'GRASS', power: 75, category: 'SPECIAL', cooldownMs: 1500, learnLevel: 1 }
      ]
    };

    const huntPupitar = {
      slug: 'caverna-pupitar-380',
      nome: 'Caverna Pupitar',
      nivel: 380,
      liberada: true,
      xpPkH: 73000000,
      xpTrH: 14000000,
      killsH: 1600,
      especies: [
        {
          pokeId: 247,
          nome: 'Pupitar',
          tipos: ['ROCK', 'GROUND'],
          pontos: 100,
          baseHp: 70, baseAtk: 84, baseDef: 70, baseSpAtk: 65, baseSpDef: 70, baseSpeed: 51
        }
      ]
    };

    const ctx = { multXpPk: 2.5, multXpTr: 2.0 };
    const sim = huntCalc.simularHunt(pk, huntPupitar, ctx, {});

    // Não deve projetar 183M (duplicação de 2.5x)! Deve estar na faixa real próxima aos ~73M (60M a 80M dependendo do ritmo de abates)
    assert.ok(sim.xpPokemonH < 100000000, `xpPokemonH esperado ~73M, mas foi ${sim.xpPokemonH} (duplicou o multiplicador!)`);
    assert.ok(sim.xpPokemonH >= 60000000 && sim.xpPokemonH <= 85000000, `xpPokemonH esperado entre 60M e 85M, foi ${sim.xpPokemonH}`);
    // Deve conter a decomposição correta
    assert.ok(sim.xpPokemonBrutoH > 0);
    assert.equal(sim.bonusXpPkPct, 150); // multXpPk 2.5 = +150%
    assert.equal(sim.alvoNome, 'Pupitar');
  });

  test('simularHunt deve decompor XP em bruto, bônus ativo da conta e total líquido (ex: ~70M bruto + 50% = ~105M total)', () => {
    const pk = {
      id: 154,
      nome: 'Meganium',
      nivel: 500,
      tipos: ['GRASS'],
      stats: { hp: 1500, atk: 1200, def: 1400, spAtk: 1600, spDef: 1400, speed: 1200, hpCombate: 18000 },
      attacks: [
        { name: 'Solar Beam', type: 'GRASS', power: 120, category: 'SPECIAL', cooldownMs: 2000, learnLevel: 1 }
      ]
    };

    const huntPupitar = {
      slug: 'pupitar-farm',
      nome: 'Pupitar Farm',
      nivel: 380,
      liberada: true,
      xpPkH: 105000000, // No jogo com 50% de bônus dando 105M
      killsH: 822, // Ritmo real de 822 abates/h para esta Meganium
      especies: [
        { pokeId: 247, nome: 'Pupitar', tipos: ['ROCK', 'GROUND'], pontos: 100, baseHp: 70, baseAtk: 84, baseDef: 70, baseSpAtk: 65, baseSpDef: 70, baseSpeed: 51 }
      ]
    };

    // Bônus ativo na conta de 50% (multXpPk = 1.5)
    const ctx = { multXpPk: 1.5, multXpTr: 1.2 };
    const sim = huntCalc.simularHunt(pk, huntPupitar, ctx, {});

    // Total estimado ~105M
    assert.ok(sim.xpPokemonH >= 100000000 && sim.xpPokemonH <= 110000000, `Total deve ser ~105M, foi ${sim.xpPokemonH}`);
    // Bruto estimado ~70M (105M / 1.5 = 70M)
    assert.ok(sim.xpPokemonBrutoH >= 65000000 && sim.xpPokemonBrutoH <= 75000000, `Bruto deve ser ~70M, foi ${sim.xpPokemonBrutoH}`);
    // Bônus da conta deve ser 50%
    assert.equal(sim.bonusXpPkPct, 50);
    assert.equal(sim.alvoNome, 'Pupitar');
  });

  test('calcularStatsNivel deve priorizar e usar atributos reais do Pokémon do jogador, preservando-os escalados na trilha', () => {
    // Pokémon com atributos fortemente elevados pelo jogador (ex: treino, refino, IV 31, potência 5)
    const pkComAtributosElevados = {
      id: 149,
      nome: 'Dragonite',
      nivel: 158,
      stats: {
        hp: 465,
        atk: 490,
        def: 387,
        spAtk: 334,
        spDef: 362,
        speed: 371
      },
      hpCombate: 5580,
      ivs: { hp: 31, atk: 21, def: 22, spAtk: 10, spDef: 15, speed: 21 },
      bases: { hp: 91, atk: 134, def: 95, spAtk: 100, spDef: 100, speed: 80 }
    };

    // No nível atual (158), deve retornar os atributos reais exatos do Pokémon
    const statsAtuais = huntCalc.calcularStatsNivel(pkComAtributosElevados);
    assert.equal(statsAtuais.usouStatsReais, true);
    assert.equal(statsAtuais.atk, 490);
    assert.equal(statsAtuais.spAtk, 334);
    assert.equal(statsAtuais.hpCombate, 5580);
    assert.equal(statsAtuais.speed, 371);

    // Quando projetado para outro nível (ex: Nv 316 - o dobro), deve escalar a partir dos atributos reais do jogador
    const statsProjetados = huntCalc.calcularStatsNivel(pkComAtributosElevados, 316);
    assert.equal(statsProjetados.usouStatsReais, true);
    assert.equal(statsProjetados.atk, 980); // 490 * 2
    assert.equal(statsProjetados.spAtk, 668); // 334 * 2
  });

  test('gerarTrilhaDeUp deve respeitar a trava de nível em cada etapa (nunca sugerir monstro com nível > nível do pokémon no degrau) e estimar tempo', () => {
    const pk = {
      id: 862,
      nome: 'Obstagoon',
      nivel: 345,
      tipos: ['DARK', 'NORMAL'],
      stats: { hp: 1200, atk: 1400, def: 1200, spAtk: 800, spDef: 1100, speed: 1300, hpCombate: 14000 },
      attacks: [
        { name: 'Night Slash', type: 'DARK', power: 70, category: 'PHYSICAL', cooldownMs: 1500, learnLevel: 1 }
      ]
    };

    const todasHunts = [
      {
        slug: 'shuppet-500',
        nome: 'Torre Shuppet Nv 500',
        nivel: 500,
        liberada: true,
        especies: [{ pokeId: 353, nome: 'Shuppet', tipos: ['GHOST'], pontos: 100, baseHp: 44, baseAtk: 75, baseDef: 35, baseSpAtk: 63, baseSpDef: 33, baseSpeed: 45 }]
      },
      {
        slug: 'hunt-340',
        nome: 'Caverna Fantasma Nv 340',
        nivel: 340,
        liberada: true,
        especies: [{ pokeId: 92, nome: 'Gastly', tipos: ['GHOST', 'POISON'], pontos: 100, baseHp: 30, baseAtk: 35, baseDef: 30, baseSpAtk: 100, baseSpDef: 35, baseSpeed: 80 }]
      },
      {
        slug: 'hunt-450',
        nome: 'Ruínas Fantasma Nv 450',
        nivel: 450,
        liberada: true,
        especies: [{ pokeId: 93, nome: 'Haunter', tipos: ['GHOST', 'POISON'], pontos: 100, baseHp: 45, baseAtk: 50, baseDef: 45, baseSpAtk: 115, baseSpDef: 55, baseSpeed: 95 }]
      }
    ];

    const ctx = { nivelTreinador: 600, multXpPk: 1.5 };
    const trilha = huntCalc.gerarTrilhaDeUp(pk, todasHunts, 500, ctx);

    assert.equal(trilha.jaAlcancou, false);
    assert.ok(trilha.etapas.length > 0);

    // Na primeira etapa (onde Obstagoon começa no Nv 345), a hunt sugerida JAMAIS pode ser nível 500!
    const primeiraEtapa = trilha.etapas[0];
    assert.equal(primeiraEtapa.nivelInicio, 345);
    assert.ok(primeiraEtapa.huntNivel <= 345, `Hunt da primeira etapa deve ser <= 345, mas foi Nv ${primeiraEtapa.huntNivel}`);
    assert.equal(primeiraEtapa.huntSlug, 'hunt-340');
    // Deve conter tempo estimado e decomposição
    assert.ok(primeiraEtapa.tempoEstimado);
    assert.ok(primeiraEtapa.xpPokemonBrutoH > 0);
    assert.equal(primeiraEtapa.bonusXpPct, 50);
  });

  test('obterRecomendacoesTop deve retornar Top 3 de 4x, Top 3 de 2x e Top 3 Geral ordenado por maior XP/h', () => {
    const simuladas = [
      { slug: '4x-a', nome: 'Rota 4x A', liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, xpPokemonH: 80_000_000, scoreXp: 120_000_000, ouroLiquidoH: 500_000 },
      { slug: '4x-b', nome: 'Rota 4x B', liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, xpPokemonH: 60_000_000, scoreXp: 90_000_000, ouroLiquidoH: 400_000 },
      { slug: '4x-c', nome: 'Rota 4x C', liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, xpPokemonH: 40_000_000, scoreXp: 60_000_000, ouroLiquidoH: 300_000 },
      { slug: '2x-a', nome: 'Rota 2x A (Nv Alto)', liberada: true, tem4x: false, pctSuperEfetivo: 1, efetividadeMax: 2, xpPokemonH: 150_000_000, scoreXp: 150_000_000, ouroLiquidoH: 700_000 },
      { slug: '2x-b', nome: 'Rota 2x B', liberada: true, tem4x: false, pctSuperEfetivo: 1, efetividadeMax: 2, xpPokemonH: 110_000_000, scoreXp: 110_000_000, ouroLiquidoH: 600_000 },
      { slug: '2x-c', nome: 'Rota 2x C', liberada: true, tem4x: false, pctSuperEfetivo: 1, efetividadeMax: 2, xpPokemonH: 50_000_000, scoreXp: 50_000_000, ouroLiquidoH: 200_000 }
    ];
    const res = huntCalc.obterRecomendacoesTop(simuladas);
    assert.equal(res.topXp4x.length, 3);
    assert.equal(res.topXp2x.length, 3);
    assert.equal(res.topXpGeral.length, 3);
    assert.deepEqual(res.topXp4x.map((h) => h.slug), ['4x-a', '4x-b', '4x-c']);
    assert.deepEqual(res.topXp2x.map((h) => h.slug), ['2x-a', '2x-b', '2x-c']);
    // Top 3 Geral deve ordenar pelo maior XP/h real (150M, 110M, 80M)
    assert.deepEqual(res.topXpGeral.map((h) => h.slug), ['2x-a', '2x-b', '4x-a']);
  });

  test('simularHunt deve preservar bônus multiplicativo fracionado (ex: 3.0122 -> +201.2%) e atualizar quando cai para 1.72 (+72%)', () => {
    const pk = {
      id: 1,
      nome: 'Gardevoir',
      nivel: 1000,
      tipos: ['PSYCHIC', 'FAIRY'],
      stats: { hp: 200, atk: 120, def: 150, spAtk: 350, spDef: 200, speed: 180, hpCombate: 4000 },
      attacks: [{ name: 'Psychic', type: 'PSYCHIC', power: 90, category: 'SPECIAL', cooldownMs: 1200 }]
    };
    const hunt = {
      slug: 'rota-teste-xp',
      nome: 'Rota Teste XP',
      nivel: 500,
      liberada: true,
      especies: [
        { pokeId: 68, nome: 'Machamp', tipos: ['FIGHTING'], pontos: 100, baseHp: 90, baseAtk: 130, baseDef: 80, baseSpAtk: 65, baseSpDef: 85, baseSpeed: 55 }
      ]
    };

    const simAlto = huntCalc.simularHunt(pk, hunt, { multXpPk: 3.0122, multXpTr: 3.0122 });
    assert.equal(simAlto.bonusXpPkPct, 201.2);
    assert.equal(simAlto.bonusXpTrPct, 201.2);

    const simBaixo = huntCalc.simularHunt(pk, hunt, { multXpPk: 1.72, multXpTr: 1.72 });
    assert.equal(simBaixo.bonusXpPkPct, 72);
    assert.equal(simBaixo.bonusXpTrPct, 72);
    assert.ok(simAlto.xpPokemonH > simBaixo.xpPokemonH);
  });

  test('obterRecomendacoesOutland deve ranquear hunts da Outland por abates/h (kph) e calcular estimativa de Token/Fragmento', () => {
    const simuladas = [
      { slug: 'out-1', nome: 'Ancient Pupitar', area: 'outland', regiao: 'outland', nivel: 150, liberada: true, inviavel: false, umHit: false, perigoSazonal: false, tem4x: true, pctSuperEfetivo: 1, kph: 2000, ouroLiquidoH: 5_000_000, xpPokemonH: 1_000_000 },
      { slug: 'out-2', nome: 'Furious Scizor', area: 'outland', regiao: 'outland', nivel: 150, liberada: true, inviavel: false, umHit: false, perigoSazonal: false, tem4x: false, pctSuperEfetivo: 1, kph: 1500, ouroLiquidoH: 4_000_000, xpPokemonH: 900_000 },
      { slug: 'sinnoh-1', nome: 'Sinnoh Nv 1000', area: 'sinnoh', regiao: 'sinnoh', nivel: 1000, liberada: true, inviavel: false, umHit: false, perigoSazonal: false, tem4x: true, pctSuperEfetivo: 1, kph: 2500, ouroLiquidoH: 20_000_000, xpPokemonH: 50_000_000 }
    ];

    const recs = huntCalc.obterRecomendacoesOutland(simuladas, { outlandMult: 2 });
    assert.equal(recs.totalOutland, 2);
    assert.equal(recs.topOutlandGeral[0].slug, 'out-1');
    // 2000 * 0.0001 * 2 = 0.4 tokens/h -> 1 token a cada 2.5h
    assert.equal(recs.topOutlandGeral[0].tokensPorHora, 0.4);
    assert.equal(recs.topOutlandGeral[0].horasPorToken, 2.5);
  });

  test('obterRecomendacoesTop deve priorizar hunt Nv 500 (2x) que paga mais ouroLiquidoH que hunt Nv 100 (4x) no topOuroGeral', () => {
    const simuladas = [
      { slug: 'nv100-4x', nome: 'Hunt Nv 100 4x', nivel: 100, liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, ouroLiquidoH: 1_200_000, kph: 1800, xpPokemonH: 500_000 },
      { slug: 'nv500-2x', nome: 'Hunt Nv 500 2x', nivel: 500, liberada: true, tem4x: false, pctSuperEfetivo: 1, efetividadeMax: 2, ouroLiquidoH: 3_500_000, kph: 1600, xpPokemonH: 4_000_000 }
    ];
    const res = huntCalc.obterRecomendacoesTop(simuladas);
    assert.equal(res.topOuroGeral[0].slug, 'nv500-2x');
    assert.equal(res.topOuro[0].slug, 'nv500-2x');
    assert.equal(res.topOuro4x[0].slug, 'nv100-4x');
    assert.equal(res.topOuro2x[0].slug, 'nv500-2x');
  });

  test('simularHunt deve calcular shinyH, fragOvoH, respeitar Shield do Novato e aceleração com AoE', () => {
    const pk = {
      id: 1,
      nome: 'Charizard',
      nivel: 6000,
      tipos: ['FIRE', 'FLYING'],
      stats: { hp: 2200, atk: 2400, def: 1800, spAtk: 3000, spDef: 2000, speed: 2400, hpCombate: 26400 },
      attacks: [{ name: 'Flamethrower', type: 'FIRE', power: 90, category: 'SPECIAL', cooldownMs: 1400 }]
    };
    const huntUnova = {
      slug: 'unova-teste',
      nome: 'Caverna Unova',
      regiao: 'unova',
      nivel: 5000,
      liberada: true,
      raros: [{ n: 'Fragmento de Ovo Shiny', chance: 1 / 150000 }],
      especies: [
        { pokeId: 600, nome: 'Ferrothorn', tipos: ['GRASS', 'STEEL'], pontos: 100, baseHp: 74, baseAtk: 94, baseDef: 131, baseSpAtk: 54, baseSpDef: 116, baseSpeed: 20 }
      ]
    };

    const simUltra = huntCalc.simularHunt(pk, huntUnova, { nivelTreinador: 6000, ballId: 4 });
    const simBeast = huntCalc.simularHunt(pk, huntUnova, { nivelTreinador: 6000, ballId: 5 });
    assert.ok(simUltra.shinyH > 0, 'shinyH deve ser positivo');
    assert.ok(simBeast.shinyH > simUltra.shinyH, 'Beast Ball deve gerar mais Shiny/h que Ultra Ball');
    assert.ok(simUltra.fragOvoH > 0, 'fragOvoH deve ser positivo em Unova+');

    // Teste AoE em luta multi-hit (monstro resistente, viável ~3-5 golpes)
    const pkAoe = {
      ...pk,
      nivel: 1000,
      stats: { hp: 3000, atk: 5000, def: 3000, spAtk: 8000, spDef: 3000, speed: 3000, hpCombate: 40000 },
      attacks: [{ name: 'Flamethrower', type: 'FIRE', power: 95, category: 'SPECIAL', cooldownMs: 1200 }]
    };
    const huntDura = {
      slug: 'luta-longa',
      nome: 'Donphan Resistente',
      regiao: 'sinnoh',
      nivel: 500,
      liberada: true,
      especies: [
        { pokeId: 232, nome: 'Donphan', tipos: ['GROUND'], pontos: 100, baseHp: 90, baseAtk: 100, baseDef: 90, baseSpAtk: 60, baseSpDef: 80, baseSpeed: 50 }
      ]
    };
    const simSemAoe = huntCalc.simularHunt(pkAoe, huntDura, { usarAoe: false });
    const simComAoe = huntCalc.simularHunt(pkAoe, huntDura, { usarAoe: true });
    assert.equal(simComAoe.usouAoe, true);
    assert.ok(simComAoe.kph > simSemAoe.kph, `AoE deve aumentar abates/h (${simComAoe.kph} vs ${simSemAoe.kph})`);

    // Teste Shield do Novato no Tipo do Dia
    const huntSazonal = {
      slug: 'sazonal-agua',
      nome: 'Hunt Água',
      regiao: 'kanto',
      nivel: 100,
      liberada: true,
      especies: [
        { pokeId: 9, nome: 'Blastoise', tipos: ['WATER'], pontos: 100, baseHp: 80, baseAtk: 85, baseDef: 100, baseSpAtk: 85, baseSpDef: 105, baseSpeed: 78 }
      ]
    };
    const semShield = huntCalc.simularHunt(pk, huntSazonal, { diaSazonal: { tipo: 'WATER' }, shieldNovato: false });
    const comShield = huntCalc.simularHunt(pk, huntSazonal, { diaSazonal: { tipo: 'WATER' }, shieldNovato: true });
    assert.equal(semShield.perigoSazonal, true);
    assert.equal(comShield.perigoSazonal, false);
    assert.ok(comShield.kph >= semShield.kph);
  });

  test('simularHunt não deve inflar 4x por golpe secundário fraco e deve diferenciar raridade no Shiny/h', () => {
    const charizardEspecial = {
      id: 6,
      nome: 'Charizard',
      nivel: 2000,
      tipos: ['FIRE', 'FLYING'],
      ivs: { hp: 20, atk: 12, def: 18, spAtk: 30, spDef: 18, speed: 28 },
      qualidade: 1.5,
      potencia: 4,
      attacks: [
        { name: 'Ancient Fury', power: 56, type: 'ROCK', category: 'PHYSICAL', cooldownMs: 19600, learnLevel: 1 },
        { name: 'Fire Blast', power: 160, type: 'FIRE', category: 'SPECIAL', cooldownMs: 33600, learnLevel: 26 },
        { name: 'Magma Storm', power: 200, type: 'FIRE', category: 'SPECIAL', cooldownMs: 36000, learnLevel: 36 }
      ]
    };
    const huntShieldon = {
      slug: 'shieldon',
      nome: 'Shieldon',
      regiao: 'sinnoh',
      nivel: 1000,
      liberada: true,
      especies: [
        { pokeId: 410, nome: 'Shieldon', tipos: ['ROCK', 'STEEL'], pontos: 100, evolvesToId: 411, raridade: 'RARE' }
      ]
    };
    const huntTurtwig = {
      slug: 'turtwig',
      nome: 'Turtwig',
      regiao: 'sinnoh',
      nivel: 1000,
      liberada: true,
      especies: [
        { pokeId: 387, nome: 'Turtwig', tipos: ['GRASS'], pontos: 100, evolvesToId: 388, raridade: 'COMMON' }
      ]
    };
    const sSh = huntCalc.simularHunt(charizardEspecial, huntShieldon, { nivelTreinador: 2000, ballId: 4 });
    const sTw = huntCalc.simularHunt(charizardEspecial, huntTurtwig, { nivelTreinador: 2000, ballId: 4 });
    assert.equal(sSh.tem4x, false);
    assert.equal(sTw.pctSuperEfetivo, 1);
    assert.ok(sTw.shinyH > sSh.shinyH, 'COMMON (Turtwig) deve ter mais Shiny/h que RARE (Shieldon)');
    assert.ok(sTw.capturasH > 20 && sTw.capturasH < 120, `capturas/h no Nv 1.000 deve ser realista (~30-80 cap/h), veio ${sTw.capturasH}`);
    assert.ok(sTw.shinyVistoH > 0 && sTw.horasPorShinyVisto > 0, 'deve expor shinyVistoH e horasPorShinyVisto');
  });
});
