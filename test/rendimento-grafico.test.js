const test = require('node:test');
const assert = require('node:assert/strict');
const {
  criarHistoricoRendimento,
  calcularTendencia,
  compactarPontos,
  gerarDadosCurva,
  criarSvgMultiContas
} = require('../src/renderer/rendimento-grafico');

test('criarHistoricoRendimento registra amostras por janela e reinicia quando contadores zeram', () => {
  const hist = criarHistoricoRendimento({ intervaloMs: 5000, janelaMs: 20_000 });
  const t0 = 1_700_000_000_000;

  assert.equal(hist.registrar(0, { inicio: t0 - 60_000, xpPokemon: 100_000, goldLiquido: 50_000, abates: 10, capturas: 2, xpH: 600_000 }, t0), true);
  // Throttled antes de 5s
  assert.equal(hist.registrar(0, { inicio: t0 - 60_000, xpPokemon: 110_000, goldLiquido: 52_000, abates: 11, capturas: 2 }, t0 + 2000), false);
  // Após 30s (janela >= 20s): calcula delta real por hora
  assert.equal(hist.registrar(0, { inicio: t0 - 60_000, xpPokemon: 400_000, goldLiquido: 150_000, abates: 40, capturas: 10 }, t0 + 30_000), true);

  const arr = hist.obter(0);
  assert.equal(arr.length, 2);
  // (400k - 100k) em 30s -> 36M XP/h
  assert.equal(Math.round(arr[1].xpRate), 36_000_000);
  // (150k - 50k) em 30s -> 12M Gold/h
  assert.equal(Math.round(arr[1].goldRate), 12_000_000);
  // (40 - 10) abates em 30s -> 3600 abates/h
  assert.equal(Math.round(arr[1].abatesRate), 3600);
  // (10 - 2) / 30 * 100 -> 26.67%
  assert.ok(Math.abs(arr[1].capPct - 26.666) < 0.1);

  // Reset de sessão limpa amostras anteriores
  assert.equal(hist.registrar(0, { inicio: t0 + 40_000, xpPokemon: 1000, goldLiquido: 500, abates: 1, capturas: 0 }, t0 + 40_000), true);
  assert.equal(hist.obter(0).length, 1);
});

test('calcularTendencia detecta subida, queda e estabilidade', () => {
  const base = 1_700_000_000_000;
  const subindo = [
    { t: base - 300_000, xpRate: 100 },
    { t: base - 240_000, xpRate: 100 },
    { t: base - 180_000, xpRate: 100 },
    { t: base - 60_000, xpRate: 150 },
    { t: base - 30_000, xpRate: 160 },
    { t: base, xpRate: 170 }
  ];
  const rUp = calcularTendencia(subindo, 'xpRate');
  assert.equal(rUp.direcao, 'up');
  assert.ok(rUp.variacaoPct >= 50);

  const caindo = subindo.map((p, i) => ({ t: p.t, xpRate: i < 3 ? 200 : 120 }));
  const rDown = calcularTendencia(caindo, 'xpRate');
  assert.equal(rDown.direcao, 'down');
  assert.equal(rDown.variacaoPct, -40);

  const estavel = subindo.map((p) => ({ t: p.t, xpRate: 150 }));
  assert.equal(calcularTendencia(estavel, 'xpRate').direcao, 'flat');
});

test('gerarDadosCurva gera caminho SVG valido mesmo com valores constantes e compacta listas grandes', () => {
  const geoVazio = gerarDadosCurva([{ t: 1, xpRate: 10 }], 'xpRate');
  assert.equal(geoVazio.vazio, true);

  const constantes = Array.from({ length: 5 }, (_, i) => ({ t: i * 10_000, goldRate: 5000 }));
  const geoConst = gerarDadosCurva(constantes, 'goldRate', 100, 30);
  assert.equal(geoConst.vazio, false);
  assert.ok(geoConst.dLinha.startsWith('M0.0,'));
  assert.ok(!geoConst.dLinha.includes('NaN'));
  assert.equal(geoConst.delta, 0);

  const grandes = Array.from({ length: 150 }, (_, i) => ({ t: i * 10_000, xpRate: i * 1000 }));
  const comp = compactarPontos(grandes, 'xpRate', 48);
  assert.equal(comp.length, 48);
  const geo = gerarDadosCurva(grandes, 'xpRate', 120, 32);
  assert.equal(geo.faixas.length, 48);
  assert.ok(geo.delta > 100_000);
});

test('criarSvgMultiContas gera grafico temporal comparativo com SVG valido', () => {
  const filhos = [];
  const origDoc = global.document;
  global.document = {
    createElementNS: (_ns, tag) => {
      const el = {
        tagName: tag,
        attrs: {},
        children: [],
        classList: { add: () => {} },
        setAttribute: (k, v) => { el.attrs[k] = v; },
        appendChild: (c) => { el.children.push(c); return c; }
      };
      if (tag === 'svg') filhos.push(el);
      return el;
    }
  };
  try {
    const res = criarSvgMultiContas([
      { nome: 'Conta 1', cor: '#3b82f6', on: true, amostras: [{ t: 1000, xpRate: 100_000 }, { t: 6000, xpRate: 250_000 }] },
      { nome: 'Conta 2', cor: '#10b981', on: true, amostras: [], valorAtual: 180_000 }
    ], { chave: 'xpRate' });
    assert.ok(res.svg);
    assert.ok(res.maxVal >= 250_000);
    const paths = res.svg.children.filter((c) => c.tagName === 'path');
    assert.equal(paths.length, 4); // 2 series * (area + linha)
  } finally {
    global.document = origDoc;
  }
});
