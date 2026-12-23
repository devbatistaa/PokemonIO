(function initFarmAlerts(globalScope) {
  const JANELA_MIN_PADRAO = 5;
  const COOLDOWN_MS_PADRAO = 15 * 60_000;
  const PREJUIZO_HORA_PADRAO = 5_000;
  const BOLAS_CRITICAS_PADRAO = 15;
  const DESCONEXAO_MS_PADRAO = 90_000;

  function criarMonitorSaudeFarm(opcoes = {}) {
    const cooldownMs = Math.max(10_000, Number(opcoes.cooldownMs) || COOLDOWN_MS_PADRAO);
    const perdaMinHora = Math.max(100, Number(opcoes.perdaMinHora) || PREJUIZO_HORA_PADRAO);
    const bolasCriticas = Math.max(1, Number(opcoes.bolasCriticas) || BOLAS_CRITICAS_PADRAO);
    const desconexaoMs = Math.max(10_000, Number(opcoes.desconexaoMs) || DESCONEXAO_MS_PADRAO);
    const janelaMs = Math.max(60_000, (Number(opcoes.janelaMin) || JANELA_MIN_PADRAO) * 60_000);

    const estados = [0, 1, 2, 3].map(() => ({
      estavaConectada: false,
      desconectadaDesde: 0,
      amostras: [],
      alertasEm: {},
      avisoBolaBaixa: false,
      avisoDesconexao: false
    }));

    function podeAlertar(st, chave, now) {
      const ult = st.alertasEm[chave];
      if (ult != null && now - ult < cooldownMs) return false;
      st.alertasEm[chave] = now;
      return true;
    }

    function avaliar(i, status, capturaCfg = {}, now = Date.now()) {
      const st = estados[i];
      if (!st || !status) return [];
      const alertas = [];
      const conectado = Boolean(status.conectado);

      if (!conectado) {
        if (st.estavaConectada) {
          if (!st.desconectadaDesde) st.desconectadaDesde = now;
          if (!st.avisoDesconexao && now - st.desconectadaDesde >= desconexaoMs && podeAlertar(st, 'conexao', now)) {
            st.avisoDesconexao = true;
            alertas.push({
              tipo: 'conexao',
              titulo: 'Queda de conexão',
              msg: `Sem conexão com o PokéIdle há mais de ${Math.round(desconexaoMs / 60_000) >= 1 ? `${Math.round((now - st.desconectadaDesde) / 60_000)} min` : `${Math.round((now - st.desconectadaDesde) / 1000)}s`}.`
            });
          }
        }
        return alertas;
      }

      st.estavaConectada = true;
      st.desconectadaDesde = 0;
      st.avisoDesconexao = false;

      const tel = status.tel || {};
      const cap = status.captura || {};
      const huntNome = tel.hunt || status.huntSlug || 'hunt atual';

      // 1) Alerta de Pokébola zerada ou crítica quando lançamento está ativo
      const lancamentoAtivo = Boolean(
        capturaCfg.ativo && (capturaCfg.modo !== 'farmDrops' || capturaCfg.lancarBolas)
      );
      if (lancamentoAtivo) {
        const ballId = Number(capturaCfg.ballId || cap.ballId) || 1;
        const qtdBola = cap.bolas && ballId in cap.bolas ? Number(cap.bolas[ballId]) : null;
        if (cap.pausa === 'sem_bola') {
          if (!st.avisoBolaBaixa && podeAlertar(st, 'sem_bola', now)) {
            st.avisoBolaBaixa = true;
            alertas.push({
              tipo: 'sem_bola',
              titulo: 'Captura pausada (sem Pokébola)',
              msg: `Acabou a Pokébola selecionada (#${ballId}) em ${huntNome}.`
            });
          }
        } else if (qtdBola != null && qtdBola > 0 && qtdBola <= bolasCriticas) {
          if (!st.avisoBolaBaixa && podeAlertar(st, 'bola_baixa', now)) {
            st.avisoBolaBaixa = true;
            alertas.push({
              tipo: 'bola_baixa',
              titulo: 'Estoque crítico de Pokébolas',
              msg: `Restam apenas ${qtdBola} unidades da Pokébola #${ballId} em ${huntNome}.`
            });
          }
        } else if (qtdBola != null && qtdBola > bolasCriticas * 2) {
          st.avisoBolaBaixa = false;
        }
      }

      // 2) Alerta de prejuízo contínuo de Gold líquido (ex.: morrendo e queimando poções)
      const inicioTel = Number(tel.inicio) || 0;
      const goldGanho = Number(tel.goldLiquido ?? tel.goldGanho);
      if (Number.isFinite(goldGanho)) {
        const ultimo = st.amostras[st.amostras.length - 1];
        if (ultimo && (inicioTel !== ultimo.inicioTel || now < ultimo.em || now - ultimo.em > Math.max(janelaMs, 10 * 60_000))) {
          st.amostras = [];
        }
        if (!ultimo || now - ultimo.em >= 15_000) {
          st.amostras.push({ em: now, goldGanho, inicioTel });
        }
        while (st.amostras.length > 2 && st.amostras[1].em <= now - janelaMs) {
          st.amostras.shift();
        }
        const primeira = st.amostras[0];
        const ultima = st.amostras[st.amostras.length - 1];
        const meio = st.amostras.find((a) => a.em - primeira.em >= janelaMs / 2);
        if (primeira && meio && ultima && ultima.em - primeira.em >= janelaMs * 0.8) {
          const taxa = (a, b) => (b.em > a.em ? ((b.goldGanho - a.goldGanho) * 3_600_000) / (b.em - a.em) : 0);
          const taxa1 = taxa(primeira, meio);
          const taxa2 = taxa(meio, ultima);
          const taxaTotal = taxa(primeira, ultima);
          if (taxa1 <= -perdaMinHora && taxa2 <= -perdaMinHora && taxaTotal <= -perdaMinHora) {
            if (podeAlertar(st, 'prejuizo', now)) {
              alertas.push({
                tipo: 'prejuizo',
                titulo: 'Prejuízo de Gold na hunt',
                taxaHora: Math.round(taxaTotal),
                msg: `Perdendo ${Math.abs(Math.round(taxaTotal)).toLocaleString('pt-BR')} Coins/h em ${huntNome}. Verifique poções ou troque de mapa.`
              });
            }
          }
        }
      }

      return alertas;
    }

    function resetar(i) {
      if (!estados[i]) return;
      estados[i].amostras = [];
      estados[i].avisoBolaBaixa = false;
      estados[i].avisoDesconexao = false;
      estados[i].desconectadaDesde = 0;
    }

    return { avaliar, resetar };
  }

  const api = {
    criarMonitorSaudeFarm
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.FarmAlerts = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
