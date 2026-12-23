// ------------------------------------------------------------------ ⚙️ NEXO Config: Preferências, Notificações e Contas
// Módulo de preferências visuais, som, credenciais e novidades.

const versaoMaior = (a, b) => {
  const pa = String(a).split('.').map(Number); const pb = String(b).split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((pa[k] || 0) !== (pb[k] || 0)) return (pa[k] || 0) > (pb[k] || 0);
  return false;
};

async function mostrarNovidades(forcar = false) {
  const lista = window.NOVIDADES || [];
  if (!lista.length) return;
  let versao = lista[0].versao;
  try {
    const info = await window.central.infoAtualizacao();
    if (info && info.versao) versao = info.versao;
  } catch { }
  const cfg = config || window.config || {};
  const vista = cfg.novidadesVistas;
  if (!forcar) {
    if (!versao || vista === versao) return;
  }
  const novas = forcar
    ? lista
    : (vista ? lista.filter((n) => versaoMaior(n.versao, vista) && !versaoMaior(n.versao, versao)) : lista.filter((n) => n.versao === versao));
  const exibir = novas.length ? novas : [lista[0]];
  if (!exibir.length) return;

  document.querySelector('.novidades-fundo')?.remove();
  const fechar = () => fundo.remove();
  const naoMostrarMais = () => {
    salvar({ novidadesVistas: versao });
    fechar();
  };

  const fundo = el('div', { class: 'novidades-fundo', onclick: (ev) => { if (ev.target === fundo) fechar(); } },
    el('div', { class: 'novidades', role: 'dialog', 'aria-label': 'Novidades' },
      el('div', { class: 'novidades-topo' },
        el('span', { class: 'novidades-versao' }, `Versão ${versao}`),
        el('h2', {}, forcar ? 'Histórico de Novidades' : 'Novidades desta versão')),
      ...exibir.map((n) => el('section', {},
        exibir.length > 1 ? el('h3', {}, `Versão ${n.versao}`) : null,
        el('ul', {}, ...n.itens.map(([titulo, texto]) => el('li', {}, el('b', {}, titulo), el('span', {}, texto)))))),
      el('div', { class: 'novidades-rodape' },
        el('button', { type: 'button', class: 'novidades-btn-secundario', onclick: fechar }, forcar ? 'Fechar' : 'Ver depois'),
        vista !== versao
          ? el('button', { type: 'button', class: 'novidades-ok', onclick: naoMostrarMais }, '✓ Não mostrar novamente')
          : el('button', { type: 'button', class: 'novidades-ok', onclick: fechar }, 'Entendi'))));
  document.body.append(fundo);
  fundo.querySelector('.novidades-ok')?.focus();
}

function aplicarTemaInterface(tema) {
  const modo = tema === 'pokeidle' ? 'pokeidle' : 'nexo';
  document.body.classList.toggle('tema-pokeidle', modo === 'pokeidle');
  const selTema = $('#tema-interface');
  if (selTema && selTema.value !== modo) selTema.value = modo;
  const btnTopo = $('#btn-alternar-tema');
  if (btnTopo) {
    btnTopo.textContent = modo === 'pokeidle' ? '🪵 PokéIdle' : '🌙 NEXO';
    btnTopo.classList.toggle('on', modo === 'pokeidle');
  }
}

function montarTema() {
  const cfg = config || window.config || {};
  const atual = cfg.tema === 'pokeidle' ? 'pokeidle' : 'nexo';
  aplicarTemaInterface(atual);

  const sel = $('#tema-interface');
  if (sel && !sel.dataset.ligado) {
    sel.dataset.ligado = '1';
    sel.addEventListener('change', () => {
      const val = sel.value === 'pokeidle' ? 'pokeidle' : 'nexo';
      aplicarTemaInterface(val);
      salvar({ tema: val });
    });
  }

  const btnTopo = $('#btn-alternar-tema');
  if (btnTopo && !btnTopo.dataset.ligado) {
    btnTopo.dataset.ligado = '1';
    btnTopo.addEventListener('click', () => {
      const proximo = document.body.classList.contains('tema-pokeidle') ? 'nexo' : 'pokeidle';
      aplicarTemaInterface(proximo);
      salvar({ tema: proximo });
    });
  }
}

function montarEscala() {
  const sel = $('#escala-interface');
  if (!sel) return;
  const cfg = config || window.config || {};
  sel.value = String(cfg.escalaInterface ?? 'auto');
  let espera = null;
  sel.addEventListener('change', () => {
    const valor = sel.value === 'auto' ? 'auto' : Number(sel.value);
    clearTimeout(espera);
    espera = setTimeout(() => salvar({ escalaInterface: valor }), 200);
  });
}

