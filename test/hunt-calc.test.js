const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const huntCalc = require('../src/pokemon-hunt-calc.js');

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
});
