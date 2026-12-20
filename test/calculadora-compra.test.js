const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../src/renderer/pokemon-calc');

describe('Calculadora: Avaliador de Compra (Colar Ficha e Preço)', () => {
  test('parsearFichaTexto deve extrair espécie, nível, potência, qualidade e IVs da ficha colada do jogo', () => {
    const texto = `
Meganium
Nv 116
GRASS
Potência P4
qualidade 1,485
HP 300 IV 31
ATK 286 IV 31
DEF 279 IV 20
SP.ATK 209 IV 11
SP.DEF 290 IV 23
SPD 258 IV 21
    `;
    const parsed = calc.parsearFichaTexto(texto);
    assert.equal(parsed.speciesId, 154);
    assert.equal(parsed.nivel, 116);
    assert.equal(parsed.potencia, 4);
    assert.equal(parsed.quality, 1.485);
    assert.equal(parsed.shiny, false);
    assert.deepEqual(parsed.ivs, { hp: 31, atk: 31, def: 20, spAtk: 11, spDef: 23, speed: 21 });
  });

  test('avaliarCompraOferta deve indicar que Meganium P4 não-shiny por 145 Gemas está caro e que por preço baixo compensa', () => {
    const caro = calc.avaliarCompraOferta({
      speciesId: 154,
      nivel: 116,
      quality: 1.485,
      potencia: 4,
      shiny: false,
      ivs: { hp: 31, atk: 31, def: 20, spAtk: 11, spDef: 23, speed: 21 },
      precoOferecido: 145,
      moeda: 'orb'
    });
    assert.ok(caro.veredito === 'NEGOCIAR' || caro.veredito === 'CARO');
    assert.ok(caro.pontosPositivos.some((p) => p.includes('P4')));
    assert.ok(caro.pontosAtencao.some((p) => p.includes('Shiny')));

    const muitoCaro = calc.avaliarCompraOferta({
      speciesId: 154,
      nivel: 116,
      quality: 1.485,
      potencia: 4,
      shiny: false,
      ivs: { hp: 31, atk: 31, def: 20, spAtk: 11, spDef: 23, speed: 21 },
      precoOferecido: 250,
      moeda: 'orb'
    });
    assert.equal(muitoCaro.veredito, 'CARO');

    const barato = calc.avaliarCompraOferta({
      speciesId: 154,
      nivel: 116,
      quality: 1.485,
      potencia: 4,
      shiny: true,
      ivs: { hp: 31, atk: 31, def: 20, spAtk: 25, spDef: 23, speed: 21 },
      precoOferecido: 120,
      moeda: 'orb'
    });
    assert.ok(barato.veredito === 'COMPENSA' || barato.veredito === 'JUSTO');
  });
});