function montarConfigSom() {
  const chaveMestra = $('#som-chave-mestra');
  const sliderVolume = $('#som-volume-slider');
  const valorVolume = $('#som-volume-valor');
  const checkSilenciarJogo = $('#som-silenciar-jogo');
  const listaEventos = $('#som-lista-eventos');

  if (!chaveMestra || !sliderVolume || !listaEventos) return;

  function desenharCabecalhoSom() {
    const s = config.som || {};
    const ativo = s.ativo !== false;
    chaveMestra.classList.toggle('on', ativo);
    chaveMestra.setAttribute('aria-checked', String(ativo));

    const vol = Math.round((s.volume ?? 0.7) * 100);
    sliderVolume.value = vol;
    valorVolume.textContent = `${vol}%`;

    checkSilenciarJogo.checked = Boolean(s.silenciarJogo);
  }

  chaveMestra.onclick = async () => {
    const s = config.som || {};
    const novoAtivo = !(s.ativo !== false);
    config.som = { ...s, ativo: novoAtivo };
    await salvar({ som: config.som });
    desenharCabecalhoSom();
  };

  sliderVolume.oninput = () => {
    const v = Number(sliderVolume.value) / 100;
    valorVolume.textContent = `${sliderVolume.value}%`;
    window.Sons?.aplicarVolume(v);
  };

  sliderVolume.onchange = async () => {
    const v = Number(sliderVolume.value) / 100;
    config.som = { ...(config.som || {}), volume: v };
    await salvar({ som: config.som });
  };

  checkSilenciarJogo.onchange = async () => {
    config.som = { ...(config.som || {}), silenciarJogo: checkSilenciarJogo.checked };
    await salvar({ som: config.som });
    if (typeof window.atualizarMudoJogos === 'function') window.atualizarMudoJogos();
  };

  function desenharItensSom() {
    const s = config.som || {};
    const eventos = s.eventos || {};
    const metadados = window.Sons?.METADATA || {};
    const tipos = window.Sons?.TIPOS || Object.keys(metadados);

    listaEventos.replaceChildren(
      ...tipos.map((tipo) => {
        const meta = metadados[tipo] || { nome: tipo, icone: '🎵', descricao: '' };
        const ligado = eventos[tipo] !== false;

        const check = el('input', { type: 'checkbox' });
        check.checked = ligado;
        check.addEventListener('change', async () => {
          config.som = {
            ...(config.som || {}),
            eventos: { ...((config.som && config.som.eventos) || {}), [tipo]: check.checked }
          };
          await salvar({ som: config.som });
        });

        const btnTestar = el('button', { class: 'som-btn-testar', type: 'button', title: 'Ouvir demonstração' }, '▶️ Testar');
        btnTestar.addEventListener('click', (ev) => {
          ev.preventDefault();
          window.Sons?.testarSom(tipo);
        });

        const card = el('div', { class: 'som-card' },
          el('div', { class: 'som-card-info' },
            el('div', { class: 'som-card-titulo' },
              el('span', {}, meta.icone),
              el('span', {}, meta.nome)
            ),
            el('div', { class: 'som-card-desc' }, meta.descricao)
          ),
          el('div', { class: 'som-card-acoes' },
            btnTestar,
            el('label', { class: 'chave-rotulo', title: ligado ? 'Desativar este som' : 'Ativar este som' },
              check
            )
          )
        );

        return card;
      })
    );
  }

  desenharCabecalhoSom();
  desenharItensSom();
}

const SERVICOS = [
  { id: 'pokeidle', nome: 'PokéIdle', usuario: 'E-mail' },
  { id: 'twitch', nome: 'Twitch', usuario: 'Usuário da Twitch' },
  { id: 'kick', nome: 'Kick', usuario: 'E-mail da Kick' }
];

const avisosLogin = {};

async function entrar(i, servico, aviso) {
  let webview;
  if (servico === 'pokeidle') {
    irPara('contas');
    webview = contas[i].webview;
    if (typeof window.aplicarLayoutJogo === 'function') {
      window.aplicarLayoutJogo('solo', i);
    } else {
      const grade = $('#grade');
      grade.classList.add('solo');
      contas.forEach((c, j) => c.el.classList.toggle('foco', j === i));
    }
  } else {
    irPara('lives');
    return;
  }
  const r = await window.central.preencherLogin(webview.getWebContentsId(), i, servico);
  if (aviso) aviso.textContent = r.ok ? 'Preenchido: confirme a verificação e clique em entrar.' : r.motivo;
}

