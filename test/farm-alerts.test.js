const test = require('node:test');
const assert = require('node:assert/strict');
const { criarMonitorSaudeFarm } = require('../src/renderer/farm-alerts.js');

test('criarMonitorSaudeFarm detecta queda de conexao apos 90s e reseta ao reconectar', () => {
  const monitor = criarMonitorSaudeFarm({ desconexaoMs: 90_000, cooldownMs: 600_000 });
  const t0 = 1_000_000;

  assert.deepEqual(monitor.avaliar(0, { conectado: true, tel: { inicio: t0, goldGanho: 0 } }, {}, t0), []);
  assert.deepEqual(monitor.avaliar(0, { conectado: false }, {}, t0 + 30_000), []);

  const queda = monitor.avaliar(0, { conectado: false }, {}, t0 + 125_000);
  assert.equal(queda.length, 1);
  assert.equal(queda[0].tipo, 'conexao');

  // Nao repete em seguida
  assert.deepEqual(monitor.avaliar(0, { conectado: false }, {}, t0 + 140_000), []);

  // Reconecta
  assert.deepEqual(monitor.avaliar(0, { conectado: true, tel: { inicio: t0, goldGanho: 100 } }, {}, t0 + 150_000), []);
});

test('criarMonitorSaudeFarm alerta estoque critico de bolas apenas quando captura esta ativa', () => {
  const monitor = criarMonitorSaudeFarm({ bolasCriticas: 15, cooldownMs: 600_000 });
  const t0 = 2_000_000;

  // FarmDrops sem lancarBolas nao deve alertar bola baixa
  assert.deepEqual(
    monitor.avaliar(1, { conectado: true, captura: { bolas: { 4: 3 } }, tel: { hunt: 'Outland 8' } }, { ativo: true, modo: 'farmDrops', lancarBolas: false, ballId: 4 }, t0),
    []
  );

  // Captura normal ativa com 10 bolas -> alerta
  const baixa = monitor.avaliar(1, { conectado: true, captura: { bolas: { 4: 10 } }, tel: { hunt: 'Scizor' } }, { ativo: true, modo: 'sempre', ballId: 4 }, t0 + 10_000);
  assert.equal(baixa.length, 1);
  assert.equal(baixa[0].tipo, 'bola_baixa');
});

test('criarMonitorSaudeFarm detecta prejuizo sostenido de gold/h sem disparar em gasto pontual', () => {
  const monitor = criarMonitorSaudeFarm({ janelaMin: 4, perdaMinHora: 5_000, cooldownMs: 600_000 });
  const t0 = 3_000_000;

  // Subindo gold primeiro -> gasto pontual -> nao dispara prejuizo sustentado
  monitor.avaliar(2, { conectado: true, tel: { inicio: t0, goldGanho: 50_000, hunt: 'Cerulean' } }, {}, t0);
  monitor.avaliar(2, { conectado: true, tel: { inicio: t0, goldGanho: 60_000, hunt: 'Cerulean' } }, {}, t0 + 130_000);
  const pontual = monitor.avaliar(2, { conectado: true, tel: { inicio: t0, goldGanho: 45_000, hunt: 'Cerulean' } }, {}, t0 + 250_000);
  assert.equal(pontual.some((a) => a.tipo === 'prejuizo'), false);

  // Novo monitor com queda continua nas duas metades (morrendo/queimando pocoes)
  const monQueda = criarMonitorSaudeFarm({ janelaMin: 4, perdaMinHora: 5_000, cooldownMs: 600_000 });
  monQueda.avaliar(0, { conectado: true, tel: { inicio: t0, goldGanho: 100_000, hunt: 'Dragon Den' } }, {}, t0);
  monQueda.avaliar(0, { conectado: true, tel: { inicio: t0, goldGanho: 95_000, hunt: 'Dragon Den' } }, {}, t0 + 125_000);
  const res = monQueda.avaliar(0, { conectado: true, tel: { inicio: t0, goldGanho: 90_000, hunt: 'Dragon Den' } }, {}, t0 + 250_000);
  assert.equal(res.length, 1);
  assert.equal(res[0].tipo, 'prejuizo');
  assert.ok(res[0].taxaHora < -50_000);
});
