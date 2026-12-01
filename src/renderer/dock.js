// ------------------------------------------------------------------ ⚓ NEXO Dock: Barra de Contas e Telemetria em Tempo Real
// Padronizado para a base visual do Sniper e compartilhado com as demais telas.

function desenharDockContas(containerId = null) {
  const alvos = containerId ? [containerId] : ['sniper-dock-contas', 'mercado-dock-contas'];

  for (const id of alvos) {
    const dock = document.getElementById(id);
    if (!dock) continue;

    dock.replaceChildren(...[0, 1, 2, 3].map((j) => {
      const c = (window.contas || contas)?.[j];
      const cfg = window.config || config || {};
      const cfgConta = cfg?.contas?.[j] || { nome: `Conta ${j + 1}` };
      const snConta = cfg?.sniper?.contas?.[j] || { ativo: false, regras: [] };
      const online = Boolean(c?.estado?.conectado);
      const nick = c?.perfil?.nick || cfgConta.nome;
      const gold = typeof c?.estado?.gold === 'number' ? `${numBR(c.estado.gold)} C` : '0 C';
      const gemas = typeof c?.estado?.orbs === 'number' ? `${numBR(c.estado.orbs)} G` : '0 G';
      const qtdRegras = snConta.regras?.length || 0;
      const ehSelecionada = editando === j;
      const ehDockSniper = id === 'sniper-dock-contas';
      const logs = (window.historicoContas || historicoContas)?.[j] || [];
      const fnEhCompra = window.ehLogDeCompra || (typeof ehLogDeCompra === 'function' ? ehLogDeCompra : () => true);
      const logsExibir = ehDockSniper ? logs.filter(fnEhCompra) : logs;

      const streamEl = el('div', { class: 'dock-conta-stream', id: `${id}-log-${j}` });
      if (!logsExibir.length) {
        streamEl.append(el('div', { class: 'dock-log-vazio' }, ehDockSniper ? 'Aguardando compras ou sorteios...' : 'Aguardando telemetria em tempo real...'));
      } else {
        for (const item of logsExibir.slice(0, 50)) {
          const hora = horaMinSec(item.em);
          streamEl.append(el('div', { class: `dock-log-item nivel-${item.nivel || 'info'}` },
            el('span', { class: 'dock-log-hora' }, hora),
            el('span', { class: 'dock-log-msg' }, item.msg)
          ));
        }
      }

      const card = el('div', {
        class: `card-dock-conta card-dock-c${j}${ehSelecionada ? ' selecionada' : ''}`,
        onclick: () => {
          if (typeof window.selecionarContaSniper === 'function') window.selecionarContaSniper(j);
        }
      },
        el('div', { class: 'dock-conta-topo' },
          el('div', { class: 'dock-conta-ident' },
            el('span', { class: 'badge-num-conta', style: `background: ${CORES_CONTAS[j] || '#8B3DFF'}` }, `P${j + 1}`),
            el('strong', { class: 'dock-conta-nome' }, cfgConta.nome)
          ),
          el('div', { class: 'dock-conta-topo-status' },
            el('span', { class: `dock-status-dot ${online ? 'online' : 'offline'}` }, online ? '🟢 Online' : '⚪ Offline'),
            el('span', { class: 'dock-badge-regras' }, `${qtdRegras} ${qtdRegras === 1 ? 'regra' : 'regras'}`)
          )
        ),
        el('div', { class: 'dock-conta-info' },
          el('span', { class: 'dock-nick' }, nick !== cfgConta.nome ? nick : '—'),
          el('span', { class: 'dock-saldo' }, `${gold} · ${gemas}`)
        ),
        el('div', { class: 'dock-conta-log-wrap' },
          el('div', { class: 'dock-conta-log-header' },
            el('span', {}, ehDockSniper ? '🛒 Compras & Sorteios' : '📋 Registro da Conta'),
            el('button', {
              type: 'button',
              class: 'btn-limpar-dock-log',
              title: ehDockSniper ? 'Limpar registro de compras desta conta' : 'Limpar registro desta conta',
              onclick: (e) => {
                e.stopPropagation();
                historicoContas[j] = [];
                desenharDockContas();
              }
            }, 'Limpar')
          ),
          streamEl
        ),
        el('div', { class: 'dock-conta-rodape' },
          el('label', {
            class: `dock-switch-sniper ${snConta.ativo ? 'ativo' : ''}`,
            onclick: (e) => e.stopPropagation()
          },
            el('input', {
              type: 'checkbox',
              checked: Boolean(snConta.ativo),
              onchange: async (e) => {
                await salvarConta(j, { ativo: e.target.checked });
                enviarSniper();
                if (typeof window.atualizarSeletorConta === 'function') window.atualizarSeletorConta();
                desenharDockContas();
              }
            }),
            el('span', { class: 'dock-switch-rotulo' }, snConta.ativo ? '⚡ Sniper Ligado' : '⚪ Sniper Desligado')
          )
        )
      );
      return card;
    }));
  }
}

window.desenharDockContas = desenharDockContas;