async function entrarPeloNavegador(i, servico, aviso) {
  const r = await window.central.entrarPeloNavegador(i, servico);
  aviso.textContent = r.ok
    ? 'Abri o navegador escolhido: faça login lá se precisar e clique em "Autorizar" no aviso da extensão (vale por 5 min).'
    : r.motivo;
}

window.central?.onSessaoNavegador?.(async ({ conta, servico, armazenamento }) => {
  const aviso = avisosLogin[`${conta}:${servico}`];
  if (servico === 'pokeidle') {
    const webview = contas[conta].webview;
    const itens = JSON.stringify(armazenamento || {});
    await webview.executeJavaScript(`(() => { const d = ${itens}; for (const k of Object.keys(d)) localStorage.setItem(k, d[k]); })()`).catch(() => { });
    webview.reload();
  } else if (servico === 'kick' || servico === 'twitch') {
    await window.recarregarLivesPlataforma?.(servico, conta, armazenamento);
  }
  if (aviso) aviso.textContent = 'Sessão recebida do navegador. Esta conta já está logada no app.';
});

let navegadoresDisponiveis = [{ id: 'padrao', rotulo: 'Navegador padrão do sistema' }];

async function montarConfig() {
  navegadoresDisponiveis = await window.central.listarNavegadores();
  const creds = await window.central.listarCredenciais();
  const cfg = config || window.config || {};
  const contasLista = cfg.contas || [];
  const btnNovidades = $('#ver-novidades');
  if (btnNovidades && !btnNovidades.dataset.ligado) {
    btnNovidades.dataset.ligado = '1';
    btnNovidades.addEventListener('click', () => mostrarNovidades(true));
  }
  const btnDiag = $('#exportar-diagnostico');
  if (btnDiag && !btnDiag.dataset.ligado) {
    btnDiag.dataset.ligado = '1';
    btnDiag.addEventListener('click', async () => {
      const est = $('#estado-atualizacao');
      btnDiag.disabled = true;
      try {
        const logsContas = [0, 1, 2, 3].map((idx) => (window.historicoContas?.[idx] || []).slice(0, 60));
        const resumoContas = (window.contas || []).map((c, idx) => ({
          conta: idx + 1,
          nome: cfg?.contas?.[idx]?.nome || `Conta ${idx + 1}`,
          conectada: Boolean(c?.estado?.conectado),
          nivel: c?.estado?.tel?.nivel || 0,
          hunt: c?.estado?.huntSlug || c?.estado?.tel?.huntSlug || '',
          outlandTier: c?.estado?.tel?.outlandTier || 0
        }));
        const r = await window.central.exportarDiagnostico({ logsContas, resumoContas });
        if (est) {
          est.className = 'nota ' + (r?.ok ? 'ok' : (r?.cancelado ? '' : 'erro'));
          est.textContent = r?.ok ? `Diagnóstico salvo em ${r.caminho}` : (r?.cancelado ? 'Exportação cancelada.' : (r?.motivo || 'Erro ao exportar.'));
        }
      } finally {
        btnDiag.disabled = false;
      }
    });
  }
  montarSubAbasConfig();
  montarConfigTelegram(cfg);
  $('#config-contas')?.replaceChildren(...contasLista.map((conta, i) => {
    const nome = el('input', { value: conta.nome, maxlength: 20 });
    nome.addEventListener('change', async () => {
      await salvar({ contas: contasLista.map((c, j) => (j === i ? { ...c, nome: nome.value || `Conta ${i + 1}` } : c)) });
      if (contas[i]?.el) contas[i].el.querySelector('.nome').value = contasLista[i].nome;
      if (typeof window.atualizarSeletorConta === 'function') window.atualizarSeletorConta();
      if (typeof window.desenharDockContas === 'function') window.desenharDockContas();
    });

    const linhas = SERVICOS.map((s) => {
      const c = creds[i][s.id];
      const usuario = el('input', { placeholder: s.usuario, value: c ? c.usuario : '', autocomplete: 'off' });
      const senha = el('input', { type: 'password', placeholder: c && c.temSenha ? 'senha salva' : 'Senha', autocomplete: 'new-password' });
      const aviso = el('small', { class: 'aviso-login' });
      avisosLogin[`${i}:${s.id}`] = aviso;
      const guardar = async () => {
        const r = await window.central.salvarCredencial(i, s.id, usuario.value, senha.value);
        aviso.textContent = r.ok ? 'Salvo.' : r.motivo;
        if (r.ok) { senha.value = ''; montarConfig(); }
      };
      return el('div', { class: 'linha-login' },
        el('span', { class: 'servico ' + s.id }, s.nome),
        usuario,
        senha,
        el('button', { onclick: guardar }, 'Salvar'),
        el('button', { onclick: () => entrar(i, s.id, aviso) }, 'Entrar'),
        el('button', { title: 'Usa o login que já está no navegador escolhido acima', onclick: () => entrarPeloNavegador(i, s.id, aviso) }, 'Pelo navegador'),
        c ? el('button', { title: 'Apagar login salvo', onclick: async () => { await window.central.apagarCredencial(i, s.id); montarConfig(); } }, '✕') : null,
        aviso);
    });

    const selNav = el('select', { class: 'sel-navegador' }, ...navegadoresDisponiveis.map((n) => el('option', { value: n.id }, n.rotulo)));
    const escolhido = (config.navegadorLogin || [])[i] || 'padrao';
    selNav.value = navegadoresDisponiveis.some((n) => n.id === escolhido) ? escolhido : 'padrao';
    selNav.addEventListener('change', () => {
      const lista = [0, 1, 2, 3].map((j) => (j === i ? selNav.value : ((config.navegadorLogin || [])[j] || 'padrao')));
      salvar({ navegadorLogin: lista });
    });

    return el('div', { class: 'cartao-config' },
      el('div', { class: 'titulo-conta' }, `Conta ${i + 1}`, nome),
      el('label', { class: 'linha-navegador' }, '"Pelo navegador" abre em', selNav),
      ...linhas);
  }));
}

