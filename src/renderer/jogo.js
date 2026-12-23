// ------------------------------------------------------------------ 🎮 NEXO Jogo: Gerenciamento dos Webviews das Contas
// Controla os 4 webviews, layouts da grade, zoom adaptativo, áudio e redimensionamento.

let layoutAnteriorAoSolo = '2x2';
let timerZoomAuto = null;

function obterLayoutAtual() {
  const bruto = config?.layoutJogo || '2x2';
  return window.ViewportJogo ? window.ViewportJogo.normalizarLayoutJogo(bruto) : bruto;
}

function obterDestaqueAtual() {
  const n = Number(config?.contaDestaqueJogo);
  return Number.isInteger(n) && n >= 0 && n < 4 ? n : 0;
}

function aplicarZoomNaConta(conta, i) {
  if (!conta?.pronta || !conta.webview) return;
  const auto = config?.zoomAutoJogo !== false;
  if (auto && window.ViewportJogo) {
    const ret = conta.webview.getBoundingClientRect();
    if (ret.width > 20 && ret.height > 20) {
      const z = window.ViewportJogo.calcularZoomViewportSlot(ret.width, ret.height);
      if (conta._ultimoZoomAuto !== z) {
        conta._ultimoZoomAuto = z;
        conta.webview.setZoomFactor(z);
      }
      return;
    }
  }
  conta._ultimoZoomAuto = null;
  conta.webview.setZoomFactor((config?.zoom && config.zoom[i]) || 1);
}

function agendarZoomAuto() {
  clearTimeout(timerZoomAuto);
  timerZoomAuto = setTimeout(() => {
    contas.forEach((c, i) => aplicarZoomNaConta(c, i));
  }, 85);
}

function desenharBarraLayoutJogo() {
  const barBtns = $('#jogo-layout-botoes');
  const focoBox = $('#jogo-foco-contas');
  const btnZoomAuto = $('#jogo-zoom-auto');
  const btnCompacto = $('#jogo-barras-compactas');
  const layout = obterLayoutAtual();
  const destaque = obterDestaqueAtual();
  const zoomAuto = config?.zoomAutoJogo !== false;
  const compacto = Boolean(config?.barrasCompactasJogo);

  if (barBtns && window.ViewportJogo) {
    barBtns.replaceChildren(...window.ViewportJogo.LAYOUTS_JOGO.map((item) => el('button', {
      type: 'button',
      class: 'jogo-layout-btn' + (layout === item.id ? ' on' : ''),
      title: item.desc,
      onclick: () => aplicarLayoutJogo(item.id, destaque)
    }, `${item.icone} ${item.rotulo}`)));
  }

  const precisaFoco = layout === 'destaque-esq' || layout === 'destaque-topo' || layout === 'solo';
  if (focoBox) {
    focoBox.hidden = !precisaFoco;
    if (precisaFoco) {
      focoBox.replaceChildren(
        el('span', { class: 'jogo-foco-lbl' }, layout === 'solo' ? 'Tela:' : 'Destaque:'),
        ...[0, 1, 2, 3].map((idx) => {
          const nomeCurto = contas[idx]?.estado?.tel?.nick || config?.contas?.[idx]?.nome || `C${idx + 1}`;
          return el('button', {
            type: 'button',
            class: 'jogo-layout-btn jogo-foco-btn' + (destaque === idx ? ' on' : ''),
            title: `Colocar ${nomeCurto} em foco`,
            onclick: () => aplicarLayoutJogo(layout, idx)
          }, nomeCurto);
        })
      );
    }
  }

  if (btnZoomAuto) {
    btnZoomAuto.classList.toggle('on', zoomAuto);
    btnZoomAuto.textContent = zoomAuto ? '🔍 Zoom Auto' : '🔍 Zoom Manual';
  }
  if (btnCompacto) {
    btnCompacto.classList.toggle('on', compacto);
  }
}

