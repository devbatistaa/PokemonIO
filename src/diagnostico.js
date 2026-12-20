function mascararTexto(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '****';
  return `***${s.slice(-4)}`;
}

function sanitizarConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return {};
  const clone = JSON.parse(JSON.stringify(cfg));
  if (clone.telegram && typeof clone.telegram === 'object') {
    if (clone.telegram.token) clone.telegram.token = mascararTexto(clone.telegram.token);
    if (clone.telegram.chatId) clone.telegram.chatId = mascararTexto(clone.telegram.chatId);
  }
  if ('credenciais' in clone) delete clone.credenciais;
  return clone;
}

function resumirLogs(logsContas, limitePorConta = 60) {
  if (!Array.isArray(logsContas)) return [];
  return logsContas.map((lista, idx) => ({
    conta: idx + 1,
    totalRecente: Array.isArray(lista) ? lista.length : 0,
    linhas: Array.isArray(lista) ? lista.slice(-limitePorConta) : []
  }));
}

function montarPacoteDiagnostico({
  versao = '',
  plataforma = process.platform,
  arch = process.arch,
  nodeVersao = process.version,
  config = {},
  telemetriaDebug = null,
  logsContas = [],
  resumoContas = [],
  geradoEm = new Date().toISOString()
} = {}) {
  return {
    geradoEm,
    app: {
      versao,
      plataforma,
      arch,
      nodeVersao
    },
    config: sanitizarConfig(config),
    contas: Array.isArray(resumoContas) ? resumoContas : [],
    logs: resumirLogs(logsContas, 60),
    telemetriaDebug: telemetriaDebug || null
  };
}

module.exports = {
  mascararTexto,
  sanitizarConfig,
  resumirLogs,
  montarPacoteDiagnostico
};
