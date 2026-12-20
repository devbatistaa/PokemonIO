const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizarConfig, montarPacoteDiagnostico } = require('../src/diagnostico.js');

test('sanitizarConfig mascara token e chatId do Telegram e remove credenciais', () => {
  const original = {
    contas: [{ nome: 'TauDo' }],
    credenciais: { user: 'secreto', pass: '123456' },
    telegram: {
      ativo: true,
      token: '9210888566:AAHYp8bLZRC2gPl_P-tcD1-QHUPc66bA2vA',
      chatId: '987654321'
    }
  };
  const limpo = sanitizarConfig(original);
  assert.equal(limpo.telegram.token, '***A2vA');
  assert.equal(limpo.telegram.chatId, '***4321');
  assert.equal('credenciais' in limpo, false);
  // Nao muta o objeto original
  assert.equal(original.telegram.chatId, '987654321');
});

test('montarPacoteDiagnostico inclui versao, logs truncados e telemetria segura', () => {
  const muitasLinhas = Array.from({ length: 85 }, (_, k) => ({ msg: `Log ${k}` }));
  const pacote = montarPacoteDiagnostico({
    versao: '1.1.0',
    config: { telegram: { token: 'secret-token-9999', chatId: '112233' } },
    logsContas: [muitasLinhas],
    resumoContas: [{ conta: 1, conectada: true }],
    telemetriaDebug: { huntsComErro: {} }
  });

  assert.equal(pacote.app.versao, '1.1.0');
  assert.equal(pacote.config.telegram.token, '***9999');
  assert.equal(pacote.logs[0].linhas.length, 60);
  assert.equal(pacote.logs[0].linhas[0].msg, 'Log 25');
  assert.deepEqual(pacote.contas, [{ conta: 1, conectada: true }]);
});
