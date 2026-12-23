const test = require('node:test');
const assert = require('node:assert/strict');
const { LAYOUTS_JOGO, normalizarLayoutJogo, calcularZoomViewportSlot } = require('../src/renderer/viewport-jogo.js');

test('normalizarLayoutJogo aceita os 6 layouts e faz fallback para 2x2', () => {
  assert.equal(LAYOUTS_JOGO.length, 6);
  for (const l of LAYOUTS_JOGO) {
    assert.equal(normalizarLayoutJogo(l.id), l.id);
  }
  assert.equal(normalizarLayoutJogo('invalido'), '2x2');
  assert.equal(normalizarLayoutJogo(null), '2x2');
});

test('calcularZoomViewportSlot reduz proporcionalmente em slots estreitos e respeita limites', () => {
  // Slot de 4 Colunas em monitor 1920px (~460px por coluna x 850px altura) -> limitado pela largura (460/1101 ~= 0.42 -> min 0.45)
  assert.equal(calcularZoomViewportSlot(460, 850), 0.45);

  // Slot 2x2 (~780x440) -> 440/700 = 0.63 -> 0.65
  assert.equal(calcularZoomViewportSlot(780, 440), 0.65);

  // Slot Solo grande (1560x880) -> sobra espaço (1560/1101=1.41, 880/700=1.257) -> teto 1.25
  assert.equal(calcularZoomViewportSlot(1560, 880), 1.25);

  // Fallback seguro para medidas invalidas
  assert.equal(calcularZoomViewportSlot(0, 0), 1);
});