window.aplicarTemaInterface = aplicarTemaInterface;
window.montarTema = montarTema;
window.montarEscala = montarEscala;
window.montarConfigSom = montarConfigSom;
window.montarConfig = montarConfig;
window.mostrarNovidades = mostrarNovidades;

function montarSubAbasConfig() {
  const nav = $('#cfg-subabas-nav');
  if (!nav || nav.dataset.ligado) return;
  nav.dataset.ligado = '1';
  nav.querySelectorAll('.cfg-subaba-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const alvo = btn.dataset.cfgAba || 'tela';
      nav.querySelectorAll('.cfg-subaba-btn').forEach((b) => b.classList.toggle('ativa', b === btn));
      document.querySelectorAll('#vista-config .cfg-painel-aba').forEach((p) => {
        p.hidden = p.dataset.cfgPainel !== alvo;
      });
    });
  });
}

function montarConfigTelegram(cfg) {
  const tg = cfg?.telegram || {};
  const elAtivo = $('#tg-ativo');
  const elToken = $('#tg-token');
  const elChat = $('#tg-chat-id');
  const elShinyVisto = $('#tg-shiny-visto');
  const elShinyCap = $('#tg-shiny-cap');
  const elColecao = $('#tg-colecao');
  const elDrops = $('#tg-drops');
  const elOutlandTier = $('#tg-outland-tier');
  const elAlertasFarm = $('#tg-alertas-farm');
  const elTcMarcos = $('#tg-tc-marcos');
  const elSniper = $('#tg-sniper');
  const elAprovarSniper = $('#tg-aprovar-sniper');
  const elItens = $('#tg-itens-filtro');
  const elTipos = $('#tg-tipos-filtro');
  const elTcMarcosLista = $('#tg-tc-marcos-lista');
  const elRelAtivo = $('#tg-relatorio-ativo');
  const elRelIntervalo = $('#tg-relatorio-intervalo');
  const elStatus = $('#tg-status');
  const btnDetectar = $('#tg-detectar');
  const btnTestar = $('#tg-testar');
  const btnRelAgora = $('#tg-relatorio-agora');
  const elsContas = [0, 1, 2, 3].map((idx) => $(`#tg-conta-${idx}`));
  if (!elAtivo || !elToken) return;

  elAtivo.checked = Boolean(tg.ativo);
  elToken.value = tg.token || '';
  elChat.value = tg.chatId || '';
  elShinyVisto.checked = tg.notificarShinyVisto !== false;
  elShinyCap.checked = tg.notificarShinyCapturado !== false;
  if (elColecao) elColecao.checked = tg.notificarColecao !== false;
  elDrops.checked = tg.notificarDropsRaros !== false;
  if (elOutlandTier) elOutlandTier.checked = tg.notificarOutlandTier !== false;
  if (elAlertasFarm) elAlertasFarm.checked = tg.notificarAlertasFarm !== false;
  if (elTcMarcos) elTcMarcos.checked = tg.notificarTopCatchMarcos !== false;
  elSniper.checked = Boolean(tg.notificarSniper);
  if (elAprovarSniper) elAprovarSniper.checked = Boolean(tg.aprovarSniperTelegram);
  elItens.value = tg.itensFiltro || '';
  elTipos.value = tg.tiposPokemonFiltro || '';
  if (elTcMarcosLista) elTcMarcosLista.value = tg.topCatchMarcosFiltro ?? '200, 300, 400, 500, 600';
  if (elRelAtivo) elRelAtivo.checked = Boolean(tg.relatorioAtivo);
  if (elRelIntervalo) elRelIntervalo.value = String(Number(tg.relatorioIntervaloMin) || 60);
  elsContas.forEach((chk, idx) => {
    if (!chk) return;
    chk.checked = !Array.isArray(tg.contas) || tg.contas[idx] !== false;
    const nome = cfg?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
    if (chk.parentElement && chk.parentElement.lastChild) {
      chk.parentElement.lastChild.textContent = ` ${nome}`;
    }
  });

  if (elAtivo.dataset.ligado) return;
  elAtivo.dataset.ligado = '1';

  const salvarTg = () => {
    const novo = {
      ativo: elAtivo.checked,
      token: elToken.value.trim(),
      chatId: elChat.value.trim(),
      contas: elsContas.map((chk) => (chk ? chk.checked : true)),
      notificarShinyVisto: elShinyVisto.checked,
      notificarShinyCapturado: elShinyCap.checked,
      notificarColecao: elColecao ? elColecao.checked : true,
      notificarDropsRaros: elDrops.checked,
      notificarOutlandTier: elOutlandTier ? elOutlandTier.checked : true,
      notificarAlertasFarm: elAlertasFarm ? elAlertasFarm.checked : true,
      notificarTopCatchMarcos: elTcMarcos ? elTcMarcos.checked : true,
      notificarSniper: elSniper.checked,
      aprovarSniperTelegram: elAprovarSniper ? elAprovarSniper.checked : false,
      itensFiltro: elItens.value.trim(),
      tiposPokemonFiltro: elTipos.value.trim(),
      topCatchMarcosFiltro: elTcMarcosLista ? elTcMarcosLista.value.trim() : '200, 300, 400, 500, 600',
      relatorioAtivo: elRelAtivo ? elRelAtivo.checked : false,
      relatorioIntervaloMin: Math.max(15, Number(elRelIntervalo?.value) || 60)
    };
    salvar({ telegram: novo }).then(() => {
      if (typeof window.reiniciarRelatorioTelegram === 'function') window.reiniciarRelatorioTelegram();
    });
  };

  for (const inp of [elAtivo, elShinyVisto, elShinyCap, elColecao, elDrops, elOutlandTier, elAlertasFarm, elTcMarcos, elSniper, elAprovarSniper, elRelAtivo, elRelIntervalo, ...elsContas].filter(Boolean)) {
    inp.addEventListener('change', salvarTg);
  }
  for (const inp of [elToken, elChat, elItens, elTipos, elTcMarcosLista].filter(Boolean)) {
    inp.addEventListener('change', salvarTg);
  }

  btnDetectar?.addEventListener('click', async () => {
    if (elStatus) elStatus.textContent = 'Procurando mensagens no bot...';
    const r = await window.central.detectarChatTelegram(elToken.value);
    if (!r || !r.ok) {
      if (elStatus) elStatus.textContent = r?.motivo || 'Não encontrado.';
      return;
    }
    elChat.value = r.chatId;
    salvarTg();
    if (elStatus) elStatus.textContent = `✅ Encontrado: ${r.titulo} (${r.tipo}, ID ${r.chatId})`;
  });

  btnTestar?.addEventListener('click', async () => {
    salvarTg();
    if (elStatus) elStatus.textContent = 'Enviando teste...';
    const r = await window.central.enviarTelegram({
      token: elToken.value,
      chatId: elChat.value,
      texto: '✅ PokeIdle Central conectado! As notificações do Telegram estão funcionando.'
    });
    if (elStatus) elStatus.textContent = r?.ok ? '✅ Mensagem de teste enviada!' : `❌ ${r?.motivo || 'Falha no envio'}`;
  });

  btnRelAgora?.addEventListener('click', async () => {
    salvarTg();
    if (elStatus) elStatus.textContent = 'Gerando e enviando relatório...';
    const r = typeof window.enviarRelatorioTelegramAgora === 'function'
      ? await window.enviarRelatorioTelegramAgora({ token: elToken.value.trim(), chatId: elChat.value.trim() })
      : { ok: false, motivo: 'Função indisponível.' };
    if (elStatus) elStatus.textContent = r?.ok ? '✅ Relatório enviado no Telegram!' : `❌ ${r?.motivo || 'Falha no envio'}`;
  });
}
