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
    const grade = $('#grade');
    grade.classList.add('solo');
    contas.forEach((c, j) => c.el.classList.toggle('foco', j === i));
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

window.montarEscala = montarEscala;
window.montarConfigSom = montarConfigSom;
window.montarConfig = montarConfig;
window.mostrarNovidades = mostrarNovidades;