function aplicarLayoutJogo(novoLayout = null, destaqueIdx = null, { salvarConfig = true } = {}) {
  const grade = $('#grade');
  if (!grade) return;
  const anterior = obterLayoutAtual();
  const layout = novoLayout != null
    ? (window.ViewportJogo ? window.ViewportJogo.normalizarLayoutJogo(novoLayout) : novoLayout)
    : anterior;
  if (layout === 'solo' && anterior !== 'solo') {
    layoutAnteriorAoSolo = anterior;
  }
  const destaque = destaqueIdx != null && destaqueIdx >= 0 && destaqueIdx < 4
    ? Number(destaqueIdx)
    : obterDestaqueAtual();

  if (config) {
    config.layoutJogo = layout;
    config.contaDestaqueJogo = destaque;
    if (salvarConfig && typeof salvar === 'function') {
      salvar({ layoutJogo: layout, contaDestaqueJogo: destaque });
    }
  }

  grade.classList.remove('layout-2x2', 'layout-colunas', 'layout-linhas', 'layout-destaque-esq', 'layout-destaque-topo', 'solo', 'compacto');
  grade.classList.add(layout === 'solo' ? 'solo' : `layout-${layout}`);
  if (config?.barrasCompactasJogo) grade.classList.add('compacto');

  contas.forEach((c, idx) => {
    c.el.classList.toggle('foco', idx === destaque);
  });

  desenharBarraLayoutJogo();
  agendarZoomAuto();
  garantirVerificacao();
}

