const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../src/pokemon-calc.js');

describe('Calculadora Pokémon e Projeção de Evoluções', () => {
  test('Deve calcular com precisão a nota de Charizard da telemetria real (3.138)', () => {
    const res = calc.avaliarPokemon({
      id: 41422252,
      speciesId: 6, // Charizard
      nome: 'Charizard',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.notaAtual, 3.138);
    assert.equal(res.melhorFormaFinal.nome, 'Charizard');
    assert.equal(res.melhorFormaFinal.notaFinal, 3.138);
    assert.equal(res.ehFormaFinal, true);
    assert.equal(res.valeAPena, false); // 3.138 < 3.5
  });

  test('Deve projetar evolução de Charmander até Charizard e manter os ancestrais', () => {
    const res = calc.avaliarPokemon({
      id: 100,
      speciesId: 4, // Charmander
      nome: 'Charmander',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.notaAtual, 2.495);
    assert.equal(res.melhorFormaFinal.nome, 'Charizard');
    assert.equal(res.melhorFormaFinal.notaFinal, 3.138);
    assert.equal(res.ehFormaFinal, false);
    assert.equal(res.valeAPena, false);
  });

  test('Deve calcular Blastoise da Conta 2 com Nota >= 3.5 e classificar como "Vale a Pena"', () => {
    const res = calc.avaliarPokemon({
      id: 65712778,
      speciesId: 9, // Blastoise
      nome: 'Blastoise',
      quality: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 }
    });

    assert.equal(res.notaAtual, 3.698);
    assert.equal(res.melhorFormaFinal.notaFinal, 3.698);
    assert.equal(res.valeAPena, true); // 3.698 >= 3.5 -> VALE A PENA!
  });

  test('Deve calcular projeção para todas as 8 evoluções de Eevee', () => {
    const res = calc.avaliarPokemon({
      speciesId: 133, // Eevee
      nome: 'Eevee',
      quality: 1.6,
      potencia: 3,
      shiny: false,
      ivs: { hp: 30, atk: 30, def: 30, spAtk: 30, spDef: 30, speed: 30 }
    });

    assert.equal(res.formasFinais.length, 8);
    const nomesFinais = res.formasFinais.map((f) => f.nome);
    assert.ok(nomesFinais.includes('Vaporeon'));
    assert.ok(nomesFinais.includes('Jolteon'));
    assert.ok(nomesFinais.includes('Flareon'));
    assert.ok(nomesFinais.includes('Espeon'));
    assert.ok(nomesFinais.includes('Umbreon'));
    assert.ok(nomesFinais.includes('Leafeon'));
    assert.ok(nomesFinais.includes('Glaceon'));
    assert.ok(nomesFinais.includes('Sylveon'));

    assert.ok(res.melhorFormaFinal.notaFinal >= 3.5);
    assert.equal(res.valeAPena, true);
  });

  test('Não deve considerar Mega Evoluções como formas finais', () => {
    // Lucario (448) não deve tentar evoluir para Mega Lucario (3448)
    const formas = calc.obterFormasFinais(448);
    assert.equal(formas.length, 1);
    assert.equal(formas[0].nome, 'Lucario');

    // Gengar (94) não deve tentar evoluir para Mega Gengar (3094)
    const formasGengar = calc.obterFormasFinais(94);
    assert.equal(formasGengar.length, 1);
    assert.equal(formasGengar[0].nome, 'Gengar');
  });

  test('Deve calcular stats de nível 100 com precisão', () => {
    const stats = calc.calcularStatsNivel({
      bases: { hp: 100, atk: 100, def: 100, spAtk: 100, spDef: 100, speed: 100 },
      ivs: { hp: 32, atk: 32, def: 32, spAtk: 32, spDef: 32, speed: 32 },
      qualidade: 1.0,
      potencia: 1,
      shiny: false,
      nivel: 100
    });
    // (100 + 64) * 1 * 1 = 164
    assert.equal(stats.hp, 164);
    assert.equal(stats.atk, 164);
  });

  test('Deve projetar notas de Mega Evolução corretamente', () => {
    const res = calc.avaliarPokemon({
      speciesId: 6, // Charizard
      nome: 'Charizard',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.temMega, true);
    assert.equal(res.megas.length, 2); // Mega Charizard Y e Mega Charizard X
    assert.ok(res.megas[0].notaMega > 0);
    assert.ok(res.megas[0].pedra.includes('Charizardite'));

    // Blastoise tem Mega Blastoise
    const resBlast = calc.avaliarPokemon({
      speciesId: 9, // Blastoise
      nome: 'Blastoise',
      quality: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 }
    });
    assert.equal(resBlast.temMega, true);
    assert.equal(resBlast.megas[0].nome, 'Mega Blastoise');
    assert.ok(resBlast.megas[0].notaMega >= 3.7);
  });

  test('Deve classificar a vocação correta (Farm vs PvP vs Versátil)', () => {
    const gengar = calc.avaliarPokemon({ speciesId: 94, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(gengar.vocacao.tag, 'farm');

    const blissey = calc.avaliarPokemon({ speciesId: 242, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(blissey.vocacao.tag, 'pvp');

    const garchomp = calc.avaliarPokemon({ speciesId: 445, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(garchomp.vocacao.tag, 'versatil');
  });
});