function montarContas() {
  const grade = $('#grade');
  if (!grade) return;
  PARTICOES.forEach((particao, i) => {
    const webview = el('webview', {
      src: GAME_URL,
      partition: particao,
      allowpopups: true,
      webpreferences: 'backgroundThrottling=yes'
    });
    const info = el('span', { class: 'info' }, 'carregando…');
    const tagSniper = el('span', { class: 'tag-sniper' });
    const nome = el('input', { class: 'nome', value: config?.contas?.[i]?.nome || `Conta ${i + 1}`, maxlength: 20 });
    nome.addEventListener('change', () => {
      const lista = (config?.contas || []).map((c, j) => (j === i ? { ...c, nome: nome.value || `Conta ${i + 1}` } : c));
      salvar({ contas: lista });
      if (typeof window.atualizarSeletorConta === 'function') window.atualizarSeletorConta();
      if (typeof window.desenharDockContas === 'function') window.desenharDockContas();
      desenharBarraLayoutJogo();
    });

    const zoom = (delta) => {
      if (config) config.zoomAutoJogo = false;
      const baseZoom = (config?.zoom && config.zoom[i]) || contas[i]?._ultimoZoomAuto || 1;
      const z = Math.min(2, Math.max(0.4, Math.round((baseZoom + delta) * 10) / 10));
      contas[i]._ultimoZoomAuto = null;
      webview.setZoomFactor(z);
      salvar({ zoomAutoJogo: false, zoom: (config.zoom || [1, 1, 1, 1]).map((v, j) => (j === i ? z : v)) });
      desenharBarraLayoutJogo();
    };

    const botaoSom = el('button', { title: 'Mutar o som deste jogo', onclick: () => definirMudo(i, !(config.mudo || [])[i]) });
    const btnDestaque = el('button', {
      title: 'Destacar esta conta no layout 1+3',
      onclick: () => {
        const atual = obterLayoutAtual();
        const alvoLayout = (atual === 'destaque-esq' || atual === 'destaque-topo') ? atual : 'destaque-esq';
        aplicarLayoutJogo(alvoLayout, i);
      }
    }, '★');
    const foco = el('button', { title: 'Tela cheia nesta conta' }, '⤢');
    foco.addEventListener('click', () => {
      const estaSoloFoco = obterLayoutAtual() === 'solo' && obterDestaqueAtual() === i;
      aplicarLayoutJogo(estaSoloFoco ? layoutAnteriorAoSolo : 'solo', i);
    });

    const cartao = el('div', { class: 'conta' },
      el('div', { class: 'barra-conta' },
        nome,
        tagSniper,
        info,
        el('button', { title: 'Diminuir zoom', onclick: () => zoom(-0.1) }, '−'),
        el('button', { title: 'Aumentar zoom', onclick: () => zoom(0.1) }, '+'),
        botaoSom,
        el('button', {
          title: 'Recarregar (limpando cache)',
          onclick: async () => {
            try { await window.central?.limparCacheConta?.(i); } catch { }
            if (typeof webview.reloadIgnoringCache === 'function') webview.reloadIgnoringCache();
            else webview.reload();
          }
        }, '↻'),
        btnDestaque,
        foco),
      webview);

    const conta = { el: cartao, webview, info, tagSniper, botaoSom, estado: null, lives: null, pronta: false };
    contas.push(conta);

    webview.addEventListener('dom-ready', () => {
      conta.pronta = true;
      conta.carregouVisivel = contaVisivel(conta);
      aplicarZoomNaConta(conta, i);
      const silenciar = Boolean(config?.som?.silenciarJogo);
      webview.setAudioMuted(silenciar || Boolean((config?.mudo || [])[i]));
      enviarSniper();
      if (typeof window.enviarCatalogoWebviews === 'function') window.enviarCatalogoWebviews(i);
      if (typeof window.enviarCaptura === 'function') window.enviarCaptura(i);
      if (typeof window.enviarRotinas === 'function') window.enviarRotinas(i);
      webview.send('central', { tipo: 'pedirLives' });
    });

    webview.addEventListener('ipc-message', (ev) => {
      if (ev.channel !== 'motor') return;
      const [tipo, dados] = ev.args;
      if (typeof window.aoMotor === 'function') window.aoMotor(i, tipo, dados);
    });

    webview.addEventListener('did-fail-load', (ev) => {
      if (ev.isMainFrame === false || ev.errorCode === -3 || ev.errorCode === -30) return;
      if (typeof window.adicionarLog === 'function') {
        window.adicionarLog(i, { nivel: 'erro', msg: `[Jogo] Falha ao carregar página (${ev.errorCode}): ${ev.errorDescription || ''}` });
      }
    });

    webview.addEventListener('console-message', (ev) => {
      const msg = String(ev.message || '');
      if (/Content Security Policy|facebook\.com/i.test(msg)) return;
      if (ev.level >= 3 && typeof window.adicionarLog === 'function') {
        window.adicionarLog(i, { nivel: 'aviso', msg: `[Jogo Console] ${msg.slice(0, 220)}` });
      }
    });

    grade.append(cartao);
  });

  $('#jogo-zoom-auto')?.addEventListener('click', () => {
    const novo = !(config?.zoomAutoJogo !== false);
    if (config) config.zoomAutoJogo = novo;
    if (typeof salvar === 'function') salvar({ zoomAutoJogo: novo });
    desenharBarraLayoutJogo();
    agendarZoomAuto();
  });

  $('#jogo-barras-compactas')?.addEventListener('click', () => {
    const novo = !Boolean(config?.barrasCompactasJogo);
    if (config) config.barrasCompactasJogo = novo;
    if (typeof salvar === 'function') salvar({ barrasCompactasJogo: novo });
    aplicarLayoutJogo(obterLayoutAtual(), obterDestaqueAtual(), { salvarConfig: false });
  });

  if (typeof ResizeObserver === 'function') {
    const obs = new ResizeObserver(() => agendarZoomAuto());
    obs.observe(grade);
  }

  aplicarLayoutJogo(obterLayoutAtual(), obterDestaqueAtual(), { salvarConfig: false });
}

window.aplicarLayoutJogo = aplicarLayoutJogo;
window.desenharBarraLayoutJogo = desenharBarraLayoutJogo;

function desenharSom() {
  const mudo = config?.mudo || [];
  const silenciar = Boolean(config?.som?.silenciarJogo);
  contas.forEach((c, i) => {
    if (!c.botaoSom) return;
    const estaMudo = silenciar || Boolean(mudo[i]);
    c.botaoSom.textContent = estaMudo ? '🔇' : '🔊';
    c.botaoSom.classList.toggle('ativa', Boolean(estaMudo));
  });
  const btnMutar = $('#mutar-jogos');
  if (btnMutar) {
    const todos = contas.length && contas.every((_, i) => silenciar || Boolean(mudo[i]));
    btnMutar.textContent = todos ? '🔇 Jogos mudos' : '🔊 Som dos jogos';
    btnMutar.classList.toggle('ativa', todos);
  }
}

function atualizarMudoJogos() {
  const silenciar = Boolean(config?.som?.silenciarJogo);
  contas.forEach((c, i) => {
    if (c.pronta) c.webview.setAudioMuted(silenciar || Boolean((config?.mudo || [])[i]));
  });
  desenharSom();
}

async function definirMudo(i, valor) {
  const silenciar = Boolean(config?.som?.silenciarJogo);
  const mudo = [0, 1, 2, 3].map((j) => (j === i ? valor : Boolean((config?.mudo || [])[j])));
  await salvar({ mudo });
  if (contas[i] && contas[i].pronta) contas[i].webview.setAudioMuted(silenciar || valor);
  desenharSom();
}

$('#mutar-jogos')?.addEventListener('click', async () => {
  const silenciar = Boolean(config?.som?.silenciarJogo);
  const todos = contas.every((_, i) => silenciar || Boolean((config?.mudo || [])[i]));
  const novoValor = !todos;
  if (!novoValor && silenciar) {
    config.som = { ...(config.som || {}), silenciarJogo: false };
    await salvar({ som: config.som });
    const chk = $('#som-silenciar-jogo');
    if (chk) chk.checked = false;
  }
  await salvar({ mudo: [novoValor, novoValor, novoValor, novoValor] });
  contas.forEach((c) => c.pronta && c.webview.setAudioMuted(novoValor));
  desenharSom();
});

function montarAlcas() {
  for (const alca of document.querySelectorAll('.alcas [data-lado]')) {
    alca.addEventListener('pointerdown', async (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      alca.setPointerCapture(ev.pointerId);
      const lado = alca.dataset.lado;
      const ini = await window.central.limitesJanela();
      if (!ini) return;
      const z = ini.zoom || 1;
      const x0 = ev.screenX; const y0 = ev.screenY;
      let pendente = null;
      const mover = (e) => {
        const dx = (e.screenX - x0) * z; const dy = (e.screenY - y0) * z;
        const b = { x: ini.x, y: ini.y, width: ini.width, height: ini.height };
        if (lado.includes('e')) b.width = ini.width + dx;
        if (lado.includes('s')) b.height = ini.height + dy;
        if (lado.includes('w')) { b.width = ini.width - dx; b.ancoraDireita = ini.x + ini.width; }
        if (lado.includes('n')) { b.height = ini.height - dy; b.ancoraBaixo = ini.y + ini.height; }
        if (!pendente) requestAnimationFrame(() => { window.central.redimensionarJanela(pendente); pendente = null; });
        pendente = b;
      };
      const soltar = () => {
        alca.removeEventListener('pointermove', mover);
        alca.removeEventListener('pointerup', soltar);
        alca.removeEventListener('pointercancel', soltar);
      };
      alca.addEventListener('pointermove', mover);
      alca.addEventListener('pointerup', soltar);
      alca.addEventListener('pointercancel', soltar);
    });
  }
}

window.montarContas = montarContas;
window.desenharSom = desenharSom;
window.atualizarMudoJogos = atualizarMudoJogos;
window.definirMudo = definirMudo;
window.montarAlcas = montarAlcas;
