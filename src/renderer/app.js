// Interface da central: as 4 contas, o sniper e as lives.
const GAME_URL = 'https://pokeidle.io/app';
const PARTICOES = ['persist:conta1', 'persist:conta2', 'persist:conta3', 'persist:conta4'];
const MAX_LOG = 400;
const CORES_CONTAS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316'];

let config = null;
const contas = [];        // { el, webview, info, estado, lives }
const estadoLives = {};   // "plataforma:canal" -> { plataforma, nome, aoVivo, viewers }
let livesCarregadas = false;
let twitchLogado = [false, false, false, false];
let twitchUsuario = ['', '', '', ''];
let livesMudas = false;
let editando = 0;         // conta cujo sniper está aberto na aba Sniper
const reivindicados = new Map(); // offerId -> { conta, em }: um anúncio, uma conta
// Celular: o Registro de cada conta (últimas 100 linhas) e o que mudou desde o último envio ao painel.
const registroCelular = [[], [], [], []];
const celularSujo = { hunts: new Set(), registro: new Set(), mercado: false };
let mercadoEnviadoEm = 0;
let versaoApp = '';

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) e.append(f);
  if (tag === 'select' && attrs.value != null) {
    e.value = String(attrs.value);
  }
  return e;
}

const fmt = (n) => (typeof n === 'number' && n >= 0 ? n.toLocaleString('pt-BR') : '—');

async function salvar(parcial) {
  config = await window.central.setConfig(parcial);
  window.__pcConfig = config;
}

// ------------------------------------------------------------------ Abas

document.querySelectorAll('.abas button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.abas button').forEach((x) => x.classList.toggle('ativa', x === b));
    document.querySelectorAll('.vista').forEach((v) => v.classList.toggle('ativa', v.id === `vista-${b.dataset.vista}`));
    if (b.dataset.vista === 'dashboard') desenharDashboard();
    if (b.dataset.vista === 'mercado') aoAbrirMercado();
    if (b.dataset.vista === 'calculadora') aoAbrirCalculadora();
    if (b.dataset.vista === 'flip') aoAbrirFlip();
    garantirVerificacao();
  });
});

// A verificação anti-robô da Cloudflare só é desenhada se a página do jogo carregar VISÍVEL. Por isso
// o app abre na aba Jogo; se a conta carregou fora da tela (outra aba aberta antes de terminar), a que
// aparecer ainda na tela de login é recarregada uma vez, já visível. Conta logada nunca é recarregada.
const contaVisivel = (c) => $('#vista-contas').classList.contains('ativa') &&
  (!$('#grade').classList.contains('solo') || c.el.classList.contains('foco'));
function garantirVerificacao() {
  setTimeout(() => {
    for (const c of contas) {
      if (!c.pronta || c.carregouVisivel || (c.estado && c.estado.conectado) || !contaVisivel(c)) continue;
      c.carregouVisivel = true;
      c.webview.reload();
    }
  }, 50);
}

// ------------------------------------------------------------------ Contas

function montarContas() {
  const grade = $('#grade');
  PARTICOES.forEach((particao, i) => {
    const webview = el('webview', { src: GAME_URL, partition: particao, allowpopups: true });
    const info = el('span', { class: 'info' }, 'carregando…');
    const tagSniper = el('span', { class: 'tag-sniper' });
    const nome = el('input', { class: 'nome', value: config.contas[i].nome, maxlength: 20 });
    nome.addEventListener('change', () => {
      const lista = config.contas.map((c, j) => (j === i ? { ...c, nome: nome.value || `Conta ${i + 1}` } : c));
      salvar({ contas: lista });
      atualizarSeletorConta();
    });

    const zoom = (delta) => {
      const z = Math.min(2, Math.max(0.4, Math.round((config.zoom[i] + delta) * 10) / 10));
      webview.setZoomFactor(z);
      salvar({ zoom: config.zoom.map((v, j) => (j === i ? z : v)) });
    };
    const botaoSom = el('button', { title: 'Mutar o som deste jogo', onclick: () => definirMudo(i, !(config.mudo || [])[i]) });
    const foco = el('button', { title: 'Tela cheia nesta conta' }, '⤢');
    foco.addEventListener('click', () => {
      const solo = grade.classList.contains('solo') && cartao.classList.contains('foco');
      grade.classList.toggle('solo', !solo);
      contas.forEach((c) => c.el.classList.toggle('foco', !solo && c.el === cartao));
      garantirVerificacao();
    });

    const cartao = el('div', { class: 'conta' },
      el('div', { class: 'barra-conta' },
        nome,
        tagSniper,
        info,
        el('button', { title: 'Diminuir zoom', onclick: () => zoom(-0.1) }, '−'),
        el('button', { title: 'Aumentar zoom', onclick: () => zoom(0.1) }, '+'),
        botaoSom,
        el('button', { title: 'Recarregar', onclick: () => webview.reload() }, '↻'),
        foco),
      webview);

    const conta = { el: cartao, webview, info, tagSniper, botaoSom, estado: null, lives: null, pronta: false };
    contas.push(conta);

    webview.addEventListener('dom-ready', () => {
      conta.pronta = true;
      // Carregou já na tela: a verificação foi desenhada, não precisa recarregar.
      conta.carregouVisivel = contaVisivel(conta);
      webview.setZoomFactor(config.zoom[i] || 1);
      const silenciar = Boolean(config.som?.silenciarJogo);
      webview.setAudioMuted(silenciar || Boolean((config.mudo || [])[i]));
      enviarSniper();
      enviarCaptura(i);
      webview.send('central', { tipo: 'pedirLives' });
    });
    webview.addEventListener('ipc-message', (ev) => {
      if (ev.channel !== 'motor') return;
      const [tipo, dados] = ev.args;
      aoMotor(i, tipo, dados);
    });

    grade.append(cartao);
  });
}

// ------------------------------------------------------------------ Som dos jogos

function desenharSom() {
  const mudo = config.mudo || [];
  const silenciar = Boolean(config.som?.silenciarJogo);
  contas.forEach((c, i) => {
    const estaMudo = silenciar || Boolean(mudo[i]);
    c.botaoSom.textContent = estaMudo ? '🔇' : '🔊';
    c.botaoSom.classList.toggle('ativa', Boolean(estaMudo));
  });
  const todos = contas.length && contas.every((_, i) => silenciar || Boolean(mudo[i]));
  $('#mutar-jogos').textContent = todos ? '🔇 Jogos mudos' : '🔊 Som dos jogos';
  $('#mutar-jogos').classList.toggle('ativa', todos);
}

function atualizarMudoJogos() {
  const silenciar = Boolean(config.som?.silenciarJogo);
  contas.forEach((c, i) => {
    if (c.pronta) c.webview.setAudioMuted(silenciar || Boolean((config.mudo || [])[i]));
  });
  desenharSom();
}

async function definirMudo(i, valor) {
  const silenciar = Boolean(config.som?.silenciarJogo);
  const mudo = [0, 1, 2, 3].map((j) => (j === i ? valor : Boolean((config.mudo || [])[j])));
  await salvar({ mudo });
  if (contas[i].pronta) contas[i].webview.setAudioMuted(silenciar || valor);
  desenharSom();
}

$('#mutar-jogos').addEventListener('click', async () => {
  const silenciar = Boolean(config.som?.silenciarJogo);
  const todos = contas.every((_, i) => silenciar || Boolean((config.mudo || [])[i]));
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

function itemCasouComRegras(nome, itemId, contaIdx = null) {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const nNome = norm(nome);
  const idNum = Number(itemId) || 0;

  const contasParaChecar = (contaIdx !== null && config?.sniper?.contas?.[contaIdx])
    ? [config.sniper.contas[contaIdx]]
    : (config?.sniper?.contas || []);

  for (const c of contasParaChecar) {
    for (const r of (c?.regras || [])) {
      if (!r.ativa || r.tipo !== 'item') continue;
      // 1. Todos os Itens
      if (r.todosItens || norm(r.alvo) === 'todos' || norm(r.alvo) === 'todos os itens') return true;
      // 2. Múltiplos IDs
      if (Array.isArray(r.itemIds) && r.itemIds.length > 0 && idNum > 0) {
        if (r.itemIds.includes(idNum)) return true;
      }
      // 3. ID único
      if (r.itemId && idNum > 0 && Number(r.itemId) === idNum) return true;
      // 4. Comparação por nome / múltiplos nomes
      if (r.alvo && typeof r.alvo === 'string') {
        const nomesAlvo = r.alvo.split(',').map((s) => norm(s)).filter(Boolean);
        if (nomesAlvo.includes(nNome)) return true;
        for (const na of nomesAlvo) {
          if (na && (nNome.includes(na) || na.includes(nNome))) return true;
          if (/boss.*frag|frag.*boss/i.test(na) && /boss.*frag|frag.*boss/i.test(nNome)) return true;
          if (/fragment|fragmento/i.test(na) && /fragment|fragmento/i.test(nNome)) return true;
        }
      }
    }
  }
  return false;
}

function aoMotor(i, tipo, dados) {
  const conta = contas[i];
  if (tipo === 'status') {
    if (!conta.estado || conta.estado.conectado !== dados.conectado) {
      console.info(`[central] ${config.contas[i].nome}: ${dados.conectado ? 'conectada ao servidor' : 'sem conexão'}`);
    }
    conta.estado = { ...dados, recebidoEm: Date.now() };
    conta.info.textContent = dados.conectado
      ? `${fmt(dados.gold)} Coins · ${fmt(dados.gemas)} Gemas · ${fmt(dados.diamantes)} 💎` +
      (dados.ativo ? ` · ${dados.agendados} na fila` : '')
      : 'desconectado';
    atualizarResumo();
    pedirDashboard();
  } else if (tipo === 'captura') {
    // "Jogar até capturar" capturou e desligou sozinho no motor: grava o interruptor desligado.
    if (dados.desligou) {
      config.captura.contas[i] = { ...config.captura.contas[i], ativo: false };
      salvar({ captura: config.captura });
      desenharCaptura();
    }
  } else if (tipo === 'capturouPokemon') {
    const novaEspecie = aoCapturarPokemonTopCatch(i, dados);
    if (dados.shiny) {
      window.Sons?.tocarSom('shinyCapturado');
    } else if (novaEspecie) {
      window.Sons?.tocarSom('topCatch');
    } else {
      window.Sons?.tocarSom('captura');
    }
  } else if (tipo === 'shinyVisto') {
    const contaNome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
    window.Sons?.tocarSom('shinyVisto');
    adicionarLog(i, {
      nivel: 'comprado',
      msg: `✨ [Shiny] Um Pokémon Shiny (${dados.nome || 'selvagem'}) foi visto em campo!`
    });
    dispararNotificacao({
      titulo: `✨ Shiny Avistado! (${contaNome})`,
      corpo: `Conta: ${contaNome} avistou um Shiny (${dados.nome || 'selvagem'})!`,
      tag: `shiny_${Date.now()}`,
      focar: 'dashboard'
    });
  } else if (tipo === 'dropRaro') {
    const contaNome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
    window.Sons?.tocarSom('dropRaro');
    adicionarLog(i, {
      nivel: 'comprado',
      msg: `💎 [Drop Raro] ${dados.qtd || 1}× ${dados.nome || dados.categoria || 'Item Raro'} obtido!`
    });
    // Notifica na área de trabalho APENAS se o item do drop casar com as regras de itens configuradas
    if (itemCasouComRegras(dados.nome, dados.itemId, i)) {
      dispararNotificacao({
        titulo: `💎 Drop Raro! (${contaNome})`,
        corpo: `Conta: ${contaNome} | Item: ${dados.nome || 'Item Raro'}`,
        tag: `drop_${Date.now()}`,
        focar: 'dashboard'
      });
    }
  } else if (tipo === 'alerta') {
    if (dados.motivo === 'sem_bola') {
      window.Sons?.tocarSom('alertaSemBolas');
      adicionarLog(i, {
        nivel: 'aviso',
        msg: `⚠️ [Captura] Pokébolas esgotadas! Captura pausada.`
      });
    }
  } else if (tipo === 'controle') {
    // Lista da aba Controle do celular (hunts, time, depósito e mochila): só guarda, o snapshot leva.
    conta.controle = dados;
    if ($('#vista-calculadora')?.classList.contains('ativa')) desenharCalculadora();
  } else if (tipo === 'acaoResultado') {
    // Resposta do motor a uma ação pedida pelo celular.
    const resolver = acoesJogoEmCurso.get(dados.pedido);
    if (resolver) { acoesJogoEmCurso.delete(dados.pedido); resolver(dados); }
  } else if (tipo === 'sprite') {
    receberSprite(conta, dados);
  } else if (tipo === 'itensNossos') {
    window.central.salvarItensNossos(dados);
    catalogo.nossos = dados;
    catalogo.pronto = false;
  } else if (tipo === 'sugestao') {
    receberSugestao(i, dados);
  } else if (tipo === 'sorteio') {
    registrarSorteio(i, dados);
  } else if (tipo === 'compra') {
    // Compra da reposição na loja (o sniper manda pelo "sorteio").
    guardarCompra(registroDeCompra(dados, i));
  } else if (tipo === 'historicoGlobal') {
    receberHistoricoGlobal(i, dados);
  } else if (tipo === 'diaSazonal') {
    if (dados && dados.tipo) {
      if (hunts.dados[i]) hunts.dados[i].diaSazonal = dados;
      if (Number($('#hunts-conta').value) === i) desenharHunts();
    }
  } else if (tipo === 'levelup') {
    aoLevelUp(i, dados);
  } else if (tipo === 'hunts') {
    receberHunts(i, dados);
  } else if (tipo === 'huntMudou') {
    if (contas[i] && contas[i].estado) {
      contas[i].estado.huntSlug = dados.slug;
      if (dados.nome) contas[i].estado.hunt = dados.nome;
    }
    if (hunts.dados[i]) hunts.dados[i].atualSlug = dados.slug;
    if (Number($('#hunts-conta').value) === i) {
      desenharHunts();
      pedirHunts();
    }
  } else if (tipo === 'precos') {
    receberPrecos(i, dados);
  } else if (tipo === 'diagnostico') {
    conta.diagnostico = dados;
    window.central.salvarDebugTelemetria(contas.map((c) => c.diagnostico || null));
  } else if (tipo === 'mg') {
    aoReceberMg(i, dados);
  } else if (tipo === 'minigame') {
    window.central.salvarDebugMinigame({ conta: i, ...dados });
  } else if (tipo === 'log') {
    adicionarLog(i, dados);
    if (['disparo', 'comprado', 'recusado', 'agendado'].includes(dados.nivel)) {
      conta.ultimoSniper = dados;
      pedirDashboard();
    }
  } else if (tipo === 'reivindicar') {
    // Árbitro entre as contas: TODAS as contas participam dos anúncios e sorteios juntas
    // para maximizar as chances de vitória.
    const corte = Date.now() - 10 * 60_000;
    for (const [id, r] of reivindicados) if (r.em < corte) reivindicados.delete(id);
    const dono = reivindicados.get(dados.id);
    const permiteMultiplo = config.sniper?.mesmoSorteio !== false;
    if (!dono) reivindicados.set(dados.id, { conta: i, em: Date.now() });

    // Libera a compra para a conta solicitante (ok: true)
    conta.webview.send('central', { tipo: 'reivindicacao', id: dados.id, ok: true });

    // Compartilhamento em tempo real do anúncio com as outras contas ativas:
    // Se uma conta detectou uma oferta ou sorteio, replica imediatamente para as outras contas
    // avaliarem contra suas próprias regras e entrarem juntas sem depender do timer de varredura!
    if (dados.an && permiteMultiplo) {
      contas.forEach((outra, idx) => {
        if (idx !== i && outra.pronta && config.sniper?.contas?.[idx]?.ativo) {
          outra.webview.send('central', { tipo: 'avaliarAnuncio', anuncio: dados.an });
        }
      });
    }
  } else if (tipo === 'comprado') {
    const regras = config.sniper.contas[i].regras.map((r) =>
      r.id === dados.regraId ? { ...r, compradas: (r.compradas || 0) + (dados.qtd || 1) } : r);
    salvarConta(i, { regras }).then(() => { desenharRegras(); enviarSniper(); });
    const ehPokemon = Boolean(dados.speciesId || dados.tipo === 'pokemon' || dados.alvo === 'pokemon');
    const deveNotificar = ehPokemon || itemCasouComRegras(dados.nome, dados.itemId, i);
    if (deveNotificar) {
      window.Sons?.tocarSom('sniper');
      const contaNome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
      const desc = dados.nome || (ehPokemon ? 'Pokémon' : 'Item');
      dispararNotificacao({
        titulo: `💰 Compra Realizada! (${contaNome})`,
        corpo: `Conta: ${contaNome} | Comprou ${desc} no mercado com sucesso!`,
        tag: `compra_${dados.id || Date.now()}`,
        focar: 'sniper'
      });
    }
  } else if (tipo === 'lives') {
    // Lives desativadas para economizar CPU/RAM
  }
}

function atualizarResumo() {
  const r = $('#resumo-contas');
  if (r) {
    r.replaceChildren(...contas.map((c, i) =>
      el('span', {}, el('span', { class: 'ponto' + (c.estado && c.estado.conectado ? ' on' : '') }), config.contas[i].nome)));
  }
  desenharDockContas();
}

// ------------------------------------------------------------------ Dashboard

// Ícones carregados do próprio site do jogo (não vão junto com o app).
const ICONE = {
  ouro: 'https://pokeidle.io/assets/site/assets/ui/moeda-ouro.png',
  gema: 'https://pokeidle.io/img/moeda-gema.png',
  diamante: 'https://pokeidle.io/img/moeda-diamante.png',
  xp: 'https://pokeidle.io/assets/site/assets/loja/exp.png',
  shiny: 'https://pokeidle.io/assets/site/assets/loja/shinysecretlure.png',
  bola: 'https://pokeidle.io/assets/site/assets/ui/ball-ultra.png',
  abate: 'https://pokeidle.io/assets/site/assets/ui/trofeu-1.png',
  boss: 'https://pokeidle.io/assets/site/assets/items/bronze_boss_token.png',
  chave: 'https://pokeidle.io/img/itens/fragmento-chave.png',
  shinyStone: 'https://pokeidle.io/img/itens/shiny-stone.png',
  bike: 'https://pokeidle.io/img/itens/fragmento-bicicleta.png',
  ovoShiny: 'https://pokeidle.io/img/itens/fragmento-ovo-shiny.png',
  mystic: 'https://pokeidle.io/img/itens/mystic-ticket.png',
  sniper: 'https://pokeidle.io/img/ball-beast.png',
  pocao: 'https://pokeidle.io/img/itens/golden-potion.png',
  vip: 'https://pokeidle.io/assets/site/assets/loja/vip.png',
  loot: 'https://pokeidle.io/assets/site/assets/loja/loot.png',
  captura: 'https://pokeidle.io/assets/site/assets/loja/catch.png',
  boost: 'https://pokeidle.io/assets/site/assets/loja/boost.png'
};

// Cada buff ativo vira um selo: ícone da loja do jogo, o % dele no XP (quando mexe no XP) e o tempo que falta.
const ICONE_DO_BUFF = { vip: 'vip', xp: 'xp', pokexp: 'xp', loot: 'loot', captura: 'captura', shiny: 'shiny' };
function descreverBuff(b, agoraServidor) {
  const pct = (m) => (Number(m) > 1 ? `+${(Math.round((Number(m) - 1) * 1000) / 10).toLocaleString('pt-BR')}%` : '');
  let efeito = '';
  if (b.tr && b.pk && Math.abs(b.tr - b.pk) > 1e-6) efeito = b.tr > 1 ? `${pct(b.tr)} / pk ${pct(b.pk)}` : `pk ${pct(b.pk)}`;
  else efeito = pct(b.tr || b.pk);
  if (b.id === 'atrasados' && b.tr) efeito = `×${b.tr}`;
  if (b.efeitoTexto) efeito = b.efeitoTexto;
  if (b.id === 'twitch' && b.lives > 1) efeito += ` (${b.lives} lives)`;

  let falta = '';
  if (b.ate) {
    const ms = b.ate - agoraServidor;
    if (ms > 5 * 365 * 86_400_000) falta = 'permanente';
    else if (ms > 86_400_000) falta = `${Math.floor(ms / 86_400_000)}d`;
    else if (ms > 3_600_000) falta = `${Math.floor(ms / 3_600_000)}h${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0')}`;
    else if (ms > 0) falta = `${Math.ceil(ms / 60_000)}min`;
  }
  const classe = b.id === 'vip' ? 'vip' : b.id === 'twitch' ? 'twitch' : String(b.id).startsWith('kick') ? 'kick' : '';
  const glifo = () => (classe === 'twitch' || classe === 'kick'
    ? el('span', { class: 'glifo' }, classe === 'twitch' ? 'T' : 'K')
    : ICONE_DO_BUFF[b.id] ? ico(ICONE_DO_BUFF[b.id], 'ico-buff') : ico('boost', 'ico-buff'));
  return { efeito, falta, classe, glifo, resta: b.ate ? b.ate - agoraServidor : Infinity };
}
function seloBuff(b, agoraServidor) {
  const { efeito, falta, classe, glifo } = descreverBuff(b, agoraServidor);
  return el('span', { class: 'buff ' + classe, title: [b.rotulo, efeito, falta].filter(Boolean).join(' · ') },
    glifo(), el('span', {}, b.rotulo), efeito ? el('b', { class: 'efeito' }, efeito) : null, falta ? el('small', {}, falta) : null);
}

// Bônus da mesma origem (os resgates da Kick, a guild e o boost da guild) viram um selo só;
// passando o mouse aparece a lista com cada um, o efeito e o tempo que falta.
const GRUPO_DO_BUFF = (id) => (String(id).startsWith('kick') ? 'kick' : id === 'guild' || id === 'guildBoost' ? 'guild' : null);
const NOME_DO_GRUPO = { kick: 'Kick', guild: 'Guild' };
function selosDeBuffs(itens, agoraServidor) {
  const grupos = new Map();
  const ordem = [];
  for (const b of itens) {
    const g = GRUPO_DO_BUFF(b.id);
    if (!g) { ordem.push(b); continue; }
    if (!grupos.has(g)) { grupos.set(g, []); ordem.push(g); }
    grupos.get(g).push(b);
  }
  return ordem.map((x) => {
    if (typeof x !== 'string') return seloBuff(x, agoraServidor);
    const lista = grupos.get(x);
    if (lista.length === 1) return seloBuff(lista[0], agoraServidor);
    const desc = lista.map((b) => ({ b, ...descreverBuff(b, agoraServidor) }));
    const efeitos = [...new Set(desc.map((d) => d.efeito).filter(Boolean))];
    const menor = desc.reduce((a, d) => (d.resta < a.resta ? d : a));
    const selo = el('span', { class: 'buff grupo tem-dica ' + desc[0].classe },
      desc[0].glifo(), el('span', {}, NOME_DO_GRUPO[x]),
      el('b', { class: 'efeito' }, efeitos.length === 1 ? `${efeitos[0]} ×${lista.length}` : `${lista.length} bônus`),
      menor.falta ? el('small', {}, menor.falta) : null);
    selo._dica = { titulo: `${NOME_DO_GRUPO[x]} · ${lista.length} bônus ativos`, linhas: desc.map((d) => [d.b.rotulo, d.efeito, d.falta]) };
    return selo;
  });
}

// Dica flutuante dos selos agrupados: fica no body (não é cortada pelo painel) e sobrevive ao redesenho do painel.
const dicaBuff = { el: null, x: 0, y: 0 };
function mostrarDicaBuff(alvo) {
  if (!dicaBuff.el) { dicaBuff.el = el('div', { class: 'dica-buff' }); document.body.append(dicaBuff.el); }
  const d = dicaBuff.el;
  if (!alvo || !alvo._dica) { d.style.display = 'none'; return; }
  d.replaceChildren(el('b', {}, alvo._dica.titulo),
    ...alvo._dica.linhas.map(([r, e, f]) => el('div', { class: 'linha' }, el('span', {}, r), el('b', {}, e || ''), el('small', {}, f || ''))));
  d.style.display = 'block';
  const r = alvo.getBoundingClientRect();
  const larg = d.offsetWidth; const alt = d.offsetHeight;
  d.style.left = `${Math.max(6, Math.min(r.left, innerWidth - larg - 6))}px`;
  d.style.top = `${r.bottom + 6 + alt > innerHeight ? r.top - alt - 6 : r.bottom + 6}px`;
}
document.addEventListener('mousemove', (ev) => {
  dicaBuff.x = ev.clientX; dicaBuff.y = ev.clientY;
  mostrarDicaBuff(ev.target.closest && ev.target.closest('.tem-dica'));
});
// Depois de redesenhar o painel o selo é outro elemento: reaponta a dica para o que está sob o mouse.
function reapontarDicaBuff() {
  if (!dicaBuff.el || dicaBuff.el.style.display === 'none') return;
  const sob = document.elementFromPoint(dicaBuff.x, dicaBuff.y);
  mostrarDicaBuff(sob && sob.closest('.tem-dica'));
}
const ICONE_BOLA = {
  1: 'https://pokeidle.io/assets/site/assets/ui/ball-poke.png',
  2: 'https://pokeidle.io/assets/site/assets/ui/ball-great.png',
  3: 'https://pokeidle.io/img/ball-super.png',
  4: 'https://pokeidle.io/assets/site/assets/ui/ball-ultra.png',
  5: 'https://pokeidle.io/img/ball-beast.png'
};
const ico = (nome, classe = 'ico') => el('img', { class: classe, src: ICONE[nome], alt: '', draggable: 'false' });

const DROPS = [
  ['boss', 'Boss Token'], ['chave', 'Frag. Chave'], ['shinyStone', 'Frag. Shiny Stone'],
  ['bike', 'Frag. Bicicleta'], ['ovoShiny', 'Frag. Ovo Shiny'], ['mystic', 'Mystic Ticket']
];
const curto = (n) => {
  if (typeof n !== 'number' || n < 0) return '—';
  if (n >= 1e9) return (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'B';
  if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M';
  if (n >= 1e4) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
  return n.toLocaleString('pt-BR');
};
const curtoMoeda = (n) => {
  if (typeof n !== 'number' || !isFinite(n)) return '—';
  const sinal = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e9) return sinal + (abs / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'B';
  if (abs >= 1e6) return sinal + (abs / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M';
  if (abs >= 1e4) return sinal + (abs / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
  return sinal + abs.toLocaleString('pt-BR');
};
// Taxa por hora: null = menos de 30 s de dados ainda.
const taxa = (n, online) => (!online ? '—' : n == null ? 'calculando…' : curto(n) + '/h');
const duracao = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

let dashboardPendente = false;
function pedirDashboard() {
  if (dashboardPendente) return;
  dashboardPendente = true;
  requestAnimationFrame(() => { dashboardPendente = false; desenharDashboard(); desenharCaptura(); reapontarDicaBuff(); });
}

function kpi(icone, rotulo, valor, extra, classe = '') {
  return el('div', { class: 'kpi ' + classe },
    icone ? ico(icone, 'ico-kpi') : null,
    el('div', { class: 'kpi-txt' }, el('small', {}, rotulo), el('b', {}, valor), extra ? el('span', {}, extra) : null));
}

function desenharDashboard() {
  if (!$('#vista-dashboard')?.classList.contains('ativa')) return;
  const est = contas.map((c) => c.estado || {});

  $('#cartoes-contas').replaceChildren(...contas.map((c, i) => {
    const e = est[i];
    const t = e.tel || {};
    const at = t.ativo || {};
    const stq = t.estoque || {};
    const nome = config.contas[i].nome;
    const sniper = config.sniper.contas[i];
    const ult = c.ultimoSniper;
    const on = Boolean(e.conectado);
    const pctHp = at.hp != null && at.hpMax ? Math.max(0, Math.min(100, Math.round((at.hp / at.hpMax) * 100))) : null;

    // O sprite é um <img> fixo por conta: o laço de animação troca só o src dele.
    if (!c.spriteEl) c.spriteEl = el('img', { class: 'sprite', alt: '', draggable: 'false' });
    // A cena é o destaque do cartão: o pokémon em campo, com a hunt numa placa e o tempo de sessão por cima.
    const cena = el('div', { class: 'cena' + (at.shiny ? ' shiny' : '') },
      c.sprite && c.sprite.quadros.length ? c.spriteEl : el('span', { class: 'sem-sprite' }, on ? '…' : '—'),
      el('span', { class: 'cena-tempo', title: 'Tempo desta sessão' }, '⏱ ', on && t.inicio ? duracao(Date.now() - t.inicio) : '—'),
      el('span', { class: 'cena-hunt', title: t.hunt || 'sem hunt' }, '📍 ', t.hunt || 'sem hunt'));

    const iconeBola = stq.bola ? el('img', { class: 'ico-kpi', src: ICONE_BOLA[stq.bola.id] || ICONE.bola, alt: '' }) : ico('bola', 'ico-kpi');
    const caixa = (icone, rotulo, valor, classe = '', extra = null) =>
      el('div', { class: 'kpi ' + classe }, icone,
        el('div', { class: 'kpi-txt' }, el('small', {}, rotulo),
          // "29,18M/h": o número grande e o "/h" pequeno ao lado.
          el('b', {}, typeof valor === 'string' && valor.endsWith('/h') ? [valor.slice(0, -2), el('small', {}, '/h')] : valor),
          extra ? el('span', { class: 'kpi-extra' }, extra) : null));
    // Gasto da sessão em destaque; o estoque fica como lembrete (vermelho quando está acabando).
    const gs = t.gastos || {};
    const restam = (x, limite) => x ? el('span', { class: x.qtd < limite ? 'acabando' : '' }, `${x.nome} · restam ${fmt(x.qtd)}`) : null;

    const drops = DROPS.map(([k, rotulo]) => {
      const n = (t.drops && t.drops[k]) || 0;
      return el('div', { class: 'mini' + (n ? ' tem' : ''), title: rotulo }, ico(k, 'ico-drop'), el('b', {}, String(n)));
    });
    drops.push(
      el('div', { class: 'mini' + (t.shiniesVistos ? ' tem' : ''), title: 'Shinies vistos' }, ico('shiny', 'ico-drop'), el('b', {}, String(t.shiniesVistos || 0))),
      el('div', { class: 'mini' + (t.shiniesCapturados ? ' tem shiny' : ''), title: 'Shinies capturados' }, ico('bola', 'ico-drop'), el('b', {}, String(t.shiniesCapturados || 0))));

    const tc = config.topCatch?.contas?.[i];
    const totalTc = tc && tc.capturados ? Object.keys(tc.capturados).length : 0;
    if (totalTc > 0 || (tc && tc.ativo)) {
      drops.push(
        el('div', { class: 'mini tem tc-badge' + (tc && tc.ativo ? ' tc-ativo' : ''), title: `Top Catch Semanal: ${totalTc} espécies capturadas` },
          '🏆', el('b', {}, String(totalTc)))
      );
    }

    const bf = t.buffs;
    const pctXp = (m) => `+${(Math.round((m - 1) * 1000) / 10).toLocaleString('pt-BR')}%`;
    // Os bônus que mexem no XP (VIP, boosts, Twitch, Kick XP, guild, evento…) ficam dentro do selo XP;
    // passando o mouse nele aparece cada um com o % e o tempo que falta. Os outros seguem como selos.
    const agoraBf = bf ? bf.agoraServidor + (Date.now() - (e.recebidoEm || Date.now())) : Date.now();
    const itensBf = (bf && bf.itens) || [];
    const ehDeXp = (b) => !b.efeitoTexto && (Number(b.tr) > 1 || Number(b.pk) > 1);
    const deXp = itensBf.filter(ehDeXp);
    const outros = itensBf.filter((b) => !ehDeXp(b));
    const seloXp = el('span', { class: 'buff-xp' + (deXp.length ? ' tem-dica' : '') + (bf && bf.xpTr > 1 ? '' : ' neutro'), title: deXp.length ? null : 'Bônus de XP total (o mesmo do jogo)' }, 'XP ',
      el('b', {}, bf && bf.xpTr ? pctXp(bf.xpTr) : on ? '…' : '—'),
      bf && bf.xpPk && Math.abs(bf.xpPk - bf.xpTr) > 1e-6 ? el('small', {}, ` / pokémon ${pctXp(bf.xpPk)}`) : null,
      deXp.length ? el('small', {}, ` · ${deXp.length} bônus ▾`) : null);
    if (deXp.length) {
      seloXp._dica = {
        titulo: `XP total ${pctXp(bf.xpTr || 1)}` + (bf.xpPk && Math.abs(bf.xpPk - bf.xpTr) > 1e-6 ? ` · pokémon ${pctXp(bf.xpPk)}` : ''),
        linhas: deXp.map((b) => { const d = descreverBuff(b, agoraBf); return [b.rotulo, d.efeito, d.falta]; })
      };
    }
    const faixaBuffs = el('div', { class: 'dash-buffs' }, seloXp,
      ...(outros.length ? selosDeBuffs(outros, agoraBf)
        : deXp.length ? [] : [el('span', { class: 'sem-buff' }, on ? 'nenhum buff ativo' : '')]));

    return el('div', { class: 'cartao-dash' + (on ? '' : ' off') },
      el('div', { class: 'dash-topo' },
        el('div', { class: 'avatar' }, (t.nick || nome).charAt(0).toUpperCase()),
        el('div', { class: 'dash-nome' },
          el('b', {}, t.nick || nome),
          el('div', { class: 'selos' },
            el('span', { class: 'status ' + (on ? 'on' : 'off') }, on ? 'Online' : 'Offline'),
            t.nivel != null ? el('span', { class: 'selo-nv' }, `Treinador Nv ${fmt(t.nivel)}`) : null,
            t.nick && nome !== t.nick ? el('span', { class: 'selo-nv' }, nome) : null)),
        el('span', { class: 'saldos' },
          el('span', { class: 'pilula', title: 'Ouro' }, ico('ouro'), curto(e.gold)),
          el('span', { class: 'pilula', title: 'Gemas' }, ico('gema'), curto(e.gemas))),
        el('button', { class: 'redondo', title: 'Ver o jogo desta conta', 'aria-label': 'Ver o jogo desta conta', onclick: () => verJogo(i) }, '↗')),

      faixaBuffs,

      el('div', { class: 'dash-corpo' },
        cena,
        el('div', { class: 'dash-info' },
          el('div', { class: 'pk-linha' },
            el('b', { class: 'pk-nome' }, at.nome || (on ? 'Pokémon em campo' : '—')),
            el('span', { class: 'pk-nv' }, at.nivel != null ? `Nv. ${fmt(at.nivel)}` : '')),
          el('div', { class: 'hp' },
            el('small', {}, 'HP'),
            el('div', { class: 'barra' }, el('div', { class: 'cheio' + (pctHp != null && pctHp < 30 ? ' baixo' : ''), style: `width:${pctHp ?? 0}%` })),
            el('small', {}, pctHp != null ? `${pctHp}%` : '—')),
          el('div', { class: 'dash-taxas' },
            caixa(ico('xp', 'ico-kpi'), 'XP/h', taxa(t.xpH, on)),
            caixa(ico('ouro', 'ico-kpi'), 'Gold/h', taxa(t.goldH, on)),
            caixa(ico('pocao', 'ico-kpi'), 'Poções gastas', on ? fmt(gs.pocoes || 0) : '—', stq.pocao && stq.pocao.qtd < 20 ? 'alerta' : '',
              restam(stq.pocao, 20)),
            caixa(iconeBola, 'Bolas gastas', on ? fmt(gs.bolas || 0) : '—', stq.bola && stq.bola.qtd < 50 ? 'alerta' : '',
              restam(stq.bola, 50))))),

      el('div', { class: 'dash-drops' }, ...drops),

      el('div', { class: 'dash-sniper' },
        el('span', { class: 'sniper-mini' + (sniper.ativo ? ' on' : '') }, ico('sniper'),
          sniper.ativo ? `Sniper ligado · ${e.agendados || 0} na fila` : 'Sniper desligado'),
        ult ? el('span', { class: 'dash-ultimo ' + ult.nivel, title: ult.msg }, ult.msg) : el('span', { class: 'dash-ultimo' }),
        el('button', { class: 'discreto', title: 'Zera os contadores desta sessão', onclick: () => c.pronta && c.webview.send('central', { tipo: 'resetSessao' }) }, 'Zerar')));
  }));
}

// O pokémon do Dashboard: a imagem nossa (Pokédex, nº 1 a 1025, normal ou shiny) quando existe;
// senão o sprite do próprio jogo, que cobre as variantes de Outland, as cópias de Orre e o que o jogo
// adicionar depois. Sem internet também fica o do jogo.
const spritesNossos = new Map(); // "dex:s" -> Promise<dataURL|null>
function dexDoSprite(d) {
  const id = Number(d.especieId);
  if (id >= 1 && id <= 1025) return id;
  const look = Number(d.looktype) - 60000;
  return !d.especieId && look >= 1 && look <= 1025 ? look : null;
}
// A imagem da Pokédex tem muita margem transparente: corta para o pokémon ocupar a cena inteira.
async function apararSprite(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = el('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width; let y0 = c.height; let x1 = -1; let y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (px[(y * c.width + x) * 4 + 3] < 8) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const out = el('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
function spriteNosso(dex, shiny) {
  const k = `${dex}:${shiny ? 's' : ''}`;
  if (!spritesNossos.has(k)) {
    spritesNossos.set(k, window.central.spriteNosso(dex, shiny)
      .then((url) => (url ? apararSprite(url) : null))
      .catch(() => null));
  }
  return spritesNossos.get(k);
}
function receberSprite(conta, dados) {
  conta.spritePedido = dados;
  const usar = (s) => {
    if (conta.spritePedido !== dados) return; // já trocou de pokémon
    conta.sprite = s;
    conta.spriteQuadro = 0;
    if (conta.spriteEl && s.quadros.length) conta.spriteEl.src = s.quadros[0];
    if (conta.spriteEl) conta.spriteEl.classList.toggle('do-jogo', !s.nosso);
    pedirDashboard();
  };
  const dex = dexDoSprite(dados);
  if (!dex) return usar(dados);
  spriteNosso(dex, dados.shiny).then((url) => usar(url ? { ...dados, quadros: [url], nosso: true } : dados));
}

// Anima os sprites do Dashboard no mesmo ritmo do jogo (220 ms por quadro), apenas com o Dashboard ativo.
setInterval(() => {
  if (!$('#vista-dashboard')?.classList.contains('ativa')) return;
  for (const c of contas) {
    if (!c.sprite || !c.sprite.quadros.length || !c.spriteEl) continue;
    c.spriteQuadro = ((c.spriteQuadro || 0) + 1) % c.sprite.quadros.length;
    c.spriteEl.src = c.sprite.quadros[c.spriteQuadro];
  }
}, 220);

function verJogo(i) {
  irPara('contas');
  $('#grade').classList.add('solo');
  contas.forEach((c, j) => c.el.classList.toggle('foco', j === i));
  garantirVerificacao();
}

// ------------------------------------------------------------------ Catálogo de itens do RMT

const catalogo = { base: [], nossos: [], pronto: false, lista: [], aba: 'todos', ao: null, selecionados: new Map(), todos: false };

// O mesmo caminho que o jogo monta para o ícone de um item.
function iconeDoItem(icon) {
  const i = String(icon || '');
  if (!i) return '';
  if (i.startsWith('/img/')) return 'https://pokeidle.io' + i;
  if (i.startsWith('/assets/site/')) return 'https://pokeidle.io' + i;
  if (i.startsWith('/assets/')) return 'https://pokeidle.io/assets/site' + i;
  if (i.startsWith('site/assets/')) return 'https://pokeidle.io/assets/' + i;
  return 'https://pokeidle.io/assets/site/assets/items/' + i;
}

// O que o Mercado da Comunidade aceita (Wiki): pedras, TMs, tickets, Boss Token, Mega Stones,
// fragmentos, Ovo Shiny, casas, bicicletas e caixas. Loot de pokémon e consumíveis de loja não vão.
const FORA_DO_RMT = /potion|revive|escape rope|exp\.? share|name tag|chocadeira|absorb bulb|beast ball|mystery egg|skin|pacote|ficha pvp/i;
function grupoDoItem(it) {
  const n = it.name.toLowerCase();
  if (/mega/.test(n) && /stone/.test(n)) return 'mega';
  if (/boss.*frag|frag.*boss|fragment|fragmento|piece|pedaço/.test(n)) return 'fragmentos';
  if (/boss.*token|token.*boss|ticket|token/.test(n)) return 'tickets';
  if (/tm disk|tm piece|disk piece/.test(n) || it.category === 'tm') return 'tm';
  if (/shiny stone/.test(n)) return 'shiny';
  if (it.category === 'stone' || /stone$/.test(n)) return 'pedras';
  if (/ovo|egg/.test(n)) return 'ovos';
  if (/casa|house|bicicleta|bike|caixa|box/.test(n)) return 'pecas';
  return 'outros';
}
const GRUPOS = [
  ['todos', 'Todos'], ['pedras', 'Pedras'], ['shiny', 'Shiny Stones'], ['mega', 'Mega Stones'], ['tm', 'TM'],
  ['fragmentos', 'Fragmentos'], ['tickets', 'Tickets'], ['ovos', 'Ovos'], ['pecas', 'Casas e bikes'], ['outros', 'Outros']
];

// Itens garantidos no catálogo (Boss Tokens e Fragmentos de Boss Token)
const ITENS_GARANTIDOS_RMT = [
  { id: 91001, name: 'Fragmento de Boss Token', icon: 'boss_token_fragment.png', category: 'fragment' },
  { id: 91002, name: 'Boss Token Fragment', icon: 'boss_token_fragment.png', category: 'fragment' },
  { id: 91003, name: 'Bronze Boss Token', icon: 'bronze_boss_token.png', category: 'ticket' },
  { id: 91004, name: 'Silver Boss Token', icon: 'silver_boss_token.png', category: 'ticket' },
  { id: 91005, name: 'Gold Boss Token', icon: 'gold_boss_token.png', category: 'ticket' },
  { id: 91006, name: 'Platinum Boss Token', icon: 'platinum_boss_token.png', category: 'ticket' },
  { id: 91007, name: 'Diamond Boss Token', icon: 'diamond_boss_token.png', category: 'ticket' }
];

async function carregarCatalogo() {
  if (catalogo.pronto) return;
  const { base, nossos } = await window.central.catalogo();
  catalogo.base = base || [];
  if (!catalogo.nossos.length) catalogo.nossos = nossos || [];
  const vistos = new Set();
  const lista = [];
  const juntar = (it, origem) => {
    if (!it || !it.id || !it.name || vistos.has(it.id)) return;
    if (FORA_DO_RMT.test(it.name)) return;
    // Permite pedras, TMs, fragmentos, tickets, mega stones, etc.
    if (origem === 'base' && grupoDoItem(it) === 'outros' && !['stone', 'tm'].includes(it.category)) return;
    vistos.add(it.id);
    lista.push({ id: it.id, name: it.name, icone: iconeDoItem(it.icon), grupo: grupoDoItem(it) });
  };
  for (const it of catalogo.nossos) juntar(it, 'nossos');
  for (const it of catalogo.base) juntar(it, 'base');
  for (const it of ITENS_GARANTIDOS_RMT) juntar(it, 'garantidos');
  lista.sort((a, b) => a.name.localeCompare(b.name));
  catalogo.lista = lista;
  catalogo.pronto = true;
  if (celularLigado) enviarCatalogoCelular();
}

function desenharCatalogo() {
  const busca = $('#catalogo-busca').value.trim().toLowerCase();
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));

  // Atualiza botão Todos os Itens
  const btnTodos = $('#catalogo-selecionar-todos');
  if (btnTodos) {
    btnTodos.classList.toggle('ativa', catalogo.todos);
    btnTodos.textContent = catalogo.todos ? '⭐ Todos os Itens (Ativo)' : '⭐ Todos os Itens';
  }

  // Atualiza botão Confirmar e contador
  const qtdSel = catalogo.todos ? 'Todos' : catalogo.selecionados.size;
  const qtdSpan = $('#catalogo-qtd-sel');
  if (qtdSpan) qtdSpan.textContent = String(qtdSel);

  // Barra de seleção com chips
  const barraSel = $('#catalogo-barra-sel');
  const badgeSel = $('#catalogo-contagem-badge');
  const chipsSel = $('#catalogo-chips-sel');
  if (barraSel && chipsSel) {
    if (catalogo.todos) {
      barraSel.hidden = false;
      if (badgeSel) badgeSel.textContent = 'Todos os Itens do RMT';
      chipsSel.replaceChildren(el('span', { class: 'chip-item-escolhido chip-todos' }, '⭐ Todos os Itens do RMT'));
    } else if (catalogo.selecionados.size > 0) {
      barraSel.hidden = false;
      if (badgeSel) badgeSel.textContent = String(catalogo.selecionados.size);
      chipsSel.replaceChildren(...Array.from(catalogo.selecionados.values()).map((it) =>
        el('span', { class: 'chip-item-escolhido' },
          it.icone ? el('img', { src: it.icone, alt: '' }) : null,
          it.name,
          el('button', {
            type: 'button',
            class: 'btn-remover-chip',
            title: 'Desmarcar',
            onclick: (e) => {
              e.stopPropagation();
              catalogo.selecionados.delete(it.id);
              desenharCatalogo();
            }
          }, '×')
        )
      ));
    } else {
      barraSel.hidden = true;
    }
  }

  $('#catalogo-abas').replaceChildren(...GRUPOS.map(([id, rotulo]) => {
    const n = id === 'todos' ? catalogo.lista.length : catalogo.lista.filter((it) => it.grupo === id).length;
    if (!n) return '';
    return el('button', { class: catalogo.aba === id ? 'ativa' : '', onclick: () => { catalogo.aba = id; desenharCatalogo(); } }, `${rotulo} (${n})`);
  }));

  // Toolbar de ações rápidas da categoria / filtro
  const nomeGrupo = GRUPOS.find(([id]) => id === catalogo.aba)?.[1] || 'Itens';
  const textoRotulo = busca
    ? `Busca "${busca}" (${itens.length} ${itens.length === 1 ? 'item' : 'itens'})`
    : `${nomeGrupo} (${itens.length} ${itens.length === 1 ? 'item' : 'itens'})`;
  const rotuloFiltro = $('#catalogo-rotulo-filtro');
  if (rotuloFiltro) rotuloFiltro.textContent = textoRotulo;

  const qtdVisiveisSpan = $('#catalogo-qtd-visiveis');
  if (qtdVisiveisSpan) qtdVisiveisSpan.textContent = String(itens.length);

  const btnDesmarcarVisiveis = $('#catalogo-desmarcar-visiveis');
  if (btnDesmarcarVisiveis) {
    btnDesmarcarVisiveis.textContent = catalogo.aba === 'todos' && !busca
      ? '☐ Desmarcar Todos'
      : `☐ Desmarcar ${busca ? 'Busca' : nomeGrupo}`;
  }

  const btnMarcarVisiveis = $('#catalogo-marcar-visiveis');
  if (btnMarcarVisiveis) {
    const todosVisiveisMarcados = itens.length > 0 && (catalogo.todos || itens.every((it) => catalogo.selecionados.has(it.id)));
    btnMarcarVisiveis.classList.toggle('todos-marcados', todosVisiveisMarcados);
    btnMarcarVisiveis.title = todosVisiveisMarcados
      ? `Todos os itens de ${busca ? 'Busca' : nomeGrupo} já estão marcados`
      : `Marcar todos os ${itens.length} itens de ${busca ? 'Busca' : nomeGrupo}`;
  }

  $('#catalogo-grade').replaceChildren(...itens.map((it) => {
    const marcado = catalogo.todos || catalogo.selecionados.has(it.id);
    return el('button', {
      class: 'item-rmt' + (marcado ? ' selecionado' : ''),
      title: `${it.name} (id ${it.id})`,
      onclick: () => {
        if (catalogo.todos) {
          // Estava com Todos marcado e o usuário clicou para desmarcar este item específico
          catalogo.todos = false;
          catalogo.selecionados.clear();
          for (const item of catalogo.lista) {
            if (item.id !== it.id) {
              catalogo.selecionados.set(item.id, item);
            }
          }
        } else if (catalogo.selecionados.has(it.id)) {
          catalogo.selecionados.delete(it.id);
        } else {
          catalogo.selecionados.set(it.id, it);
        }
        desenharCatalogo();
      }
    },
      it.icone ? el('img', { src: it.icone, alt: '', loading: 'lazy' }) : el('span', { class: 'sem-icone' }, '?'),
      el('span', {}, it.name)
    );
  }));

  $('#catalogo-nota').textContent = catalogo.nossos.length
    ? `${itens.length} itens disponíveis. Clique nos itens para selecionar vários ou use 'Todos os Itens'.`
    : `${itens.length} itens disponíveis no catálogo.`;
}

async function abrirCatalogo(estadoInicial, aoEscolher) {
  catalogo.ao = aoEscolher;
  await carregarCatalogo();
  catalogo.selecionados = new Map();
  catalogo.todos = false;

  if (estadoInicial) {
    if (estadoInicial.todos) {
      catalogo.todos = true;
    } else if (Array.isArray(estadoInicial.itens)) {
      for (const it of estadoInicial.itens) {
        if (it && it.id) {
          const itemCompleto = catalogo.lista.find((x) => x.id === Number(it.id)) || it;
          catalogo.selecionados.set(Number(it.id), itemCompleto);
        }
      }
    }
  }

  $('#catalogo').hidden = false;
  $('#catalogo-busca').value = '';
  desenharCatalogo();
  $('#catalogo-busca').focus();
}

function fecharCatalogo() {
  $('#catalogo').hidden = true;
}

function confirmarSelecaoCatalogo() {
  fecharCatalogo();
  if (catalogo.ao) {
    catalogo.ao({
      todos: catalogo.todos,
      itens: Array.from(catalogo.selecionados.values())
    });
  }
}

$('#catalogo-busca')?.addEventListener('input', desenharCatalogo);
$('#catalogo-fechar')?.addEventListener('click', fecharCatalogo);
$('#catalogo-confirmar')?.addEventListener('click', confirmarSelecaoCatalogo);
$('#catalogo-selecionar-todos')?.addEventListener('click', () => {
  catalogo.todos = !catalogo.todos;
  if (catalogo.todos) catalogo.selecionados.clear();
  desenharCatalogo();
});
$('#catalogo-marcar-visiveis')?.addEventListener('click', () => {
  const busca = $('#catalogo-busca').value.trim().toLowerCase();
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));

  if (catalogo.todos) return;

  for (const it of itens) {
    catalogo.selecionados.set(it.id, it);
  }
  if (catalogo.selecionados.size >= catalogo.lista.length) {
    catalogo.todos = true;
    catalogo.selecionados.clear();
  }
  desenharCatalogo();
});
$('#catalogo-desmarcar-visiveis')?.addEventListener('click', () => {
  const busca = $('#catalogo-busca').value.trim().toLowerCase();
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));

  if (catalogo.todos) {
    catalogo.todos = false;
    catalogo.selecionados.clear();
    const idsVisiveis = new Set(itens.map((x) => x.id));
    for (const item of catalogo.lista) {
      if (!idsVisiveis.has(item.id)) {
        catalogo.selecionados.set(item.id, item);
      }
    }
  } else {
    for (const it of itens) {
      catalogo.selecionados.delete(it.id);
    }
  }
  desenharCatalogo();
});
$('#catalogo-limpar-sel')?.addEventListener('click', () => {
  catalogo.todos = false;
  catalogo.selecionados.clear();
  desenharCatalogo();
});
$('#catalogo')?.addEventListener('click', (e) => { if (e.target.id === 'catalogo') fecharCatalogo(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharCatalogo(); });

// ------------------------------------------------------------------ Filtros e seletor de pokémon

// As mesmas faixas do Mercado do jogo (nomes de campo iguais aos que ele manda ao servidor).
const FAIXAS_REGRA = [
  ['Nível', 'nivelMin', 'nivelMax'], ['Potência', 'potenciaMin', 'potenciaMax'], ['IV', 'ivMin', 'ivMax'],
  ['Qualidade', 'qualidadeMin', 'qualidadeMax'], ['Nota', 'notaMin', 'notaMax']
];
const numeroOuVazio = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return String(v ?? '').trim() === '' || !isFinite(n) ? '' : n;
};
function lerFiltrosPokemon(f) {
  const r = {
    especieId: Number(f.get('especieId')) || 0,
    soShiny: f.get('soShiny') === 'on',
    soP4: f.get('soP4') === 'on',
    soP5: f.get('soP5') === 'on',
    soMega: f.get('soMega') === 'on',
    soLendario: f.get('soLendario') === 'on',
    soTmElemental: f.get('soTmElemental') === 'on',
    soTmAoe: f.get('soTmAoe') === 'on',
    semOutland: f.get('semOutland') === 'on',
    funcaoDesejada: f.get('funcaoDesejada') || '',
    notaProjetadaMin: numeroOuVazio(f.get('notaProjetadaMin')),
    ivChaveMin: numeroOuVazio(f.get('ivChaveMin')),
    ivAtkMin: numeroOuVazio(f.get('ivAtkMin')),
    ivSpeMin: numeroOuVazio(f.get('ivSpeMin')),
    ivSpAtkMin: numeroOuVazio(f.get('ivSpAtkMin')),
    ivHpMin: numeroOuVazio(f.get('ivHpMin')),
    ivDefMin: numeroOuVazio(f.get('ivDefMin')),
    ivSpDefMin: numeroOuVazio(f.get('ivSpDefMin'))
  };
  for (const [, a, b] of FAIXAS_REGRA) { r[a] = numeroOuVazio(f.get(a)); r[b] = numeroOuVazio(f.get(b)); }
  return r;
}
const temFiltroPokemon = (r) => r.soShiny || r.soP4 || r.soP5 || r.soMega || r.soLendario || r.soTmElemental || r.soTmAoe ||
  Boolean(r.funcaoDesejada) || Boolean(r.notaProjetadaMin) || Boolean(r.ivChaveMin) ||
  Boolean(r.ivAtkMin) || Boolean(r.ivSpeMin) || Boolean(r.ivSpAtkMin) || Boolean(r.ivHpMin) || Boolean(r.ivDefMin) || Boolean(r.ivSpDefMin) ||
  FAIXAS_REGRA.some(([, a, b]) => r[a] !== '' && r[a] != null && r[a] !== 0 || r[b] !== '' && r[b] != null && r[b] !== 0);

// Calcula os 2 golpes mais fortes (maior dano / STAB / potencial de hit kill) para a espécie
function obterGolpesFortes(speciesId, nivel = 100) {
  const idNum = Number(speciesId);
  const esp = especies.lista.find((x) => x.id === idNum) || {};
  const attacks = esp.attacks || [];
  if (!attacks.length) return [];
  const tiposEsp = (esp.tipos || []).map((t) => String(t).toUpperCase());
  return attacks
    .filter((a) => (Number(a.learnLevel) || 1) <= (nivel || 100) && (Number(a.power) || 0) > 0)
    .map((a) => {
      const stab = tiposEsp.includes(String(a.type).toUpperCase());
      const poderEfetivo = Math.round((Number(a.power) || 0) * (stab ? 1.5 : 1));
      return {
        ...a,
        poderEfetivo,
        stab
      };
    })
    .sort((a, b) => b.poderEfetivo - a.poderEfetivo || (b.power - a.power))
    .slice(0, 2);
}

// Lendários e míticos (Pokédex nacional, Ultra Beasts inclusive), para a aba do seletor.
const LENDARIOS = new Set([144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386,
  480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647,
  648, 649, 716, 717, 718, 719, 720, 721, 772, 773, 785, 786, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 797, 798, 799,
  800, 801, 802, 803, 804, 805, 806, 807, 808, 809, 888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905, 1001, 1002, 1003,
  1004, 1005, 1006, 1007, 1008, 1009, 1010, 1014, 1015, 1016, 1017, 1024, 1025]);
const GERACOES = [[1, 151, 'Kanto'], [152, 251, 'Johto'], [252, 386, 'Hoenn'], [387, 493, 'Sinnoh'], [494, 649, 'Unova'],
[650, 721, 'Kalos'], [722, 809, 'Alola'], [810, 905, 'Galar'], [906, 1025, 'Paldea']];
const geracaoDe = (id) => (GERACOES.find(([a, b]) => id >= a && id <= b) || [0, 0, ''])[2];

const especies = { lista: [], pronto: false, aba: 'todos', ao: null, sprites: new Map(), pedidos: new Set(), timer: null };

async function carregarEspecies() {
  if (especies.pronto) return;
  especies.lista = await window.central.especies();
  especies.pronto = especies.lista.length > 0;
}

// Sprite da espécie: pedido em lote ao processo principal (que desenha com o módulo do jogo e guarda em cache).
function spriteDaEspecie(id, classe) {
  const img = el('img', { class: classe, alt: '', 'data-especie': String(id) });
  const pronto = especies.sprites.get(id);
  if (pronto) img.src = pronto;
  else if (pronto === undefined) pedirSprite(id);
  return img;
}
function pedirSprite(id) {
  especies.pedidos.add(id);
  if (especies.timer) return;
  especies.timer = setTimeout(async () => {
    const ids = [...especies.pedidos].slice(0, 60);
    ids.forEach((x) => especies.pedidos.delete(x));
    especies.timer = null;
    const r = await window.central.sprites(ids);
    for (const x of ids) {
      const url = r[x] || null;
      especies.sprites.set(x, url);
      if (url) document.querySelectorAll(`img[data-especie="${x}"]`).forEach((i) => { i.src = url; });
      else document.querySelectorAll(`img[data-especie="${x}"]`).forEach((i) => i.classList.add('sem-sprite-img'));
    }
    if (especies.pedidos.size) pedirSprite([...especies.pedidos][0]);
  }, 120);
}

// Só pede o sprite de quem aparece na tela.
const observadorSprites = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    const id = Number(e.target.dataset.especie);
    observadorSprites.unobserve(e.target);
    if (!especies.sprites.has(id)) pedirSprite(id);
  }
}, { root: null, rootMargin: '200px' });

function desenharEspecies() {
  const busca = $('#especies-busca').value.trim().toLowerCase();
  const abas = [['todos', 'Todos'], ['lendarios', '👑 Lendários'], ...GERACOES.map(([, , g]) => [g, g])];
  const filtrar = (aba) => especies.lista.filter((e) =>
    (aba === 'todos' || (aba === 'lendarios' ? LENDARIOS.has(e.id) : geracaoDe(e.id) === aba)));
  $('#especies-abas').replaceChildren(...abas.map(([id, rotulo]) =>
    el('button', { class: especies.aba === id ? 'ativa' : '', onclick: () => { especies.aba = id; desenharEspecies(); } },
      `${rotulo} (${filtrar(id).length})`)));
  const lista = filtrar(especies.aba).filter((e) =>
    !busca || e.nome.toLowerCase().includes(busca) || String(e.id) === busca.replace('#', ''));
  $('#especies-grade').replaceChildren(...lista.map((e) => {
    const img = el('img', { alt: '', 'data-especie': String(e.id) });
    const pronto = especies.sprites.get(e.id);
    if (pronto) img.src = pronto;
    else if (pronto === null) img.classList.add('sem-sprite-img');
    else observadorSprites.observe(img);
    return el('button', {
      class: 'item-rmt especie' + (LENDARIOS.has(e.id) ? ' lendario' : ''), title: `#${e.id} ${e.nome}`,
      onclick: () => { fecharEspecies(); especies.ao && especies.ao(e); }
    },
      img, el('span', {}, el('small', {}, `#${e.id}`), e.nome));
  }));
  $('#especies-nota').textContent = especies.pronto
    ? `${lista.length} espécies. As variantes de Outland não aparecem aqui.`
    : 'Não consegui carregar a lista de espécies (sem internet?).';
}

async function abrirEspecies(aoEscolher) {
  especies.ao = aoEscolher;
  await carregarEspecies();
  $('#especies').hidden = false;
  $('#especies-busca').value = '';
  desenharEspecies();
  $('#especies-busca').focus();
}
function fecharEspecies() { $('#especies').hidden = true; }
$('#especies-busca').addEventListener('input', desenharEspecies);
$('#especies-fechar').addEventListener('click', fecharEspecies);
$('#especies-qualquer').addEventListener('click', () => { fecharEspecies(); especies.ao && especies.ao(null); });
$('#especies').addEventListener('click', (e) => { if (e.target.id === 'especies') fecharEspecies(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharEspecies(); });

// ------------------------------------------------------------------ Sugestões para aprovar

function dispararNotificacao({ titulo, corpo, tag, focar = 'sniper' }) {
  if (config.sniper && config.sniper.notificacoes === false) return;
  if (window.central?.notificar) {
    window.central.notificar({ titulo, corpo, tag, focar });
  } else if (typeof window.Notification !== 'undefined' && window.Notification.permission === 'granted') {
    try {
      const notif = new window.Notification(titulo, { body: corpo, tag });
      notif.onclick = () => {
        window.focus();
        if (focar) irPara(focar);
      };
    } catch (_) {}
  }
}

const sugestoesPendentes = []; // { conta, id, nome, itemId, preco, moeda, qtd, media, pctMedia, compravelEm, recebidaEm, offset }

function receberSugestao(i, s) {
  if (sugestoesPendentes.some((x) => x.conta === i && x.id === s.id)) return;
  sugestoesPendentes.unshift({ ...s, conta: i, recebidaEm: Date.now(), offset: Date.now() - s.agoraServidor });
  celularSujo.mercado = true;
  desenharSugestoes();

  // Ofertas de radar (Mercado) não devem disparar notificações sonoras/desktop do Sniper
  if (s.regraId === 'radar') {
    return;
  }

  const ehPokemon = Boolean((s.speciesId && Number(s.speciesId) > 0) || s.funcao || s.notaFinal || s.tipoRegra === 'pokemon');

  // Notificações na área de trabalho e sons: APENAS para Pokémon OU itens que casem com as regras ativas de itens!
  if (!ehPokemon && !itemCasouComRegras(s.nome, s.itemId, i)) {
    return;
  }

  // Alerta sonoro e notificação para a área de trabalho
  window.Sons?.tocarSom('sniper');

  const contaNome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
  const precoStr = `${Number(s.preco).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`;

  let titulo = `🛒 Pokémon Encontrado! (${contaNome})`;
  let corpo = '';
  if (ehPokemon) {
    corpo = s.resumoFormatado
      ? `${s.resumoFormatado} por ${precoStr}`
      : `${s.nome} por ${precoStr}`;
  } else {
    titulo = `🎯 Oferta no Sniper (${contaNome})`;
    const precoUnitStr = `${Number(s.preco).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`;
    const qtdNum = Number(s.qtd) || 1;
    const totalStr = `${(Number(s.preco) * qtdNum).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`;
    const pct = s.pctMedia != null ? Math.round(s.pctMedia) : null;
    const descStr = pct != null && pct < 100 ? ` — 🔥 ${100 - pct}% mais barato!` : '';
    corpo = qtdNum > 1
      ? `${qtdNum}× ${s.nome} por ${precoUnitStr} cada (Total: ${totalStr})${descStr}`
      : `${s.nome} por ${precoUnitStr}${descStr}`;
  }
  corpo += ' — Clique para abrir e comprar!';

  dispararNotificacao({
    titulo,
    corpo,
    tag: `sugestao_${s.id}`,
    focar: 'sniper'
  });
}

function resolverSugestao(s, aprovar) {
  const c = contas[s.conta];
  if (c && c.pronta) c.webview.send('central', { tipo: aprovar ? 'aprovarSugestao' : 'ignorarSugestao', id: s.id });
  const k = sugestoesPendentes.indexOf(s);
  if (k >= 0) sugestoesPendentes.splice(k, 1);
  celularSujo.mercado = true;
  desenharSugestoes();
}

function abrirDetalhesPokemon(s) {
  const modal = $('#modal-detalhes-pokemon');
  if (!modal) return;

  const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
  const notaAtual = avaliado ? avaliado.notaAtual : (Number(s.nota) || 0);
  const finalForma = avaliado?.melhorFormaFinal;
  const notaFinal = avaliado ? avaliado.notaFinal : (Number(s.notaFinal) || notaAtual);
  const funcao = s.funcao || avaliado?.funcao;

  const precoCoins = s.moeda === 'gold' ? Number(s.preco) : Number(s.preco) * (window.PokemonCalc?.COTACAO_COINS_POR_GEMA || 2_400_000);
  const estRevenda = window.PokemonCalc?.estimarValorMercado ? window.PokemonCalc.estimarValorMercado(avaliado || s, precoCoins) : null;

  const equipeConta = contas[s.conta]?.controle?.equipe || [];
  const decisaoDestino = window.PokemonCalc?.analisarDestinoPokemon ? window.PokemonCalc.analisarDestinoPokemon({
    pokemon: avaliado || s,
    equipe: equipeConta,
    margemPct: 15,
    taxaMercadoPct: window.PokemonCalc?.TAXA_MERCADO_PADRAO || 15,
    precoCompra: precoCoins,
    corteTime: 5
  }) : null;

  const golpes = obterGolpesFortes(s.speciesId, s.nivel || 100);

  // Preenche Topo
  const spriteWrap = $('#det-poke-sprite');
  if (spriteWrap) spriteWrap.replaceChildren(spriteDaEspecie(s.speciesId, 'det-poke-sprite-img'));

  const nomeEl = $('#det-poke-nome');
  if (nomeEl) {
    nomeEl.replaceChildren(
      el('span', {}, `${s.nome} #${s.speciesId}`),
      s.shiny ? el('span', { class: 'det-shiny-tag', title: 'Shiny (×3 Stats)' }, '✨ Shiny') : null
    );
  }

  const subEl = $('#det-poke-subtitulos');
  if (subEl) {
    const corConta = CORES_CONTAS[s.conta % CORES_CONTAS.length];
    const contaNome = config.contas[s.conta]?.nome || `Conta ${s.conta + 1}`;
    subEl.replaceChildren(
      el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, contaNome),
      el('span', { class: 'det-tag-nivel' }, `Nv. ${s.nivel || 1}`),
      funcao ? el('span', { class: `calc-badge-funcao funcao-${funcao.id}` }, funcao.rotulo) : null,
      el('span', { class: 'calc-badge-q' }, `Qualidade: ${(Number(s.qualidade) || 1).toFixed(3)}`),
      el('span', { class: 'calc-badge-p' }, `Potência: P${s.potencia || 1}`)
    );
  }

  // Preenche Corpo
  const corpoEl = $('#det-poke-corpo');
  if (corpoEl) {
    // 1. Projeção de Notas
    const projecaoEl = el('div', { class: 'det-secao-bloco det-bloco-projecao' },
      el('div', { class: 'det-subtitulo-secao' }, '📊 Projeção de Nota Competitiva'),
      el('div', { class: 'sug-revisao-projecao' },
        el('div', { class: 'sug-revisao-proj-col' },
          el('small', {}, 'Nota Atual'),
          el('b', {}, notaAtual.toFixed(2))
        ),
        el('span', { style: 'color: var(--texto-suave); font-weight: 700;' }, '➔'),
        el('div', { class: 'sug-revisao-proj-col', style: 'text-align: right;' },
          el('small', {}, finalForma ? `Evolução Final (${finalForma.nome})` : 'Nota Final Projetada'),
          el('b', { class: `calc-nota-destaque ${notaFinal >= 3.5 ? '' : 'reprovada'}` }, notaFinal.toFixed(2))
        )
      )
    );

    // 2. IVs Detalhados com Barras
    const ivs = s.ivs || avaliado?.ivs;
    let ivsEl = null;
    if (ivs && typeof ivs === 'object') {
      const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
      const rotulos = { hp: 'HP (Vida)', atk: 'Ataque (ATK)', def: 'Defesa (DEF)', spAtk: 'Sp. Atk (SPA)', spDef: 'Sp. Def (SPD)', speed: 'Velocidade (SPE)' };
      ivsEl = el('div', { class: 'det-secao-bloco det-bloco-ivs' },
        el('div', { class: 'det-subtitulo-secao' }, '🎯 IVs Individuais (Meta 32)'),
        el('div', { class: 'det-ivs-grade' },
          ...keys.map((k) => {
            const val = Number(ivs[k]) || 1;
            const pct = Math.min(100, Math.round((val / 32) * 100));
            return el('div', { class: `det-iv-barra-item ${val >= 32 ? 'destaque-max32' : val >= 28 ? 'destaque-top' : ''}` },
              el('div', { class: 'det-iv-barra-topo' },
                el('span', {}, rotulos[k]),
                el('b', {}, `${val}/32`)
              ),
              el('div', { class: 'det-iv-track' },
                el('div', { class: 'det-iv-fill', style: `width: ${pct}%;` })
              )
            );
          })
        )
      );
    }

    // 3. Os 2 Golpes Mais Fortes (Hit Kill)
    let golpesEl = null;
    if (golpes && golpes.length > 0) {
      golpesEl = el('div', { class: 'det-secao-bloco det-bloco-golpes' },
        el('div', { class: 'det-subtitulo-secao' }, '💥 Os 2 Golpes Mais Fortes (Potencial de Hit Kill)'),
        el('div', { class: 'det-golpes-grade' },
          ...golpes.map((g, idx) => {
            const catIco = String(g.category).toUpperCase().includes('PHYS') ? '⚔️ Físico' : '🔮 Especial';
            const tipoCor = String(g.type).toLowerCase();
            return el('div', { class: 'det-card-golpe' },
              el('div', { class: 'det-card-golpe-topo' },
                el('strong', {}, `${idx === 0 ? '🥇' : '🥈'} ${g.name}`),
                el('span', { class: `badge-tipo-pokemon tipo-${tipoCor}` }, g.type)
              ),
              el('div', { class: 'det-card-golpe-info' },
                el('span', { class: 'det-golpe-cat' }, catIco),
                el('span', { class: 'det-golpe-poder' },
                  el('b', {}, `${g.power} Poder`),
                  g.stab ? el('span', { class: 'badge-stab' }, `⚡ ${g.poderEfetivo} c/ STAB (+50%)`) : null
                ),
                el('small', { class: 'det-golpe-meta' },
                  g.learnLevel > 1 ? `Aprende no Nv. ${g.learnLevel}` : 'Golpe Inicial'
                )
              )
            );
          })
        )
      );
    } else {
      golpesEl = el('div', { class: 'det-secao-bloco det-bloco-golpes' },
        el('div', { class: 'det-subtitulo-secao' }, '💥 Golpes da Espécie'),
        el('p', { class: 'texto-suave', style: 'font-size: 11.5px; margin: 4px 0;' },
          'Dados de golpes sendo sincronizados do Pokédex.'
        )
      );
    }

    // 4. Decisão Tática: GUARDAR ou VENDER?
    let decisaoEl = null;
    if (decisaoDestino) {
      const ehManter = decisaoDestino.acao === 'MANTER';
      decisaoEl = el('div', { class: `det-secao-bloco det-bloco-decisao ${ehManter ? 'manter' : 'vender'}` },
        el('div', { class: 'det-subtitulo-secao' }, '🧠 Análise Tática da Central: O que fazer?'),
        el('div', { class: `det-decisao-banner ${ehManter ? 'manter' : 'vender'}` },
          el('div', { class: 'det-decisao-titulo' },
            ehManter ? '🛡️ GUARDAR NO TIME (Recomendado para Farm)' : '💰 VENDER NO MERCADO (Flip de Lucro)'
          ),
          el('div', { class: 'det-decisao-motivo' }, decisaoDestino.motivo)
        )
      );
    }

    // 5. Estimativa de Revenda / Flip
    let estEl = null;
    if (estRevenda) {
      let lucroTexto = '';
      if (precoCoins > 0 && estRevenda.minCoins > precoCoins) {
        const pMin = Math.round(((estRevenda.minCoins - precoCoins) / precoCoins) * 100);
        const pMax = Math.round(((estRevenda.maxCoins - precoCoins) / precoCoins) * 100);
        lucroTexto = ` (+${pMin}% a +${pMax}% de lucro projetado já com taxa)`;
      }

      estEl = el('div', { class: 'det-secao-bloco det-bloco-revenda' },
        el('div', { class: 'det-subtitulo-secao' }, '💵 Quanto consigo se for vender no mercado?'),
        el('div', { class: 'sug-revisao-estimativa-box' },
          el('div', { class: 'sug-revisao-est-topo' },
            el('span', {}, 'Faixa Estimada de Revenda:'),
            lucroTexto ? el('span', { style: 'color: #4ade80; font-weight: 700;' }, lucroTexto) : null
          ),
          el('div', { class: 'sug-revisao-est-valores' },
            el('span', { class: 'sug-revisao-est-coins' }, estRevenda.textoCoins),
            el('span', { style: 'color: var(--texto-suave); font-size: 11px;' }, 'ou'),
            el('span', { class: 'sug-revisao-est-gemas' }, estRevenda.textoGemas)
          )
        )
      );
    }

    corpoEl.replaceChildren(
      projecaoEl,
      ivsEl || '',
      golpesEl || '',
      decisaoEl || '',
      estEl || ''
    );
  }

  // Preenche Rodapé
  const precoEl = $('#det-poke-preco');
  const botoesEl = $('#det-poke-botoes');
  if (precoEl && botoesEl) {
    const falta = s.compravelEm ? s.compravelEm - (Date.now() - s.offset) : 0;
    const quando = falta > 0 ? `libera em ${Math.ceil(falta / 1000)} s (entra no sorteio)` : 'liberado para compra imediata';

    precoEl.replaceChildren(
      el('span', { class: 'det-preco-rotulo' }, 'Preço:'),
      el('b', { class: 'det-preco-valor' }, `${numBR(s.preco)} ${nomeMoeda(s.moeda)}`),
      el('small', { class: 'det-preco-tempo' }, `⏱️ ${quando}`)
    );

    botoesEl.replaceChildren(
      el('button', {
        type: 'button',
        class: 'btn-det-fechar',
        onclick: () => fecharDetalhesPokemon()
      }, 'Fechar (Esc)'),
      el('button', {
        type: 'button',
        class: 'btn-det-comprar destaque',
        onclick: () => {
          fecharDetalhesPokemon();
          resolverSugestao(s, true);
        }
      }, falta > 0 ? '🎲 Entrar no Sorteio' : '⚡ Comprar Agora')
    );
  }

  modal.hidden = false;
}

function fecharDetalhesPokemon() {
  const modal = $('#modal-detalhes-pokemon');
  if (modal) modal.hidden = true;
}

function desenharCardSugestao(s) {
  const it = catalogo.lista.find((x) => x.id === Number(s.itemId)) ||
             catalogo.lista.find((x) => x.name.toLowerCase() === String(s.nome).toLowerCase());
  const falta = s.compravelEm ? s.compravelEm - (Date.now() - s.offset) : 0;
  const quando = falta > 0 ? `libera em ${Math.ceil(falta / 1000)} s (entra no sorteio)` : 'liberado: compra na hora';
  const corConta = CORES_CONTAS[s.conta % CORES_CONTAS.length];
  const contaNome = config.contas[s.conta]?.nome || `Conta ${s.conta + 1}`;

  const ehPokemon = Boolean(Number(s.speciesId) > 0);

  // SE FOR POKÉMON: renderiza Card Compacto de Revisão (Clique abre modal completo)
  if (ehPokemon) {
    const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
    const notaAtual = avaliado ? avaliado.notaAtual : (Number(s.nota) || 0);
    const finalForma = avaliado?.melhorFormaFinal;
    const notaFinal = avaliado ? avaliado.notaFinal : (Number(s.notaFinal) || notaAtual);
    const funcao = s.funcao || avaliado?.funcao;

    const precoCoins = s.moeda === 'gold' ? Number(s.preco) : Number(s.preco) * (window.PokemonCalc?.COTACAO_COINS_POR_GEMA || 2_400_000);
    const equipeConta = contas[s.conta]?.controle?.equipe || [];
    const decisaoDestino = window.PokemonCalc?.analisarDestinoPokemon ? window.PokemonCalc.analisarDestinoPokemon({
      pokemon: avaliado || s,
      equipe: equipeConta,
      margemPct: 15,
      taxaMercadoPct: window.PokemonCalc?.TAXA_MERCADO_PADRAO || 15,
      precoCompra: precoCoins,
      corteTime: 5
    }) : null;

    // IVs Chips Compactos
    const ivs = s.ivs || avaliado?.ivs;
    let ivsEl = null;
    if (ivs && typeof ivs === 'object') {
      const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
      const rotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };
      ivsEl = el('div', { class: 'sug-revisao-ivs sug-ivs-compacto' },
        ...keys.map((k) => {
          const val = Number(ivs[k]) || 1;
          return el('div', { class: `sug-revisao-iv-chip ${val >= 32 ? 'max32' : val >= 28 ? 'top' : ''}` },
            el('span', { class: 'sug-revisao-iv-nome' }, rotulos[k]),
            el('b', {}, String(val))
          );
        })
      );
    } else if (s.ivTotal != null) {
      ivsEl = el('div', { class: 'sug-revisao-ivs sug-ivs-compacto' },
        el('div', { class: 'sug-revisao-iv-chip' },
          el('span', { class: 'sug-revisao-iv-nome' }, 'IV Total'),
          el('b', {}, `${s.ivTotal}/192`)
        )
      );
    }

    const ehManter = decisaoDestino?.acao === 'MANTER';
    const tagDecisaoEl = decisaoDestino ? el('div', { class: `sug-revisao-tag-decisao ${ehManter ? 'manter' : 'vender'}` },
      el('span', {}, ehManter ? '🛡️ GUARDAR (Upgrade Time)' : '💰 VENDER (Revenda com Lucro)')
    ) : null;

    return el('div', {
      class: 'sugestao-revisao card-sugestao-compacto',
      'data-conta': String(s.conta),
      title: 'Clique para ver detalhes táticos, golpes e análise de revenda',
      onclick: () => abrirDetalhesPokemon(s)
    },
      // Topo com sprite e identificação
      el('div', { class: 'sug-revisao-topo' },
        el('div', { class: 'sug-revisao-sprite-wrap' },
          spriteDaEspecie(s.speciesId, 'sugestao-sprite')
        ),
        el('div', { class: 'sug-revisao-ident' },
          el('div', { class: 'sug-revisao-nome-linha' },
            el('b', { class: 'sug-revisao-nome' }, `${s.nome} #${s.speciesId}`),
            s.shiny ? el('span', { title: 'Shiny (×3 Stats)' }, '✨') : null,
            el('span', { class: 'sug-revisao-nivel' }, `Nv. ${s.nivel || 1}`)
          ),
          el('div', { class: 'sug-revisao-badges' },
            el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 10px;` }, contaNome),
            funcao ? el('span', { class: `calc-badge-funcao funcao-${funcao.id}`, style: 'font-size: 10px; padding: 1px 6px;' }, funcao.rotulo) : null,
            el('span', { class: 'calc-badge-q', style: 'font-size: 10px;' }, `Q: ${(Number(s.qualidade) || 1).toFixed(3)}`),
            el('span', { class: 'calc-badge-p', style: 'font-size: 10px;' }, `P${s.potencia || 1}`)
          )
        )
      ),

      // Projeção
      el('div', { class: 'sug-revisao-projecao' },
        el('div', { class: 'sug-revisao-proj-col' },
          el('small', {}, 'Nota Atual'),
          el('b', {}, notaAtual.toFixed(2))
        ),
        el('span', { style: 'color: var(--texto-suave); font-weight: 700;' }, '➔'),
        el('div', { class: 'sug-revisao-proj-col', style: 'text-align: right;' },
          el('small', {}, finalForma ? `Evolução (${finalForma.nome})` : 'Nota Final'),
          el('b', { class: `calc-nota-destaque ${notaFinal >= 3.5 ? '' : 'reprovada'}` }, notaFinal.toFixed(2))
        )
      ),

      // IVs
      ivsEl,

      // Selo rápido de Decisão Tática
      tagDecisaoEl,

      // Dica visual para clique
      el('div', { class: 'sug-dica-clique' }, '🔍 Clique no card para ver golpes, time e revenda'),

      // Rodapé com preço e botões
      el('div', { class: 'sug-revisao-rodape' },
        el('div', { class: 'sug-revisao-preco-box' },
          el('small', { class: 'sug-revisao-preco-label' }, quando),
          el('b', { class: 'sug-revisao-preco-val' }, `${Number(s.preco).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`)
        ),
        el('div', { class: 'sug-revisao-botoes' },
          el('button', {
            type: 'button',
            class: 'sug-revisao-btn-comprar',
            onclick: (e) => {
              e.stopPropagation();
              resolverSugestao(s, true);
            }
          }, falta > 0 ? '🎲 Entrar' : '🛒 Comprar'),
          el('button', {
            type: 'button',
            class: 'sug-revisao-btn-ignorar',
            onclick: (e) => {
              e.stopPropagation();
              resolverSugestao(s, false);
            }
          }, 'Ignorar')
        )
      )
    );
  }

  // SE FOR ITEM: card moderno de item
  let iconeEl;
  if (it && it.icone) {
    iconeEl = el('img', { src: it.icone, alt: '', class: 'sugestao-item-icone' });
  } else {
    let emoji = '🎒';
    const nl = String(s.nome || '').toLowerCase();
    if (nl.includes('token') || nl.includes('boss')) emoji = '🎫';
    else if (nl.includes('fragment')) emoji = '🧩';
    else if (nl.includes('stone') || nl.includes('pedra')) emoji = '🪨';
    else if (nl.includes('ball') || nl.includes('bola')) emoji = '🔴';
    iconeEl = el('div', { class: 'sugestao-item-sem-icone' }, emoji);
  }

  const precoUnitario = Number(s.preco) || 0;
  const qtd = Number(s.qtd) || 1;
  const precoTotal = precoUnitario * qtd;
  const moedaNome = s.moeda === 'orb' ? 'Gemas' : 'Coins';

  const precoUnitFormatado = `${precoUnitario.toLocaleString('pt-BR')} ${moedaNome}`;
  const precoTotalFormatado = `${precoTotal.toLocaleString('pt-BR')} ${moedaNome}`;

  // Desconto vs média de 7 dias
  const pct = s.pctMedia != null ? Math.round(s.pctMedia) : null;
  let descontoBadge = null;
  if (pct != null) {
    const economiaPct = 100 - pct;
    if (economiaPct > 0) {
      descontoBadge = el('span', { class: `badge-desconto-item ${economiaPct >= 50 ? 'super-desconto' : ''}` },
        `🔥 ${economiaPct}% mais barato (-${economiaPct}% OFF)`);
    } else if (economiaPct < 0) {
      descontoBadge = el('span', { class: 'badge-desconto-item acima-media' },
        `⚠️ ${Math.abs(economiaPct)}% acima da média`);
    } else {
      descontoBadge = el('span', { class: 'badge-desconto-item' }, 'Preço na média');
    }
  }

  return el('div', { class: 'sugestao sugestao-item-card', 'data-conta': String(s.conta) },
    el('div', { class: 'sug-item-topo' },
      el('div', { class: 'sug-item-ico-wrap' }, iconeEl),
      el('div', { class: 'sug-item-titulos' },
        el('div', { class: 'sug-item-nome-linha' },
          el('b', { class: 'sug-item-nome' }, `${qtd > 1 ? qtd + '× ' : ''}${s.nome}`),
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, contaNome)
        ),
        el('div', { class: 'sug-item-sub' },
          el('span', { class: 'sug-origem-badge' }, s.regraId === 'radar' ? '📡 Radar' : '🎯 Sniper'),
          el('span', { class: 'sug-quando' }, quando),
          el('span', { class: 'sug-tempo' }, `há ${Math.max(0, Math.round((Date.now() - s.recebidaEm) / 60_000))} min`)
        )
      )
    ),
    descontoBadge ? el('div', { class: 'sug-item-desconto-linha' },
      descontoBadge,
      s.media ? el('small', {}, `Média 7d: ${Number(s.media).toLocaleString('pt-BR')} ${moedaNome}/unidade`) : null
    ) : null,
    el('div', { class: 'sug-item-rodape' },
      el('div', { class: 'sug-item-preco-box' },
        qtd > 1
          ? el('small', { class: 'sug-item-preco-label' }, `Preço: ${precoUnitFormatado} cada`)
          : el('small', { class: 'sug-item-preco-label' }, 'Preço de Compra:'),
        el('b', { class: 'sug-item-preco-val' },
          qtd > 1 ? `Total: ${precoTotalFormatado} (${qtd}×)` : precoUnitFormatado)
      ),
      el('div', { class: 'sug-item-botoes' },
        el('button', { class: 'comprar btn-comprar-item-sugestao', onclick: () => resolverSugestao(s, true) },
          qtd > 1 ? `🛒 Comprar ${qtd}×` : '🛒 Comprar'),
        el('button', { class: 'discreto btn-ignorar-item-sugestao', title: 'Ignorar oferta', onclick: () => resolverSugestao(s, false) }, '✕')
      )
    )
  );
}

const filtrosFuncaoSniper = new Set(['todas']);
let termoBuscaSniper = '';

function categoriaDoItemOferta(s) {
  if (Number(s.speciesId) > 0) return 'pokemon';
  const nome = String(s.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/frag|fragment|pedaco/i.test(nome)) return 'fragmentos';
  if (/boss.*token|token|ticket/i.test(nome)) return 'tokens';
  if (/stone|pedra/i.test(nome)) return 'pedras';
  if (/\btm\b|disco|disk/i.test(nome)) return 'tm';
  return 'outros';
}

function ofertaBateFiltros(s, filtros) {
  if (filtros.has('todas') || filtros.size === 0) return true;
  for (const f of filtros) {
    if (f === 'fragmentos' && categoriaDoItemOferta(s) === 'fragmentos') return true;
    if (f === 'tokens' && categoriaDoItemOferta(s) === 'tokens') return true;
    if (f === 'pedras' && categoriaDoItemOferta(s) === 'pedras') return true;
    if (f === 'tm' && categoriaDoItemOferta(s) === 'tm') return true;
    if (f === 'item' && (!Number(s.speciesId) || s.itemId || s.tipoRegra === 'item')) return true;
    if (f === 'pokemon' && Number(s.speciesId) > 0) return true;
    if (['tank', 'dano_atk', 'dano_spatk', 'dano_misto'].includes(f)) {
      if (Number(s.speciesId)) {
        const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
        if ((s.funcao || avaliado?.funcao) === f) return true;
      }
    }
    if (f === 'manter' || f === 'vender') {
      if (Number(s.speciesId)) {
        const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
        const equipeConta = contas[s.conta]?.controle?.equipe || [];
        const precoCoins = s.moeda === 'gold' ? Number(s.preco) : Number(s.preco) * (window.PokemonCalc?.COTACAO_COINS_POR_GEMA || 2_400_000);
        const decisaoDestino = window.PokemonCalc?.analisarDestinoPokemon ? window.PokemonCalc.analisarDestinoPokemon({
          pokemon: avaliado || s,
          equipe: equipeConta,
          margemPct: 15,
          taxaMercadoPct: window.PokemonCalc?.TAXA_MERCADO_PADRAO || 15,
          precoCompra: precoCoins,
          corteTime: 5
        }) : null;
        if (decisaoDestino && (f === 'manter' ? decisaoDestino.acao === 'MANTER' : decisaoDestino.acao === 'VENDER')) return true;
      }
    }
  }
  return false;
}

function desenharSugestoes() {
  // Sugestão com mais de 30 min sai da lista: o anúncio provavelmente já foi vendido.
  for (let k = sugestoesPendentes.length - 1; k >= 0; k--) {
    if (Date.now() - sugestoesPendentes[k].recebidaEm > 30 * 60_000) sugestoesPendentes.splice(k, 1);
  }
  const listaTodas = filtroConta === 'todas' ? sugestoesPendentes : sugestoesPendentes.filter((x) => x.conta === filtroConta);

  // No painel do Sniper: apenas ofertas de regras ativas configuradas no Sniper (radar genérico fica apenas na aba Mercado)
  let listaSniper = listaTodas.filter((x) => x.regraId !== 'radar');

  // Filtros rápidos do Sniper com seleção múltipla (Categorias de Itens, Pokémon, Funções Competitivas ou Destino)
  if (!filtrosFuncaoSniper.has('todas')) {
    listaSniper = listaSniper.filter((s) => ofertaBateFiltros(s, filtrosFuncaoSniper));
  }

  // Busca textual instantânea (nome do item, espécie ou nome da conta)
  if (termoBuscaSniper) {
    const q = termoBuscaSniper.toLowerCase();
    listaSniper = listaSniper.filter((s) => {
      const nome = String(s.nome || '').toLowerCase();
      const contaNome = String(config?.contas?.[s.conta]?.nome || '').toLowerCase();
      return nome.includes(q) || contaNome.includes(q);
    });
  }

  // No painel do Mercado: todas as ofertas (incluindo radar)
  const listaMercado = listaTodas;

  const contagemEl = $('#contagem-sugestoes');
  if (contagemEl) contagemEl.textContent = listaMercado.length ? `${listaMercado.length} para aprovar` : '';
  const contagemSniperEl = $('#contagem-sugestoes-sniper');
  if (contagemSniperEl) contagemSniperEl.textContent = listaSniper.length ? `(${listaSniper.length})` : '';

  const seloMercado = $('#selo-mercado');
  if (seloMercado) {
    seloMercado.textContent = String(sugestoesPendentes.length);
    seloMercado.hidden = !sugestoesPendentes.length;
  }

  const containerMercado = $('#sugestoes');
  const containerSniper = $('#sugestoes-sniper');

  if (containerMercado) {
    if (!listaMercado.length) {
      containerMercado.replaceChildren(el('div', { class: 'vazio-ofertas-card' },
        el('span', { class: 'ico-vazio' }, '🎯'),
        el('strong', {}, 'Nenhuma oferta para aprovar no momento'),
        el('p', {}, 'Ligue o Radar de ofertas ou uma regra "abaixo da média" com aprovação manual para ver as oportunidades.')
      ));
    } else {
      containerMercado.replaceChildren(...listaMercado.map((s) => desenharCardSugestao(s)));
    }
  }

  if (containerSniper) {
    if (!listaSniper.length) {
      const fArr = Array.from(filtrosFuncaoSniper).filter((x) => x !== 'todas');
      const msgVazio = (fArr.length || termoBuscaSniper)
        ? `Nenhuma oferta encontrada para os filtros selecionados (${fArr.join(', ') || termoBuscaSniper}).`
        : 'Nenhuma oferta manual aguardando aprovação';
      containerSniper.replaceChildren(el('div', { class: 'vazio-ofertas-card' },
        el('span', { class: 'ico-vazio' }, '🎯'),
        el('strong', {}, msgVazio),
        el('p', {}, 'Quando uma regra de Item ou Pokémon com "Pedir minha aprovação" ou o Radar encontrar uma oportunidade, o card com botão de compra rápida aparecerá aqui.')
      ));
    } else {
      containerSniper.replaceChildren(...listaSniper.map((s) => desenharCardSugestao(s)));
    }
  }
}
setInterval(() => { if (sugestoesPendentes.length) desenharSugestoes(); }, 5000);

// ------------------------------------------------------------------ Histórico de sorteios

const ROTULO_RESULTADO = { aguardando: 'aguardando…', ganhou: 'ganhou', perdeu: 'perdeu', recusado: 'recusado', 'sem resposta': 'sem resposta' };
const ROTULO_HISTORICO = { ganhou: 'comprou', perdeu: 'perdeu o sorteio', recusado: 'recusado', 'sem resposta': 'sem resposta' };
const ORIGEM_LOJA = 'reposição na loja';
const nomeMoeda = (m) => (m === 'orb' ? 'Gemas' : 'Coins');
const numBR = (n) => Number(n || 0).toLocaleString('pt-BR');
const dataHora = (em) => new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const vistaAtiva = (nome) => $(`#vista-${nome}`).classList.contains('ativa');

// ------------------------------------------------------------------ Histórico de compras
// Compras e disparos do sniper, do radar aprovado e da reposição na loja. Ficam em historico-compras.json
// (até 2.000, os mais recentes). A aba Sniper mostra os sorteios; a aba Mercado mostra o histórico completo.

let compras = [];
// Disparos que ainda esperam o resultado do jogo: aparecem em Sorteios, mas não são salvos até terminarem.
const sorteiosAbertos = new Map();

// Um disparo ou uma compra da loja, no formato que o histórico guarda.
function registroDeCompra(r, conta) {
  const qtd = Number(r.qtd) || 1;
  const preco = Number(r.preco) || 0;
  return {
    uid: r.uid || `${conta}:${r.id}:${r.em}`,
    em: Number(r.em) || Date.now(),
    conta,
    origem: r.origem || 'sniper',
    regraId: r.regraId || null,
    tipo: r.tipo || (r.origem === ORIGEM_LOJA ? 'loja' : 'direta'),
    alvo: r.alvo || 'item',
    nome: String(r.nome || 'Item').slice(0, 120),
    qtd,
    preco,
    total: r.total != null && Number.isFinite(Number(r.total)) ? Number(r.total) : qtd * preco,
    moeda: r.moeda === 'orb' ? 'orb' : 'gold',
    resultado: r.resultado || 'sem resposta',
    motivo: String(r.motivo || '').slice(0, 200)
  };
}

// Guarda um registro final (ganhou, perdeu, recusado ou sem resposta) e atualiza as duas telas.
function guardarCompra(registro) {
  compras = [registro, ...compras.filter((c) => c.uid !== registro.uid)].sort((a, b) => b.em - a.em).slice(0, 2000);
  celularSujo.mercado = true;
  window.central.registrarCompras([registro]);
  desenharSorteios();
  desenharHistoricoCompras();
}

// Resultado de um disparo. "aguardando" fica só na tela de Sorteios; o resultado final vai para o histórico.
function registrarSorteio(i, s) {
  const chave = `${i}:${s.id}:${s.em}`;
  if (s.resultado === 'aguardando') {
    sorteiosAbertos.set(chave, { ...s, conta: i, uid: chave });
    adicionarLog(i, {
      em: s.em,
      nivel: 'agendado',
      msg: `🎲 [Sorteio] Entrou no sorteio: ${s.nome}`
    });
    return desenharSorteios();
  }
  sorteiosAbertos.delete(chave);
  guardarCompra(registroDeCompra({ ...s, uid: chave }, i));

  const rotuloRes = ROTULO_RESULTADO[s.resultado] || s.resultado;
  const precoFormatado = `${numBR(s.preco)} ${nomeMoeda(s.moeda)}`;
  const nivel = s.resultado === 'ganhou' ? 'comprado' : (s.resultado === 'recusado' ? 'recusado' : 'aviso');
  adicionarLog(i, {
    em: s.em,
    nivel,
    msg: `🎲 [Sorteio] ${s.nome} (${precoFormatado}) → ${rotuloRes}`
  });

  if (s.resultado === 'ganhou') {
    const ehPokemon = Boolean(s.speciesId || s.alvo === 'pokemon');
    const deveNotificar = ehPokemon || itemCasouComRegras(s.nome, s.itemId, i);
    if (deveNotificar) {
      window.Sons?.tocarSom('sniper');
      const contaNome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
      dispararNotificacao({
        titulo: `🎉 Ganhou no Sorteio! (${contaNome})`,
        corpo: `Conta: ${contaNome} | Ganhou ${s.nome || 'Pokémon'} no Mercado!`,
        tag: `sorteio_${s.id || chave}`,
        focar: 'sniper'
      });
    }
  }
}

// Sorteios: os disparos do sniper (a reposição da loja fica só no histórico). "Limpar" esconde da lista
// a partir de agora; o histórico continua salvo.
function desenharSorteios() {
  const corte = Number(config.sorteiosOcultosAte) || 0;
  const lista = [...sorteiosAbertos.values(), ...compras]
    .filter((s) => s.origem !== ORIGEM_LOJA && s.em > corte && (filtroConta === 'todas' || s.conta === filtroConta))
    .sort((a, b) => b.em - a.em)
    .slice(0, 200);
  const conta = (r) => lista.filter((x) => x.resultado === r).length;
  $('#placar-sorteios').textContent = lista.length
    ? `(${conta('ganhou')}G · ${conta('perdeu')}P · ${conta('recusado')}R)`
    : '';
  if (!lista.length) {
    return $('#sorteios').replaceChildren(el('div', { class: 'vazio-sorteios-card' },
      el('span', { class: 'ico-vazio' }, '🎲'),
      el('strong', {}, 'Nenhum sorteio registrado ainda'),
      el('p', {}, 'Os disparos e sorteios concorridos pelo sniper aparecerão aqui em tempo real.')
    ));
  }
  $('#sorteios').replaceChildren(...lista.map((s) => {
    const resClass = s.resultado.replace(' ', '-');
    const rotuloRes = ROTULO_RESULTADO[s.resultado] || s.resultado;
    const corConta = CORES_CONTAS[s.conta % CORES_CONTAS.length];
    const contaNome = (config.contas[s.conta] || {}).nome || `Conta ${s.conta + 1}`;
    return el('div', { class: `linha-sorteio ${resClass}`, 'data-conta': String(s.conta) },
      el('span', { class: 'hora' }, new Date(s.em).toLocaleTimeString('pt-BR')),
      el('span', { class: 'conta-log-badge', style: `background: ${corConta}; color: #fff;` }, contaNome),
      el('span', { class: 'nome' }, `${s.qtd > 1 ? s.qtd + '× ' : ''}${s.nome}`),
      el('span', { class: 'preco-sorteio' }, `${numBR(s.preco)} ${nomeMoeda(s.moeda)}`),
      el('span', { class: 'badge-tipo-sorteio' }, s.tipo === 'sorteio' ? '🎲 Sorteio' : '⚡ Direta'),
      el('b', { class: `resultado-sorteio-pill ${resClass}`, title: s.motivo || '' }, rotuloRes)
    );
  }));
}

// Sorteios antigos (que ficavam no config.json) passam para o histórico de compras, uma vez só.
async function migrarSorteiosAntigos() {
  const antigos = (config.sorteios || []).filter((s) => s && s.resultado && s.resultado !== 'aguardando');
  if (!antigos.length) return;
  const uids = new Set(compras.map((c) => c.uid));
  const novos = antigos
    .map((s) => registroDeCompra({ ...s, uid: `antigo:${s.conta}:${s.id}:${s.em}` }, Number(s.conta) || 0))
    .filter((r) => !uids.has(r.uid));
  compras = [...novos, ...compras].sort((a, b) => b.em - a.em).slice(0, 2000);
  if (novos.length) window.central.registrarCompras(novos);
  await salvar({ sorteios: [] });
}

async function carregarHistoricos() {
  try {
    compras = ((await window.central.historicoCompras()) || []).filter((c) => c && c.uid);
    for (const l of (await window.central.historicoGlobal()) || []) if (l && l.id != null) historicoGlobal.set(l.id, l);
    await migrarSorteiosAntigos();
  } catch (err) {
    console.error('[central] não consegui ler o histórico:', err);
  }
}

// Histórico de compras na aba Mercado: filtro por conta e por período, 50 por vez, com totais gastos por moeda.
const PERIODOS_HISTORICO = [['24h', '24 h', 24 * 3600_000], ['7d', '7 dias', 7 * 24 * 3600_000], ['tudo', 'Tudo', 0]];
const PAGINA_HISTORICO = 50;
const filtroHistorico = { conta: 'todas', periodo: '7d', visiveis: PAGINA_HISTORICO };

function desenharHistoricoCompras() {
  const trocar = (campo, valor) => { filtroHistorico[campo] = valor; filtroHistorico.visiveis = PAGINA_HISTORICO; desenharHistoricoCompras(); };
  $('#hist-contas').replaceChildren(...[['todas', 'Todas'], ...config.contas.map((c, j) => [j, c.nome])].map(([v, nome]) =>
    el('button', { class: filtroHistorico.conta === v ? 'ativa' : '', onclick: () => trocar('conta', v) }, nome)));
  $('#hist-periodo').replaceChildren(...PERIODOS_HISTORICO.map(([v, nome]) =>
    el('button', { class: filtroHistorico.periodo === v ? 'ativa' : '', onclick: () => trocar('periodo', v) }, nome)));

  const periodo = PERIODOS_HISTORICO.find((p) => p[0] === filtroHistorico.periodo) || PERIODOS_HISTORICO[0];
  const corte = periodo[2] ? Date.now() - periodo[2] : 0;
  const filtradas = compras.filter((c) => c.em >= corte && (filtroHistorico.conta === 'todas' || c.conta === filtroHistorico.conta));
  // Gasto = só o que foi comprado. Sorteio perdido e recusado não gastam nada.
  const ganhas = filtradas.filter((c) => c.resultado === 'ganhou');
  const gasto = (moeda) => ganhas.filter((c) => c.moeda === moeda).reduce((t, c) => t + c.total, 0);
  const perdidos = filtradas.filter((c) => c.resultado === 'perdeu').length;
  $('#hist-totais').replaceChildren(
    'Gasto: ', el('b', {}, `${numBR(gasto('gold'))} Coins`), ' · ', el('b', {}, `${numBR(gasto('orb'))} Gemas`),
    el('small', {}, ` · ${ganhas.length} compra(s)${perdidos ? ` · ${perdidos} sorteio(s) perdido(s)` : ''}`));

  const visiveis = filtradas.slice(0, filtroHistorico.visiveis);
  $('#hist-lista').replaceChildren(...(visiveis.length ? visiveis.map((c) => el('div', {
    class: 'hist-linha ' + c.resultado.replace(' ', '-'), 'data-conta': String(c.conta)
  },
    el('span', { class: 'hora' }, dataHora(c.em)),
    el('span', { class: 'conta-log' }, (config.contas[c.conta] || {}).nome || 'conta removida'),
    el('span', { class: 'nome' }, `${c.qtd > 1 ? c.qtd + '× ' : ''}${c.nome}`, el('small', {}, ` · ${c.origem}`)),
    el('span', {}, `${numBR(c.preco)} ${nomeMoeda(c.moeda)}`),
    el('span', {}, `${numBR(c.total)} ${nomeMoeda(c.moeda)}`),
    el('b', { class: 'resultado' }, ROTULO_HISTORICO[c.resultado] || c.resultado))) : [el('p', { class: 'vazio' }, 'Nenhuma compra neste período.')]));
  $('#hist-mais').hidden = filtradas.length <= visiveis.length;
  $('#hist-contagem').textContent = filtradas.length ? `${visiveis.length} de ${filtradas.length}` : '';
}

// ------------------------------------------------------------------ Mercado nas últimas 24 h (aba Mercado)
// Vendas do mercado do jogo, lidas pela conta que lê os preços. Só com a aba Mercado aberta, pede a página
// 0 ao abrir e a cada minuto. Vendedor e comprador não são guardados nem mostrados.
const HG_JANELA_MS = 24 * 3600_000;
const HG_INTERVALO_MS = 60_000;
const HG_ESPERA_MS = 120_000;
const historicoGlobal = new Map(); // id -> venda (últimas 24 h), salva em historico-global.json
const hgEstado = { leitor: -1, pediuEm: 0, recebidoEm: 0, falhou: false };

function podarHistoricoGlobal() {
  const corte = Date.now() - HG_JANELA_MS;
  for (const [id, l] of historicoGlobal) if (l.em < corte) historicoGlobal.delete(id);
}

// Pede a página 0 à conta que lê o mercado (a escolhida na aba Mercado).
function pedirHistoricoGlobal() {
  const i = Number($('#mercado-conta').value) || 0;
  const c = contas[i];
  hgEstado.falhou = !c || !c.pronta || !(c.estado && c.estado.conectado);
  if (!hgEstado.falhou) {
    hgEstado.leitor = i;
    hgEstado.pediuEm = Date.now();
    c.webview.send('central', { tipo: 'pedirHistoricoGlobal' });
  }
  desenharHistoricoGlobal();
}

// Resposta do jogo: junta as vendas novas (pelo id) e guarda só as das últimas 24 h.
function receberHistoricoGlobal(i, dados) {
  if (dados.falhou) { hgEstado.falhou = true; return desenharHistoricoGlobal(); }
  if (i !== hgEstado.leitor) return;
  const corte = Date.now() - HG_JANELA_MS;
  const novas = (dados.linhas || []).filter((l) => l && l.id != null && l.em >= corte);
  for (const l of novas) historicoGlobal.set(l.id, l);
  podarHistoricoGlobal();
  hgEstado.recebidoEm = Date.now();
  hgEstado.falhou = false;
  if (novas.length) window.central.registrarGlobal(novas);
  desenharHistoricoGlobal();
}

function desenharHistoricoGlobal() {
  podarHistoricoGlobal();
  const agora = Date.now();
  const linhas = [...historicoGlobal.values()];
  const esperando = hgEstado.pediuEm > 0 && hgEstado.recebidoEm < hgEstado.pediuEm;
  const indisponivel = hgEstado.falhou || (esperando && agora - hgEstado.pediuEm > HG_ESPERA_MS);
  $('#hg-status').textContent = indisponivel ? 'Histórico global indisponível agora'
    : hgEstado.recebidoEm ? `atualizado às ${new Date(hgEstado.recebidoEm).toLocaleTimeString('pt-BR')} · ${linhas.length} venda(s) em 24 h`
      : 'aguardando a primeira leitura';

  const recentes = [...linhas].sort((a, b) => b.em - a.em).slice(0, 50);
  $('#hg-recentes').replaceChildren(...(recentes.length ? recentes.map((l) => el('div', { class: 'hg-linha' },
    el('span', { class: 'hora' }, new Date(l.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })),
    el('span', { class: 'nome' }, l.descricao || l.nome || '—'),
    el('b', {}, `${numBR(l.bruto)} ${nomeMoeda(l.moeda)}`))) : [el('p', { class: 'vazio' }, 'Nenhuma venda nas últimas 24 h ainda.')]));

  // Mais vendidos: só vendas de item com quantidade e nome na descrição ("12 × Nome"). Agrupa pelo nome.
  const grupos = new Map();
  for (const l of linhas) {
    if (l.tipo !== 'item') continue;
    const m = /^\s*([\d.]+)\s*[×x]\s*(.+?)\s*$/.exec(l.descricao || '');
    const qtd = m ? Number(m[1].replace(/\./g, '')) : 0;
    if (!m || !(qtd > 0)) continue;
    const g = grupos.get(m[2]) || { nome: m[2], vendas: 0, qtd: 0, total: { gold: 0, orb: 0 }, qtdMoeda: { gold: 0, orb: 0 } };
    g.vendas++;
    g.qtd += qtd;
    g.total[l.moeda] += l.bruto;
    g.qtdMoeda[l.moeda] += qtd;
    grupos.set(m[2], g);
  }
  const top = [...grupos.values()].sort((a, b) => b.qtd - a.qtd || b.vendas - a.vendas || a.nome.localeCompare(b.nome)).slice(0, 10);
  $('#hg-top').replaceChildren(...(top.length ? top.map((g) => el('div', { class: 'hg-linha top' },
    el('span', { class: 'nome' }, g.nome, el('small', {}, ` · ${g.vendas} venda(s)`)),
    el('span', {}, `${numBR(g.qtd)} un.`),
    el('span', { class: 'media' }, [
      g.qtdMoeda.gold ? `${numBR(Math.floor(g.total.gold / g.qtdMoeda.gold))} Coins/un.` : null,
      g.qtdMoeda.orb ? `${numBR(Math.floor(g.total.orb / g.qtdMoeda.orb))} Gemas/un.` : null
    ].filter(Boolean).join(' · ') || '—'),
    el('b', {}, [g.total.gold ? `${numBR(g.total.gold)} Coins` : null, g.total.orb ? `${numBR(g.total.orb)} Gemas` : null].filter(Boolean).join(' · ')))) : [el('p', { class: 'vazio' }, 'Nenhum item com quantidade nas vendas de 24 h.')]));
}

// Ao abrir a aba Mercado: pede o histórico global agora e a cada minuto enquanto ela estiver aberta.
function aoAbrirMercado() {
  pedirHistoricoGlobal();
  desenharHistoricoCompras();
}
setInterval(() => { if (vistaAtiva('mercado')) pedirHistoricoGlobal(); }, HG_INTERVALO_MS);

// Filtro por conta dos Sorteios e do Registro ("todas" ou o índice da conta).
let filtroConta = 'todas';
function definirFiltroConta(valor) {
  filtroConta = valor;
  for (const id of ['#log', '#sorteios']) {
    const caixa = $(id);
    for (let j = 0; j < 4; j++) caixa.classList.toggle(`so-conta-${j}`, valor === j);
  }
  desenharFiltroConta();
  desenharSorteios();
  desenharSugestoes();
}
function desenharFiltroConta() {
  $('#filtro-conta').replaceChildren(
    el('span', { class: 'rotulo' }, 'Mostrar:'),
    ...[['todas', 'Todas'], ...config.contas.map((c, j) => [j, c.nome])].map(([v, nome]) =>
      el('button', { class: filtroConta === v ? 'ativa' : '', onclick: () => definirFiltroConta(v) }, nome)));
}

// ------------------------------------------------------------------ Hunts: onde caçar

const hunts = { dados: [null, null, null, null] };

function pedirHunts(contaIdx = null) {
  const i = contaIdx != null ? contaIdx : (Number($('#hunts-conta').value) || 0);
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) {
    if (contaIdx == null) $('#hunts-tabela').replaceChildren(el('p', { class: 'vazio' }, 'Essa conta não está conectada ao jogo.'));
    return;
  }
  if (contaIdx == null && !hunts.dados[i]) $('#hunts-tabela').replaceChildren(el('p', { class: 'vazio' }, 'Calculando…'));
  const pkId = pokemonEscolhido[i];
  c.webview.send('central', { tipo: 'analisarHunts', pokemonId: pkId });
}
async function receberHunts(i, dados) {
  await carregarEspecies();
  if (dados.erro) {
    if (Number($('#hunts-conta').value) === i) $('#hunts-tabela').replaceChildren(el('p', { class: 'vazio' }, `Não deu para calcular: ${dados.erro}`));
    return;
  }
  hunts.dados[i] = dados;
  celularSujo.hunts.add(i);
  if (Number($('#hunts-conta').value) === i) desenharHunts();
  if (config.topCatch?.contas?.[i]?.ativo) {
    executarCicloTopCatch(i);
  }
}

// As regiões do mapa do jogo (1.326), na mesma ordem das abas dele, com o nível em que cada uma abre.
const REGIOES_HUNT = [
  ['kanto', 'Kanto', 1], ['outland', 'Outland', 150], ['johto', 'Johto', 200], ['hoenn', 'Hoenn', 500],
  ['sinnoh', 'Sinnoh', 1000], ['unova', 'Unova', 5000], ['kalos', 'Kalos', 10000], ['alola', 'Alola', 25000],
  ['galar', 'Galar', 40000], ['paldea', 'Paldea', 75000]
];
const NOME_REGIAO = Object.fromEntries(REGIOES_HUNT.map(([id, nome]) => [id, nome]));
// Hunt sem a região nova (dado antigo): cai na aba pela área.
const regiaoDaHunt = (h) => h.regiao || (h.area === 'outland' ? 'outland' : h.area === 'kanto' ? 'kanto' : '');
const rotuloRegiao = (h) => NOME_REGIAO[regiaoDaHunt(h)] || h.regiao || h.area || '—';
hunts.regiao = '';
hunts.aberta = null;
const pctDrop = (p) => (p >= 1 ? `${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : `${p.toLocaleString('pt-BR', { maximumSignificantDigits: 2 })}%`);
const chanceRara = (c) => `${(c * 100).toLocaleString('pt-BR', { maximumSignificantDigits: 2 })}% · 1 em ${fmt(Math.round(1 / c))}`;
const tempoEstimadoDrop = (kph, chanceEfetiva) => {
  if (!kph || !chanceEfetiva || chanceEfetiva <= 0) return '—';
  const dropsH = kph * chanceEfetiva;
  if (dropsH >= 60) return `~${fmt(Math.round(dropsH / 60))} por minuto`;
  if (dropsH >= 1) {
    const min = Math.max(1, Math.round(60 / dropsH));
    return min === 1 ? '~1 por min' : `~1 a cada ${min} min`;
  }
  const horas = 1 / dropsH;
  if (horas < 24) return `~1 a cada ${horas.toFixed(1).replace('.', ',')} h`;
  const dias = horas / 24;
  return `~1 a cada ${dias.toFixed(1).replace('.', ',')} dias`;
};
const pokemonEscolhido = [null, null, null, null]; // id do pokémon avaliado em cada conta

// A mesma regra do jogo (shared/tipo-efetividade.mjs): a tabela traz o resto, a diagonal mora à parte.
function efetividadeTipos(atq, def1, def2, tabela, diagonal) {
  const linha = tabela[String(atq).toUpperCase()] || {};
  const contra = (def) => (String(def).toUpperCase() === String(atq).toUpperCase() ? (diagonal[String(atq).toUpperCase()] ?? 1) : (linha[String(def).toUpperCase()] ?? 1));
  let v = contra(def1);
  if (def2 && def2 !== def1) v *= contra(def2);
  return v;
}
// Na hunt a efetividade é amplificada (Wiki > Tipos): ×2 vira ×2,5, ×4 vira ×5,5, ×0,5 vira ×0,333.
const AMPLIFICADA = new Map([[0, 0], [0.25, 0.167], [0.5, 0.333], [1, 1], [2, 2.5], [4, 5.5]]);
const amplificarHunt = (v) => AMPLIFICADA.get(Math.round(v * 100) / 100) ?? v;

// Efetividade média (pelos pontos de spawn) do melhor golpe dos tipos do pokémon contra as espécies da hunt.
function vantagemNaHunt(hunt, tipos, d) {
  if (!tipos || !tipos.length) return null;
  let soma = 0; let peso = 0;
  for (const e of hunt.especies || []) {
    if (!e.tipos || !e.tipos.length) continue;
    const melhor = Math.max(...tipos.map((t) => efetividadeTipos(t, e.tipos[0], e.tipos[1] || null, d.tabelaTipos || {}, d.diagonal || {})));
    soma += amplificarHunt(melhor) * e.pontos; peso += e.pontos;
  }
  return peso ? Math.round((soma / peso) * 100) / 100 : null;
}

// O sprite da espécie: as cópias de Orre são 13000 + dex, e as variantes de Outland vêm pelo nome da base.
let dexPorNome = null;
function dexDaEspecie(e) {
  const id = Number(e.pokeId);
  if (id > 0 && id <= 1025) return id;
  if (id > 13000 && id <= 14025) return id - 13000;
  if (!dexPorNome) {
    dexPorNome = new Map();
    for (const x of especies.lista) dexPorNome.set(x.nome.toLowerCase(), x.id);
  }
  const nome = String(e.nome || '').toLowerCase();
  if (dexPorNome.has(nome)) return dexPorNome.get(nome);
  const semPrefixo = nome.split(' ').slice(1).join(' ');
  return dexPorNome.get(semPrefixo) || null;
}
const principalDaHunt = (h) => [...(h.especies || [])].sort((a, b) => b.pontos - a.pontos)[0] || null;
function spriteDaHunt(h, classe) {
  const p = principalDaHunt(h);
  const dex = p ? dexDaEspecie(p) : null;
  return dex ? spriteDaEspecie(dex, classe) : el('span', { class: classe + ' sem-sprite-hunt' }, '·');
}

function preencherPokemons(i, d) {
  const sel = $('#hunts-pokemon');
  const lista = d.pokemons || [];
  if (!lista.length) { sel.replaceChildren(el('option', { value: '' }, 'sem pokémons')); return null; }
  if (!lista.some((p) => p.id === pokemonEscolhido[i])) pokemonEscolhido[i] = (lista.find((p) => p.ativo) || lista[0]).id;
  sel.replaceChildren(...lista.map((p) => el('option', { value: String(p.id) },
    `${p.ativo ? '★ ' : ''}${p.shiny ? '✨' : ''}${p.nome} · Nv ${fmt(p.nivel)} · ${(p.tipos || []).join('/')}${p.ativo ? ' (em campo)' : ''}`)));
  sel.value = String(pokemonEscolhido[i]);
  return lista.find((p) => p.id === pokemonEscolhido[i]);
}

// ------------------------------------------------------------------ Ações e Automação de Hunts
async function executarAcaoJogo(i, acao, params = {}, timeoutMs = 8000) {
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) return { ok: false, motivo: 'Conta desconectada' };
  const pedido = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      acoesJogoEmCurso.delete(pedido);
      resolve({ ok: false, motivo: 'A conta não respondeu a tempo.' });
    }, timeoutMs);
    acoesJogoEmCurso.set(pedido, (r) => {
      clearTimeout(timer);
      resolve({ ok: r.ok === true, motivo: r.motivo || null });
    });
    c.webview.send('central', { tipo: 'acaoJogo', acao, params, pedido });
  });
}

async function viajarParaHuntComCura(i, slug) {
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) return { ok: false, motivo: 'Conta desconectada' };
  if (c.viajandoHunt) return { ok: false, motivo: 'Mudança de hunt já em andamento.' };
  c.viajandoHunt = true;
  const h = hunts.dados[i]?.hunts?.find((x) => x.slug === slug);
  const nomeHunt = h?.nome || slug;
  adicionarLog(i, { nivel: 'info', msg: `[Hunts] Mudando para a hunt ${nomeHunt}...` });
  try {
    // Entra na hunt diretamente (no PokeIdle a troca é direta, sincronizada na morte do monstro ou fora de combate)
    const r = await executarAcaoJogo(i, 'hunt', { slug }, 8000);
    if (r && r.ok) {
      adicionarLog(i, { nivel: 'sucesso', msg: `[Hunts] Mudou para a hunt ${nomeHunt}!` });
      setTimeout(() => pedirHunts(i), 1000);
    } else {
      adicionarLog(i, { nivel: 'aviso', msg: `[Hunts] Não foi possível mudar para ${nomeHunt}: ${r?.motivo || 'erro'}` });
    }
    return r;
  } catch (err) {
    adicionarLog(i, { nivel: 'erro', msg: `[Hunts] Erro ao mudar para ${nomeHunt}: ${err.message}` });
    return { ok: false, motivo: err.message };
  } finally {
    c.viajandoHunt = false;
  }
}

function aoLevelUp(i, dados) {
  const d = hunts.dados[i];
  if (d && d.pokemons) {
    const pk = d.pokemons.find((p) => Number(p.id) === Number(dados.id));
    if (pk) pk.nivel = Number(dados.nivel) || pk.nivel;
  }
  if (config.topCatch?.contas?.[i]?.ativo) {
    pedirHunts(i);
  }
  const cfg = config.trilhaAuto?.[i];
  if (!cfg || !cfg.ativa || !cfg.etapas || !cfg.etapas.length) return;
  if (!cfg.pokemonId || Number(cfg.pokemonId) !== Number(dados.id)) return;

  const nivelNovo = Number(dados.nivel);
  const etapa = cfg.etapas.find((e) => nivelNovo >= e.nivelInicio && nivelNovo < e.nivelFim) || cfg.etapas[cfg.etapas.length - 1];
  if (!etapa) return;

  const c = contas[i];
  const huntAtual = c?.estado?.hunt || c?.estado?.huntSlug || '';
  if (etapa.huntSlug && etapa.huntSlug !== huntAtual) {
    adicionarLog(i, {
      nivel: 'info',
      msg: `🤖 [Trilha Automática] ${cfg.pokemonNome || 'Pokémon'} subiu para o Nv ${nivelNovo}! Avançando para a hunt ${etapa.huntNome}...`
    });
    viajarParaHuntComCura(i, etapa.huntSlug);
  }
}

// ------------------------------------------------------------------ Renderização da Aba Hunts

function desenharCardSazonal(diaSazonal, pk) {
  const card = $('#hunts-card-sazonal');
  if (!card) return;
  if (!diaSazonal || !diaSazonal.tipo) {
    card.replaceChildren(
      el('div', { class: 'sazonal-info' },
        el('span', { class: 'sazonal-tag' }, '⏳ Tipo do Dia'),
        el('span', { class: 'sazonal-msg' }, 'Identificando tipagem sazonal do servidor...')
      )
    );
    card.className = 'card-sazonal';
    return;
  }

  const tipo = String(diaSazonal.tipo).toUpperCase();
  const pkTipos = (pk && pk.tipos) ? pk.tipos.map((t) => String(t).toUpperCase()) : [];
  const pkEhTipo = pkTipos.includes(tipo);

  const ICONES_TIPO = {
    FIRE: '🔥', WATER: '💧', GRASS: '🌿', ELECTRIC: '⚡', ICE: '❄️', FIGHTING: '🥊',
    POISON: '☠️', GROUND: '⛰️', FLYING: '🦅', PSYCHIC: '🔮', BUG: '🐛', ROCK: '🪨',
    GHOST: '👻', DRAGON: '🐉', DARK: '🌑', STEEL: '⚙️', FAIRY: '✨', NORMAL: '⭐'
  };
  const icoTipo = ICONES_TIPO[tipo] || '⚡';

  let classe = 'card-sazonal';
  let mensagem = '';
  if (pkEhTipo) {
    classe += ' ativo-bonus';
    mensagem = `🌟 SUPER BÔNUS: ${pk.nome} é do Tipo do Dia! Causa 2× dano e toma apenas 25% do dano!`;
  } else {
    classe += ' alerta-perigo';
    mensagem = `⚠️ Proteção Anti-Prejuízo: Evite hunts de monstros ${tipo}. Eles batem 2× e aguentam 4× dano!`;
  }

  const agora = new Date();
  const agoraMs = agora.getTime();
  const virada = new Date(agora);
  virada.setUTCHours(21, 0, 0, 0); // 18:00 de Brasília = 21:00 UTC
  if (virada.getTime() <= agoraMs) virada.setUTCDate(virada.getUTCDate() + 1);
  const diffMin = Math.max(0, Math.round((virada.getTime() - agoraMs) / 60000));
  const horasRest = Math.floor(diffMin / 60);
  const minRest = diffMin % 60;
  const textoVirada = `Muda às 18:00 (${horasRest}h ${minRest}m)`;

  card.className = classe;
  card.replaceChildren(
    el('div', { class: 'sazonal-info' },
      el('span', { class: 'sazonal-tag' }, `${icoTipo} ${tipo}`),
      el('span', { class: 'sazonal-msg' }, mensagem)
    ),
    el('span', { class: 'sazonal-timer' }, textoVirada)
  );
}

function desenharTop3Cards(topXp, topOuro, contaIdx) {
  const containerXp = $('#hunts-top-xp');
  const containerOuro = $('#hunts-top-ouro');
  if (!containerXp || !containerOuro) return;

  const renderCard = (h, tipoKPI) => {
    const pctRisco = Math.round(h.hitPctMax * 100);
    const seloRisco = h.umHit
      ? el('span', { class: 'badge-risco-perigo', title: 'Pode morrer em 1 golpe!' }, '⚠ 1-Hit')
      : pctRisco >= 50
        ? el('span', { class: 'badge-risco-medio', title: `Pior golpe tira ${pctRisco}% do HP` }, `▲ ${pctRisco}% HP`)
        : el('span', { class: 'badge-risco-seguro', title: `Pior golpe tira ${pctRisco}% do HP` }, `✓ ${pctRisco}% HP`);

    const seloTtk = el('span', { class: 'badge-ttk' }, `Mata em ${h.ttk}s`);

    let seloVant = null;
    if (h.tem4x) {
      seloVant = el('span', { class: 'badge-4x', title: h.vantagemRotulo || 'Fraqueza Dupla (4× Dano)' },
        h.pct4x >= 0.75 ? '💥 4× Dano' : `💥 4× (${Math.round(h.pct4x * 100)}%)`);
    } else if (h.pctSuperEfetivo >= 0.75) {
      seloVant = el('span', { class: 'badge-super-efetivo', title: h.vantagemRotulo || 'Super Efetivo (2× Dano)' }, '⚡ 2× Dano');
    }

    const kpiValor = tipoKPI === 'xp'
      ? `+${curto(h.xpPokemonH)} XP/h`
      : `${h.ouroLiquidoH >= 0 ? '+' : ''}${curtoMoeda(h.ouroLiquidoH)} Ouro/h`;

    const subTexto = tipoKPI === 'xp'
      ? `${curtoMoeda(h.ouroLiquidoH)} líq/h · ${fmt(h.kph)} abates/h`
      : `${curtoMoeda(h.custoPocoesH)} poções/h · ${fmt(h.kph)} abates/h`;

    const btnIr = el('button', {
      class: 'btn-ir-hunt',
      title: `Muda para a hunt ${h.nome}`,
      onclick: (e) => {
        e.stopPropagation();
        if (confirm(`Deseja ir para a hunt ${h.nome} (Nv ${h.nivel})?`)) {
          viajarParaHuntComCura(contaIdx, h.slug);
        }
      }
    }, 'Ir para Hunt');

    return el('div', {
      class: `card-top3 clicavel ${h.slug === (hunts.aberta || '') ? 'aberta' : ''}`,
      title: 'Clique para ver a ficha completa de drops e monstros',
      onclick: () => { hunts.aberta = hunts.aberta === h.slug ? null : h.slug; desenharHunts(); }
    },
      spriteDaHunt(h, 'card-top3-sprite'),
      el('div', { class: 'card-top3-corpo' },
        el('div', { class: 'card-top3-nome' }, h.nome, h.liberada ? null : el('small', { class: 'vant imune' }, 'bloqueada')),
        el('div', { class: 'card-top3-meta' }, `${rotuloRegiao(h)} · Nv ${fmt(h.nivel)}`),
        el('div', { class: 'top3-selos', style: 'margin-top: 4px;' }, seloTtk, seloRisco, seloVant)
      ),
      el('div', { class: 'card-top3-valores' },
        el('span', { class: `top3-kpi ${tipoKPI}` }, kpiValor),
        el('small', { class: 'destaque-sub' }, subTexto),
        el('div', { style: 'margin-top: 4px;' }, btnIr)
      )
    );
  };

  if (topXp.length) {
    containerXp.replaceChildren(...topXp.map((h) => renderCard(h, 'xp')));
  } else {
    containerXp.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt segura encontrada.'));
  }

  if (topOuro.length) {
    containerOuro.replaceChildren(...topOuro.map((h) => renderCard(h, 'ouro')));
  } else {
    containerOuro.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt rentável encontrada.'));
  }
}

function desenharCardHuntAtual(d, pk, contaIdx, ctxSim, topXp = [], topOuro = []) {
  const container = $('#hunts-card-atual');
  if (!container) return;

  const conta = contas[contaIdx];
  const estadoConta = conta?.estado || {};
  const slugAtual = d.atualSlug || estadoConta.huntSlug || (d.hunts.find((h) => h.atual) || {}).slug || '';

  if (!slugAtual) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';

  // Se estiver no Centro Pokémon
  if (slugAtual === 'centro_pokemon' || estadoConta.noCentro) {
    container.className = 'card-hunt-atual centro';
    container.replaceChildren(
      el('div', { class: 'hunt-atual-topo' },
        el('div', { class: 'hunt-atual-info-esq' },
          el('span', { style: 'font-size: 32px; line-height: 1;' }, '🏥'),
          el('div', {},
            el('div', { class: 'hunt-atual-etiqueta', style: 'color: #2ea043;' }, '📍 STATUS ATUAL'),
            el('div', { class: 'hunt-atual-nome' }, 'Centro Pokémon · Recuperando Vida / Descansando'),
            el('small', { class: 'nota' }, 'A conta está no Centro Pokémon e não está enfrentando monstros no momento.')
          )
        ),
        el('div', { class: 'hunt-atual-metricas' },
          topXp.length ? el('button', {
            class: 'btn-ir-hunt',
            onclick: () => viajarParaHuntComCura(contaIdx, topXp[0].slug)
          }, `Ir Caçar na Top XP (${topXp[0].nome})`) : null,
          topOuro.length ? el('button', {
            class: 'btn-ir-hunt',
            onclick: () => viajarParaHuntComCura(contaIdx, topOuro[0].slug)
          }, `Ir Caçar na Top Ouro (${topOuro[0].nome})`) : null
        )
      )
    );
    return;
  }

  // Acha os dados da hunt atual
  const hRaw = d.hunts.find((h) => h.slug === slugAtual);
  if (!hRaw) {
    container.style.display = 'none';
    return;
  }

  // Simula a hunt atual com os mesmos stats e boosts
  const hSim = window.PokemonHuntCalc.simularHunt(pk, hRaw, ctxSim);

  const pctRisco = Math.round(hSim.hitPctMax * 100);
  const seloRisco = hSim.umHit
    ? el('span', { class: 'badge-risco-perigo' }, '⚠ 1-Hit Kill! Perigo!')
    : hSim.perigoSazonal
      ? el('span', { class: 'badge-risco-perigo' }, '⚠ Monstro Tipo do Dia (dano 2x!)')
      : pctRisco >= 50
        ? el('span', { class: 'badge-risco-medio' }, `▲ ${pctRisco}% HP pior golpe`)
        : el('span', { class: 'badge-risco-seguro' }, `✓ Seguro (${pctRisco}% pior golpe)`);

  const seloTtk = el('span', { class: 'badge-ttk' }, `Mata em ${hSim.ttk}s`);

  let seloVant = null;
  if (hSim.tem4x) {
    seloVant = el('span', { class: 'badge-4x', title: hSim.vantagemRotulo || 'Fraqueza Dupla (4× Dano)' },
      hSim.pct4x >= 0.75 ? '💥 4× Dano' : `💥 4× (${Math.round(hSim.pct4x * 100)}%)`);
  } else if (hSim.pctSuperEfetivo >= 0.75) {
    seloVant = el('span', { class: 'badge-super-efetivo', title: hSim.vantagemRotulo || 'Super Efetivo (2× Dano)' }, '⚡ 2× Dano');
  }

  // Comparação com Top 1 XP
  const melhorXp = topXp[0];
  let compXpEl = null;
  if (melhorXp) {
    if (melhorXp.slug === hSim.slug) {
      compXpEl = el('span', { class: 'vant forte' }, '⭐ Você já está na MELHOR hunt para XP!');
    } else {
      const diffXp = melhorXp.xpPokemonH - hSim.xpPokemonH;
      const pctDiff = hSim.xpPokemonH > 0 ? Math.round((diffXp / hSim.xpPokemonH) * 100) : 100;
      if (diffXp > 0 || melhorXp.tem4x) {
        const tag4x = melhorXp.tem4x && !hSim.tem4x ? el('span', { class: 'badge-4x', style: 'margin-right: 4px;' }, '💥 4× Fraqueza Dupla!') : null;
        compXpEl = el('div', { class: 'comparacao-item' },
          tag4x,
          el('span', { class: 'comp-ganho' }, `+${pctDiff}% XP (+${curto(diffXp)}/h) mudando para `),
          el('b', {}, melhorXp.nome),
          el('button', {
            class: 'btn-ir-hunt pequeno',
            onclick: () => viajarParaHuntComCura(contaIdx, melhorXp.slug)
          }, 'Mudar para Top XP')
        );
      } else {
        compXpEl = el('span', { class: 'vant boa' }, '✓ XP ideal nesta faixa');
      }
    }
  }

  // Comparação com Top 1 Ouro
  const melhorOuro = topOuro[0];
  let compOuroEl = null;
  if (melhorOuro) {
    if (melhorOuro.slug === hSim.slug) {
      compOuroEl = el('span', { class: 'vant forte' }, '💰 Você já está na MELHOR hunt para Lucro de Ouro!');
    } else {
      const diffOuro = melhorOuro.ouroLiquidoH - hSim.ouroLiquidoH;
      if (diffOuro > 0) {
        compOuroEl = el('div', { class: 'comparacao-item' },
          el('span', { class: 'comp-ganho' }, `+${curtoMoeda(diffOuro)} Ouro líq/h mudando para `),
          el('b', {}, melhorOuro.nome),
          el('button', {
            class: 'btn-ir-hunt pequeno',
            onclick: () => viajarParaHuntComCura(contaIdx, melhorOuro.slug)
          }, 'Mudar para Top Ouro')
        );
      } else {
        compOuroEl = el('span', { class: 'vant boa' }, '✓ Lucro ideal nesta faixa');
      }
    }
  }

  // Alerta de prejuízo com poções
  const alertaPrejuizo = hSim.ouroLiquidoH < 0
    ? el('div', { class: 'alerta-prejuizo' }, `🚨 ATENÇÃO: Esta hunt dá PREJUÍZO (${curtoMoeda(hSim.ouroLiquidoH)} Ouro/h)! O gasto com poções é maior que o ouro ganho. Mude de hunt para não falir!`)
    : null;

  container.className = `card-hunt-atual ${hSim.ouroLiquidoH < 0 || hSim.umHit ? 'alerta' : ''}`;
  container.replaceChildren(
    el('div', { class: 'hunt-atual-topo' },
      el('div', { class: 'hunt-atual-info-esq' },
        spriteDaHunt(hRaw, 'hunt-atual-sprite'),
        el('div', {},
          el('div', { class: 'hunt-atual-etiqueta' }, '📍 SUA HUNT ATUAL (CAÇANDO AGORA)'),
          el('div', { class: 'hunt-atual-nome' }, `${hSim.nome} · ${rotuloRegiao(hSim)} · Nv ${fmt(hSim.nivel)}`),
          el('div', { class: 'top3-selos' }, seloTtk, seloRisco, seloVant)
        )
      ),
      el('div', { class: 'hunt-atual-metricas' },
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'XP Pokémon'),
          el('b', { class: 'top3-kpi xp' }, `${curto(hSim.xpPokemonH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Lucro Líquido'),
          el('b', { class: hSim.ouroLiquidoH > 0 ? 'top3-kpi ouro' : 'vant fraca' }, `${curtoMoeda(hSim.ouroLiquidoH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Gasto Poções'),
          el('span', { class: 'nota' }, `${curtoMoeda(hSim.custoPocoesH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Abates'),
          el('span', { class: 'nota' }, `${fmt(hSim.kph)}/h`)
        )
      )
    ),
    alertaPrejuizo,
    el('div', { class: 'hunt-atual-comparativo' },
      el('b', { class: 'comp-titulo' }, '⚖ Vale a pena mudar?'),
      compXpEl,
      compOuroEl
    )
  );
}

function desenharTrilha(todasSimuladas, d, pk, contaIdx, ctxSim) {
  const caixa = $('#hunts-caminho');
  const infoEl = $('#trilha-pokemon-info');
  const inputMeta = $('#trilha-meta-input');
  const checkAuto = $('#trilha-auto-check');
  if (!caixa || !pk) return;

  const cfg = (config.trilhaAuto && config.trilhaAuto[contaIdx]) || {};
  if (checkAuto) checkAuto.checked = Boolean(cfg.ativa && cfg.pokemonId === pk.id);

  const nivelAtual = Number(pk.nivel) || 1;
  const metaAtual = Number(inputMeta?.value) || cfg.metaNivel || Math.min(1000, nivelAtual + 150);
  if (inputMeta && !inputMeta.value) inputMeta.value = String(metaAtual);

  if (infoEl) {
    infoEl.textContent = `${pk.nome} Nv ${fmt(nivelAtual)} ➔ Meta: Nv ${fmt(metaAtual)} · ${cfg.ativa ? '🤖 Auto-Avanço Ligado' : 'Auto-Avanço desligado'}`;
  }

  const trilha = window.PokemonHuntCalc.gerarTrilhaDeUp(pk, d.hunts, metaAtual, ctxSim);

  if (trilha.jaAlcancou) {
    caixa.replaceChildren(el('p', { class: 'vazio' }, `O Pokémon ${pk.nome} já atingiu ou superou a meta de Nv ${fmt(metaAtual)}! Escolha uma meta maior para gerar a trilha.`));
    return;
  }

  if (!trilha.etapas.length) {
    caixa.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt encontrada para a meta informada.'));
    return;
  }

  // Atualiza config da conta
  config.trilhaAuto = config.trilhaAuto || {};
  config.trilhaAuto[contaIdx] = {
    ativa: Boolean(checkAuto?.checked),
    pokemonId: pk.id,
    pokemonNome: pk.nome,
    metaNivel: metaAtual,
    etapas: trilha.etapas
  };

  const cartaoEtapa = (e) => {
    const ativaAgora = nivelAtual >= e.nivelInicio && nivelAtual < e.nivelFim;
    const hReal = (d.hunts || []).find((x) => x.slug === e.huntSlug) || { slug: e.huntSlug, nome: e.huntNome, especies: [] };
    return el('div', { class: `passo ${ativaAgora ? 'agora' : ''}` },
      el('small', { class: 'titulo-passo' }, `Etapa ${e.etapa}: Nv ${e.nivelInicio} ➔ ${e.nivelFim}`),
      el('div', { class: 'passo-hunt' },
        spriteDaHunt(hReal, 'ico-passo'),
        el('div', {},
          el('b', {}, e.huntNome),
          el('small', {}, `${rotuloRegiao({ regiao: e.regiao })} · Nv ${fmt(e.huntNivel)}`)
        )
      ),
      el('div', { class: 'passo-num' },
        el('span', {}, `+${curto(e.xpPokemonH)} XP/h`),
        el('div', { style: 'display: flex; gap: 4px; align-items: center; justify-content: flex-end;' },
          el('small', { class: 'badge-ttk' }, `Mata em ${e.ttk}s`),
          e.tem4x ? el('small', { class: 'badge-4x' }, '💥 4×') : null
        )
      ),
      el('button', {
        class: 'btn-ir-hunt',
        style: 'margin-top: 4px; width: 100%;',
        onclick: () => {
          if (confirm(`Ir agora para a hunt da Etapa ${e.etapa}: ${e.huntNome}?`)) {
            viajarParaHuntComCura(contaIdx, e.huntSlug);
          }
        }
      }, ativaAgora ? 'Você está aqui' : 'Ir para esta Etapa')
    );
  };

  caixa.replaceChildren(
    el('div', { class: 'passos' }, ...trilha.etapas.map(cartaoEtapa))
  );
}

function desenharTabelaTodasHunts(simuladas, d, pk, contaIdx) {
  const ordem = $('#hunts-ordem').value || 'xpPokemonH';
  const regiao = hunts.regiao;
  const nivelMin = Number($('#hunts-nivel-min').value) || 0;
  const nivelMax = Number($('#hunts-nivel-max').value) || 0;
  const busca = $('#hunts-busca').value.trim().toLowerCase();
  const soLiberadas = $('#hunts-liberadas')?.checked !== false;
  const so4x = Boolean($('#hunts-so-4x')?.checked);
  const semRisco = $('#hunts-sem-risco')?.checked !== false;
  const evitarSazonal = $('#hunts-evitar-sazonal')?.checked !== false;

  const linhas = simuladas
    .filter((h) => (!soLiberadas || h.liberada) &&
      (!so4x || h.tem4x) &&
      (!regiao || regiaoDaHunt(h) === regiao) &&
      (!nivelMin || h.nivel >= nivelMin) &&
      (!nivelMax || h.nivel <= nivelMax) &&
      (!semRisco || (!h.umHit && h.hitPctMax < 0.65)) &&
      (!evitarSazonal || !h.perigoSazonal) &&
      (!busca || h.nome.toLowerCase().includes(busca)))
    .sort((a, b) => {
      if (ordem === 'ttk') return (a.ttk ?? 999) - (b.ttk ?? 999);
      if (ordem === 'vantagem') {
        return (b.tem4x ? 1 : 0) - (a.tem4x ? 1 : 0) ||
          (b.pct4x ?? 0) - (a.pct4x ?? 0) ||
          (b.vantagem ?? 0) - (a.vantagem ?? 0) ||
          (b.scoreXp ?? 0) - (a.scoreXp ?? 0) ||
          (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0);
      }
      if (ordem === 'xpPokemonH') {
        return (b.scoreXp ?? b.xpPokemonH) - (a.scoreXp ?? a.xpPokemonH) || (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0);
      }
      return (b[ordem] ?? -1) - (a[ordem] ?? -1);
    });

  $('#hunts-info').textContent = [
    `Treinador Nv ${fmt(d.nivelTreinador)}`,
    pk ? `avaliando ${pk.nome} Nv ${fmt(pk.nivel)} (${(pk.tipos || []).join('/')})` : null,
    `${fmt(linhas.length)} hunts encontradas`
  ].filter(Boolean).join(' · ');

  desenharRegioesHunt(simuladas);

  if (!linhas.length) {
    $('#hunts-tabela').replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt com esses filtros.'));
    return;
  }

  $('#hunts-tabela').replaceChildren(el('table', {},
    el('thead', {}, el('tr', {},
      el('th', {}, '#'), el('th', {}, 'Hunt'), el('th', {}, 'Região'), el('th', {}, 'Nv'),
      el('th', {}, 'Vantagem'),
      el('th', {}, 'XP pokémon/h'), el('th', {}, 'Ouro Líquido/h'), el('th', {}, 'Mata em (TTK)'),
      el('th', {}, 'Abates/h'), el('th', {}, 'Risco'), el('th', {}, 'Ação'))),
    el('tbody', {}, ...linhas.slice(0, 150).flatMap((h, n) => {
      const pctRisco = Math.round(h.hitPctMax * 100);
      const seloRisco = h.umHit
        ? el('span', { class: 'badge-risco-perigo' }, '⚠ 1-Hit')
        : pctRisco >= 50
          ? el('span', { class: 'badge-risco-medio' }, `▲ ${pctRisco}%`)
          : el('span', { class: 'badge-risco-seguro' }, `✓ ${pctRisco}%`);

      let badgeVant = el('span', { class: 'vant neutra', title: h.vantagemRotulo || '1× Neutro' }, '1×');
      if (h.tem4x) {
        badgeVant = el('span', { class: 'vant quatro-x', title: h.vantagemRotulo || '4× Fraqueza Dupla' },
          h.pct4x >= 0.75 ? '💥 4×' : `💥 4× (${Math.round(h.pct4x * 100)}%)`);
      } else if (h.pctSuperEfetivo >= 0.75) {
        badgeVant = el('span', { class: 'vant forte', title: h.vantagemRotulo || '2× Super Efetivo' }, '⚡ 2×');
      } else if (h.pctSuperEfetivo > 0) {
        badgeVant = el('span', { class: 'vant boa', title: h.vantagemRotulo || '2× Parcial' }, `⚡ 2× (${Math.round(h.pctSuperEfetivo * 100)}%)`);
      } else if (h.vantagem > 1.2) {
        badgeVant = el('span', { class: 'vant boa', title: h.vantagemRotulo }, `▲ ${h.vantagem}×`);
      } else if (h.vantagem < 0.8) {
        badgeVant = el('span', { class: 'vant fraca', title: h.vantagemRotulo }, `▼ ${h.vantagem}×`);
      }

      const btnIr = el('button', {
        class: 'btn-ir-hunt',
        onclick: (e) => {
          e.stopPropagation();
          viajarParaHuntComCura(contaIdx, h.slug);
        }
      }, 'Ir');

      const tc = config.topCatch?.contas?.[contaIdx];
      const capturados = tc?.capturados || {};
      let tcBadge = null;
      if (Array.isArray(h.especies) && h.especies.length > 0) {
        const faltam = h.especies.filter((x) => !capturados[x.pokeId]);
        const pegos = h.especies.length - faltam.length;
        if (faltam.length === 0) {
          tcBadge = el('span', { class: 'tc-badge-tabela concluida', title: 'Todos os pokémons desta hunt foram capturados no Top Catch esta semana' }, '🏆 100%');
        } else {
          tcBadge = el('span', { class: 'tc-badge-tabela', title: `Top Catch: faltam ${faltam.map((x) => x.nome).join(', ')}` }, `🏆 ${pegos}/${h.especies.length}`);
        }
      }

      return [
        el('tr', {
          class: (h.slug === (d.atualSlug || '') ? 'atual ' : '') + 'clicavel' + (hunts.aberta === h.slug ? ' aberta' : ''),
          title: 'Clique para ver drops e detalhes',
          onclick: () => { hunts.aberta = hunts.aberta === h.slug ? null : h.slug; desenharHunts(); }
        },
          el('td', {}, String(n + 1)),
          el('td', { class: 'item' }, spriteDaHunt(h, 'ico-hunt'), h.nome, tcBadge, h.slug === (d.atualSlug || '') ? el('small', {}, ' · atual') : null),
          el('td', {}, rotuloRegiao(h)),
          el('td', {}, fmt(h.nivel)),
          el('td', {}, badgeVant),
          el('td', { class: 'calc' }, curto(h.xpPokemonH)),
          el('td', { class: h.ouroLiquidoH > 0 ? 'calc' : 'vant fraca' }, curto(h.ouroLiquidoH)),
          el('td', {}, `${h.ttk}s`),
          el('td', {}, fmt(h.kph)),
          el('td', {}, seloRisco),
          el('td', {}, btnIr)
        ),
        hunts.aberta === h.slug ? el('tr', { class: 'ficha-linha' }, el('td', { colspan: '11' }, fichaHunt(h, d))) : null
      ].filter(Boolean);
    }))));
}

function desenharHunts() {
  const i = Number($('#hunts-conta').value) || 0;
  const d = hunts.dados[i];
  if (!d) return;
  const pk = preencherPokemons(i, d);
  if (!pk) return;

  const ctxSim = {
    nivelTreinador: d.nivelTreinador || 0,
    diaSazonal: d.diaSazonal || null,
    tabelaTipos: d.tabelaTipos || {},
    diagonal: d.diagonal || {},
    multXpPk: Number(d.multXpPk) || Number(d.tiposBoost?.find((b) => b.chave === 'pokexp')?.mult) || 1,
    multXpTr: Number(d.multXpTr) || Number(d.tiposBoost?.find((b) => b.chave === 'xp')?.mult) || 1,
    farmEventoPct: Number(d.bonusLootPct) || Number(d.farmEventoPct) || 0,
    huntAtualSlug: (d.hunts.find((h) => h.atual) || {}).slug || ''
  };

  const simuladas = window.PokemonHuntCalc.simularTodasHunts(pk, d.hunts, ctxSim);

  // 1. Card do Tipo do Dia
  desenharCardSazonal(d.diaSazonal, pk);

  // 2. Top 3 XP e Top 3 Ouro
  const { topXp, topOuro } = window.PokemonHuntCalc.obterRecomendacoesTop(simuladas);
  desenharTop3Cards(topXp, topOuro, i);

  // 3. Card de Comparação da Hunt Atual
  desenharCardHuntAtual(d, pk, i, ctxSim, topXp, topOuro);

  // 4. Trilha de Up Inteligente
  desenharTrilha(simuladas, d, pk, i, ctxSim);

  // 5. Todas as Hunts
  desenharTabelaTodasHunts(simuladas, d, pk, i);
}

// Os chips das regiões, com quantas hunts cada uma tem (contando os filtros de nível e "só liberadas").
function desenharRegioesHunt(todas) {
  const conta = {};
  for (const h of todas) { const r = regiaoDaHunt(h); conta[r] = (conta[r] || 0) + 1; }
  $('#hunts-regioes').replaceChildren(
    el('button', { class: 'cat' + (!hunts.regiao ? ' on' : ''), onclick: () => { hunts.regiao = ''; desenharHunts(); } }, 'Todas'),
    ...REGIOES_HUNT.filter(([id]) => conta[id]).map(([id, nome, nivel]) =>
      el('button', { class: 'cat' + (hunts.regiao === id ? ' on' : ''), title: `Abre no Nv ${fmt(nivel)}`, onclick: () => { hunts.regiao = id; desenharHunts(); } },
        nome, el('small', {}, ` ${conta[id]}`))));
}

// A ficha da hunt, como o Hunt Analyser do mapa do jogo: tipos do pokémon principal, fraquezas e
// resistências, os drops de cada espécie e os raros (na Outland, pela chance do seu degrau).
function fichaHunt(h, d) {
  const tipos = (lista, classe) => lista.length
    ? el('div', { class: 'ficha-tipos ' + classe }, ...lista.map((x) => el('span', { class: 'tipo-chip' }, x.tipo, el('em', {}, ` ×${String(x.mult).replace('.', ',')}`))))
    : el('small', { class: 'nota' }, 'nenhum');
  const raros = h.raros || [];
  const kph = Number(h.kph || h.killsH) || 1000;

  return el('div', { class: 'ficha-hunt' },
    el('div', { class: 'ficha-col' },
      el('b', {}, `${h.nome} · ${rotuloRegiao(h)} · Nv ${fmt(h.nivel)}`),
      h.tiposPrincipal && h.tiposPrincipal.length ? el('small', { class: 'nota' }, `Pokémon principal: ${h.tiposPrincipal.join(' / ')}`) : null,
      el('div', { class: 'ficha-sec' }, 'Fraco a'), tipos(h.fracos || [], 'bom'),
      el('div', { class: 'ficha-sec' }, 'Resiste a'), tipos(h.resiste || [], 'ruim'),
      raros.length ? el('div', { class: 'ficha-sec' }, h.area === 'outland' && d.outland ? `Raros Outland · ${d.outland.rotulo}${d.outland.mult > 1 ? ` (×${d.outland.mult})` : ''}` : 'Raros') : null,
      raros.length ? el('ul', { class: 'ficha-drops' }, ...raros.map((r) => {
        const tempo = tempoEstimadoDrop(kph, r.chance);
        return el('li', {},
          el('span', {}, r.n),
          el('b', {}, `${chanceRara(r.chance)}${tempo !== '—' ? ` · est. ${tempo}` : ''}`)
        );
      })) : null
    ),
    el('div', { class: 'ficha-col ficha-drops-col' },
      el('div', { class: 'ficha-sec' }, `Drops de Itens (${fmt(kph)} abates/h)`),
      (h.drops || []).length ? el('div', { class: 'ficha-especies' }, ...(h.drops || []).map((e) => {
        const spawnTxt = e.pctSpawn ? ` · ${e.pctSpawn}% dos monstros` : '';
        return el('div', { class: 'ficha-especie' },
          el('div', { class: 'ficha-especie-nome' },
            (dexDaEspecie({ pokeId: e.pokeId, nome: e.nome }) ? spriteDaEspecie(dexDaEspecie({ pokeId: e.pokeId, nome: e.nome }), 'ico-hunt') : null),
            el('span', {}, e.nome || `#${e.pokeId}`),
            el('small', { class: 'nota' }, spawnTxt)
          ),
          el('ul', { class: 'ficha-drops' }, ...e.itens.map((x) => {
            const chanceReal = e.pctSpawn ? (e.pctSpawn / 100) * (x.pct / 100) : (x.pct / 100);
            const tempo = tempoEstimadoDrop(kph, chanceReal);
            return el('li', {},
              el('span', {}, x.n),
              el('b', {}, x.pct > 0 ? `${pctDrop(x.pct)}${tempo !== '—' ? ` (est. ${tempo})` : ''}` : 'nunca cai')
            );
          }))
        );
      })) : el('small', { class: 'nota' }, 'Sem drops nesta hunt.')
    )
  );
}

function seloVantagem(v) {
  if (v == null) return el('span', { class: 'vant neutra' }, '—');
  const classe = v >= 2.5 ? 'forte' : v > 1 ? 'boa' : v === 1 ? 'neutra' : v > 0 ? 'fraca' : 'imune';
  return el('span', { class: 'vant ' + classe }, `×${String(v).replace('.', ',')}`);
}

function montarHunts() {
  const sel = $('#hunts-conta');
  sel.replaceChildren(...config.contas.map((c, i) => el('option', { value: String(i) }, c.nome)));
  sel.addEventListener('change', () => { if (hunts.dados[Number(sel.value)]) desenharHunts(); pedirHunts(); });
  $('#hunts-pokemon').addEventListener('change', (e) => {
    pokemonEscolhido[Number(sel.value) || 0] = Number(e.target.value) || e.target.value;
    desenharHunts();
    pedirHunts();
  });
  $('#hunts-atualizar').addEventListener('click', pedirHunts);
  for (const id of ['#hunts-ordem', '#hunts-liberadas', '#hunts-so-4x', '#hunts-sem-risco', '#hunts-evitar-sazonal', '#hunts-nivel-min', '#hunts-nivel-max']) {
    const elId = $(id);
    if (elId) elId.addEventListener('change', desenharHunts);
  }
  $('#hunts-busca')?.addEventListener('input', desenharHunts);
  $('#trilha-gerar-btn')?.addEventListener('click', desenharHunts);
  $('#trilha-meta-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      desenharHunts();
    }
  });
  $('#trilha-auto-check')?.addEventListener('change', (e) => {
    const i = Number(sel.value) || 0;
    config.trilhaAuto = config.trilhaAuto || {};
    config.trilhaAuto[i] = config.trilhaAuto[i] || {};
    config.trilhaAuto[i].ativa = e.target.checked;
    salvar({ trilhaAuto: config.trilhaAuto });
    desenharHunts();
  });
  $('#hunts-toggle-todas')?.addEventListener('click', () => {
    const conteudo = $('#hunts-todas-conteudo');
    const seta = $('#hunts-toggle-todas .seta-toggle');
    if (!conteudo) return;
    const aberto = !conteudo.hidden;
    conteudo.hidden = aberto;
    if (seta) seta.textContent = aberto ? '▼' : '▲';
    if (!aberto) desenharHunts();
  });
  document.querySelector('.abas button[data-vista="hunts"]')?.addEventListener('click', pedirHunts);
}

// ------------------------------------------------------------------ Mercado: preços do RMT

const mercado = { lidos: new Map(), em: null, conta: 0, medias: {}, filtro: '' };
// As mesmas categorias do Mercado da Comunidade do jogo (só as raras). Diamantes saíram do mercado do jogo.
const CATEGORIAS_MERCADO = [
  ['', 'Todas'], ['box', 'Boxes'], ['casa', 'Casas'], ['bicicleta', 'Bicicletas'], ['skin', 'Skins'],
  ['fragment', 'Fragmentos'], ['boss', 'Boss Tokens'], ['ticket', 'Tickets']
];
const COMISSAO = 0.15;

function atualizarPrecos(manual) {
  const i = Number($('#mercado-conta').value);
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) {
    if (manual) $('#mercado-tabela').replaceChildren(el('p', { class: 'vazio' }, 'Essa conta não está conectada ao jogo.'));
    $('#radar-status').textContent = 'Conta escolhida sem conexão com o jogo.';
    return;
  }
  if (manual && !mercado.em) $('#mercado-tabela').replaceChildren(el('p', { class: 'vazio' }, 'Pedindo os preços ao jogo…'));
  mercado.ultimaVez = Date.now();
  c.webview.send('central', { tipo: 'varrerPrecos' });
}

// Opções do radar (aba Mercado e celular): o padrão, o que está salvo, e o que a tela mostra.
const RADAR_PADRAO = { ativo: false, conta: 0, desconto: 30, moedaMedia: 'orb', minVendas: 5, auto: true, minutos: 2 };
const radarAtual = () => ({ ...RADAR_PADRAO, ...(config.radar || {}) });
function desenharRadar() {
  const rd = radarAtual();
  $('#mercado-conta').value = String(rd.conta);
  $('#radar-ativo').checked = rd.ativo;
  $('#radar-desconto').value = rd.desconto;
  $('#radar-moeda').value = rd.moedaMedia;
  $('#radar-vendas').value = rd.minVendas;
  $('#radar-auto').checked = rd.auto;
  $('#radar-minutos').value = rd.minutos;
}
// Salva as opções do radar e aplica na hora. Vale para a aba Mercado e para o celular (mesmo caminho).
async function salvarRadar(parcial) {
  await salvar({ radar: { ...radarAtual(), ...parcial } });
  desenharRadar();
  enviarSniper();
  if (config.radar.ativo) atualizarPrecos(false);
  celularSujo.mercado = true;
}
function lerRadarDaTela() {
  return {
    ativo: $('#radar-ativo').checked,
    conta: Number($('#mercado-conta').value),
    desconto: Math.min(95, Math.max(1, Number($('#radar-desconto').value) || 30)),
    moedaMedia: $('#radar-moeda').value,
    minVendas: Math.max(0, Number($('#radar-vendas').value) || 0),
    auto: $('#radar-auto').checked,
    minutos: Math.min(60, Math.max(1, Number($('#radar-minutos').value) || 2))
  };
}

function montarMercado() {
  const sel = $('#mercado-conta');
  sel.replaceChildren(...config.contas.map((c, i) => el('option', { value: String(i) }, c.nome)));
  desenharRadar();
  for (const id of ['#radar-ativo', '#radar-desconto', '#radar-moeda', '#radar-vendas', '#radar-auto', '#radar-minutos', '#mercado-conta']) {
    $(id).addEventListener('change', () => salvarRadar(lerRadarDaTela()));
  }
  $('#mercado-atualizar').addEventListener('click', () => atualizarPrecos(true));
  // Os "há N min" e o "desatualizado" envelhecem sozinhos: redesenha a tabela a cada 30 s, só com a aba aberta.
  setInterval(() => {
    if (vistaAtiva('mercado')) { if (mercado.em) desenharMercado(); desenharHistoricoGlobal(); }
  }, 30_000);
  // Atualização automática: a tabela e o radar usam a mesma leitura de preços.
  setInterval(() => {
    const r = config.radar || {};
    if (!(r.auto || r.ativo)) return;
    if (Date.now() - (mercado.ultimaVez || 0) >= (Number(r.minutos) || 2) * 60_000) atualizarPrecos(false);
  }, 15_000);
  $('#mercado-ambas').addEventListener('change', desenharMercado);
  // "Limpar" só esconde os sorteios da lista; o histórico de compras continua salvo.
  $('#limpar-sorteios').addEventListener('click', async () => { await salvar({ sorteiosOcultosAte: Date.now() }); desenharSorteios(); });
  $('#hist-mais').addEventListener('click', () => { filtroHistorico.visiveis += PAGINA_HISTORICO; desenharHistoricoCompras(); });
  $('#limpar-sugestoes').addEventListener('click', () => { [...sugestoesPendentes].forEach((s) => resolverSugestao(s, false)); });
}

async function receberPrecos(i, dados) {
  if (dados.erro) return $('#mercado-tabela').replaceChildren(el('p', { class: 'vazio' }, dados.erro));
  // Cada item guarda a sua última leitura (campos, valores e hora). Item que some de uma resposta
  // mantém a leitura antiga e vira "desatualizado" depois do limite, em vez de sumir da tabela.
  const emItens = dados.emItens || {};
  for (const [id, r] of Object.entries(dados.resumo || {})) {
    if (r && typeof r === 'object') mercado.lidos.set(Number(id), leituraDe(r, emItens[id] || dados.em, (dados.categoria || {})[id]));
  }
  mercado.medias = dados.medias || {};
  mercado.em = dados.em;
  mercado.conta = i;
  celularSujo.mercado = true;
  const r = config.radar || {};
  $('#radar-status').textContent = `Preços lidos às ${new Date(dados.em).toLocaleTimeString('pt-BR')}` +
    (r.ativo ? ` · radar procurando ${r.desconto}% abaixo da média` : '') +
    (r.auto || r.ativo ? ` · próxima leitura em ${r.minutos || 2} min` : '');
  await carregarCatalogo();
  desenharMercado();
}

const primeiroNum = (...v) => v.map(Number).find((n) => isFinite(n) && n > 0) ?? null;
// Número válido (zero conta) ou nulo.
const numeroOuNulo = (...v) => v.find((x) => typeof x === 'number' && isFinite(x) && x >= 0) ?? null;

// Leitura de um item no resumo do jogo: quando chegou, se o jogo mandou cada campo de preço (mesmo
// que nulo) e o menor valor. "anuncios" zero quer dizer que não há anúncio nenhum.
function leituraDe(r, em, cat) {
  const campos = { gold: ['minGold', 'gold', 'menorGold'], orb: ['minOrb', 'orb', 'minGema', 'menorOrb'] };
  const campo = {};
  const valor = {};
  for (const [moeda, nomes] of Object.entries(campos)) {
    campo[moeda] = nomes.some((n) => n in r);
    valor[moeda] = numeroOuNulo(...nomes.map((n) => r[n]));
  }
  return {
    em, cat: cat || '', nome: r.nome || r.name || '', anuncios: numeroOuNulo(r.anuncios), campo, valor,
    qtd: primeiroNum(r.qtd, r.quantidade, r.total, r.ofertas, r.anuncios)
  };
}
const SEM_LEITURA = { em: null, campo: {}, anuncios: null, valor: {} };

// Estado do preço de um item numa moeda. A ordem importa: desatualizado vence os outros.
//   disp           preço lido
//   sem_oferta     o jogo respondeu, mas sem anúncio (anuncios 0 ou campo de preço nulo)
//   nao_lido       o item nunca apareceu, ou o jogo não mandou o campo dessa moeda
//   desatualizado  a última leitura é mais antiga que o limite
function estadoDoPreco(l, moeda, agora, limiteMs) {
  if (!l || l.em == null) return 'nao_lido';
  if (agora - l.em > limiteMs) return 'desatualizado';
  if (!l.campo[moeda]) return 'nao_lido';
  if (l.anuncios === 0 || l.valor[moeda] == null) return 'sem_oferta';
  return 'disp';
}
const ROTULO_ESTADO = { sem_oferta: 'sem oferta', nao_lido: 'não lido' };
// Desatualizado: sem leitura há mais de 2 × o intervalo configurado no radar (padrão 2 min).
const limiteDesatualizado = () => (Number((config.radar || {}).minutos) || 2) * 2 * 60_000;

function tempoDesde(em) {
  const min = Math.floor((Date.now() - em) / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h`;
}

// Categoria de um item do catálogo pelo nome (usada só para os itens ainda não lidos).
function categoriaDoItem(nome) {
  const n = String(nome || '').toLowerCase();
  if (/fragment|fragmento/.test(n)) return 'fragment';
  if (/token/.test(n)) return 'boss';
  if (/ticket/.test(n)) return 'ticket';
  if (/casa|house/.test(n)) return 'casa';
  if (/bicicleta|bike/.test(n)) return 'bicicleta';
  if (/caixa|box/.test(n)) return 'box';
  return '';
}
// Itens das categorias raras que o catálogo do jogo conhece: aparecem como "não lido" até entrarem numa leitura.
function candidatosNaoLidos() {
  return (catalogo.lista || [])
    .filter((it) => ['pecas', 'fragmentos', 'tickets'].includes(it.grupo))
    .map((it) => ({ id: it.id, nome: it.name, icone: it.icone, cat: categoriaDoItem(it.name) }))
    .filter((c) => c.cat);
}

function desenharCategoriasMercado() {
  const contagem = {};
  for (const l of mercado.lidos.values()) if (l.cat) contagem[l.cat] = (contagem[l.cat] || 0) + 1;
  $('#mercado-cats').replaceChildren(...CATEGORIAS_MERCADO.map(([id, nome]) =>
    el('button', { class: 'cat' + (mercado.filtro === id ? ' on' : ''), onclick: () => { mercado.filtro = id; desenharMercado(); } },
      nome, id && mercado.em ? el('small', {}, ` ${contagem[id] || 0}`) : null)));
}

// Uma linha da tabela: o estado e o valor de cada moeda, e as contas que dependem dos dois preços.
function linhaDoMercado(base, l, agora, limite) {
  const eG = estadoDoPreco(l, 'gold', agora, limite);
  const eO = estadoDoPreco(l, 'orb', agora, limite);
  const gold = eG === 'disp' ? l.valor.gold : null;
  const gema = eO === 'disp' ? l.valor.orb : null;
  const ambos = gold != null && gema != null && gema > 0;
  return {
    ...base, eG, eO, gold, gema, ambos,
    goldUlt: l.valor.gold ?? null, gemaUlt: l.valor.orb ?? null, em: l.em,
    // Comprar em Coins e revender em Gemas: Coins gastas por Gema líquida recebida.
    coinsPorGema: ambos ? gold / (gema * (1 - COMISSAO)) : null,
    // Comprar em Gemas e revender em Coins: Coins líquidas recebidas por Gema gasta.
    coinsPorGemaVendida: ambos ? (gold * (1 - COMISSAO)) / gema : null
  };
}

// As linhas do mercado (lidas e as raras ainda não lidas), na ordem da tabela. Usada pela aba e pelo celular.
function linhasDoMercado(filtro, soAmbas) {
  const agora = Date.now();
  const limite = limiteDesatualizado();
  const linhas = [];
  // Itens lidos (que podem já estar desatualizados) e os das categorias raras ainda não lidos.
  const pendentes = new Map(candidatosNaoLidos().map((c) => [c.id, c]));
  for (const id of new Set([...mercado.lidos.keys(), ...pendentes.keys()])) {
    const l = mercado.lidos.get(id);
    const cand = pendentes.get(id);
    const cat = l ? l.cat : cand.cat;
    if (filtro && cat !== filtro) continue;
    const it = catalogo.lista.find((x) => x.id === id)
      || [...catalogo.nossos, ...catalogo.base].filter((x) => x && x.id === id).map((x) => ({ name: x.name, icone: iconeDoItem(x.icon) }))[0];
    const md = ((mercado.medias || {})[id] || {}).orb || {};
    const row = linhaDoMercado({
      id, cat, nome: (it && it.name) || (l && l.nome) || (cand && cand.nome) || `Item #${id}`, icone: it && it.icone,
      qtd: l ? l.qtd : null, mediaGema: md.media || null, vendasGema: md.unidades || 0
    }, l || SEM_LEITURA, agora, limite);
    if (soAmbas && !row.ambos) continue;
    linhas.push(row);
  }
  // Os mais baratos em relação à média primeiro; sem média, pelo Coins por Gema. Sem preço vai para o fim.
  const pct = (l) => (l.mediaGema && l.gema ? l.gema / l.mediaGema : Infinity);
  linhas.sort((a, b) => pct(a) - pct(b) || (a.coinsPorGema ?? Infinity) - (b.coinsPorGema ?? Infinity));
  return linhas;
}

function desenharMercado() {
  desenharCategoriasMercado();
  if (!mercado.em) return;
  const soAmbas = $('#mercado-ambas').checked;
  const filtro = mercado.filtro;
  const NOME_CAT = Object.fromEntries(CATEGORIAS_MERCADO);
  const limite = limiteDesatualizado();
  const linhas = linhasDoMercado(filtro, soAmbas);
  if (!linhas.length) {
    return $('#mercado-tabela').replaceChildren(el('p', { class: 'vazio' },
      soAmbas ? 'Nenhum item desta categoria à venda nas duas moedas agora. Desmarque "Só itens à venda nas duas moedas" para ver todos.' : 'Nenhum anúncio nesta categoria agora.'));
  }

  const num = (n, casas = 0) => (n == null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: casas }));
  const atualizado = new Date(mercado.em).toLocaleTimeString('pt-BR');
  // Preço de uma moeda: o valor, "sem oferta", "não lido" ou o último valor marcado como desatualizado.
  const celulaPreco = (estado, valor, ultimo) => {
    if (estado === 'disp') return el('td', {}, num(valor));
    if (estado === 'desatualizado') {
      return el('td', { class: 'desatualizado', title: `sem leitura há mais de ${Math.round(limite / 60_000)} min` },
        ultimo != null ? [num(ultimo), el('small', {}, ' · desatualizado')] : 'desatualizado');
    }
    return el('td', { class: 'sem-dado' }, ROTULO_ESTADO[estado]);
  };
  const celulaLido = (em) => el('td', { class: 'quando', title: em ? new Date(em).toLocaleString('pt-BR') : 'nunca lido nesta sessão' },
    em ? tempoDesde(em) : '—');
  $('#mercado-tabela').replaceChildren(
    el('p', { class: 'nota' }, `${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'} · preços pela ${config.contas[mercado.conta].nome}, última leitura às ${atualizado}`),
    el('p', { class: 'nota legenda' }, `Sem oferta: o jogo respondeu sem anúncio. Não lido: o jogo ainda não mandou o preço. Desatualizado: sem leitura há mais de ${Math.round(limite / 60_000)} min (2 × o intervalo).`),
    el('table', {},
      el('thead', {}, el('tr', {},
        el('th', {}, 'Item'), el('th', {}, 'Menor em Coins'), el('th', {}, 'Menor em Gemas'),
        el('th', { title: 'Preço médio vendido em Gemas nos últimos 7 dias (unidades vendidas)' }, 'Média 7d em Gemas'),
        el('th', { title: 'Menor anúncio em Gemas comparado à média de 7 dias' }, '% da média'),
        el('th', { title: 'Comprar em Coins e revender em Gemas (menor = melhor)' }, 'Coins por Gema'),
        el('th', { title: 'Comprar em Gemas e revender em Coins (maior = melhor)' }, 'Coins por Gema vendida'),
        el('th', { title: 'Quando o preço foi lido pela última vez' }, 'Lido'))),
      el('tbody', {}, ...linhas.map((l, n) => el('tr', {
        class: [n < 5 && l.mediaGema && l.gema && l.gema / l.mediaGema <= 0.85 ? 'destaque' : '', l.em == null ? 'nao-lido' : ''].filter(Boolean).join(' ')
      },
        el('td', { class: 'item' }, l.icone ? el('img', { src: l.icone, alt: '' }) : null, l.nome,
          el('small', {}, [NOME_CAT[l.cat] && !filtro ? ` · ${NOME_CAT[l.cat]}` : '', l.qtd ? ` · ${num(l.qtd)} à venda` : ''].join(''))),
        celulaPreco(l.eG, l.gold, l.goldUlt),
        celulaPreco(l.eO, l.gema, l.gemaUlt),
        el('td', {}, l.mediaGema ? `${num(l.mediaGema)} (${num(l.vendasGema)} un.)` : '—'),
        el('td', { class: l.mediaGema && l.gema && l.gema / l.mediaGema <= 0.7 ? 'barato' : '' }, l.mediaGema && l.gema ? `${Math.round((l.gema / l.mediaGema) * 100)}%` : '—'),
        el('td', { class: 'calc' }, num(l.coinsPorGema)),
        el('td', { class: 'calc' }, num(l.coinsPorGemaVendida)),
        celulaLido(l.em))))));
}

// ------------------------------------------------------------------ Sniper

function salvarConta(i, parcial) {
  const lista = config.sniper.contas.map((c, j) => (j === i ? { ...c, ...parcial } : c));
  return salvar({ sniper: { ...config.sniper, contas: lista } });
}

function enviarSniper() {
  const sn = config.sniper;
  contas.forEach((c, i) => {
    const meu = sn.contas[i];
    c.el.classList.toggle('sniper', meu.ativo);
    c.tagSniper.textContent = meu.ativo ? 'SNIPER ON' : '';
    if (!meu.ativo) for (const [id, r] of reivindicados) if (r.conta === i) reivindicados.delete(id);
    if (!c.pronta) return;
    const rd = config.radar || {};
    c.webview.send('central', {
      tipo: 'radar',
      ativo: Boolean(rd.ativo) && Number(rd.conta) === i,
      desconto: rd.desconto, moedaMedia: rd.moedaMedia, minVendas: rd.minVendas
    });
    c.webview.send('central', {
      tipo: 'sniper',
      ativo: meu.ativo,
      regras: meu.regras,
      margemMs: sn.margemMs,
      varreduraSeg: sn.varreduraSeg
    });
  });
  const ligados = sn.contas.filter((c) => c.ativo).length;
  const selo = $('#selo-sniper');
  selo.textContent = ligados ? String(ligados) : 'off';
  selo.classList.toggle('on', ligados > 0);
}

// ------------------------------------------------------------------ Captura: lançar bolas

// Bolas, poções e regras do sniper/captura: o mesmo código que o painel do celular usa (regras.js).
const { NOMES_BOLA, POCOES_LOJA } = window.Regras;
const REPOSICAO_PADRAO = () => ({
  bola: { ativo: false, id: 1, abaixoDe: 50, qtd: 1000, limite: 0 },
  pocao: { ativo: false, id: 200, abaixoDe: 50, qtd: 1000, limite: 0 }
});

function enviarCaptura(i) {
  const cfg = config.captura.contas[i];
  const c = contas[i];
  if (c && c.pronta) c.webview.send('central', { tipo: 'captura', ativo: cfg.ativo, modo: cfg.modo, ballId: cfg.ballId, reposicao: cfg.reposicao || REPOSICAO_PADRAO() });
}

async function mudarCaptura(i, parcial) {
  config.captura.contas[i] = { ...config.captura.contas[i], ...parcial };
  if ('ativo' in parcial && config.captura.contas[i].modo === 'topCatch') {
    config.topCatch = config.topCatch || { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
    config.topCatch.contas[i] = config.topCatch.contas[i] || PADRAO_TOP_CATCH();
    config.topCatch.contas[i].ativo = Boolean(parcial.ativo);
    if (parcial.ativo) {
      config.topCatch.contas[i].huntInicioEm = Date.now();
      config.topCatch.contas[i].huntsPularTemp = [];
      setTimeout(() => executarCicloTopCatch(i), 150);
    }
    await salvar({ topCatch: config.topCatch });
  }
  await salvar({ captura: config.captura });
  enviarCaptura(i);
  desenharCaptura();
}

const haQuanto = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60_000)} min`);

function textoCaptura(cfg, e, cap, i = 0) {
  const on = Boolean(e.conectado);
  if (cfg.ativo && !on) return { classe: '', txt: ['Pausado: a conta está desconectada. Volta sozinho quando ela reconectar.'] };
  if (!on) return { classe: '', txt: ['Conta desconectada'] };
  if (cfg.ativo && cap.pausa === 'sem_bola') return { classe: 'alerta', txt: [`Pausado: acabou a ${NOMES_BOLA[cfg.ballId] || 'bola escolhida'}. Escolha outra bola ou compre mais.`] };
  if (cfg.ativo) {
    if (cfg.modo === 'topCatch') {
      const tc = config.topCatch?.contas?.[i] || {};
      const totalSem = Object.keys(tc.capturados || {}).length;
      const huntAtual = e.hunt || e.huntSlug || '';
      return {
        classe: 'lancando',
        txt: ['🏆 Farm Top Catch ativo · ', el('b', {}, `${totalSem} espécies`), ` capturadas nesta semana${huntAtual ? ` · caçando em ${huntAtual}` : ''}`]
      };
    }
    if (!cap.lancadas) return { classe: 'lancando', txt: ['Ligado · esperando um pokémon cair'] };
    const partes = ['Lançando · ', el('b', {}, fmt(cap.lancadas)), ' bolas nesta sessão · ', el('b', {}, fmt(cap.capturas)), cap.capturas === 1 ? ' captura' : ' capturas'];
    if (cap.chance != null) partes.push(` · chance ${(cap.chance * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
    if (cap.ultimaEm) partes.push(` · última há ${haQuanto(Date.now() - cap.ultimaEm)}`);
    if (cap.perdidos) partes.push(' · ', el('b', { class: 'perdidos' }, fmt(cap.perdidos)), ' sem bola');
    return { classe: 'lancando', txt: partes };
  }
  if (cfg.modo === 'topCatch') {
    const totalSem = Object.keys(config.topCatch?.contas?.[i]?.capturados || {}).length;
    return { classe: '', txt: ['Desligado · ', el('b', {}, `${totalSem} espécies`), ' no placar semanal do Top Catch'] };
  }
  if (cap.ultimaCaptura && cap.ultimaCaptura.nome) {
    return {
      classe: '', txt: ['Desligado · na última vez capturou ', el('b', {}, cap.ultimaCaptura.nome + (cap.ultimaCaptura.shiny ? ' ✨' : '')),
        ` com ${fmt(cap.ultimaCaptura.bolas)} ${cap.ultimaCaptura.bolas === 1 ? 'bola' : 'bolas'}`]
    };
  }
  return { classe: '', txt: ['Desligado'] };
}

function desenharCaptura() {
  const grade = $('#captura-grade');
  if (!grade || !config.captura) return;
  const ligadas = config.captura.contas.filter((c) => c.ativo).length;
  $('#selo-captura').textContent = String(ligadas);
  $('#selo-captura').hidden = !ligadas;
  if (!$('#vista-captura').classList.contains('ativa')) return; // só desenha com a aba aberta
  // Não redesenha enquanto você digita num campo numérico da reposição (o redesenho tiraria o foco).
  const foco = document.activeElement;
  if (foco && grade.contains(foco) && foco.classList.contains('rep-num')) return;

  grade.replaceChildren(...contas.map((c, i) => {
    const cfg = config.captura.contas[i];
    const tc = config.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
    const e = c.estado || {};
    const t = e.tel || {};
    const cap = e.captura || {};
    const on = Boolean(e.conectado);
    const nome = config.contas[i].nome;
    const bolas = cap.bolas || {};
    // As bolas que a conta tem (e a escolhida, mesmo zerada, para você ver que acabou).
    const ids = Object.keys(NOMES_BOLA).map(Number).filter((id) => (bolas[id] || 0) > 0 || id === cfg.ballId || id === cfg.reposicao?.bola?.id);
    const status = textoCaptura(cfg, e, cap, i);
    const d = hunts.dados[i];


    return el('div', { class: 'cap' + (on ? '' : ' off') + (cfg.modo === 'topCatch' ? ' modo-top-catch' : '') },
      el('div', { class: 'cap-topo' },
        el('div', { class: 'avatar' }, (t.nick || nome).charAt(0).toUpperCase()),
        el('b', {}, t.nick || nome),
        el('span', { class: 'status ' + (on ? 'on' : 'off') }, on ? 'Online' : 'Offline'),
        el('span', { class: 'selo-nv' }, nome),
        el('label', { class: 'direita' }, cfg.ativo ? 'Ligado' : 'Desligado',
          el('button', {
            class: 'chave' + (cfg.ativo ? ' on' : ''), role: 'switch', 'aria-checked': String(cfg.ativo), title: cfg.ativo ? 'Desligar nesta conta' : 'Ligar nesta conta',
            onclick: () => mudarCaptura(i, { ativo: !cfg.ativo })
          }))),
      cap.vip ? el('div', { class: 'aviso-vip' }, el('b', {}, 'Esta conta tem VIP. '),
        'Use o "Lançar até Capturar" do próprio jogo: ele roda no servidor, até com o app fechado.') : null,
      el('div', {},
        el('div', { class: 'rotulo' }, 'Modo'),
        el('div', { class: 'modos' },
          el('button', { class: cfg.modo === 'capturar' ? 'on' : '', title: 'Desliga sozinho na primeira captura', onclick: () => mudarCaptura(i, { modo: 'capturar' }) }, 'Jogar até capturar'),
          el('button', { class: cfg.modo === 'sempre' ? 'on' : '', title: 'Continua lançando até você desligar', onclick: () => mudarCaptura(i, { modo: 'sempre' }) }, 'Jogar pra sempre'),
          el('button', { class: 'btn-modo-tc' + (cfg.modo === 'topCatch' ? ' on' : ''), title: 'Farm automático do Top Catch: caça 1 de cada espécie rota por rota até completar os mapas', onclick: () => alternarModoTopCatch(i) }, '🏆 Farm Top Catch'))),
      cfg.modo === 'topCatch' ? renderizarCardTopCatch(i, cfg, tc, on, d) : null,
      el('div', {},
        el('div', { class: 'rotulo' }, 'Bola'),
        el('div', { class: 'bolas' }, ...(ids.length ? ids : [1]).map((id) => {
          const q = bolas[id] || 0;
          return el('button', {
            class: 'bola' + (id === cfg.ballId ? ' on' : '') + (q ? '' : ' vazia'), title: `${NOMES_BOLA[id]}: você tem ${fmt(q)}`,
            onclick: () => {
              const parcial = { ballId: id };
              if (cfg.reposicao && cfg.reposicao.bola) {
                parcial.reposicao = { ...cfg.reposicao, bola: { ...cfg.reposicao.bola, id } };
              }
              if (config.topCatch?.contas?.[i]) {
                config.topCatch.contas[i].ballId = id;
              }
              mudarCaptura(i, parcial);
            }
          },
            el('img', { src: ICONE_BOLA[id], alt: '' }), NOMES_BOLA[id], el('small', {}, on ? fmt(q) : '—'));
        }))),
      linhasReposicao(i, cfg, cap, on),
      el('div', { class: 'cap-rodape ' + status.classe }, el('span', { class: 'ponto' }), ...status.txt));
  }));
}

// Reposição automática: uma linha para a bola e outra para a poção, com o que comprar, quando e quanto.
function linhasReposicao(i, cfg, cap, on) {
  const rep = cfg.reposicao || REPOSICAO_PADRAO();
  const st = cap.reposicao || {};
  const mudar = (tipo, parcial) => {
    const novaRep = { ...rep, [tipo]: { ...rep[tipo], ...parcial } };
    const dados = { reposicao: novaRep };
    // Se mudou a bola da reposição, alinha a bola de captura para lançar a bola que está comprando
    if (tipo === 'bola' && parcial.id != null) {
      dados.ballId = Number(parcial.id);
      if (config.topCatch?.contas?.[i]) config.topCatch.contas[i].ballId = Number(parcial.id);
    }
    mudarCaptura(i, dados);
  };
  const numero = (tipo, campo, min, titulo) => el('input', {
    type: 'number', min: String(min), value: String(rep[tipo][campo]), title: titulo, class: 'rep-num',
    onchange: (ev) => mudar(tipo, { [campo]: Math.max(min, Number(ev.target.value) || 0) })
  });
  const lojaBolas = (cap.lojaBolas && cap.lojaBolas.length) ? cap.lojaBolas : Object.entries(NOMES_BOLA).map(([id, nome]) => ({ id: Number(id), nome, preco: null }));
  const opcoes = {
    bola: lojaBolas.map((b) => [b.id, b.nome, b.preco]),
    pocao: POCOES_LOJA
  };
  const estoque = { bola: cap.bolas || {}, pocao: cap.pocoes || {} };
  const linha = (tipo, rotulo) => {
    const r = rep[tipo];
    const s = st[tipo] || {};
    const tem = estoque[tipo][r.id];
    const prod = opcoes[tipo].find(([id]) => id === Number(r.id));
    const custo = prod && prod[2] ? prod[2] * r.qtd : null;
    let info = '';
    if (s.aviso) info = s.aviso;
    else if (s.pendente) info = 'Comprando…';
    else if (s.ultima) info = `Comprou ${fmt(s.ultima.qtd)} às ${new Date(s.ultima.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${fmt(s.compras || 0)} ${s.compras === 1 ? 'compra' : 'compras'} nesta sessão`;
    else if (r.ativo) info = `Compra quando ficar abaixo de ${fmt(r.abaixoDe)}${custo ? ` · ${fmt(custo)} Coins por compra` : ''}`;
    return el('div', { class: 'rep-linha' + (r.ativo ? ' on' : '') },
      el('button', { class: 'chave mini' + (r.ativo ? ' on' : ''), role: 'switch', 'aria-checked': String(r.ativo), title: r.ativo ? 'Desligar' : 'Ligar', onclick: () => mudar(tipo, { ativo: !r.ativo }) }),
      el('b', {}, rotulo),
      el('select', { class: 'rep-item', title: 'O que comprar', onchange: (ev) => mudar(tipo, { id: Number(ev.target.value) }) },
        ...opcoes[tipo].map(([id, nome, preco]) => el('option', { value: String(id), selected: id === Number(r.id) },
          `${nome}${preco ? ` · ${fmt(preco)} Coins` : ''}`))),
      el('span', { class: 'rep-tem' }, on && tem != null ? `tem ${fmt(tem)}` : ''),
      el('label', {}, 'abaixo de', numero(tipo, 'abaixoDe', 1, 'Compra quando o estoque ficar abaixo deste número')),
      el('label', {}, 'comprar', numero(tipo, 'qtd', 1, 'Quantidade de cada compra')),
      el('label', {}, 'máx.', numero(tipo, 'limite', 0, 'Quantas compras nesta sessão (0 = sempre que precisar)'), el('small', {}, 'vezes')),
      info ? el('small', { class: 'rep-info' + (s.aviso ? ' aviso' : '') }, info) : null);
  };
  return el('div', { class: 'reposicao' },
    el('div', { class: 'rotulo' }, 'Reposição automática na loja do jogo'),
    linha('bola', 'Bola'),
    linha('pocao', 'Poção'));
}

// ==================================================================
// TOP CATCH (FARM SEMANAL DE ESPÉCIES ÚNICAS COM BOLA)
// ==================================================================

const REGIOES_PADRAO_TOP_CATCH = ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];

const PADRAO_TOP_CATCH = () => ({
  ativo: false,
  semanaId: '',
  capturados: {}, // { [pokeId]: { pokeId, nome, em, huntSlug, shiny, manual } }
  regioes: [...REGIOES_PADRAO_TOP_CATCH],
  tempoMaximoHuntMin: 10,
  avancarAoCapturar: 'huntCompleta', // 'huntCompleta' ou 'cadaCaptura'
  huntInicioEm: null,
  huntsPularTemp: [],
  historicoSemanas: []
});

function obterSemanaBRT(timestamp = Date.now()) {
  const msOffset = -3 * 3600 * 1000;
  const brtDate = new Date(timestamp + msOffset);
  const day = brtDate.getUTCDay(); // 0 = Domingo, 1 = Segunda, ... 6 = Sábado
  const ano = brtDate.getUTCFullYear();
  const mes = brtDate.getUTCMonth();
  const dia = brtDate.getUTCDate();

  // Domingo 00:00:00 BRT
  const domingoUTC = Date.UTC(ano, mes, dia - day, 3, 0, 0);
  const sabadoFimUTC = domingoUTC + (7 * 86400 * 1000) - 1;
  const dStr = new Date(domingoUTC).toISOString().slice(0, 10);
  return {
    semanaId: `semana_${dStr}`,
    rotulo: `Semana de ${dStr.split('-').reverse().join('/')}`,
    inicioMs: domingoUTC,
    fimMs: sabadoFimUTC,
    diasRestantes: Math.max(0, Math.ceil((sabadoFimUTC - timestamp) / 86400000))
  };
}

function verificarSemanaTopCatch(i) {
  if (!config.topCatch || !config.topCatch.contas) return;
  const tc = config.topCatch.contas[i];
  if (!tc) return;
  const semana = obterSemanaBRT();
  if (tc.semanaId && tc.semanaId !== semana.semanaId) {
    // Nova semana começou: arquiva anterior se tinha capturas
    const anteriores = Object.keys(tc.capturados || {}).length;
    if (anteriores > 0) {
      tc.historicoSemanas = tc.historicoSemanas || [];
      tc.historicoSemanas.unshift({
        semanaId: tc.semanaId,
        total: anteriores,
        capturados: tc.capturados,
        em: Date.now()
      });
      if (tc.historicoSemanas.length > 8) tc.historicoSemanas = tc.historicoSemanas.slice(0, 8);
      adicionarLog(i, {
        nivel: 'info',
        msg: `🔄 [Top Catch] Virada de semana BRT! A semana anterior fechou com ${anteriores} espécies. O placar zerou conforme as regras do jogo.`
      });
    }
    tc.capturados = {};
    tc.huntsPularTemp = [];
    tc.huntInicioEm = Date.now();
  }
  tc.semanaId = semana.semanaId;
}

function garantirCapturaTopCatch(i, tc) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado) return;
  const capCfg = config.captura?.contas?.[i] || {};
  // Prioridade: bola da Captura (capCfg.ballId), ou a da reposição ativa, ou tc.ballId, ou 1 (Poké Ball)
  const ballId = Number(capCfg.ballId || (capCfg.reposicao?.bola?.ativo ? capCfg.reposicao.bola.id : null) || tc?.ballId || 1);
  const reposicao = capCfg.reposicao || REPOSICAO_PADRAO();

  c.webview.send('central', {
    tipo: 'captura',
    ativo: true,
    modo: 'topCatch',
    ballId,
    reposicao
  });
}

function desligarCapturaTopCatch(i) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado) return;
  const capCfg = config.captura?.contas?.[i] || {};
  c.webview.send('central', {
    tipo: 'captura',
    ativo: false,
    modo: capCfg.modo || 'capturar',
    ballId: capCfg.ballId || 1,
    reposicao: capCfg.reposicao || REPOSICAO_PADRAO()
  });
}

async function alternarModoTopCatch(i) {
  const cap = config.captura.contas[i];
  const eraTc = cap.modo === 'topCatch';
  const novoModo = eraTc ? 'capturar' : 'topCatch';
  config.topCatch = config.topCatch || { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
  config.topCatch.contas[i] = config.topCatch.contas[i] || PADRAO_TOP_CATCH();
  config.topCatch.contas[i].ativo = cap.ativo && novoModo === 'topCatch';
  if (novoModo === 'topCatch') {
    verificarSemanaTopCatch(i);
    pedirHunts(i);
    if (cap.ativo) {
      config.topCatch.contas[i].huntInicioEm = Date.now();
      config.topCatch.contas[i].huntsPularTemp = [];
      setTimeout(() => executarCicloTopCatch(i), 200);
    }
  }
  await salvar({ topCatch: config.topCatch });
  await mudarCaptura(i, { modo: novoModo });
}

function pularHuntTopCatch(i) {
  const c = contas[i];
  const tc = config.topCatch?.contas?.[i];
  if (!tc) return;
  const slug = c?.estado?.huntSlug || c?.estado?.hunt;
  if (slug) {
    tc.huntsPularTemp = tc.huntsPularTemp || [];
    if (!tc.huntsPularTemp.includes(slug)) tc.huntsPularTemp.push(slug);
    adicionarLog(i, { nivel: 'aviso', msg: `⏭️ [Top Catch] Hunt ${slug} pulada pelo treinador. Avançando para a próxima...` });
  }
  tc.huntInicioEm = Date.now();
  salvar({ topCatch: config.topCatch });
  executarCicloTopCatch(i);
  desenharCaptura();
}

async function zerarSemanaTopCatch(i) {
  const tc = config.topCatch?.contas?.[i];
  if (!tc) return;
  const ok = confirm(`Deseja realmente zerar o placar da semana do Top Catch para a Conta ${i + 1}?\nIsso apenas zera o registro semanal deste app para você refazer o farm; não altera seus pokémons nem sua Pokédex no jogo.`);
  if (!ok) return;
  tc.capturados = {};
  tc.huntsPularTemp = [];
  tc.huntInicioEm = Date.now();
  await salvar({ topCatch: config.topCatch });
  adicionarLog(i, { nivel: 'aviso', msg: '🗑️ [Top Catch] Placar semanal do Top Catch zerado manualmente.' });
  desenharCaptura();
}

function aoCapturarPokemonTopCatch(i, dados) {
  let tc = config.topCatch?.contas?.[i];
  if (!tc) return;

  verificarSemanaTopCatch(i);
  tc = config.topCatch.contas[i];

  let pokeId = Number(dados.pokeId);
  let nome = dados.nome || '';
  if (!pokeId && nome && especies.pronto && Array.isArray(especies.lista)) {
    const achado = especies.lista.find((x) => x.nome.trim().toLowerCase() === nome.trim().toLowerCase());
    if (achado) pokeId = achado.id;
  }
  if (!nome && pokeId && especies.pronto && Array.isArray(especies.lista)) {
    const achado = especies.lista.find((x) => x.id === pokeId);
    if (achado) nome = achado.nome;
  }
  if (!nome) nome = `Pokémon #${pokeId || '?'}`;

  tc.capturados = tc.capturados || {};
  const jaTinha = Boolean(pokeId && tc.capturados[pokeId]);
  const ehNova = Boolean(pokeId && !jaTinha);

  if (ehNova) {
    tc.capturados[pokeId] = {
      pokeId,
      nome,
      em: Date.now(),
      huntSlug: dados.huntSlug || '',
      huntNome: dados.huntNome || '',
      shiny: Boolean(dados.shiny)
    };
    salvar({ topCatch: config.topCatch });

    const total = Object.keys(tc.capturados).length;
    adicionarLog(i, {
      nivel: 'comprado',
      msg: `🎯 [Top Catch] ${nome} capturado! (+1 ponto no placar semanal, total: ${total} espécies)`
    });

    desenharCaptura();
    if ($('#vista-dashboard')?.classList.contains('ativa')) desenharDashboard();
    if ($('#vista-hunts')?.classList.contains('ativa')) desenharHunts();

    // Se o farm Top Catch está ativo, confere progresso da rota atual
    const cap = config.captura?.contas?.[i];
    if (tc.ativo && cap && cap.ativo && cap.modo === 'topCatch') {
      if (tc.avancarAoCapturar === 'cadaCaptura') {
        adicionarLog(i, { nivel: 'info', msg: '⏩ [Top Catch] Captura efetuada! Avançando para a próxima hunt...' });
        executarCicloTopCatch(i);
      } else {
        const d = hunts.dados[i];
        const huntAtual = d?.hunts?.find((h) => h.slug === dados.huntSlug);
        if (huntAtual && Array.isArray(huntAtual.especies)) {
          const restantes = huntAtual.especies.filter((e) => !tc.capturados[e.pokeId]);
          if (restantes.length === 0) {
            adicionarLog(i, {
              nivel: 'sucesso',
              msg: `✅ [Top Catch] ${huntAtual.nome || huntAtual.slug} 100% concluída! Todas as espécies desta rota foram capturadas esta semana. Avançando...`
            });
            executarCicloTopCatch(i);
          } else {
            adicionarLog(i, {
              nivel: 'info',
              msg: `📍 [Top Catch] ${huntAtual.nome || huntAtual.slug}: ainda faltam ${restantes.length} (${restantes.map((x) => x.nome).join(', ')}) nesta rota.`
            });
          }
        }
      }
    }
  }
  return ehNova;
}

function executarCicloTopCatch(i) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado || c.viajandoHunt) return;
  const cap = config.captura?.contas?.[i];
  const tc = config.topCatch?.contas?.[i];
  if (!cap || !cap.ativo || cap.modo !== 'topCatch' || !tc || !tc.ativo) return;

  verificarSemanaTopCatch(i);

  const d = hunts.dados[i];
  if (!d || !Array.isArray(d.hunts) || !d.hunts.length) {
    pedirHunts(i);
    return;
  }

  const regioesPermitidas = Array.isArray(tc.regioes) && tc.regioes.length ? tc.regioes : REGIOES_PADRAO_TOP_CATCH;
  const ordemRegiao = (id) => {
    const idx = REGIOES_HUNT.findIndex(([rId]) => rId === id);
    return idx < 0 ? 99 : idx;
  };

  const huntsCandidatas = d.hunts
    .filter((h) => {
      if (!h || !h.slug || h.slug === 'centro_pokemon') return false;
      if (!h.liberada) return false;
      const reg = h.regiao || regiaoDaHunt(h);
      if (!regioesPermitidas.includes(reg)) return false;
      return Array.isArray(h.especies) && h.especies.length > 0;
    })
    .sort((a, b) => {
      const regA = a.regiao || regiaoDaHunt(a);
      const regB = b.regiao || regiaoDaHunt(b);
      const diffReg = ordemRegiao(regA) - ordemRegiao(regB);
      if (diffReg !== 0) return diffReg;
      return (Number(a.nivel) || 0) - (Number(b.nivel) || 0);
    });

  if (!huntsCandidatas.length) {
    return;
  }

  const capturados = tc.capturados || {};
  const huntsComStatus = huntsCandidatas.map((h) => {
    const faltam = (h.especies || []).filter((e) => !capturados[e.pokeId]);
    return {
      hunt: h,
      slug: h.slug,
      nome: h.nome || h.slug,
      regiao: h.regiao || regiaoDaHunt(h),
      nivel: h.nivel,
      especies: h.especies || [],
      faltam,
      completa: faltam.length === 0
    };
  });

  const huntAtualSlug = c.estado.huntSlug || c.estado.hunt;
  const infoAtual = huntsComStatus.find((x) => x.slug === huntAtualSlug);

  const agora = Date.now();
  const tempoMaxMs = (Number(tc.tempoMaximoHuntMin) || 0) * 60_000;
  const pularTemp = Array.isArray(tc.huntsPularTemp) ? tc.huntsPularTemp : [];
  let estourouTempo = false;

  if (infoAtual && !infoAtual.completa && tempoMaxMs > 0 && tc.huntInicioEm) {
    if (agora - tc.huntInicioEm >= tempoMaxMs) {
      estourouTempo = true;
      if (!pularTemp.includes(infoAtual.slug)) {
        pularTemp.push(infoAtual.slug);
        tc.huntsPularTemp = pularTemp;
        salvar({ topCatch: config.topCatch });
        adicionarLog(i, {
          nivel: 'aviso',
          msg: `⏱️ [Top Catch] Tempo limite (${tc.tempoMaximoHuntMin} min) atingido na rota ${infoAtual.nome} (faltando: ${infoAtual.faltam.map((x) => x.nome).join(', ')}). Pulando temporariamente para a próxima...`
        });
      }
    }
  }

  // Se a hunt atual ainda tem pendências e não estourou tempo:
  if (infoAtual && !infoAtual.completa && !estourouTempo) {
    garantirCapturaTopCatch(i, tc);
    return;
  }

  // Busca próxima hunt pendente
  let proxima = huntsComStatus.find((x) => !x.completa && !pularTemp.includes(x.slug));

  // Se não achou nenhuma, mas há hunts puladas por timeout: limpa e recomeça segunda rodada nelas
  if (!proxima && pularTemp.length > 0) {
    tc.huntsPularTemp = [];
    salvar({ topCatch: config.topCatch });
    proxima = huntsComStatus.find((x) => !x.completa);
    if (proxima) {
      adicionarLog(i, { nivel: 'info', msg: '🔄 [Top Catch] Iniciando nova rodada para as rotas que estavam pendentes...' });
    }
  }

  // Todas as rotas liberadas estão completas!
  if (!proxima) {
    const totalPcs = Object.keys(capturados).length;
    adicionarLog(i, {
      nivel: 'sucesso',
      msg: `🏆 [Top Catch] Parabéns! Todos os pokémons dos seus mapas liberados (${regioesPermitidas.map((r) => NOME_REGIAO[r] || r).join(', ')}) foram capturados esta semana! Placar total: ${totalPcs} espécies.`
    });
    tc.ativo = false;
    tc.huntInicioEm = null;
    salvar({ topCatch: config.topCatch });
    mudarCaptura(i, { ativo: false });
    return;
  }

  if (huntAtualSlug === proxima.slug) {
    if (tc.huntInicioEm == null) {
      tc.huntInicioEm = agora;
      salvar({ topCatch: config.topCatch });
    }
    garantirCapturaTopCatch(i, tc);
    return;
  }

  // Viaja para a próxima hunt
  tc.huntInicioEm = agora;
  salvar({ topCatch: config.topCatch });
  const nomesFaltam = proxima.faltam.map((x) => x.nome).join(', ');
  adicionarLog(i, {
    nivel: 'info',
    msg: `🧭 [Top Catch] Indo para ${proxima.nome} (${NOME_REGIAO[proxima.regiao] || proxima.regiao}) — Faltam ${proxima.faltam.length}: ${nomesFaltam}`
  });

  viajarParaHuntComCura(i, proxima.slug).then(() => {
    garantirCapturaTopCatch(i, tc);
    desenharCaptura();
  });
}

function renderizarCardTopCatch(i, cfg, tc, on, d) {
  const capturados = tc.capturados || {};
  const totalCapturados = Object.keys(capturados).length;
  const semana = obterSemanaBRT();
  const c = contas[i];
  const huntAtualSlug = c?.estado?.huntSlug || c?.estado?.hunt;
  const huntObj = d?.hunts?.find((h) => h.slug === huntAtualSlug);

  // Calcula faltantes na hunt atual
  let faltantesHuntTexto = '';
  if (huntObj && Array.isArray(huntObj.especies)) {
    const faltam = huntObj.especies.filter((e) => !capturados[e.pokeId]);
    if (faltam.length === 0) {
      faltantesHuntTexto = '✅ Todos os desta rota capturados!';
    } else {
      faltantesHuntTexto = `Faltam ${faltam.length}: ${faltam.map((x) => x.nome).join(', ')}`;
    }
  }

  // Progresso por região liberada
  const regioesPermitidas = Array.isArray(tc.regioes) && tc.regioes.length ? tc.regioes : REGIOES_PADRAO_TOP_CATCH;
  const pilulasRegioes = [];
  if (d?.hunts) {
    for (const regId of regioesPermitidas) {
      const huntsDaRegiao = d.hunts.filter((h) => (h.regiao || regiaoDaHunt(h)) === regId && h.liberada && h.slug !== 'centro_pokemon');
      if (!huntsDaRegiao.length) continue;
      const todasEspecies = new Set();
      for (const h of huntsDaRegiao) for (const e of (h.especies || [])) if (e && e.pokeId) todasEspecies.add(e.pokeId);
      const totalRegiao = todasEspecies.size;
      let pegosRegiao = 0;
      for (const id of todasEspecies) if (capturados[id]) pegosRegiao++;
      const concluido = pegosRegiao >= totalRegiao && totalRegiao > 0;
      pilulasRegioes.push(
        el('span', { class: 'tc-pilula-regiao' + (concluido ? ' concluida' : '') },
          `${NOME_REGIAO[regId] || regId}: ${pegosRegiao}/${totalRegiao}`)
      );
    }
  }

  // Tempo decorrido na hunt atual
  let tempoHuntStr = '';
  if (tc.huntInicioEm && cfg.ativo) {
    const decorridoMs = Date.now() - tc.huntInicioEm;
    const min = Math.floor(decorridoMs / 60000);
    const seg = Math.floor((decorridoMs % 60000) / 1000);
    tempoHuntStr = `⏱️ ${min}:${seg < 10 ? '0' : ''}${seg}`;
    if (tc.tempoMaximoHuntMin > 0) tempoHuntStr += ` / ${tc.tempoMaximoHuntMin}m`;
  }

  return el('div', { class: 'tc-painel-conta' },
    el('div', { class: 'tc-topo-bloco' },
      el('div', { class: 'tc-placar-box' },
        el('span', { class: 'tc-icone-trofeu' }, '🏆'),
        el('div', {},
          el('div', { class: 'tc-placar-numero' }, `${totalCapturados} espécies`),
          el('small', { class: 'tc-placar-dias' }, `${semana.diasRestantes}d até a virada (dom 00:00 BRT)`))),
      el('div', { class: 'tc-acoes-topo' },
        el('button', { class: 'tc-btn-acao', title: 'Pula imediatamente para a próxima rota com pokémons faltantes', onclick: () => pularHuntTopCatch(i) }, '⏭️ Pular Rota'),
        el('button', { class: 'tc-btn-acao destaque', title: 'Ver lista completa de pokémons capturados e pendentes por mapa', onclick: () => abrirModalTopCatch(i) }, '📋 Pokédex da Semana'))),

    el('div', { class: 'tc-hunt-info' },
      el('span', { class: 'tc-hunt-nome' }, huntObj ? `📍 ${huntObj.nome || huntAtualSlug}` : `📍 ${huntAtualSlug || 'Sem hunt'}`),
      tempoHuntStr ? el('span', { class: 'tc-hunt-tempo' }, tempoHuntStr) : null,
      faltantesHuntTexto ? el('div', { class: 'tc-hunt-faltantes' }, faltantesHuntTexto) : null),

    pilulasRegioes.length ? el('div', { class: 'tc-regioes-linha' }, ...pilulasRegioes) : null,

    renderizarConfigTopCatch(i, tc)
  );
}

const tcConfigAberto = [false, false, false, false];

function renderizarConfigTopCatch(i, tc) {
  const tempoAtual = Number(tc.tempoMaximoHuntMin ?? 10);
  const modoAvanco = String(tc.avancarAoCapturar || 'huntCompleta');

  const REGIOES_OPCOES = [
    ['kanto', 'Kanto'],
    ['outland', 'Outland'],
    ['johto', 'Johto'],
    ['hoenn', 'Hoenn'],
    ['sinnoh', 'Sinnoh'],
    ['unova', 'Unova'],
    ['kalos', 'Kalos'],
    ['alola', 'Alola'],
    ['galar', 'Galar'],
    ['paldea', 'Paldea']
  ];

  const mudarTc = async (parcial) => {
    config.topCatch.contas[i] = { ...config.topCatch.contas[i], ...parcial };
    tcConfigAberto[i] = true;
    await salvar({ topCatch: config.topCatch });
    desenharCaptura();
  };

  const chkRegiao = (id, rotulo) => {
    const list = Array.isArray(tc.regioes) && tc.regioes.length ? [...tc.regioes] : [...REGIOES_PADRAO_TOP_CATCH];
    const tem = list.includes(id);
    return el('label', { class: 'tc-label-regiao' },
      el('input', {
        type: 'checkbox',
        checked: tem,
        onchange: (e) => {
          let nova = e.target.checked ? [...list, id] : list.filter((x) => x !== id);
          if (!nova.length) nova = ['kanto'];
          mudarTc({ regioes: nova });
        }
      }),
      rotulo);
  };

  // Mantém aberto se o usuário já havia aberto o painel de opções
  const grade = $('#captura-grade');
  const detAntes = grade?.querySelector(`.cap:nth-child(${i + 1}) .tc-detalhes-config`);
  const aberto = detAntes ? detAntes.open : Boolean(tcConfigAberto[i]);
  tcConfigAberto[i] = aberto;

  const det = el('details', {
    class: 'tc-detalhes-config',
    open: aberto,
    ontoggle: (e) => { tcConfigAberto[i] = e.target.open; }
  },
    el('summary', { class: 'tc-summary-config' }, '⚙️ Opções do Top Catch'),
    el('div', { class: 'tc-config-corpo' },
      el('div', { class: 'tc-config-grupo' },
        el('b', {}, 'Regiões para Farmar:'),
        el('div', { class: 'tc-grid-regioes' },
          ...REGIOES_OPCOES.map(([id, nome]) => chkRegiao(id, nome)))),

      el('div', { class: 'tc-config-grupo linha' },
        el('label', {}, 'Pokébola preferida: ',
          el('select', {
            value: String(config.captura?.contas?.[i]?.ballId || 1),
            onchange: (e) => {
              const bId = Number(e.target.value);
              const capCfg = config.captura?.contas?.[i] || {};
              const dados = { ballId: bId };
              if (capCfg.reposicao?.bola) {
                dados.reposicao = { ...capCfg.reposicao, bola: { ...capCfg.reposicao.bola, id: bId } };
              }
              if (config.topCatch?.contas?.[i]) config.topCatch.contas[i].ballId = bId;
              tcConfigAberto[i] = true;
              mudarCaptura(i, dados);
            }
          },
            ...Object.entries(NOMES_BOLA).map(([bId, nome]) =>
              el('option', { value: String(bId), selected: Number(bId) === Number(config.captura?.contas?.[i]?.ballId || 1) }, nome))))),

      el('div', { class: 'tc-config-grupo linha' },
        el('label', {}, 'Tempo máx. por rota: ',
          el('select', {
            value: String(tempoAtual),
            onchange: (e) => mudarTc({ tempoMaximoHuntMin: Number(e.target.value) })
          },
            el('option', { value: '5', selected: tempoAtual === 5 }, '5 minutos'),
            el('option', { value: '10', selected: tempoAtual === 10 }, '10 minutos'),
            el('option', { value: '15', selected: tempoAtual === 15 }, '15 minutos'),
            el('option', { value: '30', selected: tempoAtual === 30 }, '30 minutos'),
            el('option', { value: '0', selected: tempoAtual === 0 }, 'Sem limite (até pegar todos)')))),

      el('div', { class: 'tc-config-grupo linha' },
        el('label', {}, 'Avançar rota: ',
          el('select', {
            value: modoAvanco,
            onchange: (e) => mudarTc({ avancarAoCapturar: e.target.value })
          },
            el('option', { value: 'huntCompleta', selected: modoAvanco === 'huntCompleta' }, 'Quando pegar todos da rota'),
            el('option', { value: 'cadaCaptura', selected: modoAvanco === 'cadaCaptura' }, 'A cada 1 captura nova (rodadas rápidas)')))),

      el('div', { class: 'tc-config-grupo rodape-config' },
        el('button', {
          class: 'tc-btn-zerar',
          title: 'Zerar o placar da semana nesta conta (não altera a sua Pokedex do jogo)',
          onclick: () => zerarSemanaTopCatch(i)
        }, '🗑️ Zerar Semana'))));

  if (aberto) det.open = true;
  return det;
}

async function abrirModalTopCatch(i) {
  await carregarEspecies();
  verificarSemanaTopCatch(i);
  const tc = config.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
  const d = hunts.dados[i];
  const nomeConta = config.contas[i]?.nome || `Conta ${i + 1}`;
  const semana = obterSemanaBRT();

  // Mapeia onde cada espécie aparece nas hunts liberadas da conta
  const mapaEspeciesHunts = new Map();
  if (d?.hunts) {
    for (const h of d.hunts) {
      if (!h.liberada || h.slug === 'centro_pokemon') continue;
      const reg = h.regiao || regiaoDaHunt(h);
      for (const esp of (h.especies || [])) {
        if (!esp.pokeId) continue;
        const regInfo = mapaEspeciesHunts.get(esp.pokeId) || { hunts: [], regiao: reg, nome: esp.nome };
        if (!regInfo.hunts.includes(h.nome || h.slug)) regInfo.hunts.push(h.nome || h.slug);
        mapaEspeciesHunts.set(esp.pokeId, regInfo);
      }
    }
  }

  const listaTodas = [...(especies.lista || [])];
  const idsConhecidos = new Set(listaTodas.map((p) => p.id));
  for (const [pId, info] of mapaEspeciesHunts.entries()) {
    if (!idsConhecidos.has(pId)) {
      idsConhecidos.add(pId);
      listaTodas.push({ id: pId, nome: info.nome || `Pokémon #${pId}`, regiao: info.regiao });
    }
  }
  for (const [pIdStr, capInfo] of Object.entries(tc.capturados || {})) {
    const pId = Number(pIdStr);
    if (pId && !idsConhecidos.has(pId)) {
      idsConhecidos.add(pId);
      listaTodas.push({ id: pId, nome: capInfo.nome || `Pokémon #${pId}`, regiao: 'outland' });
    }
  }

  let abaAtual = 'todas';
  let filtroStatus = 'todos';
  let textoBusca = '';

  const fechar = () => fundo.remove();
  const fundo = el('div', { class: 'tc-modal-fundo', onclick: (ev) => { if (ev.target === fundo) fechar(); } });
  const modal = el('div', { class: 'tc-modal', role: 'dialog', 'aria-label': 'Pokédex Top Catch' });
  fundo.append(modal);

  function desenharCorpoModal() {
    const totalCaps = Object.keys(tc.capturados || {}).length;
    const totalLiberados = mapaEspeciesHunts.size;
    const pct = totalLiberados > 0 ? Math.min(100, Math.round((totalCaps / totalLiberados) * 100)) : 0;

    const abasRegioes = [
      ['todas', 'Todas as Regiões'],
      ['kanto', 'Kanto'],
      ['outland', 'Outland'],
      ['johto', 'Johto'],
      ['hoenn', 'Hoenn'],
      ['sinnoh', 'Sinnoh'],
      ['unova', 'Unova'],
      ['kalos', 'Kalos'],
      ['alola', 'Alola'],
      ['galar', 'Galar'],
      ['paldea', 'Paldea']
    ];

    modal.replaceChildren(
      el('div', { class: 'tc-modal-cabecalho' },
        el('div', {},
          el('h2', {}, `🏆 Pokédex Top Catch — ${nomeConta}`),
          el('p', { class: 'tc-modal-sub' },
            `Semana atual: ${semana.rotulo} · `,
            el('b', {}, `${totalCaps} espécies capturadas`),
            ` · Encerra sábado 23:59 BRT (virada no domingo 00:00)`)),
        el('button', { class: 'tc-modal-fechar', onclick: fechar, title: 'Fechar' }, '✕')),

      el('div', { class: 'tc-modal-barra-progresso-wrap' },
        el('div', { class: 'tc-modal-progresso-info' },
          el('span', {}, `Progresso nos mapas liberados: ${totalCaps} / ${totalLiberados} (${pct}%)`),
          el('span', {}, `${semana.diasRestantes} dias restantes`)),
        el('div', { class: 'tc-barra-trilha' },
          el('div', { class: 'tc-barra-preenchida', style: `width: ${pct}%;` }))),

      el('div', { class: 'tc-modal-controles' },
        el('input', {
          type: 'search',
          class: 'tc-modal-busca',
          placeholder: 'Buscar por nome ou número (ex: Bulbasaur ou 1)...',
          value: textoBusca,
          oninput: (e) => { textoBusca = e.target.value; desenharGrade(); }
        }),
        el('div', { class: 'tc-filtros-status' },
          el('button', { class: filtroStatus === 'todos' ? 'ativa' : '', onclick: () => { filtroStatus = 'todos'; desenharCorpoModal(); } }, 'Todos'),
          el('button', { class: filtroStatus === 'faltam' ? 'ativa' : '', onclick: () => { filtroStatus = 'faltam'; desenharCorpoModal(); } }, 'Só Faltantes'),
          el('button', { class: filtroStatus === 'capturados' ? 'ativa' : '', onclick: () => { filtroStatus = 'capturados'; desenharCorpoModal(); } }, 'Só Capturados'))),

      el('div', { class: 'tc-modal-abas' },
        ...abasRegioes.map(([id, rotulo]) =>
          el('button', { class: abaAtual === id ? 'ativa' : '', onclick: () => { abaAtual = id; desenharCorpoModal(); } }, rotulo))),

      el('div', { id: 'tc-modal-grade', class: 'tc-modal-grade' }),

      el('div', { class: 'tc-modal-rodape' },
        el('span', { id: 'tc-modal-contador' }, `Mostrando ${listaTodas.length} pokémons`),
        el('small', { class: 'nota' }, 'Dica: você também pode marcar ou desmarcar manualmente se capturou fora do app.'),
        el('button', { class: 'btn-fechar-modal', onclick: fechar }, 'Fechar'))
    );

    desenharGrade();
  }

  function desenharGrade() {
    const grade = modal.querySelector('#tc-modal-grade');
    if (!grade) return;

    const filtrada = listaTodas.filter((pk) => {
      const capInfo = tc.capturados?.[pk.id];
      const ehCap = Boolean(capInfo);
      const huntInfo = mapaEspeciesHunts.get(pk.id);
      const regiao = huntInfo?.regiao || geracaoDe(pk.id);

      if (abaAtual !== 'todas' && regiao !== abaAtual) return false;
      if (filtroStatus === 'faltam' && ehCap) return false;
      if (filtroStatus === 'capturados' && !ehCap) return false;
      if (textoBusca) {
        const busca = textoBusca.toLowerCase().trim();
        const bateNome = pk.nome.toLowerCase().includes(busca);
        const bateNum = String(pk.id) === busca.replace('#', '');
        if (!bateNome && !bateNum) return false;
      }
      return true;
    });

    const cont = modal.querySelector('#tc-modal-contador');
    if (cont) cont.textContent = `Mostrando ${filtrada.length} pokémons`;

    if (!filtrada.length) {
      grade.replaceChildren(el('p', { class: 'vazio' }, 'Nenhum pokémon encontrado com os filtros selecionados.'));
      return;
    }

    grade.replaceChildren(...filtrada.slice(0, 300).map((pk) => {
      const capInfo = tc.capturados?.[pk.id];
      const ehCap = Boolean(capInfo);
      const huntInfo = mapaEspeciesHunts.get(pk.id);

      const chk = el('input', {
        type: 'checkbox',
        checked: ehCap,
        title: ehCap ? 'Desmarcar do Top Catch' : 'Marcar como capturado no Top Catch',
        onchange: async (ev) => {
          tc.capturados = tc.capturados || {};
          if (ev.target.checked) {
            tc.capturados[pk.id] = {
              pokeId: pk.id,
              nome: pk.nome,
              em: Date.now(),
              manual: true
            };
          } else {
            delete tc.capturados[pk.id];
          }
          await salvar({ topCatch: config.topCatch });
          desenharCaptura();
          desenharCorpoModal();
        }
      });

      let statusBadge = null;
      if (ehCap) {
        const dataStr = capInfo.em ? new Date(capInfo.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
        statusBadge = el('span', { class: 'tc-pk-tag capturado' }, `✅ Capturado${dataStr ? ` (${dataStr})` : ''}`);
      } else if (huntInfo && huntInfo.hunts.length) {
        statusBadge = el('span', { class: 'tc-pk-tag pendente', title: `Rotas: ${huntInfo.hunts.join(', ')}` }, `⏳ ${huntInfo.hunts[0]}${huntInfo.hunts.length > 1 ? ` +${huntInfo.hunts.length - 1}` : ''}`);
      } else {
        statusBadge = el('span', { class: 'tc-pk-tag bloqueado' }, '🔒 Não disponível');
      }

      return el('div', { class: 'tc-pk-card' + (ehCap ? ' capturado' : '') },
        el('div', { class: 'tc-pk-topo' },
          el('span', { class: 'tc-pk-dex' }, `#${pk.id}`),
          chk),
        spriteDaEspecie(pk.id, 'tc-pk-sprite'),
        el('b', { class: 'tc-pk-nome' }, pk.nome),
        statusBadge);
    }));
  }

  document.body.append(fundo);
  desenharCorpoModal();
}

let timerTopCatch = null;
function iniciarLoopTopCatch() {
  if (timerTopCatch) clearInterval(timerTopCatch);
  timerTopCatch = setInterval(() => {
    const algmAtivo = config.captura?.contas?.some((cap, idx) => cap?.ativo && cap?.modo === 'topCatch' && config.topCatch?.contas?.[idx]?.ativo);
    if (!algmAtivo) return;
    for (let i = 0; i < 4; i++) {
      const tc = config.topCatch?.contas?.[i];
      const cap = config.captura?.contas?.[i];
      if (tc && tc.ativo && cap && cap.ativo && cap.modo === 'topCatch') {
        executarCicloTopCatch(i);
      }
    }
  }, 4000);
}

function montarCaptura() {
  // Configs antigas (sem a aba Captura) ganham o padrão desligado.
  if (!config.captura || !Array.isArray(config.captura.contas) || config.captura.contas.length !== 4) {
    config.captura = { contas: [0, 1, 2, 3].map(() => ({ ativo: false, modo: 'capturar', ballId: 1 })) };
  }
  // Configs da 0.2.2 (sem reposição) ganham o padrão desligado.
  for (const c of config.captura.contas) if (!c.reposicao) c.reposicao = REPOSICAO_PADRAO();

  if (!config.topCatch || !Array.isArray(config.topCatch.contas) || config.topCatch.contas.length !== 4) {
    config.topCatch = { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
  }
  for (let i = 0; i < 4; i++) {
    if (!config.topCatch.contas[i]) config.topCatch.contas[i] = PADRAO_TOP_CATCH();
    else config.topCatch.contas[i] = { ...PADRAO_TOP_CATCH(), ...config.topCatch.contas[i] };
    const tc = config.topCatch.contas[i];
    if (tc && Array.isArray(tc.regioes) && !tc.regioes.includes('outland')) {
      const idxK = tc.regioes.indexOf('kanto');
      if (idxK >= 0) tc.regioes.splice(idxK + 1, 0, 'outland');
      else tc.regioes.unshift('outland');
    }
    const cap = config.captura?.contas?.[i];
    if (cap?.reposicao?.bola?.ativo && cap.reposicao.bola.id && cap.ballId !== cap.reposicao.bola.id) {
      cap.ballId = cap.reposicao.bola.id;
    }
    if (cap?.ballId && config.topCatch.contas[i].ballId !== cap.ballId) {
      config.topCatch.contas[i].ballId = cap.ballId;
    }
    verificarSemanaTopCatch(i);
  }

  document.querySelector('.abas button[data-vista="captura"]').addEventListener('click', () => setTimeout(desenharCaptura, 0));
  desenharCaptura();
  iniciarLoopTopCatch();
}

// ------------------------------------------------------------------ Novidades (depois de atualizar)

const versaoMaior = (a, b) => {
  const pa = String(a).split('.').map(Number); const pb = String(b).split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((pa[k] || 0) !== (pb[k] || 0)) return (pa[k] || 0) > (pb[k] || 0);
  return false;
};

async function mostrarNovidades() {
  const lista = window.NOVIDADES || [];
  const { versao } = await window.central.infoAtualizacao();
  const vista = config.novidadesVistas;
  if (!versao || vista === versao) return;
  // Instalação do zero não é atualização: só guarda a versão, sem cartão.
  if (!vista && (await window.central.configNova())) { salvar({ novidadesVistas: versao }); return; }
  // As versões novas desde a última vista; na primeira vez, só a atual.
  const novas = vista ? lista.filter((n) => versaoMaior(n.versao, vista) && !versaoMaior(n.versao, versao)) : lista.filter((n) => n.versao === versao);
  if (!novas.length) { salvar({ novidadesVistas: versao }); return; }
  // Aparece uma vez só por versão: fica marcada como vista já ao abrir (fechar o app sem clicar não traz de volta).
  salvar({ novidadesVistas: versao });
  const fechar = () => fundo.remove();
  const fundo = el('div', { class: 'novidades-fundo', onclick: (ev) => { if (ev.target === fundo) fechar(); } },
    el('div', { class: 'novidades', role: 'dialog', 'aria-label': 'Novidades' },
      el('div', { class: 'novidades-topo' },
        el('span', { class: 'novidades-versao' }, `Versão ${versao}`),
        el('h2', {}, 'O que mudou')),
      ...novas.map((n) => el('section', {},
        novas.length > 1 ? el('h3', {}, `Versão ${n.versao}`) : null,
        el('ul', {}, ...n.itens.map(([titulo, texto]) => el('li', {}, el('b', {}, titulo), el('span', {}, texto)))))),
      el('button', { class: 'novidades-ok', onclick: fechar }, 'Entendi')));
  document.body.append(fundo);
  fundo.querySelector('.novidades-ok').focus();
}

const historicoContas = [[], [], [], []];

function desenharDockContas() {
  const dock = $('#sniper-dock-contas');
  if (!dock) return;

  dock.replaceChildren(...[0, 1, 2, 3].map((j) => {
    const c = contas[j];
    const cfgConta = config.contas?.[j] || { nome: `Conta ${j + 1}` };
    const snConta = config.sniper?.contas?.[j] || { ativo: false, regras: [] };
    const online = Boolean(c?.estado?.conectado);
    const nick = c?.perfil?.nick || cfgConta.nome;
    const gold = typeof c?.estado?.gold === 'number' ? `${Number(c.estado.gold).toLocaleString('pt-BR')} C` : '0 C';
    const gemas = typeof c?.estado?.orbs === 'number' ? `${Number(c.estado.orbs).toLocaleString('pt-BR')} G` : '0 G';
    const qtdRegras = snConta.regras?.length || 0;
    const ehSelecionada = editando === j;
    const logs = historicoContas[j] || [];

    const streamEl = el('div', { class: 'dock-conta-stream', id: `dock-log-${j}` });
    if (!logs.length) {
      streamEl.appendChild(el('div', { class: 'dock-log-vazio' }, 'Aguardando atividade do sniper...'));
    } else {
      for (const item of logs.slice(0, 50)) {
        const hora = new Date(item.em).toLocaleTimeString('pt-BR');
        streamEl.appendChild(el('div', { class: `dock-log-item nivel-${item.nivel || 'info'}` },
          el('span', { class: 'dock-log-hora' }, hora),
          el('span', { class: 'dock-log-msg' }, item.msg)
        ));
      }
    }

    const card = el('div', {
      class: `card-dock-conta card-dock-c${j}${ehSelecionada ? ' selecionada' : ''}`,
      onclick: () => selecionarContaSniper(j)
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
          el('span', {}, '📋 Registro da Conta'),
          el('button', {
            type: 'button',
            class: 'btn-limpar-dock-log',
            title: 'Limpar registro desta conta',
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
              atualizarSeletorConta();
            }
          }),
          el('span', {}, snConta.ativo ? '⚡ Sniper Ligado' : '○ Desligado')
        )
      )
    );
    return card;
  }));
}

function selecionarContaSniper(j) {
  if (regraEmEdicao) $('#cancelar-edicao')?.click();
  editando = j;
  atualizarSeletorConta();
  desenharRegras();
}

function atualizarSeletorConta() {
  const sel = $('#sn-conta');
  if (sel) {
    sel.replaceChildren(...config.contas.map((c, i) =>
      el('option', { value: String(i) }, `${c.nome}${config.sniper.contas[i]?.ativo ? ' (ligado)' : ''}`)));
    sel.value = String(editando);
  }
  const snAtivo = $('#sn-ativo');
  if (snAtivo) snAtivo.checked = Boolean(config.sniper.contas[editando]?.ativo);
  const tit = $('#titulo-regras-conta');
  if (tit) tit.textContent = `Regras — ${config.contas[editando]?.nome || `Conta ${editando + 1}`}`;
  desenharDockContas();
}

function montarSniper() {
  atualizarSeletorConta();
  desenharDockContas();
  const sn = config.sniper;
  $('#sn-margem').value = sn.margemMs;
  $('#sn-varredura').value = sn.varreduraSeg;
  $('#sn-mesmo').checked = sn.mesmoSorteio !== false;
  $('#sn-mesmo').addEventListener('change', (e) => aplicar({ mesmoSorteio: e.target.checked }));
  const snNotif = $('#sn-notificacoes');
  if (snNotif) {
    snNotif.checked = sn.notificacoes !== false;
    snNotif.addEventListener('change', (e) => aplicar({ notificacoes: e.target.checked }));
  }
  const snNotifItens = $('#sn-notificar-itens');
  if (snNotifItens) {
    snNotifItens.checked = Boolean(sn.notificarItens);
    snNotifItens.addEventListener('change', (e) => aplicar({ notificarItens: e.target.checked }));
  }

  const aplicar = async (parcial) => {
    await salvar({ sniper: { ...config.sniper, ...parcial } });
    enviarSniper();
  };
  $('#sn-conta')?.addEventListener('change', (e) => {
    selecionarContaSniper(Number(e.target.value));
  });
  $('#sn-ativo')?.addEventListener('change', async (e) => {
    await salvarConta(editando, { ativo: e.target.checked });
    enviarSniper();
    atualizarSeletorConta();
  });
  $('#sn-margem').addEventListener('change', (e) =>
    aplicar({ margemMs: Math.min(2500, Math.max(0, Number(e.target.value) || 800)) }));
  $('#sn-varredura').addEventListener('change', (e) =>
    aplicar({ varreduraSeg: Math.min(120, Math.max(10, Number(e.target.value) || 20)) }));

  const form = $('#form-regra');
  const sincronizarTipo = () => {
    const tipo = form.tipo.value;
    form.classList.toggle('tipo-item', tipo === 'item');
    form.classList.toggle('tipo-pokemon', tipo === 'pokemon');

    // Sincroniza os botões segmentados de tipo
    document.querySelectorAll('#modal-regra-sniper .btn-tipo-card').forEach((btn) => {
      btn.classList.toggle('ativo', btn.dataset.tipo === tipo);
    });

    const rotuloAlvo = $('#rotulo-sn-alvo');
    if (rotuloAlvo) {
      rotuloAlvo.textContent = tipo === 'item'
        ? 'Nomes / Fragmentos de Itens para buscar (separados por vírgula):'
        : 'Nome do Pokémon para buscar:';
    }
    if (form.alvo) {
      form.alvo.placeholder = tipo === 'item'
        ? 'ex.: Bronze Boss Token, Fragment, Water Stone...'
        : 'ex.: Gengar, Snorlax, Charizard, Gyarados...';
    }

    form.maxGold.placeholder = 'Teto em Coins (0 = não compra)';
    form.maxGemas.placeholder = 'Teto em Gemas (0 = não compra)';
    form.maxQtd.placeholder = 'Limite de unidades (0 = sem limite)';
    const media = tipo === 'item' && form.modo.value === 'media';
    form.classList.toggle('modo-media', media);
    const todosItens = $('#sn-todos-itens')?.value === '1';
    let temItens = false;
    try {
      const ids = JSON.parse($('#sn-item-ids')?.value || '[]');
      if (Array.isArray(ids) && ids.length > 0) temItens = true;
    } catch {}
    if (!todosItens && !temItens && !form.itemId.value && !form.alvo.value) {
      $('#item-escolhido').replaceChildren(el('span', { class: 'texto-vazio' },
        media ? 'qualquer item do RMT' : 'nenhum item escolhido'));
    }
  };
  form.tipo.addEventListener('change', sincronizarTipo);
  form.querySelectorAll('input[name="modo"]').forEach((r) => r.addEventListener('change', sincronizarTipo));

  document.querySelectorAll('#modal-regra-sniper .btn-tipo-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      form.tipo.value = btn.dataset.tipo;
      sincronizarTipo();
    });
  });
  sincronizarTipo();

  $('#sn-preset-competitivo')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      form.notaProjetadaMin.value = '3.3';
      form.ivChaveMin.value = '28';
    } else {
      if (form.notaProjetadaMin.value === '3.3') form.notaProjetadaMin.value = '';
      if (form.ivChaveMin.value === '28') form.ivChaveMin.value = '';
    }
  });

  const atualizarItensEscolhidos = (dados) => {
    const container = $('#item-escolhido');
    const inputIds = $('#sn-item-ids');
    const inputTodos = $('#sn-todos-itens');
    if (!container || !inputIds || !inputTodos) return;

    if (dados && dados.todos) {
      inputTodos.value = '1';
      inputIds.value = '[]';
      form.alvo.value = 'Todos os Itens';
      form.itemId.value = '';
      container.replaceChildren(
        el('span', { class: 'chip-item-escolhido chip-todos' },
          '⭐ Todos os Itens do RMT',
          el('button', {
            type: 'button',
            class: 'btn-remover-chip',
            title: 'Remover',
            onclick: () => atualizarItensEscolhidos({ todos: false, itens: [] })
          }, '×')
        )
      );
      return;
    }

    inputTodos.value = '0';
    const itens = (dados && Array.isArray(dados.itens)) ? dados.itens : [];
    if (!itens.length) {
      inputIds.value = '[]';
      if (form.alvo.value === 'Todos os Itens') form.alvo.value = '';
      container.replaceChildren(el('span', { class: 'texto-vazio' },
        form.modo.value === 'media' ? 'qualquer item do RMT' : 'nenhum item escolhido'));
      return;
    }

    inputIds.value = JSON.stringify(itens.map((it) => it.id));
    if (itens.length === 1) {
      form.alvo.value = itens[0].name;
      form.itemId.value = itens[0].id;
    } else {
      form.alvo.value = itens.map((it) => it.name).join(', ');
      form.itemId.value = '';
    }

    container.replaceChildren(...itens.map((it) =>
      el('span', { class: 'chip-item-escolhido' },
        it.icone ? el('img', { src: it.icone, alt: '' }) : null,
        `${it.name} `,
        el('small', {}, `(${it.id})`),
        el('button', {
          type: 'button',
          class: 'btn-remover-chip',
          title: 'Remover',
          onclick: (e) => {
            e.stopPropagation();
            const restantes = itens.filter((x) => x.id !== it.id);
            atualizarItensEscolhidos({ todos: false, itens: restantes });
          }
        }, '×')
      )
    ));
  };

  $('#abrir-catalogo').addEventListener('click', () => {
    let itensAtuais = [];
    try {
      const rawIds = JSON.parse($('#sn-item-ids').value || '[]');
      itensAtuais = rawIds.map((id) => catalogo.lista.find((x) => x.id === id) || { id, name: `Item #${id}` });
    } catch {}
    if (!itensAtuais.length && form.itemId.value) {
      const it = catalogo.lista.find((x) => x.id === Number(form.itemId.value));
      if (it) itensAtuais.push(it);
    }
    const estado = {
      todos: $('#sn-todos-itens').value === '1',
      itens: itensAtuais
    };
    abrirCatalogo(estado, (escolha) => {
      atualizarItensEscolhidos(escolha);
    });
  });
  form.addEventListener('reset', () => setTimeout(() => atualizarItensEscolhidos({ todos: false, itens: [] })));

  const atualizarGradeContasAlvo = (selecionadas = [editando]) => {
    const grade = $('#sn-contas-individuais-grade');
    const chkTodas = $('#sn-regra-todas-contas');
    if (!grade) return;

    const total = config.contas.length;
    const conjunto = new Set(selecionadas);

    grade.replaceChildren(...config.contas.map((c, idx) => {
      const checado = conjunto.has(idx);
      const label = el('label', { class: `chip-conta-item ${checado ? 'selecionada' : ''}` },
        el('input', {
          type: 'checkbox',
          class: 'chk-conta-alvo',
          'data-conta': String(idx),
          checked: checado,
          onchange: (e) => {
            label.classList.toggle('selecionada', e.target.checked);
            atualizarStatusTodasContas();
          }
        }),
        el('span', {}, c.nome || `Conta ${idx + 1}`)
      );
      return label;
    }));

    if (chkTodas) {
      chkTodas.checked = total > 0 && config.contas.every((_, idx) => conjunto.has(idx));
      chkTodas.onchange = (e) => {
        const marcarTodas = e.target.checked;
        grade.querySelectorAll('.chk-conta-alvo').forEach((chk) => {
          chk.checked = marcarTodas;
          chk.closest('.chip-conta-item')?.classList.toggle('selecionada', marcarTodas);
        });
      };
    }
  };

  const atualizarStatusTodasContas = () => {
    const chkTodas = $('#sn-regra-todas-contas');
    const grade = $('#sn-contas-individuais-grade');
    if (!chkTodas || !grade) return;
    const chks = [...grade.querySelectorAll('.chk-conta-alvo')];
    if (!chks.length) return;
    chkTodas.checked = chks.every((c) => c.checked);
  };

  const obterContasAlvo = () => {
    const grade = $('#sn-contas-individuais-grade');
    if (!grade) return [editando];
    const marcadas = [...grade.querySelectorAll('.chk-conta-alvo:checked')].map((c) => Number(c.dataset.conta));
    return marcadas.length ? marcadas : [editando];
  };

  abrirModalRegra = (r = null) => {
    const modal = $('#modal-regra-sniper');
    if (!modal) return;
    const titulo = $('#titulo-modal-regra');
    const btnSalvar = $('#salvar-regra');
    const btnCancelar = $('#cancelar-edicao');

    if (!r) {
      regraEmEdicao = null;
      if (titulo) titulo.textContent = '➕ Nova Regra de Sniper';
      if (btnSalvar) btnSalvar.textContent = 'Adicionar regra';
      if (btnCancelar) btnCancelar.hidden = true;
      form.reset();
      form.semOutland.checked = true;
      form.aprovar.checked = false;
      if (form.soP4) form.soP4.checked = false;
      form.funcaoDesejada.value = '';
      form.notaProjetadaMin.value = '';
      form.ivChaveMin.value = '';
      for (const k of ['ivAtkMin', 'ivSpeMin', 'ivSpAtkMin', 'ivHpMin', 'ivDefMin', 'ivSpDefMin']) {
        if (form[k]) form[k].value = '';
      }
      const preset = $('#sn-preset-competitivo');
      if (preset) preset.checked = false;
      atualizarItensEscolhidos({ todos: false, itens: [] });
      $('#especie-escolhida').replaceChildren('qualquer espécie');
      atualizarGradeContasAlvo([editando]);
      sincronizarTipo();
    } else {
      regraEmEdicao = r.id;
      if (titulo) titulo.textContent = '✏️ Editar Regra de Sniper';
      if (btnSalvar) btnSalvar.textContent = 'Salvar alterações';
      if (btnCancelar) btnCancelar.hidden = false;
      form.reset();

      setTimeout(() => {
        form.tipo.value = r.tipo;
        form.alvo.value = r.alvo || '';
        form.itemId.value = r.itemId || '';
        form.especieId.value = r.especieId || '';
        for (const k of ['soShiny', 'soP4', 'soP5', 'soMega', 'soLendario', 'soTmElemental', 'soTmAoe']) {
          if (form[k]) form[k].checked = Boolean(r[k]);
        }
        form.semOutland.checked = r.semOutland !== false;
        form.aprovar.checked = Boolean(r.aprovar);
        form.funcaoDesejada.value = r.funcaoDesejada || '';
        form.notaProjetadaMin.value = r.notaProjetadaMin ?? '';
        form.ivChaveMin.value = r.ivChaveMin ?? '';
        for (const k of ['ivAtkMin', 'ivSpeMin', 'ivSpAtkMin', 'ivHpMin', 'ivDefMin', 'ivSpDefMin']) {
          if (form[k]) form[k].value = r[k] ?? '';
        }
        const preset = $('#sn-preset-competitivo');
        if (preset) preset.checked = Number(r.notaProjetadaMin) === 3.3 && Number(r.ivChaveMin) === 28;
        for (const [, a, b] of FAIXAS_REGRA) { form[a].value = r[a] ?? ''; form[b].value = r[b] ?? ''; }
        form.querySelector(`input[name="modo"][value="${r.modo === 'media' ? 'media' : 'fixo'}"]`).checked = true;
        form.desconto.value = r.desconto || 30;
        form.moedaMedia.value = r.moedaMedia || 'orb';
        form.minVendas.value = r.minVendas ?? 5;
        form.maxGold.value = r.maxGold || '';
        form.maxGemas.value = r.maxGemas || '';
        form.maxQtd.value = r.maxQtd || '';
        sincronizarTipo();

        if (r.tipo === 'item') {
          if (r.todosItens) {
            atualizarItensEscolhidos({ todos: true, itens: [] });
          } else if (Array.isArray(r.itemIds) && r.itemIds.length > 0) {
            const itens = r.itemIds.map((id) => {
              const achado = catalogo.lista.find((x) => x.id === id);
              return achado || { id, name: `Item #${id}` };
            });
            atualizarItensEscolhidos({ todos: false, itens });
          } else if (r.itemId || r.alvo) {
            const it = catalogo.lista.find((x) => (r.itemId && x.id === Number(r.itemId)) || x.name.toLowerCase() === String(r.alvo).toLowerCase());
            atualizarItensEscolhidos({ todos: false, itens: [it || { name: r.alvo || `Item #${r.itemId}`, id: r.itemId || '?' }] });
          } else {
            atualizarItensEscolhidos({ todos: false, itens: [] });
          }
        }
        if (r.tipo === 'pokemon') {
          if (r.especieId) {
            $('#especie-escolhida').replaceChildren(el('span', { class: 'chip-item' }, spriteDaEspecie(r.especieId, 'chip-sprite'), `#${r.especieId} ${r.alvo}`));
          } else {
            $('#especie-escolhida').replaceChildren('qualquer espécie');
          }
        }

        const contasComRegra = config.sniper.contas
          .map((c, idx) => (c.regras || []).some((x) => x.id === r.id) ? idx : -1)
          .filter((idx) => idx !== -1);
        atualizarGradeContasAlvo(contasComRegra.length ? contasComRegra : [editando]);
      }, 10);
    }

    modal.hidden = false;
  };

  fecharModalRegra = () => {
    const modal = $('#modal-regra-sniper');
    if (modal) modal.hidden = true;
    regraEmEdicao = null;
    form.reset();
    form.semOutland.checked = true;
    form.aprovar.checked = false;
    if (form.soP4) form.soP4.checked = false;
    form.funcaoDesejada.value = '';
    form.notaProjetadaMin.value = '';
    form.ivChaveMin.value = '';
    for (const k of ['ivAtkMin', 'ivSpeMin', 'ivSpAtkMin', 'ivHpMin', 'ivDefMin', 'ivSpDefMin']) {
      if (form[k]) form[k].value = '';
    }
    const preset = $('#sn-preset-competitivo');
    if (preset) preset.checked = false;
    $('#salvar-regra').textContent = 'Adicionar regra';
    $('#cancelar-edicao').hidden = true;
    atualizarItensEscolhidos({ todos: false, itens: [] });
    $('#especie-escolhida').replaceChildren('qualquer espécie');
    sincronizarTipo();
    desenharRegras();
  };

  $('#btn-abrir-nova-regra')?.addEventListener('click', () => abrirModalRegra(null));
  $('#fechar-modal-regra')?.addEventListener('click', fecharModalRegra);
  $('#cancelar-edicao')?.addEventListener('click', fecharModalRegra);
  $('#modal-regra-sniper')?.addEventListener('click', (e) => {
    if (e.target === $('#modal-regra-sniper')) fecharModalRegra();
  });
  $('#fechar-modal-detalhes')?.addEventListener('click', fecharDetalhesPokemon);
  $('#modal-detalhes-pokemon')?.addEventListener('click', (e) => {
    if (e.target === $('#modal-detalhes-pokemon')) fecharDetalhesPokemon();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('#modal-detalhes-pokemon') && !$('#modal-detalhes-pokemon').hidden) {
        fecharDetalhesPokemon();
        return;
      }
      if ($('#modal-regra-sniper') && !$('#modal-regra-sniper').hidden) {
        if (!$('#catalogo')?.hidden || !$('#especies')?.hidden) return;
        fecharModalRegra();
      }
    }
  });

  // Presets rápidos para criação de regras competitivas e de farm
  $('#btn-preset-farm-fisico')?.addEventListener('click', () => {
    if (form.soP4) form.soP4.checked = true;
    form.funcaoDesejada.value = 'dano_atk';
    if (form.ivAtkMin) form.ivAtkMin.value = '32';
    if (form.ivSpeMin) form.ivSpeMin.value = '32';
  });

  $('#btn-preset-farm-especial')?.addEventListener('click', () => {
    if (form.soP4) form.soP4.checked = true;
    form.funcaoDesejada.value = 'dano_spatk';
    if (form.ivSpAtkMin) form.ivSpAtkMin.value = '32';
    if (form.ivSpeMin) form.ivSpeMin.value = '32';
  });

  $('#btn-preset-limpar-ivs')?.addEventListener('click', () => {
    for (const k of ['ivAtkMin', 'ivSpeMin', 'ivSpAtkMin', 'ivHpMin', 'ivDefMin', 'ivSpDefMin']) {
      if (form[k]) form[k].value = '';
    }
  });

  editarRegra = (r) => abrirModalRegra(r);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const tipo = f.get('tipo');
    const anterior = regraEmEdicao && config.sniper.contas[editando].regras.find((x) => x.id === regraEmEdicao);
    const modo = tipo === 'item' ? f.get('modo') || 'fixo' : 'fixo';
    let regra;
    if (tipo === 'item') {
      let itemIds = [];
      try {
        const rawIds = $('#sn-item-ids')?.value;
        if (rawIds) itemIds = JSON.parse(rawIds);
      } catch {}
      const todosItens = $('#sn-todos-itens')?.value === '1';

      // Regra de item: a mesma montagem e validação que o celular usa (regras.js).
      const r = Regras.regraDeItem({
        alvo: String(f.get('alvo') || '').trim(),
        itemId: Number(f.get('itemId')) || 0,
        itemIds: Array.isArray(itemIds) ? itemIds : [],
        todosItens,
        modo,
        desconto: Number(f.get('desconto')) || 30,
        moedaMedia: f.get('moedaMedia') || 'orb',
        minVendas: Number(f.get('minVendas')) || 0,
        aprovar: f.get('aprovar') === 'on',
        maxGold: Number(f.get('maxGold')) || 0,
        maxGemas: Number(f.get('maxGemas')) || 0,
        maxQtd: Number(f.get('maxQtd')) || 0
      }, anterior);
      if (r.erro) return alert(r.erro);
      regra = r.valor;
    } else {
      regra = {
        id: anterior ? anterior.id : crypto.randomUUID(),
        ativa: anterior ? anterior.ativa : true,
        tipo,
        alvo: String(f.get('alvo') || '').trim(),
        itemId: 0,
        ...lerFiltrosPokemon(f),
        modo: 'fixo',
        aprovar: f.get('aprovar') === 'on',
        maxGold: Number(f.get('maxGold')) || 0,
        maxGemas: Number(f.get('maxGemas')) || 0,
        maxQtd: Number(f.get('maxQtd')) || 0,
        compradas: anterior ? anterior.compradas || 0 : 0
      };
      if (!regra.alvo && !regra.especieId && !temFiltroPokemon(regra)) {
        return alert('Escolha a espécie ou ao menos um filtro (raridade ou faixa).');
      }
      const motivo = Regras.erroTetos('fixo', regra);
      if (motivo) return alert(motivo);
    }

    const regraId = anterior ? anterior.id : (regra.id || crypto.randomUUID());
    regra.id = regraId;

    const contasAlvo = obterContasAlvo();
    const contasSniperAtualizadas = config.sniper.contas.map((c, j) => {
      const estaMarcada = contasAlvo.includes(j);
      const jaTem = (c.regras || []).some((x) => x.id === regraId);
      if (estaMarcada) {
        if (jaTem) {
          return {
            ...c,
            regras: c.regras.map((x) => (x.id === regraId ? { ...regra, compradas: x.compradas || 0, ativa: x.ativa } : x))
          };
        } else {
          return {
            ...c,
            regras: [...(c.regras || []), { ...regra, compradas: 0, ativa: true }]
          };
        }
      } else {
        // Se a conta tinha a regra anteriormente e foi desmarcada na edição, removemos dela
        if (anterior && jaTem) {
          return {
            ...c,
            regras: c.regras.filter((x) => x.id !== regraId)
          };
        }
        return c;
      }
    });

    await salvar({ sniper: { ...config.sniper, contas: contasSniperAtualizadas } });
    enviarSniper();
    fecharModalRegra();
  });

  $('#abrir-especies').addEventListener('click', () => abrirEspecies((esp) => {
    form.alvo.value = esp ? esp.nome : '';
    form.especieId.value = esp ? esp.id : '';
    $('#especie-escolhida').replaceChildren(esp
      ? el('span', { class: 'chip-item' }, spriteDaEspecie(esp.id, 'chip-sprite'), `#${esp.id} ${esp.nome}`)
      : 'qualquer espécie');
  }));
  form.addEventListener('reset', () => setTimeout(() => $('#especie-escolhida').replaceChildren('qualquer espécie')));

  // Limpa tudo menos o tipo da regra; "Omitir variantes de Outland" volta ligado, como numa regra nova.
  $('#limpar-filtros').addEventListener('click', () => {
    const tipo = form.tipo.value;
    form.reset();
    form.tipo.value = tipo;
    form.especieId.value = '';
    form.semOutland.checked = true;
    form.funcaoDesejada.value = '';
    form.notaProjetadaMin.value = '';
    form.ivChaveMin.value = '';
    const preset = $('#sn-preset-competitivo');
    if (preset) preset.checked = false;
    sincronizarTipo();
  });

  $('#btn-tab-log-tudo')?.addEventListener('click', () => alternarTabLog('tudo'));
  $('#btn-tab-log-mercado')?.addEventListener('click', () => alternarTabLog('mercado'));
  $('#btn-tab-log-sorteios')?.addEventListener('click', () => alternarTabLog('sorteios'));

  $('#limpar-log')?.addEventListener('click', () => $('#log').replaceChildren());
  $('#limpar-sorteios')?.addEventListener('click', async () => {
    await salvar({ sorteiosOcultosAte: Date.now() });
    desenharSorteios();
  });
  $('#limpar-sugestoes-sniper')?.addEventListener('click', () => {
    [...sugestoesPendentes].forEach((s) => resolverSugestao(s, false));
  });

  // Filtros rápidos de Ofertas do Sniper com multi-seleção (Todas, Itens, Pokémon, Tanks, etc.)
  document.querySelectorAll('#sniper-filtros-chips .chip-filtro-sniper').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.funcao || 'todas';
      if (f === 'todas') {
        filtrosFuncaoSniper.clear();
        filtrosFuncaoSniper.add('todas');
      } else {
        filtrosFuncaoSniper.delete('todas');
        if (filtrosFuncaoSniper.has(f)) {
          filtrosFuncaoSniper.delete(f);
        } else {
          filtrosFuncaoSniper.add(f);
        }
        if (filtrosFuncaoSniper.size === 0) {
          filtrosFuncaoSniper.add('todas');
        }
      }
      document.querySelectorAll('#sniper-filtros-chips .chip-filtro-sniper').forEach((b) => {
        b.classList.toggle('ativa', filtrosFuncaoSniper.has(b.dataset.funcao));
      });
      desenharSugestoes();
    });
  });

  const buscaOfertaInput = $('#sniper-busca-oferta');
  if (buscaOfertaInput) {
    buscaOfertaInput.addEventListener('input', (e) => {
      termoBuscaSniper = e.target.value.trim();
      desenharSugestoes();
    });
  }

  desenharRegras();
}

function descreverRegra(r) {
  const partes = [];
  if (r.tipo === 'pokemon') {
    if (r.soShiny) partes.push('shiny');
    if (r.soP5) partes.push('P5');
    else if (r.soP4) partes.push('P4+');
    if (r.soMega) partes.push('Mega');
    if (r.soLendario) partes.push('lendário');
    if (r.soTmElemental) partes.push('TM Elemental');
    if (r.soTmAoe) partes.push('TM AoE');
    if (r.funcaoDesejada) {
      const nomes = { tank: '🛡️ Tank', dano_spatk: '🔮 Dano Especial', dano_atk: '⚔️ Dano Físico', dano_misto: '⚡ Dano Misto' };
      partes.push(`função: ${nomes[r.funcaoDesejada] || r.funcaoDesejada}`);
    }
    if (r.notaProjetadaMin) partes.push(`nota final ≥ ${r.notaProjetadaMin}`);
    if (r.ivChaveMin) partes.push(`IV chave ≥ ${r.ivChaveMin}`);
    if (r.ivAtkMin) partes.push(`ATK≥${r.ivAtkMin}`);
    if (r.ivSpeMin) partes.push(`SPE≥${r.ivSpeMin}`);
    if (r.ivSpAtkMin) partes.push(`SPA≥${r.ivSpAtkMin}`);
    if (r.ivHpMin) partes.push(`HP≥${r.ivHpMin}`);
    if (r.ivDefMin) partes.push(`DEF≥${r.ivDefMin}`);
    if (r.ivSpDefMin) partes.push(`SPD≥${r.ivSpDefMin}`);
    for (const [rotulo, a, b] of FAIXAS_REGRA) {
      if (r[a] || r[b]) partes.push(`${rotulo} ${r[a] || '…'}–${r[b] || '…'}`);
    }
    if (r.semOutland !== false) partes.push('sem Outland');
  } else {
    if (r.todosItens) partes.push('todos os itens do RMT');
    else if (Array.isArray(r.itemIds) && r.itemIds.length > 1) partes.push(`${r.itemIds.length} itens selecionados`);
    else if (r.itemId) partes.push(`id ${r.itemId}`);
  }
  if (r.modo === 'media') {
    const moeda = { orb: 'Gemas', gold: 'Coins', ambas: 'Coins e Gemas' }[r.moedaMedia || 'orb'];
    partes.push(`≥ ${r.desconto}% abaixo da média em ${moeda}`, `mín. ${r.minVendas || 0} vendas/semana`);
  }
  partes.push(r.aprovar ? '✋ manual (aprovação)' : '⚡ automático');
  if (r.maxGold) partes.push(`≤ ${fmt(r.maxGold)} Coins`);
  if (r.maxGemas) partes.push(`≤ ${fmt(r.maxGemas)} Gemas`);
  partes.push(r.maxQtd ? `${r.compradas || 0}/${r.maxQtd} un.` : `${r.compradas || 0} compradas`);
  return partes.join(' · ');
}

function iconeDaRegra(r) {
  if (r.todosItens) return '';
  const primeiroId = (Array.isArray(r.itemIds) && r.itemIds[0]) || r.itemId;
  const it = catalogo.lista.find((x) => (primeiroId && x.id === Number(primeiroId)) || x.name.toLowerCase() === String(r.alvo).toLowerCase());
  return it ? it.icone : '';
}

let regraEmEdicao = null;
let editarRegra = () => { };
let abrirModalRegra = () => { };
let fecharModalRegra = () => { };

let tabLogAtual = 'tudo';

function alternarTabLog(tab) {
  tabLogAtual = tab;
  const btnTudo = $('#btn-tab-log-tudo');
  const btnMercado = $('#btn-tab-log-mercado');
  const btnSorteios = $('#btn-tab-log-sorteios');
  const elLog = $('#log');
  const elSorteios = $('#sorteios');
  const btnLimparLog = $('#limpar-log');
  const btnLimparSorteios = $('#limpar-sorteios');

  btnTudo?.classList.toggle('ativa', tab === 'tudo');
  btnMercado?.classList.toggle('ativa', tab === 'mercado');
  btnSorteios?.classList.toggle('ativa', tab === 'sorteios');

  if (tab === 'sorteios') {
    if (elLog) elLog.hidden = true;
    if (elSorteios) elSorteios.hidden = false;
    if (btnLimparLog) btnLimparLog.hidden = true;
    if (btnLimparSorteios) btnLimparSorteios.hidden = false;
    desenharSorteios();
  } else {
    if (elLog) elLog.hidden = false;
    if (elSorteios) elSorteios.hidden = true;
    if (btnLimparLog) btnLimparLog.hidden = false;
    if (btnLimparSorteios) btnLimparSorteios.hidden = true;

    if (elLog) {
      const itens = elLog.querySelectorAll('.item');
      for (const item of itens) {
        if (tab === 'mercado') {
          item.style.display = item.dataset.mercado === '1' ? '' : 'none';
        } else {
          item.style.display = '';
        }
      }
    }
  }
}

function desenharRegras() {
  const lista = $('#lista-regras');
  if (!lista) return;
  const badge = $('#contagem-regras-badge');
  const i = editando;
  const regras = config.sniper.contas[i]?.regras || [];

  if (badge) {
    badge.textContent = `${regras.length} ${regras.length === 1 ? 'regra' : 'regras'}`;
  }

  if (!regras.length) {
    return lista.replaceChildren(el('div', { class: 'vazio-card-regras' },
      el('span', { class: 'ico-vazio' }, '🎯'),
      el('strong', {}, 'Nenhuma regra nesta conta'),
      el('p', {}, 'Crie regras para comprar itens ou pokémons automaticamente no mercado.'),
      el('button', { type: 'button', class: 'btn-criar-primeira-regra', onclick: () => abrirModalRegra(null) }, '➕ Criar Primeira Regra')
    ));
  }

  const mudar = async (id, fn) => {
    const novas = fn(config.sniper.contas[i].regras.map((r) => ({ ...r })), id);
    await salvarConta(i, { regras: novas });
    enviarSniper();
    desenharRegras();
  };

  lista.replaceChildren(...regras.map((r) => {
    const ehItem = r.tipo === 'item';
    const icone = ehItem ? iconeDaRegra(r) : null;
    const sprite = (!ehItem && r.especieId) ? spriteDaEspecie(r.especieId, 'ico-regra') : null;

    let tituloAlvo = '';
    if (ehItem) {
      if (r.todosItens) tituloAlvo = '⭐ Todos os Itens do RMT';
      else if (Array.isArray(r.itemIds) && r.itemIds.length > 1) tituloAlvo = `🎒 ${r.itemIds.length} Itens Selecionados`;
      else tituloAlvo = r.alvo || (r.itemId ? `Item #${r.itemId}` : 'qualquer item do RMT');
    } else {
      tituloAlvo = r.alvo || (r.especieId ? `Pokémon #${r.especieId}` : 'qualquer espécie');
    }

    return el('div', { class: 'regra' + (r.ativa ? '' : ' pausada') + (r.id === regraEmEdicao ? ' em-edicao' : '') },
      el('div', { class: 'regra-topo-linha' },
        icone ? el('img', { class: 'ico-regra', src: icone, alt: '' }) : null,
        sprite,
        el('div', { class: 'desc' },
          el('span', { class: 'alvo-titulo' }, `${ehItem ? '🎒' : '🐾'} ${tituloAlvo}`),
          el('small', {}, descreverRegra(r))
        ),
        el('span', { class: 'regra-status-badge' }, r.ativa ? 'Ativa' : 'Pausada')
      ),
      el('div', { class: 'regra-acoes-linha' },
        el('button', {
          type: 'button',
          class: 'btn-editar-regra',
          title: 'Editar parâmetros desta regra',
          onclick: () => editarRegra(r)
        }, '✏️ Editar'),
        el('button', {
          type: 'button',
          class: 'btn-toggle-regra',
          title: r.ativa ? 'Pausar compra desta regra' : 'Ativar compra desta regra',
          onclick: () => mudar(r.id, (rs, id) => rs.map((x) => (x.id === id ? { ...x, ativa: !x.ativa } : x)))
        }, r.ativa ? '⏸️ Pausar' : '▶️ Ativar'),
        el('button', {
          type: 'button',
          class: 'btn-zerar-regra',
          title: 'Zerar contador de compras',
          onclick: () => mudar(r.id, (rs, id) => rs.map((x) => (x.id === id ? { ...x, compradas: 0 } : x)))
        }, '🔄 0'),
        el('button', {
          type: 'button',
          class: 'btn-remover-regra',
          title: 'Remover regra',
          onclick: () => {
            if (confirm(`Remover a regra de ${tituloAlvo}?`)) {
              mudar(r.id, (rs, id) => rs.filter((x) => x.id !== id));
            }
          }
        }, '🗑️')
      )
    );
  }));
}

function ehLogDeMercado(d) {
  const msg = String(d.msg || '').toLowerCase();
  const nivel = String(d.nivel || '').toLowerCase();

  // Exclui logs explícitos de outras funcionalidades que não são de mercado/sniper
  if (msg.includes('[top catch]') || msg.includes('[hunts]') || msg.includes('[trilha') || msg.includes('captura:') || msg.includes('[mini game]') || msg.includes('lançar bolas') || msg.includes('pokébolas esgotadas')) {
    return false;
  }

  // Níveis clássicos do sniper e compras
  if (['disparo', 'comprado', 'recusado', 'agendado', 'oferta', 'mercado'].includes(nivel)) {
    return true;
  }

  // Palavras-chave de mercado, sniper, compras e sorteios
  if (/mercado|sniper|radar|sorteio|anúncio|sugestão|aprovad|compr|reposição|coins|gemas|venda/i.test(msg)) {
    return true;
  }

  return false;
}

function adicionarLog(i, d) {
  // Ignora logs do radar genérico de mercado no Registro de Atividades do Sniper
  if (d.regraId === 'radar') return;

  // Sugestões de compra manual: só entram no Registro de Atividades se casarem com as regras ativas da conta
  if (typeof d.msg === 'string' && d.msg.startsWith('Sugestão:')) {
    const ehPokemon = /pokémon|pokemon|ivs|iv total|nota\s*\d/i.test(d.msg) || (d.speciesId && Number(d.speciesId) > 0);
    if (!ehPokemon) {
      const nomeItem = d.nomeItem || (d.msg.match(/Sugestão:\s*(?:\d+×\s*)?([^\d—]+?)\s+por\b/i)?.[1]?.trim());
      if (nomeItem && !itemCasouComRegras(nomeItem, d.itemId, i)) {
        return;
      }
    }
  }

  // Cópia para o histórico individual do card da conta no dock
  const linhasConta = historicoContas[i] || (historicoContas[i] = []);
  linhasConta.unshift({ em: d.em || Date.now(), nivel: d.nivel || 'info', msg: String(d.msg || '') });
  if (linhasConta.length > 100) linhasConta.pop();

  const hora = new Date(d.em || Date.now()).toLocaleTimeString('pt-BR');
  const streamEl = $(`#dock-log-${i}`);
  if (streamEl) {
    const vazio = streamEl.querySelector('.dock-log-vazio');
    if (vazio) vazio.remove();
    const itemEl = el('div', { class: `dock-log-item nivel-${d.nivel || 'info'}` },
      el('span', { class: 'dock-log-hora' }, hora),
      el('span', { class: 'dock-log-msg' }, String(d.msg || ''))
    );
    streamEl.prepend(itemEl);
    while (streamEl.childElementCount > 60) streamEl.lastElementChild?.remove();
  }

  const log = $('#log');
  // Cópia para o Registro do celular (só as últimas 100 de cada conta).
  const linhas = registroCelular[i];
  linhas.push({ em: d.em || Date.now(), nivel: d.nivel === 'erro' ? 'erro' : d.nivel === 'aviso' || d.nivel === 'recusado' ? 'aviso' : 'info', msg: String(d.msg || '') });
  if (linhas.length > 100) linhas.splice(0, linhas.length - 100);
  celularSujo.registro.add(i);

  if (!log) return;
  const ehMercado = ehLogDeMercado(d);
  const corConta = CORES_CONTAS[i % CORES_CONTAS.length];
  const contaNome = config.contas[i]?.nome || `Conta ${i + 1}`;
  const elItem = el('div', { class: `item ${ehMercado ? 'item-mercado' : ''} nivel-${d.nivel || 'info'}`, 'data-conta': String(i), 'data-mercado': ehMercado ? '1' : '0' },
    el('span', { class: 'hora' }, hora),
    el('span', { class: 'conta-log', style: `background: ${corConta}; color: #fff;` }, contaNome),
    el('span', { class: `msg-log ${d.nivel || 'info'}` }, d.msg));

  if (tabLogAtual === 'mercado' && !ehMercado) {
    elItem.style.display = 'none';
  }

  log.prepend(elItem);
  while (log.childElementCount > MAX_LOG) log.lastElementChild.remove();
}

// ------------------------------------------------------------------ Lives

// O formato do bloco `twitch` do jogo não é documentado: procura qualquer lista de canais dentro dele.
// Aceita os formatos prováveis: canal com campo "ao vivo", canal com espectadores, ou listas separadas
// ("aoVivo"/"lives" e "offline"), inclusive listas só de nomes.
const CHAVE_AO_VIVO = /vivo|live|online|noar|stream/i;
const CHAVE_OFFLINE = /off/i;

function canaisDoBloco(bloco, plataforma) {
  const achados = [];
  const visitar = (v, profundidade, chave) => {
    if (!v || typeof v !== 'object' || profundidade > 3) return;
    if (Array.isArray(v)) {
      // O nome da lista diz se quem está nela está no ar, quando o canal em si não diz.
      const listaAoVivo = CHAVE_AO_VIVO.test(chave) && !CHAVE_OFFLINE.test(chave);
      for (const it of v) {
        if (typeof it === 'string') {
          achados.push({ plataforma, nome: it, aoVivo: listaAoVivo, viewers: 0 });
          continue;
        }
        if (!it || typeof it !== 'object') continue;
        const nome = it.login || it.canal || it.nome || it.nick || it.name || it.slug || it.display || it.user_login || it.usuario;
        if (typeof nome !== 'string') continue;
        const viewers = Number(it.viewers ?? it.espectadores ?? it.viewerCount ?? it.viewer_count ?? 0) || 0;
        const campo = it.aoVivo ?? it.live ?? it.online ?? it.noAr ?? it.isLive ?? it.ao_vivo;
        const vivo = campo !== undefined ? Boolean(campo) : (listaAoVivo || viewers > 0);
        achados.push({ plataforma, nome, aoVivo: vivo, viewers });
      }
      return;
    }
    for (const k of Object.keys(v)) visitar(v[k], profundidade + 1, k);
  };
  visitar(bloco, 0, '');
  return achados;
}

function atualizarLives() {}
function abrirLiveSozinha() {}
function desenharLives() {}
function desenharOpcoesLives() {}
function abrirAoVivo() {}
function abrirLive() {}
function manterLives() {}
function aplicarQualidadeTwitch() {}
function abrirPaginaCom() { return null; }
function abrirPagina() { return null; }
async function verificarLoginTwitch() { return []; }

// Alças de redimensionar nas bordas e cantos (a janela sem moldura não tem as do Windows).
function montarAlcas() {
  for (const alca of document.querySelectorAll('.alcas [data-lado]')) {
    alca.addEventListener('pointerdown', async (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      alca.setPointerCapture(ev.pointerId);
      const lado = alca.dataset.lado;
      const ini = await window.central.limitesJanela();
      if (!ini) return;
      // Com zoom na central, o mouse anda em pixels CSS: o delta vira pixels da janela multiplicando pelo zoom.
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
      const soltar = () => { alca.removeEventListener('pointermove', mover); alca.removeEventListener('pointerup', soltar); alca.removeEventListener('pointercancel', soltar); };
      alca.addEventListener('pointermove', mover);
      alca.addEventListener('pointerup', soltar);
      alca.addEventListener('pointercancel', soltar);
    });
  }
}

// Config: escala da interface. Mudança aplicada logo (o processo principal aplica o zoom na janela).
function montarEscala() {
  const sel = $('#escala-interface');
  sel.value = String(config.escalaInterface ?? 'auto');
  let espera = null;
  sel.addEventListener('change', () => {
    const valor = sel.value === 'auto' ? 'auto' : Number(sel.value);
    clearTimeout(espera);
    espera = setTimeout(() => salvar({ escalaInterface: valor }), 200);
  });
}

// Config: Notificações sonoras inteligentes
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
    atualizarMudoJogos();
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

// ------------------------------------------------------------------ Config: logins por conta

const SERVICOS = [
  { id: 'pokeidle', nome: 'PokéIdle', usuario: 'E-mail' },
  { id: 'twitch', nome: 'Twitch', usuario: 'Usuário da Twitch' },
  { id: 'kick', nome: 'Kick', usuario: 'E-mail da Kick' }
];

function irPara(vista) {
  const btn = document.querySelector(`.abas button[data-vista="${vista}"]`);
  if (btn) btn.click();
}

// Abre o login do serviço na sessão da conta e pede ao processo principal para preencher.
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
    const url = servico === 'twitch' ? 'https://www.twitch.tv/login' : 'https://kick.com/';
    webview = abrirPagina(url, i, `Login ${servico === 'twitch' ? 'Twitch' : 'Kick'}`);
    await new Promise((res) => webview.addEventListener('dom-ready', res, { once: true }));
  }
  const r = await window.central.preencherLogin(webview.getWebContentsId(), i, servico);
  if (aviso) aviso.textContent = r.ok ? 'Preenchido: confirme a verificação e clique em entrar.' : r.motivo;
}

const avisosLogin = {}; // "conta:servico" -> <small> da linha na Config

async function entrarPeloNavegador(i, servico, aviso) {
  const r = await window.central.entrarPeloNavegador(i, servico);
  aviso.textContent = r.ok
    ? 'Abri o navegador escolhido: faça login lá se precisar e clique em "Autorizar" no aviso da extensão (vale por 5 min).'
    : r.motivo;
}

// A extensão entregou a sessão: o processo principal já gravou os cookies na sessão da conta.
window.central.onSessaoNavegador(async ({ conta, servico, armazenamento }) => {
  const aviso = avisosLogin[`${conta}:${servico}`];
  if (servico === 'pokeidle') {
    const webview = contas[conta].webview;
    const itens = JSON.stringify(armazenamento || {});
    await webview.executeJavaScript(`(() => { const d = ${itens}; for (const k of Object.keys(d)) localStorage.setItem(k, d[k]); })()`).catch(() => { });
    webview.reload();
  } else {
    verificarLoginTwitch();
  }
  if (aviso) aviso.textContent = 'Sessão recebida do navegador. Esta conta já está logada no app.';
});

let navegadoresDisponiveis = [{ id: 'padrao', rotulo: 'Navegador padrão do sistema' }];

async function montarConfig() {
  navegadoresDisponiveis = await window.central.listarNavegadores();
  const creds = await window.central.listarCredenciais();
  $('#config-contas').replaceChildren(...config.contas.map((conta, i) => {
    const nome = el('input', { value: conta.nome, maxlength: 20 });
    nome.addEventListener('change', async () => {
      await salvar({ contas: config.contas.map((c, j) => (j === i ? { ...c, nome: nome.value || `Conta ${i + 1}` } : c)) });
      contas[i].el.querySelector('.nome').value = config.contas[i].nome;
      atualizarSeletorConta();
      atualizarResumo();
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
    // Em qual navegador/perfil o "Pelo navegador" desta conta abre (cada conta pode ter o seu).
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

// ------------------------------------------------------------------ Config: painel no celular

// O painel no celular é uma página só de leitura na rede local (processo principal). Enquanto ele está
// ligado, esta tela manda a cada 3 s uma lista fechada de campos: nada de senha, cookie ou login.
const INTERVALO_CELULAR_MS = 3000;
let celularLigado = false;

// Ao ligar o painel, tudo vai de novo (hunts, registro e mercado), não só o que mudar depois.
function marcarTudoCelular() {
  contas.forEach((_, i) => { celularSujo.hunts.add(i); celularSujo.registro.add(i); });
  celularSujo.mercado = true;
}

function desenharCelular(r = {}) {
  const estavaLigado = celularLigado;
  celularLigado = Boolean(r.ligado);
  if (celularLigado && !estavaLigado) marcarTudoCelular();
  if (!celularLigado) catalogoNoCelular = false; // na próxima ligada, o catálogo vai de novo
  const chave = $('#celular-chave');
  chave.classList.toggle('on', celularLigado);
  chave.setAttribute('aria-checked', String(celularLigado));
  chave.title = celularLigado ? 'Desliga o painel no celular' : 'Liga o painel no celular';
  $('#celular-endereco').textContent = celularLigado && r.url ? r.url : 'Desligado';
  const qr = $('#celular-qr');
  if (celularLigado && r.qr) qr.src = r.qr;
  else qr.removeAttribute('src');
  qr.hidden = !(celularLigado && r.qr);
  $('#celular-qr-legenda').hidden = qr.hidden;
  // Fora de casa: o QR do Tailscale, quando o PC está nele; senão, a dica de como instalar.
  const qrFora = $('#celular-qr-fora');
  if (celularLigado && r.qrFora) qrFora.src = r.qrFora;
  else qrFora.removeAttribute('src');
  qrFora.hidden = !(celularLigado && r.qrFora);
  $('#celular-qr-fora-legenda').hidden = qrFora.hidden;
  $('#celular-fora-dica').hidden = !celularLigado || Boolean(r.qrFora);
  $('#celular-fora-endereco').hidden = !(celularLigado && r.urlFora);
  $('#celular-fora-endereco').textContent = r.urlFora ? `Fora de casa: ${r.urlFora}` : '';
  $('#celular-novo').disabled = !celularLigado;
  $('#celular-status').textContent = r.motivo || '';
  $('#celular-status').className = 'nota' + (r.motivo ? ' erro' : '');
}

async function mudarCelular(ligar) {
  const chave = $('#celular-chave');
  chave.disabled = true;
  let r;
  try {
    r = await window.central.ligarPainelCelular(ligar);
  } catch {
    r = { ok: false, ligado: false, motivo: 'Não consegui mudar o painel agora. Tente de novo.' };
  }
  chave.disabled = false;
  desenharCelular(r);
}

function montarPainelCelular() {
  $('#celular-chave').addEventListener('click', () => mudarCelular(!celularLigado));
  window.central.onAcaoCelular(async (a) => {
    let r;
    try { r = await executarAcaoCelular(a); } catch { r = { ok: false, motivo: 'Falha ao executar a ação.' }; }
    window.central.responderAcaoCelular({ pedido: a.pedido, ...r });
  });
  $('#celular-novo').addEventListener('click', async () => {
    const r = await window.central.novoCodigoCelular();
    desenharCelular(r);
    if (r.ok) $('#celular-status').textContent = 'Código novo gerado. O QR antigo não vale mais: escaneie o novo no celular.';
  });
  window.central.infoCelular().then(desenharCelular);
  setInterval(enviarCelular, INTERVALO_CELULAR_MS);
  // O Tailscale pode ser ligado depois do painel: confere de novo de tempos em tempos (sem mexer no status).
  setInterval(() => {
    if (!celularLigado) return;
    window.central.infoCelular().then((r) => { if (r && r.ligado && Boolean(r.qrFora) !== !$('#celular-qr-fora').hidden) desenharCelular(r); });
  }, 30_000);
}

// Só estes campos saem do app: a lista é fechada de propósito (sem senha, cookie, login ou id interno).
// Antes do primeiro dado o motor manda -1: vira vazio, não número.
const numeroCelular = (n) => (typeof n === 'number' && n >= 0 ? n : null);

// Regra do sniper como o celular a mostra. `resumo` é o mesmo texto que o PC mostra embaixo da regra.
function regraParaCelular(r) {
  return {
    id: r.id,
    tipo: r.tipo,
    ativa: r.ativa !== false,
    alvo: r.alvo || '',
    itemId: r.itemId || 0,
    modo: r.modo === 'media' ? 'media' : 'fixo',
    desconto: r.desconto,
    moedaMedia: r.moedaMedia,
    minVendas: r.minVendas,
    aprovar: r.aprovar === true,
    maxGold: r.maxGold || 0,
    maxGemas: r.maxGemas || 0,
    maxQtd: r.maxQtd || 0,
    compradas: r.compradas || 0,
    resumo: descreverRegra(r)
  };
}

// Captura da conta: a configuração (o que está ligado no PC) e o status que o jogo manda.
function capturaParaCelular(i, e) {
  const cfg = (config.captura && config.captura.contas[i]) || {};
  const rep = { ...REPOSICAO_PADRAO(), ...(cfg.reposicao || {}) };
  const cap = (e && e.captura) || {};
  const st = cap.reposicao || {};
  const bolas = cap.bolas || {};
  const pocoes = cap.pocoes || {};
  const lerRep = (r) => ({ ativo: r.ativo === true, id: r.id, abaixoDe: r.abaixoDe, qtd: r.qtd, limite: r.limite });
  const statusRep = (s) => ({
    aviso: s.aviso || null,
    pendente: s.pendente === true,
    compras: numeroCelular(s.compras) ?? 0,
    ultimaQtd: s.ultima ? numeroCelular(s.ultima.qtd) : null,
    ultimaEm: s.ultima ? numeroCelular(s.ultima.em) : null
  });
  return {
    ativo: cfg.ativo === true,
    modo: cfg.modo === 'sempre' ? 'sempre' : 'capturar',
    ballId: cfg.ballId || 1,
    reposicao: { bola: lerRep(rep.bola), pocao: lerRep(rep.pocao) },
    pausa: cap.pausa || null,
    lancadas: numeroCelular(cap.lancadas),
    capturas: numeroCelular(cap.capturas),
    perdidos: numeroCelular(cap.perdidos),
    chance: numeroCelular(cap.chance),
    ultimaEm: numeroCelular(cap.ultimaEm),
    ultimaCaptura: cap.ultimaCaptura && cap.ultimaCaptura.nome
      ? { nome: cap.ultimaCaptura.nome, shiny: cap.ultimaCaptura.shiny === true, bolas: numeroCelular(cap.ultimaCaptura.bolas) }
      : null,
    bolas: Object.keys(NOMES_BOLA).map(Number).map((id) => ({ id, nome: NOMES_BOLA[id], qtd: numeroCelular(bolas[id]) ?? 0 })),
    lojaBolas: (cap.lojaBolas || []).map((b) => ({ id: b.id, nome: b.nome, preco: b.preco })),
    lojaPocoes: POCOES_LOJA.map(([id, nome, preco]) => ({ id, nome, preco })),
    estoqueRep: { bola: numeroCelular(bolas[rep.bola.id]), pocao: numeroCelular(pocoes[rep.pocao.id]) },
    reposicaoStatus: { bola: statusRep(st.bola || {}), pocao: statusRep(st.pocao || {}) }
  };
}

// Lives como o celular mostra: a conta que abre, a qualidade, as duas opções e os canais (no ar primeiro).
function livesParaCelular() {
  const auto = config.autoLive || {};
  return {
    contaLives: Number(config.contaLives) || 0,
    qualidade: config.qualidadeLives || '160p30',
    manterLives: config.manterLives !== false,
    autoLive: { ativo: Boolean(auto.ativo), conta: Number(auto.conta) || 0 },
    lista: Object.values(estadoLives)
      .sort((a, b) => Number(b.aoVivo) - Number(a.aoVivo) || b.viewers - a.viewers)
      .map((x) => ({ plataforma: x.plataforma, nome: x.nome, aoVivo: x.aoVivo === true, viewers: x.viewers || 0 }))
  };
}

function montarSnapshotCelular() {
  const item = (x) => (x ? { nome: x.nome, qtd: x.qtd } : null);
  return {
    versao: versaoApp,
    escala: config.escalaInterface ?? 'auto',
    lives: livesParaCelular(),
    sniper: { margemMs: config.sniper.margemMs, varreduraSeg: config.sniper.varreduraSeg },
    contas: contas.map((c, i) => {
      const e = c.estado || {};
      const t = e.tel || {};
      const at = t.ativo || {};
      const stq = t.estoque || {};
      const on = Boolean(e.conectado);
      return {
        nome: config.contas[i].nome,
        online: on,
        nick: t.nick || '',
        nivel: numeroCelular(t.nivel),
        hunt: t.hunt || '',
        sessaoMs: on && t.inicio ? Date.now() - t.inicio : null,
        pokemon: at.nome ? {
          nome: at.nome,
          nivel: numeroCelular(at.nivel),
          hp: numeroCelular(at.hp),
          hpMax: numeroCelular(at.hpMax),
          shiny: Boolean(at.shiny),
          // O primeiro quadro do sprite que o Dashboard já mostra (data: da Pokédex ou do jogo).
          imagem: c.sprite && c.sprite.quadros.length ? c.sprite.quadros[0] : null
        } : null,
        gold: numeroCelular(e.gold),
        gemas: numeroCelular(e.gemas),
        xpHora: numeroCelular(t.xpH),
        goldHora: numeroCelular(t.goldH),
        abates: numeroCelular(t.abates),
        capturas: numeroCelular(t.capturas),
        pocao: item(stq.pocao),
        bola: item(stq.bola),
        drops: DROPS.map(([k, rotulo]) => ({ nome: rotulo, qtd: (t.drops && t.drops[k]) || 0 })),
        sniperLigado: Boolean(config.sniper.contas[i].ativo),
        capturaLigada: Boolean(config.captura && config.captura.contas[i] && config.captura.contas[i].ativo),
        mudo: Boolean((config.mudo || [])[i]),
        fila: numeroCelular(e.agendados),
        gastos: { pocoes: numeroCelular((t.gastos || {}).pocoes), bolas: numeroCelular((t.gastos || {}).bolas) },
        shinies: { vistos: numeroCelular(t.shiniesVistos), capturados: numeroCelular(t.shiniesCapturados) },
        xpBonus: numeroCelular(t.buffs && t.buffs.xpTr),
        ultimoSniper: c.ultimoSniper ? { nivel: c.ultimoSniper.nivel, msg: c.ultimoSniper.msg } : null,
        controle: c.controle || null,
        regras: (config.sniper.contas[i].regras || []).slice(0, 200).map(regraParaCelular),
        captura: capturaParaCelular(i, e)
      };
    })
  };
}

// O catálogo do RMT vai ao painel uma vez por ligada (e de novo quando o catálogo muda).
let catalogoNoCelular = false;
function enviarCatalogoCelular() {
  catalogoNoCelular = true;
  window.central.enviarCatalogoCelular(catalogo.lista.map((it) => ({ id: it.id, nome: it.name, grupo: it.grupo })));
}

// Análise de hunts de uma conta, só o que a lista do celular usa (os números vêm crus; o painel arredonda).
function huntsParaCelular(i) {
  const d = hunts.dados[i];
  if (!d) return null;
  const lista = (x) => (x || []).map((y) => ({ tipo: y.tipo, mult: y.mult }));
  return {
    em: d.em,
    nivelTreinador: numeroCelular(d.nivelTreinador),
    fatorRitmo: d.ritmo && d.ritmo.fator > 0 ? d.ritmo.fator : null,
    hunts: (d.hunts || []).map((h) => ({
      slug: h.slug, nome: h.nome, regiao: regiaoDaHunt(h), nivel: h.nivel,
      liberada: h.liberada === true, atual: h.atual === true,
      xpTrH: h.xpTrH, xpPkH: h.xpPkH, goldH: h.goldH, killsH: h.killsH,
      fracos: lista(h.fracos), resiste: lista(h.resiste)
    }))
  };
}

// Mercado para o celular: preços (com a hora da leitura), ofertas do radar que esperam aprovação (só ver),
// o radar e as últimas compras. Compra e aprovação continuam só no PC.
function mercadoParaCelular() {
  const agora = Date.now();
  const precos = linhasDoMercado('', false).map((l) => ({
    id: l.id, nome: l.nome, cat: l.cat, qtd: l.qtd, eG: l.eG, eO: l.eO,
    gold: l.gold, gema: l.gema, goldUlt: l.goldUlt, gemaUlt: l.gemaUlt,
    mediaGema: l.mediaGema, vendasGema: l.vendasGema, em: l.em
  }));
  const ofertas = sugestoesPendentes.map((s) => ({
    conta: config.contas[s.conta].nome, nome: `${s.qtd > 1 ? s.qtd + '× ' : ''}${s.nome}`, qtd: s.qtd,
    preco: s.preco, moeda: s.moeda, pctMedia: s.pctMedia, media: s.media,
    origem: s.regraId === 'radar' ? 'radar' : 'regra', recebidaEm: s.recebidaEm,
    liberaEm: s.compravelEm ? Math.max(0, s.compravelEm - (agora - s.offset)) : 0
  }));
  const historico = compras.slice(0, 50).map((c) => ({
    em: c.em, conta: (config.contas[c.conta] || {}).nome || '', nome: c.nome, qtd: c.qtd,
    preco: c.preco, total: c.total, moeda: c.moeda, origem: c.origem, resultado: c.resultado
  }));
  return {
    leituraEm: mercado.em, leituraConta: mercado.em ? config.contas[mercado.conta].nome : '',
    limiteMs: limiteDesatualizado(), radar: radarAtual(), precos, ofertas, compras: historico
  };
}

// Manda ao painel só o que mudou (análise de hunts e registro por conta, mercado). O mercado também sai a
// cada 30 s, porque a hora da leitura envelhece sozinha.
function enviarDetalhesCelular() {
  for (const i of celularSujo.hunts) {
    const d = huntsParaCelular(i);
    if (d) window.central.enviarDetalheCelular({ tipo: 'hunts', conta: i, dados: d });
  }
  celularSujo.hunts.clear();
  for (const i of celularSujo.registro) window.central.enviarDetalheCelular({ tipo: 'registro', conta: i, linhas: registroCelular[i] });
  celularSujo.registro.clear();
  if (celularSujo.mercado || Date.now() - mercadoEnviadoEm > 30_000) {
    window.central.enviarDetalheCelular({ tipo: 'mercado', dados: mercadoParaCelular() });
    celularSujo.mercado = false;
    mercadoEnviadoEm = Date.now();
  }
}

function enviarCelular() {
  if (!celularLigado) return;
  window.central.enviarSnapshotCelular(montarSnapshotCelular());
  if (!catalogoNoCelular && catalogo.pronto) enviarCatalogoCelular();
  enviarDetalhesCelular();
}

// Ações pedidas pelo celular. Cada uma espera a confirmação do motor da conta (pedido -> quem espera).
const acoesJogoEmCurso = new Map();

// Ações de configuração (sniper e captura): salvam no PC pelas mesmas funções dos botões da central.
const ACOES_DE_CONFIG = ['sniper', 'captura', 'sniperRegraSalvar', 'sniperRegraApagar', 'sniperRegraAtiva', 'sniperOpcoes', 'capturaConfig',
  'liveAbrir', 'livesOpcoes', 'radarOpcoes', 'configOpcoes'];

async function executarConfigCelular(i, acao, p) {
  const falha = (motivo) => ({ ok: false, motivo });
  const ok = { ok: true, motivo: null };
  const regrasDaConta = () => config.sniper.contas[i].regras;
  const achar = (id) => regrasDaConta().find((x) => x.id === id);
  const salvarRegras = async (regras) => {
    await salvarConta(i, { regras });
    enviarSniper();
    desenharRegras();
    return ok;
  };

  if (acao === 'sniper') {
    await salvarConta(i, { ativo: p.ligado === true });
    enviarSniper();
    atualizarSeletorConta();
    return ok;
  }
  if (acao === 'captura') {
    await mudarCaptura(i, { ativo: p.ligado === true });
    return ok;
  }
  if (acao === 'sniperOpcoes') {
    const v = Regras.validarOpcoesSniper(p);
    if (v.erro) return falha(v.erro);
    await salvar({ sniper: { ...config.sniper, ...v.valor } });
    enviarSniper();
    return ok;
  }
  if (acao === 'sniperRegraApagar') {
    if (!achar(p.id)) return falha('Essa regra não existe mais.');
    return salvarRegras(regrasDaConta().filter((x) => x.id !== p.id));
  }
  if (acao === 'sniperRegraAtiva') {
    if (!achar(p.id)) return falha('Essa regra não existe mais.');
    return salvarRegras(regrasDaConta().map((x) => (x.id === p.id ? { ...x, ativa: p.ativa } : x)));
  }
  if (acao === 'sniperRegraSalvar') {
    // Confere de novo o que a página mandou, com as mesmas regras do formulário do PC.
    const v = Regras.validarRegraDoCelular(p.regra);
    if (v.erro) return falha(v.erro);
    const r = v.valor;
    const anterior = r.id !== undefined ? achar(r.id) : null;
    if (r.id !== undefined && !anterior) return falha('Essa regra não existe mais.');
    if (anterior && anterior.tipo !== r.tipo) return falha('O tipo da regra não pode mudar.');
    const res = r.tipo === 'pokemon' ? Regras.regraDePokemonComTetos(anterior, r) : Regras.regraDeItem(r, anterior);
    if (res.erro) return falha(res.erro);
    const atuais = regrasDaConta();
    const regras = anterior ? atuais.map((x) => (x.id === anterior.id ? res.valor : x)) : [...atuais, res.valor];
    return salvarRegras(regras);
  }
  if (acao === 'liveAbrir') {
    // Mesmos botões da aba Lives: uma live (a que está no ar), só Twitch, só Kick ou todas.
    const plataforma = p.plataforma;
    if (p.canal) {
      const ch = estadoLives[`${plataforma}:${p.canal.toLowerCase()}`];
      if (!ch || !ch.aoVivo) return falha('Essa live não está no ar.');
      abrirLive(ch, Number(config.contaLives) || 0);
      return ok;
    }
    const noAr = Object.values(estadoLives).some((x) => x.aoVivo && (plataforma === 'ambas' || x.plataforma === plataforma));
    if (!noAr) return falha(plataforma === 'ambas' ? 'Nenhuma live no ar agora.' : `Nenhuma live da ${plataforma === 'kick' ? 'Kick' : 'Twitch'} no ar agora.`);
    abrirAoVivo(plataforma === 'ambas' ? undefined : plataforma);
    return ok;
  }
  if (acao === 'livesOpcoes') {
    const v = Regras.validarLivesDoCelular(p.parcial);
    if (v.erro) return falha(v.erro);
    const parcial = { ...v.valor };
    if (parcial.autoLive) parcial.autoLive = { ...(config.autoLive || { ativo: false, conta: 0 }), ...parcial.autoLive };
    await salvar(parcial);
    desenharOpcoesLives();
    desenharLives();
    return ok;
  }
  if (acao === 'radarOpcoes') {
    const v = Regras.validarRadarDoCelular(p.parcial);
    if (v.erro) return falha(v.erro);
    await salvarRadar(v.valor);
    return ok;
  }
  if (acao === 'configOpcoes') {
    const v = Regras.validarConfigDoCelular(p.parcial);
    if (v.erro) return falha(v.erro);
    if ('escalaInterface' in v.valor) {
      await salvar({ escalaInterface: v.valor.escalaInterface });
      $('#escala-interface').value = String(v.valor.escalaInterface);
    }
    if (v.valor.mudo) await definirMudo(v.valor.mudo.conta, v.valor.mudo.valor);
    return ok;
  }
  if (acao === 'capturaConfig') {
    const e = contas[i].estado || {};
    const lojaBolas = (e.captura && e.captura.lojaBolas) || [];
    const v = Regras.validarParcialCaptura(p.parcial, lojaBolas);
    if (v.erro) return falha(v.erro);
    const parcial = { ...v.valor };
    // A reposição chega por tipo (bola e poção): junta com o que já estava, como o formulário do PC faz.
    if (parcial.reposicao) {
      const rep = config.captura.contas[i].reposicao || REPOSICAO_PADRAO();
      parcial.reposicao = { ...rep, ...Object.fromEntries(Object.entries(parcial.reposicao).map(([tipo, s]) => [tipo, { ...rep[tipo], ...s }])) };
    }
    await mudarCaptura(i, parcial);
    return ok;
  }
  return falha('Ação desconhecida.');
}

// Confere de novo o que a página pediu (a conta existe) e executa: sniper e captura pelas mesmas funções dos
// interruptores e formulários da interface; as do jogo, pelo motor da conta.
async function executarAcaoCelular(a) {
  const falha = (motivo) => ({ ok: false, motivo });
  const c = contas[a.conta];
  const p = a.params || {};
  if (!c) return falha('Essa conta não existe.');
  if (ACOES_DE_CONFIG.includes(a.acao)) return executarConfigCelular(a.conta, a.acao, p);
  if (!c.pronta) return falha('A conta ainda está carregando.');
  if (!c.estado || !c.estado.conectado) return falha('Conta sem conexão com o jogo.');
  // Análise de hunts: a mesma pedida do botão Atualizar da aba Hunts. O resultado chega depois, pelo motor.
  if (a.acao === 'huntsAtualizar') {
    c.webview.send('central', { tipo: 'analisarHunts' });
    return { ok: true, motivo: null };
  }

  // Ações do jogo: o motor confere com o estado da conta e responde por postar('acaoResultado').
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      acoesJogoEmCurso.delete(a.pedido);
      resolve(falha('A conta não respondeu a tempo.'));
    }, 4000);
    acoesJogoEmCurso.set(a.pedido, (r) => { clearTimeout(timer); resolve({ ok: r.ok === true, motivo: r.motivo || null }); });
    c.webview.send('central', { tipo: 'acaoJogo', acao: a.acao, params: p, pedido: a.pedido });
  });
}

// ------------------------------------------------------------------ Mini Game
const minigame = {
  k: null,
  tipo: '',
  estagio: 0,
  vista: {},
  fases: null,
  timerInterval: null,
  segundosRestantes: 0,
  candidatos: [],
  visualMatch: null,
  respostaConfirmada: null,
  ultimaResposta: null,
  ultimoAcertos: 0,
  contas: [
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null }
  ],
  feed: [],
  disparosAgendados: []
};

function aoReceberMg(i, m) {
  if (!m || !m.op) return;

  if (m.op === 'rodada') {
    minigame.k = m.k;
    minigame.tipo = m.tipo;
    minigame.estagio = m.estagio || 1;
    minigame.vista = m.vista || {};
    minigame.fases = m.fases || null;
    minigame.visualMatch = null;
    minigame.respostaConfirmada = null;
    minigame.contas.forEach((c) => {
      c.acertou = false;
      c.palpitou = false;
      c.ultimoPalpite = '';
      c.posicaoRodada = null;
    });
    limparDisparosMinigame();
    iniciarTimerMinigame();
    atualizarCandidatosMinigame();
    agendarPalpitesAutomaticos();
    desenharMinigame();
    tentarResolucaoVisualMinigame();
  } else if (m.op === 'estado') {
    if (m.k) minigame.k = m.k;
    if (m.tipo) minigame.tipo = m.tipo;
    if (m.estagio) minigame.estagio = m.estagio;
    if (m.vista) minigame.vista = { ...minigame.vista, ...m.vista };
    if (m.fases) minigame.fases = m.fases;
    if (m.eu) {
      if (typeof m.eu.total === 'number') minigame.contas[i].totalHoje = m.eu.total;
      if (typeof m.eu.posicao === 'number') minigame.contas[i].posicao = m.eu.posicao;
      if (m.eu.premio && typeof m.eu.premio.diamantes === 'number') {
        minigame.contas[i].diamantes = m.eu.premio.diamantes;
      }
      if (m.eu.acertou) {
        if (!minigame.contas[i].acertou) window.Sons?.tocarSom('minigame');
        minigame.contas[i].acertou = true;
        minigame.contas[i].pts = m.eu.pts || 0;
      }
    }
    iniciarTimerMinigame();
    desenharMinigame();
    desenharMinigameContas();
  } else if (m.op === 'fase') {
    minigame.k = m.k;
    minigame.estagio = m.estagio;
    minigame.vista = { ...minigame.vista, ...(m.vista || {}) };
    minigame.contas.forEach((c) => { if (!c.acertou) c.palpitou = false; });
    limparDisparosMinigame();
    iniciarTimerMinigame();
    atualizarCandidatosMinigame();
    agendarPalpitesAutomaticos();
    desenharMinigame();
    tentarResolucaoVisualMinigame();
  } else if (m.op === 'feed') {
    if (Array.isArray(m.l)) {
      m.l.forEach((linha) => {
        if (linha && linha[1] && linha[2]) {
          adicionarLinhaFeedMg(`${linha[1]}: "${linha[2]}"`);
        }
      });
    }
    if (Array.isArray(m.a)) {
      m.a.forEach(([nick, est]) => {
        adicionarLinhaFeedMg(`🌟 ${nick} acertou no estágio ${est}!`, 'acerto');
        contas.forEach((c, idx) => {
          const meuNick = (c.estado?.nick || config.contas[idx]?.nome || '').toLowerCase();
          if (meuNick && String(nick).toLowerCase() === meuNick) {
            minigame.contas[idx].acertou = true;
          }
        });
      });
    }
    desenharMinigameContas();
  } else if (m.op === 'acerto') {
    minigame.contas[i].acertou = true;
    minigame.contas[i].pts = m.pts || 0;
    if (typeof m.total === 'number') minigame.contas[i].totalHoje = m.total;
    if (typeof m.posicao === 'number') minigame.contas[i].posicaoRodada = m.posicao;
    const posTexto = m.posicao ? ` (${m.posicao}º na sala)` : '';
    adicionarLinhaFeedMg(`🎉 ${config.contas[i]?.nome || `Conta ${i + 1}`} acertou! (+${m.pts || 0} pts${posTexto})`, 'acerto');

    // Identifica o Pokémon correto usado no palpite vencedor
    const palpiteVencedor = minigame.contas[i].ultimoPalpite;
    if (palpiteVencedor && especies && Array.isArray(especies.lista)) {
      const poke = especies.lista.find((p) => normalizarNome(p.nome) === normalizarNome(palpiteVencedor));
      if (poke) {
        const primeiraConfirmacao = !minigame.respostaConfirmada || minigame.respostaConfirmada.k !== minigame.k;
        minigame.respostaConfirmada = { k: minigame.k, nome: poke.nome, poke };
        minigame.candidatos = [poke];

        if (primeiraConfirmacao) {
          adicionarLinhaFeedMg(`🎯 [Resposta Confirmada] ${poke.nome}! Replicando para as outras contas…`, 'sistema');
        }

        // Cancela disparos pendentes errados
        limparDisparosMinigame();

        // Se alguma conta ativa ainda NÃO palpitou neste estágio (ex: estava no timer de delay humano),
        // agenda o palpite certeiro agora para pontuar logo neste estágio!
        agendarPalpitesAutomaticos();
      }
    }

    desenharMinigameContas();
    desenharMinigame();
  } else if (m.op === 'revela') {
    minigame.estagio = 5;
    minigame.respostaConfirmada = null;
    limparDisparosMinigame();
    const resp = m.resposta;
    if (resp) {
      minigame.ultimaResposta = resp;
      minigame.ultimoAcertos = m.acertaram || 0;
      adicionarLinhaFeedMg(`🏆 Fim da Rodada #${m.k}! Resposta: ${resp.nome} (#${resp.dex || resp.pokeId}) - ${m.acertaram || 0} acertaram.`, 'revela');
    }
    if (m.eu) {
      if (m.eu.acertou) minigame.contas[i].acertou = true;
      if (typeof m.eu.pts === 'number') minigame.contas[i].pts = m.eu.pts;
    }
    iniciarTimerMinigame();
    desenharMinigame();
    desenharMinigameContas();
  } else if (m.op === 'hoje') {
    if (typeof m.total === 'number') minigame.contas[i].totalHoje = m.total;
    if (typeof m.posicao === 'number') minigame.contas[i].posicao = m.posicao;
    if (m.premio && typeof m.premio.diamantes === 'number') {
      minigame.contas[i].diamantes = m.premio.diamantes;
    }
    desenharMinigameContas();
  }
}

function atualizarCandidatosMinigame() {
  if (!especies || !especies.lista || !especies.lista.length) return;

  // 1. Resposta 100% confirmada por acerto de uma das nossas contas: prioridade máxima e imutável!
  if (minigame.respostaConfirmada && minigame.respostaConfirmada.k === minigame.k && minigame.respostaConfirmada.poke) {
    minigame.candidatos = [minigame.respostaConfirmada.poke];
    return;
  }

  // 2. Se já temos um match visual confiável para a rodada atual (>= 85%), mantém o candidato visual
  if (minigame.visualMatch && minigame.visualMatch.k === minigame.k && minigame.visualMatch.confianca >= 0.85) {
    const poke = especies.lista.find((p) => p.id === minigame.visualMatch.topId);
    if (poke) {
      minigame.candidatos = [poke];
      return;
    }
  }

  // 3. Caso contrário, cruza as pistas textuais da Pokédex
  minigame.candidatos = window.MinigameSolver ? window.MinigameSolver.resolverCandidatos(minigame.vista, especies.lista) : [];
}

async function tentarResolucaoVisualMinigame() {
  if (!minigame.k || !minigame.vista || !minigame.vista.img) return;
  if (!['sombra', 'zoom'].includes(minigame.tipo)) return;
  if (minigame.estagio < 1 || minigame.estagio > 4) return;

  // Se j tem match quase perfeito para esta rodada, evita recalcular
  if (minigame.visualMatch && minigame.visualMatch.k === minigame.k && minigame.visualMatch.confianca >= 0.95) return;

  const kAtual = minigame.k;
  const estAtual = minigame.estagio;
  const tipoAtual = minigame.tipo;
  const imgAtual = minigame.vista.img;

  // Candidatos filtrados pelas pistas de texto at agora (se houver)
  const pistasIds = (minigame.candidatos || []).map((c) => c.id).filter(Boolean);

  try {
    const res = await window.central.resolverMinigameVisual({
      tipo: tipoAtual,
      img: imgAtual,
      candidatosIds: pistasIds.length > 0 && pistasIds.length < 500 ? pistasIds : null
    });

    if (!res || !res.ok || minigame.k !== kAtual) return;

    if (res.topId && especies && Array.isArray(especies.lista)) {
      const poke = especies.lista.find((p) => p.id === res.topId);
      if (poke) {
        minigame.visualMatch = {
          k: kAtual,
          estagio: estAtual,
          topId: res.topId,
          nome: poke.nome,
          confianca: res.confianca,
          tipo: tipoAtual
        };

        if (res.confianca >= 0.85) {
          const confPct = Math.round(res.confianca * 100);
          adicionarLinhaFeedMg(`🔍 [Visual] ${tipoAtual === 'sombra' ? 'Silhueta' : 'Recorte'} identificado: ${poke.nome} (${confPct}% certeza no estágio ${estAtual})!`, 'sistema');

          const segundo = res.matches && res.matches[1];
          const segundoPoke = segundo && segundo.score >= 0.85 && (res.confianca - segundo.score) <= 0.03
            ? especies.lista.find((p) => p.id === segundo.id)
            : null;

          if (segundoPoke && config.minigame?.dividirDuasOpcoes) {
            minigame.candidatos = [poke, segundoPoke];
          } else {
            minigame.candidatos = [poke];
          }

          desenharMinigame();
          agendarPalpitesAutomaticos();
        }
      }
    }
  } catch (err) {
    console.error('Erro na resoluo visual do minigame:', err);
  }
}

function limparDisparosMinigame() {
  minigame.disparosAgendados.forEach(clearTimeout);
  minigame.disparosAgendados = [];
}

function agendarPalpitesAutomaticos() {
  if (!config.minigame?.ativo) return;
  if (!minigame.k || minigame.estagio < 1 || minigame.estagio > 4) return;
  if (!minigame.candidatos || minigame.candidatos.length === 0) return;

  const cands = minigame.candidatos;
  const temRespostaCerta = Boolean(minigame.respostaConfirmada && minigame.respostaConfirmada.k === minigame.k);
  const dividir = !temRespostaCerta && config.minigame.dividirDuasOpcoes && cands.length === 2;
  if (cands.length > 1 && !dividir) return;

  const alvoA = cands[0]?.nome;
  const alvoB = (dividir && cands[1]?.nome) ? cands[1].nome : alvoA;

  let ordem = 0;
  [0, 1, 2, 3].forEach((idx) => {
    if (!config.minigame.contas[idx]) return;
    const c = minigame.contas[idx];
    if (c.acertou || c.palpitou) return;
    if (!contas[idx] || !contas[idx].pronta) return;

    const palpite = (dividir && ordem % 2 === 1) ? alvoB : alvoA;

    let delay = 0;
    if (temRespostaCerta) {
      // Resposta já confirmada por outra conta: dispara rápido com pequeno jitter humano para pontuar máximo
      delay = ordem * 500 + Math.floor(Math.random() * 250) + 250;
    } else if (config.minigame.delayAleatorio) {
      delay = ordem * 1100 + Math.floor(Math.random() * 500) + 700;
    } else {
      delay = ordem * 300 + 400;
    }

    ordem++;

    const t = setTimeout(() => {
      if (minigame.contas[idx].acertou) return;
      enviarPalpiteMinigame(idx, minigame.k, palpite);
    }, delay);

    minigame.disparosAgendados.push(t);
  });
}

function enviarPalpiteMinigame(i, k, texto) {
  if (!contas[i] || !contas[i].webview || !contas[i].pronta) return;
  if (minigame.contas[i].acertou) return; // Conta já acertou nesta rodada: não gasta mensagem
  minigame.contas[i].palpitou = true;
  minigame.contas[i].ultimoPalpite = texto;
  contas[i].webview.send('central', { tipo: 'minigamePalpite', k, texto });
  adicionarLinhaFeedMg(`[${config.contas[i]?.nome || `Conta ${i + 1}`}] Palpite: "${texto}"`);
  desenharMinigameContas();
}

function garantirEntradaMinigame() {
  if (!config.minigame?.ativo) return;
  contas.forEach((c, idx) => {
    if (config.minigame.contas[idx] && c.pronta && c.webview) {
      c.webview.send('central', { tipo: 'minigameEntrar', idioma: 'pt' });
    }
  });
}

function iniciarTimerMinigame() {
  if (minigame.timerInterval) clearInterval(minigame.timerInterval);

  const tick = () => {
    const agora = Date.now();
    let tempoRestante = 20;
    let duracaoTotal = 20;
    let modoIntervalo = false;

    if (minigame.fases && Number.isFinite(minigame.fases.inicio)) {
      const { estagios, palpitesAte, fim } = minigame.fases;
      if (minigame.estagio >= 1 && minigame.estagio <= 4) {
        const ate = minigame.estagio < 4 ? estagios[minigame.estagio] : palpitesAte;
        const de = estagios[minigame.estagio - 1] || agora;
        tempoRestante = Math.max(0, Math.ceil((ate - agora) / 1000));
        duracaoTotal = Math.max(1, Math.round((ate - de) / 1000));
      } else {
        modoIntervalo = true;
        tempoRestante = Math.max(0, Math.ceil((fim - agora) / 1000));
        duracaoTotal = Math.max(1, Math.round((fim - (palpitesAte || (fim - 40000))) / 1000));
      }
    } else {
      if (minigame.segundosRestantes > 0) {
        minigame.segundosRestantes--;
        tempoRestante = minigame.segundosRestantes;
      } else {
        tempoRestante = 0;
      }
    }

    minigame.segundosRestantes = tempoRestante;

    const elTimer = $('#mg-timer');
    const elBarra = $('#mg-barra');
    const elContadorInt = $('#mg-intervalo-contador');
    const elSubInt = $('#mg-intervalo-sub');

    if (elTimer) {
      elTimer.textContent = `${tempoRestante}s`;
      elTimer.classList.toggle('urgente', tempoRestante <= 5 && !modoIntervalo);
    }

    if (elContadorInt) {
      elContadorInt.textContent = `${tempoRestante}s`;
    }

    if (elSubInt) {
      if (tempoRestante > 0) {
        elSubInt.textContent = `A próxima rodada começará automaticamente em ${tempoRestante} segundos.`;
      } else {
        elSubInt.textContent = 'Iniciando nova rodada a qualquer momento…';
      }
    }

    if (elBarra) {
      const pct = Math.max(0, Math.min(100, (tempoRestante / duracaoTotal) * 100));
      elBarra.style.width = `${pct}%`;
    }

    if (tempoRestante <= 0 && !minigame.fases) {
      clearInterval(minigame.timerInterval);
    }
  };

  tick();
  minigame.timerInterval = setInterval(tick, 1000);
}

function adicionarLinhaFeedMg(texto, classe = '') {
  minigame.feed.unshift({ hora: new Date().toLocaleTimeString('pt-BR'), texto, classe });
  if (minigame.feed.length > 80) minigame.feed.pop();
  desenharMinigameFeed();
}

function desenharMinigameFeed() {
  const elFeed = $('#mg-feed-sala');
  if (!elFeed) return;
  elFeed.replaceChildren(...minigame.feed.map((f) =>
    el('div', { class: 'mg-feed-linha' + (f.classe ? ` ${f.classe}` : '') },
      el('span', { style: 'color: var(--suave);' }, f.hora),
      el('span', {}, f.texto)
    )
  ));
}

function desenharMinigameContas() {
  const grid = $('#mg-contas-grid');
  if (!grid) return;

  grid.replaceChildren(...[0, 1, 2, 3].map((idx) => {
    const c = minigame.contas[idx];
    const nomeConta = config.contas[idx]?.nome || `Conta ${idx + 1}`;
    const ativa = Boolean(config.minigame?.contas?.[idx]);

    let statusTexto = '⏳ Aguardando…';
    let classeExtra = '';
    if (!ativa) {
      statusTexto = '⏸️ Pausada no minigame';
    } else if (c.acertou) {
      const posSala = c.posicaoRodada ? ` em ${c.posicaoRodada}º na sala` : '';
      statusTexto = `✅ Acertou${posSala}! (+${c.pts || 0} pts)`;
      classeExtra = ' acertou';
    } else if (c.palpitou) {
      statusTexto = `📤 Palpitou: "${c.ultimoPalpite}"`;
      classeExtra = ' palpitou';
    }

    const chk = el('input', {
      type: 'checkbox',
      checked: ativa,
      onchange: async (e) => {
        config.minigame.contas[idx] = e.target.checked;
        await salvar({ minigame: config.minigame });
        if (e.target.checked) garantirEntradaMinigame();
      }
    });

    let elPosicao = null;
    if (typeof c.posicao === 'number' && c.posicao > 0) {
      const pos = c.posicao;
      let badgeTexto = `#${pos}º`;
      let badgeClasse = 'mg-conta-posicao';

      if (pos === 1) {
        badgeTexto = `🥇 #1º (${c.diamantes || 10} 💎)`;
        badgeClasse += ' top3';
      } else if (pos === 2) {
        badgeTexto = `🥈 #2º (${c.diamantes || 5} 💎)`;
        badgeClasse += ' top3';
      } else if (pos === 3) {
        badgeTexto = `🥉 #3º (${c.diamantes || 1} 💎)`;
        badgeClasse += ' top3';
      } else if (pos <= 50) {
        const dia = c.diamantes ? ` (${c.diamantes} 💎)` : ' (1 💎)';
        badgeTexto = `🏅 #${pos}º${dia}`;
        badgeClasse += ' top50';
      } else {
        badgeTexto = `#${pos}º`;
      }

      elPosicao = el('span', {
        class: badgeClasse,
        title: `Posição #${pos} no Ranking Geral do Dia (Top 50 ganha Diamantes à meia-noite)`
      }, badgeTexto);
    } else {
      elPosicao = el('span', { class: 'mg-conta-posicao sem-rank', title: 'Sem posição no placar do dia ainda' }, '—');
    }

    return el('div', { class: 'mg-conta-card' + classeExtra },
      el('div', { class: 'mg-conta-topo' },
        el('label', { style: 'display: flex; align-items: center; gap: 8px; cursor: pointer;' },
          chk,
          el('span', { class: 'mg-conta-nome' }, nomeConta)
        ),
        el('div', { class: 'mg-conta-meta' },
          elPosicao,
          el('span', { class: 'mg-conta-pts-dia' }, `${c.totalHoje || 0} pts`)
        )
      ),
      el('span', { class: 'mg-conta-status' }, statusTexto)
    );
  }));
}

function desenharMinigame() {
  const elNum = $('#mg-rodada-num');
  if (elNum) elNum.textContent = minigame.k ? `#${minigame.k}` : '#----';

  const emIntervalo = minigame.estagio === 5 || minigame.tipo === 'intervalo' || !minigame.tipo;
  const tipoEfetivo = emIntervalo ? 'intervalo' : minigame.tipo;

  const MODOS = {
    sombra: {
      titulo: 'Sombra Misteriosa',
      tag: 'MODO SILHUETA (100% VISUAL)',
      desc: 'Descubra o Pokémon pela silhueta escura. O reconhecedor visual analisa no Estágio 1!',
      icone: '👤',
      classe: 'sombra'
    },
    zoom: {
      titulo: 'Zoom Misterioso',
      tag: 'MODO RECORTE ZOOM (VISUAL)',
      desc: 'Descubra o Pokémon pelo recorte aproximado do desenho colorido.',
      icone: '🔍',
      classe: 'zoom'
    },
    dex: {
      titulo: 'Pokédex Detetive',
      tag: 'MODO DETETIVE (PISTAS)',
      desc: 'Descubra o Pokémon pelas pistas de tipos, região, estatísticas e letras.',
      icone: '🕵️',
      classe: 'dex'
    },
    intervalo: {
      titulo: 'Aguardando Próxima Rodada…',
      tag: 'AGUARDANDO RODADA',
      desc: 'A rodada anterior terminou. A próxima começará automaticamente em instantes.',
      icone: '⏳',
      classe: 'intervalo'
    }
  };

  const modoCfg = MODOS[tipoEfetivo] || MODOS.intervalo;

  // Banner do modo de jogo
  const banner = $('#mg-modo-banner');
  if (banner) {
    banner.classList.remove('sombra', 'zoom', 'dex', 'intervalo');
    banner.classList.add(modoCfg.classe);
  }
  const elIcone = $('#mg-modo-icone');
  if (elIcone) elIcone.textContent = modoCfg.icone;
  const elTag = $('#mg-modo-tag');
  if (elTag) elTag.textContent = modoCfg.tag;
  const elTitulo = $('#mg-modo-titulo');
  if (elTitulo) elTitulo.textContent = modoCfg.titulo;
  const elDesc = $('#mg-modo-desc');
  if (elDesc) elDesc.textContent = modoCfg.desc;

  // Stepper de Estágios (1 a 5)
  for (let s = 1; s <= 5; s++) {
    const elStep = $(`#mg-step-${s}`);
    const elLinha = $(`#mg-step-linha-${s}`);
    if (elStep) {
      elStep.classList.remove('ativo', 'passado');
      if (minigame.estagio === s) elStep.classList.add('ativo');
      else if (minigame.estagio > s) elStep.classList.add('passado');
    }
    if (elLinha) {
      elLinha.classList.toggle('concluida', minigame.estagio > s);
    }
  }

  // Card de Intervalo / Aguardando Próxima Rodada
  const elCardInt = $('#mg-card-intervalo');
  if (elCardInt) {
    elCardInt.hidden = !emIntervalo;
  }
  const elRevAnt = $('#mg-revelado-anterior');
  if (elRevAnt) {
    if (emIntervalo && minigame.ultimaResposta) {
      elRevAnt.hidden = false;
      const elAntNome = $('#mg-ant-nome');
      const elAntDet = $('#mg-ant-detalhes');
      const elAntTag = $('#mg-ant-resultado-tag');
      const elAntSprite = $('#mg-ant-sprite');

      if (elAntNome) elAntNome.textContent = minigame.ultimaResposta.nome;
      if (elAntDet) elAntDet.textContent = `#${minigame.ultimaResposta.dex || minigame.ultimaResposta.pokeId} · ${minigame.ultimoAcertos || 0} acertaram na sala`;

      const algumaAcertou = minigame.contas.some((c) => c.acertou);
      if (elAntTag) {
        elAntTag.textContent = algumaAcertou ? '✓ Você acertou!' : 'Não pontuou';
        elAntTag.style.borderColor = algumaAcertou ? '#48bb78' : '#718096';
        elAntTag.style.color = algumaAcertou ? '#68d391' : '#a0aec0';
      }

      if (elAntSprite && minigame.ultimaResposta.pokeId && especies?.sprites) {
        const urlSprite = especies.sprites.get(minigame.ultimaResposta.pokeId);
        if (urlSprite) {
          elAntSprite.innerHTML = `<img src="${urlSprite}" alt="" style="width: 32px; height: 32px; image-rendering: pixelated;">`;
        }
      }
    } else {
      elRevAnt.hidden = true;
    }
  }

  // Palco visual (imagem)
  const elPalcoTitulo = $('#mg-palco-titulo');
  if (elPalcoTitulo) {
    if (minigame.tipo === 'sombra') elPalcoTitulo.textContent = 'Silhueta Misteriosa';
    else if (minigame.tipo === 'zoom') elPalcoTitulo.textContent = 'Recorte Zoom do Desenho';
    else if (minigame.tipo === 'dex') elPalcoTitulo.textContent = 'Modo Detetive (Pistas Pokédex)';
    else elPalcoTitulo.textContent = 'Palco do Desafio';
  }

  const elImg = $('#mg-img-vista');
  const elPh = $('#mg-img-placeholder');
  if (elImg && elPh) {
    if (minigame.vista && minigame.vista.img && !emIntervalo) {
      elPh.hidden = true;
      elImg.hidden = false;
      elImg.src = minigame.vista.img.startsWith('data:') ? minigame.vista.img : `https://pokeidle.io${minigame.vista.img}`;
    } else {
      elPh.hidden = false;
      elImg.hidden = true;
      if (minigame.tipo === 'dex') {
        elPh.innerHTML = '<span class="mg-placeholder-ico">🕵️</span><span>Modo Detetive: Sem imagem.<br>Analise as pistas ao lado!</span>';
      } else if (emIntervalo) {
        elPh.innerHTML = '<span class="mg-placeholder-ico">⏳</span><span>Aguardando início da próxima rodada…</span>';
      } else {
        elPh.innerHTML = '<span class="mg-placeholder-ico">🎮</span><span>Aguardando imagem…</span>';
      }
    }
  }

  // Pistas
  const elRegiao = $('#mg-pista-regiao');
  if (elRegiao) elRegiao.textContent = minigame.vista.regiao ? minigame.vista.regiao.toUpperCase() : '—';

  const elTipos = $('#mg-pista-tipos');
  if (elTipos) {
    const tiposCores = window.MinigameSolver ? window.MinigameSolver.TIPOS_CORES : {};
    if (Array.isArray(minigame.vista.tipos) && minigame.vista.tipos.length) {
      elTipos.replaceChildren(...minigame.vista.tipos.map((t) =>
        el('span', { class: 'mg-tipo-chip', style: `background: ${tiposCores[t.toUpperCase()] || '#555'}` }, t.toUpperCase())
      ));
    } else {
      elTipos.replaceChildren(el('span', {}, '—'));
    }
  }

  const elLetras = $('#mg-pista-letras');
  if (elLetras) {
    if (minigame.vista.letra && minigame.vista.tamanho) {
      elLetras.textContent = window.MinigameSolver ? window.MinigameSolver.formatarPadrao(minigame.vista.letra, minigame.vista.tamanho) : `${minigame.vista.letra} (${minigame.vista.tamanho} letras)`;
    } else {
      elLetras.textContent = '—';
    }
  }

  // Pista Visual
  const elVisual = $('#mg-pista-visual');
  if (elVisual) {
    if (minigame.visualMatch && minigame.visualMatch.k === minigame.k) {
      const conf = Math.round(minigame.visualMatch.confianca * 100);
      elVisual.textContent = `${minigame.visualMatch.nome} (${conf}% certeza)`;
    } else if (['sombra', 'zoom'].includes(minigame.tipo) && minigame.vista?.img && !emIntervalo) {
      elVisual.textContent = 'Analisando visualmente…';
    } else {
      elVisual.textContent = '—';
    }
  }

  // Candidatos
  const elCount = $('#mg-candidatos-count');
  if (elCount) elCount.textContent = String(minigame.candidatos.length);

  const elDestaque = $('#mg-destaque-certeiro');
  if (elDestaque) {
    if (minigame.candidatos.length === 1 && !emIntervalo) {
      const top = minigame.candidatos[0];
      elDestaque.hidden = false;
      $('#mg-certeiro-nome').textContent = top.nome;
      $('#mg-certeiro-detalhes').textContent = `#${top.id} · ${(top.tipos || []).join('/')} · ${top.raridade || ''}`;
      $('#mg-enviar-certeiro').onclick = () => {
        [0, 1, 2, 3].forEach((idx) => enviarPalpiteMinigame(idx, minigame.k, top.nome));
      };
    } else {
      elDestaque.hidden = true;
    }
  }

  const elLista = $('#mg-lista-candidatos');
  if (elLista) {
    if (emIntervalo) {
      elLista.replaceChildren(el('p', { class: 'nota' }, 'Rodada finalizada. Aguardando o início da próxima…'));
    } else if (minigame.candidatos.length === 0) {
      elLista.replaceChildren(el('p', { class: 'nota' }, 'Aguardando pistas para filtrar Pokémon…'));
    } else {
      const items = minigame.candidatos.slice(0, 30).map((pk) => {
        return el('div', { class: 'mg-candidato-item' },
          el('div', { class: 'mg-candidato-info' },
            el('span', { class: 'mg-candidato-id' }, `#${pk.id}`),
            el('b', {}, pk.nome),
            el('small', { style: 'color: var(--suave); margin-left: 6px;' }, (pk.tipos || []).join('/'))
          ),
          el('button', {
            class: 'discreto mg-candidato-palpitar',
            onclick: () => {
              [0, 1, 2, 3].forEach((idx) => enviarPalpiteMinigame(idx, minigame.k, pk.nome));
            }
          }, 'Palpitar')
        );
      });
      if (minigame.candidatos.length > 30) {
        items.push(el('p', { class: 'nota', style: 'text-align: center; margin-top: 6px;' }, `+ ${minigame.candidatos.length - 30} outros candidatos possíveis…`));
      }
      elLista.replaceChildren(...items);
    }
  }

  desenharMinigameContas();
}

function atualizarSeloMinigame() {
  const selo = $('#selo-minigame');
  if (!selo) return;
  const on = Boolean(config.minigame?.ativo);
  selo.textContent = on ? 'on' : 'off';
  selo.classList.toggle('on', on);
}

function montarMinigame() {
  const mgCfg = config.minigame || { ativo: false, contas: [true, true, true, true], delayAleatorio: true, dividirDuasOpcoes: true };
  config.minigame = mgCfg;

  const chkAtivo = $('#mg-ativo');
  if (chkAtivo) {
    chkAtivo.checked = Boolean(mgCfg.ativo);
    chkAtivo.addEventListener('change', async (e) => {
      config.minigame.ativo = e.target.checked;
      await salvar({ minigame: config.minigame });
      atualizarSeloMinigame();
      if (e.target.checked) {
        garantirEntradaMinigame();
        agendarPalpitesAutomaticos();
      }
    });
  }

  const chkDelay = $('#mg-delay');
  if (chkDelay) {
    chkDelay.checked = Boolean(mgCfg.delayAleatorio);
    chkDelay.addEventListener('change', async (e) => {
      config.minigame.delayAleatorio = e.target.checked;
      await salvar({ minigame: config.minigame });
    });
  }

  const chkDividir = $('#mg-dividir');
  if (chkDividir) {
    chkDividir.checked = Boolean(mgCfg.dividirDuasOpcoes);
    chkDividir.addEventListener('change', async (e) => {
      config.minigame.dividirDuasOpcoes = e.target.checked;
      await salvar({ minigame: config.minigame });
    });
  }

  carregarEspecies().then(() => {
    atualizarCandidatosMinigame();
    desenharMinigame();
  });

  desenharMinigame();
  desenharMinigameContas();
  atualizarSeloMinigame();
  garantirEntradaMinigame();

  setInterval(garantirEntradaMinigame, 30_000);
}

// ==========================================================================
// Calculadora Pokémon & Avaliador de Capturas
// ==========================================================================

const calculadora = {
  abaAtiva: 'capturados',
  filtros: {
    conta: -1,
    apenasBons: true,
    local: 'todos',
    funcao: 'todas',
    ordenacao: 'notaFinalDesc',
    busca: ''
  },
  simulador: {
    speciesId: 4,
    qualidade: 1.400,
    potencia: 2,
    shiny: false,
    ivs: { hp: 25, atk: 25, def: 25, spAtk: 25, spDef: 25, speed: 25 }
  }
};

function aoAbrirCalculadora() {
  if (calculadora.abaAtiva === 'capturados') {
    desenharCalculadora();
  } else {
    desenharSimulador();
  }
}

function obterTodosPokemonsCapturados() {
  if (!window.PokemonCalc) return [];
  const lista = [];
  contas.forEach((c, idx) => {
    let pks = [];
    if (c.controle?.todosPokemons && Array.isArray(c.controle.todosPokemons)) {
      pks = c.controle.todosPokemons;
    } else if (c.controle) {
      const eq = Array.isArray(c.controle.equipe) ? c.controle.equipe : [];
      const dp = Array.isArray(c.controle.deposito) ? c.controle.deposito : [];
      pks = [...eq, ...dp];
    } else if (c.estado?.pokemons && Array.isArray(c.estado.pokemons)) {
      pks = c.estado.pokemons;
    }

    pks.forEach((pk, pkIdx) => {
      if (!pk || pk.id == null) return;
      const avaliado = window.PokemonCalc.avaliarPokemon({
        ...pk,
        contaIndex: idx,
        contaNome: config?.contas?.[idx]?.nome || `Conta ${idx + 1}`
      });
      if (avaliado) {
        avaliado.uid = `${idx}_${pk.id}_${pkIdx}`;
        lista.push(avaliado);
      }
    });
  });
  return lista;
}

function montarCardPokemon(p) {
  const card = el('div', { class: `calc-poke-card ${p.valeAPena ? 'aprovado' : 'reprovado'}` });

  // Topo: Sprite e identificação
  const spriteBox = el('div', { class: 'calc-card-sprite-wrap' },
    spriteDaEspecie(p.speciesId, 'calc-sprite'),
    p.shiny ? el('span', { class: 'calc-shiny-icone', title: 'Shiny (×3 Stats)' }, '✨') : null
  );

  const corConta = CORES_CONTAS[p.contaIndex % CORES_CONTAS.length];
  const contaNome = config?.contas?.[p.contaIndex]?.nome || `Conta ${p.contaIndex + 1}`;
  const slotTexto = p.naEquipe ? `Time #${p.slot + 1}` : 'Depósito';

  const infoBox = el('div', { class: 'calc-card-ident' },
    el('div', { class: 'calc-card-linha-nome' },
      el('h4', { class: 'calc-card-nome' }, `${p.nome} #${p.speciesId}`),
      el('span', { class: 'calc-card-nivel' }, `Nv. ${p.nivel || 1}`)
    ),
    el('div', { class: 'calc-card-tags' },
      el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, contaNome),
      el('span', { class: `calc-tag-slot ${p.naEquipe ? 'equipe' : ''}` }, slotTexto),
      el('span', { class: `calc-tag-funcao funcao-${p.funcao?.id || 'dano_misto'}` }, p.funcao?.rotulo || '⚡ Dano Misto')
    ),
    el('div', { class: 'calc-card-qual-pot' },
      el('span', { class: 'calc-badge-q', title: 'Qualidade do Pokémon' }, `Q: ${p.qualidade.toFixed(3)}`),
      el('span', { class: 'calc-badge-p', title: 'Potência' }, `P${p.potencia}`),
      el('span', { class: 'calc-badge-iv-tot', title: 'Total de IVs' }, `IV: ${p.ivTotal || 0}/192`)
    )
  );

  const topo = el('div', { class: 'calc-card-topo' }, spriteBox, infoBox);

  // IVs detalhados
  const ivs = p.ivs || {};
  const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const rotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };
  const ivsBox = el('div', { class: 'calc-ivs-chips' },
    ...keys.map((k) => {
      const val = Number(ivs[k]) || 1;
      return el('div', { class: `calc-iv-chip ${val >= 28 ? 'top' : ''}` },
        el('span', {}, rotulos[k]),
        el('b', {}, String(val))
      );
    })
  );

  // Projeção: Forma Atual vs Final (sem contar Mega)
  const finalForma = p.melhorFormaFinal;
  const finalSprite = spriteDaEspecie(finalForma.speciesId, 'calc-final-sprite');

  const projecaoBox = el('div', { class: 'calc-card-projecao' },
    el('div', { class: 'calc-proj-col' },
      el('small', {}, 'Nota Atual'),
      el('b', {}, p.notaAtual.toFixed(3))
    ),
    el('span', { class: 'calc-proj-seta' }, '➔'),
    el('div', { class: 'calc-proj-col' },
      el('small', {}, p.ehFormaFinal ? 'Forma Final' : `Evolução (${finalForma.nome})`),
      el('div', { class: 'calc-proj-final-destaque' },
        finalSprite,
        el('b', { class: `calc-nota-destaque ${finalForma.notaFinal >= 3.5 ? '' : 'reprovada'}` },
          finalForma.notaFinal.toFixed(3)
        )
      )
    )
  );

  // Bloco de Mega Evolução (se existir)
  let megaBox = null;
  if (p.temMega && p.megas.length > 0) {
    megaBox = el('div', { class: 'calc-card-mega-box' },
      el('div', { class: 'calc-mega-header' },
        el('span', { class: 'calc-mega-icone' }, '🔮'),
        el('span', { class: 'calc-mega-titulo' }, 'Mega Evolução:')
      ),
      el('div', { class: 'calc-mega-itens' },
        ...p.megas.map((m) => el('div', { class: 'calc-mega-item' },
          el('b', {}, m.nome),
          el('span', { class: 'calc-mega-pedra' }, `(${m.pedra})`),
          el('span', { class: 'calc-mega-nota-badge' }, `Nota: ${m.notaMega.toFixed(3)}`)
        ))
      )
    );
  }

  // Vocação Tática (Farm vs PvP)
  const vocacaoBox = el('div', { class: `calc-card-vocacao vocacao-${p.vocacao?.tag || 'versatil'}` },
    el('div', { class: 'calc-vocacao-topo' },
      el('b', {}, p.vocacao?.titulo || '⚔️ Versátil')
    ),
    el('span', { class: 'calc-vocacao-desc' }, p.vocacao?.desc || '')
  );

  // Veredicto
  const veredictoTexto = p.valeAPena
    ? `✅ VALE A PENA TREINAR (${finalForma.notaFinal.toFixed(2)})`
    : `❌ NÃO COMPENSA (${finalForma.notaFinal.toFixed(2)} < 3.5)`;

  const btnComparar = el('button', {
    class: 'calc-btn-comparar-card',
    title: 'Comparar este Pokémon com outro',
    onclick: (e) => {
      e.stopPropagation();
      abrirComparador(p);
    }
  }, '⚖️ Comparar');

  const btnSimular = el('button', {
    class: 'calc-btn-simular-card',
    onclick: () => {
      calculadora.simulador.speciesId = p.speciesId;
      calculadora.simulador.qualidade = p.qualidade;
      calculadora.simulador.potencia = p.potencia;
      calculadora.simulador.shiny = p.shiny;
      calculadora.simulador.ivs = { ...(p.ivs || { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }) };
      ativarAbaCalculadora('simulador');
    }
  }, 'Simular');

  const veredictoBox = el('div', { class: `calc-card-veredicto ${p.valeAPena ? 'aprovado' : 'reprovado'}` },
    el('span', {}, veredictoTexto),
    el('div', { style: 'display: flex; gap: 6px; align-items: center;' },
      btnComparar,
      btnSimular
    )
  );

  // Estimativa de Valor de Mercado (Coins e Gemas)
  let valorMercadoBox = null;
  if (window.PokemonCalc?.estimarValorMercado) {
    const est = window.PokemonCalc.estimarValorMercado(p);
    if (est) {
      valorMercadoBox = el('div', { class: 'calc-card-valor-mercado' },
        el('div', { class: 'calc-valor-mercado-topo' },
          el('span', {}, '🏷️ Valor Estimado de Venda:'),
          el('span', { class: 'calc-valor-cotacao' }, '1 Gema ≈ 2.4M Coins')
        ),
        el('div', { class: 'calc-valor-mercado-linha' },
          el('b', { class: 'calc-valor-coins' }, est.textoCoins),
          el('span', { class: 'calc-valor-divisor' }, 'ou'),
          el('b', { class: 'calc-valor-gemas' }, est.textoGemas)
        )
      );
    }
  }

  const filhosCard = [topo, ivsBox, projecaoBox];
  if (megaBox) filhosCard.push(megaBox);
  if (valorMercadoBox) filhosCard.push(valorMercadoBox);
  filhosCard.push(vocacaoBox, veredictoBox);

  card.append(...filhosCard);
  return card;
}

function desenharCalculadora() {
  const container = $('#calc-grade-pokemons');
  if (!container) return;

  const todos = obterTodosPokemonsCapturados();
  const total = todos.length;
  const aprovados = todos.filter((p) => p.valeAPena).length;
  const reprovados = total - aprovados;

  $('#calc-resumo-total').textContent = `Total: ${total} Pokémon`;
  $('#calc-resumo-aprovados').textContent = `✅ ${aprovados} Valem a pena (≥ 3.5)`;
  $('#calc-resumo-reprovados').textContent = `❌ ${reprovados} Abaixo de 3.5`;

  // Composição competitiva por função (time ou base geral)
  const equipe = todos.filter((p) => p.naEquipe);
  const baseComposicao = equipe.length ? equipe : todos;
  const tanks = baseComposicao.filter((p) => p.funcao?.id === 'tank').length;
  const fisicos = baseComposicao.filter((p) => p.funcao?.id === 'dano_atk').length;
  const especiais = baseComposicao.filter((p) => p.funcao?.id === 'dano_spatk').length;
  const mistos = baseComposicao.filter((p) => p.funcao?.id === 'dano_misto').length;
  const elFuncoes = $('#calc-resumo-funcoes');
  if (elFuncoes) {
    const rotuloOrigem = equipe.length ? 'Time' : 'Total';
    elFuncoes.textContent = `${rotuloOrigem}: 🛡️ ${tanks} Tank${tanks !== 1 ? 's' : ''} · ⚔️ ${fisicos} Físico${fisicos !== 1 ? 's' : ''} · 🔮 ${especiais} Especial${especiais !== 1 ? 'is' : ''} · ⚡ ${mistos} Misto${mistos !== 1 ? 's' : ''}`;
  }

  // Atualiza as abas de filtro por conta dinamicamente com os nomes reais e contagens
  const wrapContas = $('#calc-filtros-contas');
  if (wrapContas) {
    const btnTodas = el('button', {
      class: `calc-filtro-conta ${calculadora.filtros.conta === -1 ? 'ativa' : ''}`,
      'data-conta': '-1',
      onclick: () => {
        calculadora.filtros.conta = -1;
        desenharCalculadora();
      }
    }, `Todas as Contas (${total})`);

    const botoesContas = contas.map((c, idx) => {
      const nomeConta = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      const pksConta = todos.filter((p) => p.contaIndex === idx);
      const bonsConta = pksConta.filter((p) => p.valeAPena).length;
      const cor = CORES_CONTAS[idx % CORES_CONTAS.length];
      return el('button', {
        class: `calc-filtro-conta ${calculadora.filtros.conta === idx ? 'ativa' : ''}`,
        'data-conta': String(idx),
        onclick: () => {
          calculadora.filtros.conta = idx;
          desenharCalculadora();
        }
      },
        el('span', { class: 'calc-dot-conta', style: `background: ${cor};` }),
        `${nomeConta} (${pksConta.length})`
      );
    });

    wrapContas.replaceChildren(btnTodas, ...botoesContas);
  }

  let lista = [...todos];

  if (calculadora.filtros.conta >= 0) {
    lista = lista.filter((p) => p.contaIndex === calculadora.filtros.conta);
  }
  if (calculadora.filtros.apenasBons) {
    lista = lista.filter((p) => p.valeAPena);
  }
  if (calculadora.filtros.local === 'equipe') {
    lista = lista.filter((p) => p.naEquipe);
  } else if (calculadora.filtros.local === 'deposito') {
    lista = lista.filter((p) => !p.naEquipe);
  }
  if (calculadora.filtros.funcao && calculadora.filtros.funcao !== 'todas') {
    lista = lista.filter((p) => p.funcao?.id === calculadora.filtros.funcao);
  }
  if (calculadora.filtros.busca) {
    const q = calculadora.filtros.busca.toLowerCase();
    lista = lista.filter((p) => (p.nome || '').toLowerCase().includes(q) || String(p.speciesId) === q);
  }

  const ord = calculadora.filtros.ordenacao;
  lista.sort((a, b) => {
    if (ord === 'notaFinalDesc') return b.notaFinal - a.notaFinal || (b.ivTotal || 0) - (a.ivTotal || 0);
    if (ord === 'notaAtualDesc') return b.notaAtual - a.notaAtual;
    if (ord === 'ganhoDesc') return (b.melhorFormaFinal?.ganhoNota || 0) - (a.melhorFormaFinal?.ganhoNota || 0);
    if (ord === 'qualidadeDesc') return b.qualidade - a.qualidade;
    if (ord === 'potenciaDesc') return b.potencia - a.potencia;
    if (ord === 'ivDesc') return (b.ivTotal || 0) - (a.ivTotal || 0);
    if (ord === 'nomeAsc') return (a.nome || '').localeCompare(b.nome || '');
    return 0;
  });

  if (lista.length === 0) {
    container.replaceChildren(
      el('div', { class: 'nota', style: 'grid-column: 1 / -1; text-align: center; padding: 40px 20px;' },
        total === 0
          ? 'Nenhum Pokémon carregado ainda. Aguardando conexão das contas com o jogo…'
          : 'Nenhum Pokémon encontrado com os filtros selecionados.'
      )
    );
    return;
  }

  // Se "Todas as Contas" estiver selecionado, agrupa por seções de conta bem definidas
  if (calculadora.filtros.conta === -1) {
    const secoes = [];
    contas.forEach((c, idx) => {
      const pksConta = lista.filter((p) => p.contaIndex === idx);
      if (!pksConta.length) return;
      const nomeConta = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      const cor = CORES_CONTAS[idx % CORES_CONTAS.length];
      const bonsConta = pksConta.filter((p) => p.valeAPena).length;

      const header = el('div', { class: 'calc-secao-conta-header', style: `border-left-color: ${cor};` },
        el('div', { class: 'calc-secao-conta-titulo' },
          el('span', { class: 'calc-dot-conta grande', style: `background: ${cor};` }),
          el('h3', {}, nomeConta),
          el('span', { class: 'calc-secao-meta' }, `${pksConta.length} exibidos · ${bonsConta} valem a pena (≥ 3.5)`)
        ),
        el('button', {
          class: 'calc-btn-focar-conta',
          onclick: () => {
            calculadora.filtros.conta = idx;
            desenharCalculadora();
          }
        }, 'Ver só esta conta')
      );

      const grade = el('div', { class: 'calc-grade-pokemons-inner' }, ...pksConta.map(montarCardPokemon));
      secoes.push(el('div', { class: 'calc-secao-conta' }, header, grade));
    });

    container.replaceChildren(...secoes);
  } else {
    // Conta única selecionada: exibe barra de aviso e grade direta
    const idxConta = calculadora.filtros.conta;
    const nomeConta = config?.contas?.[idxConta]?.nome || `Conta ${idxConta + 1}`;
    const cor = CORES_CONTAS[idxConta % CORES_CONTAS.length];

    const avisoConta = el('div', { class: 'calc-aviso-conta-isolada', style: `border-left-color: ${cor};` },
      el('span', { class: 'calc-dot-conta grande', style: `background: ${cor};` }),
      el('span', {}, `Exibindo apenas: `),
      el('b', {}, nomeConta),
      el('span', { class: 'nota' }, `(${lista.length} Pokémon encontrados)`),
      el('button', {
        class: 'calc-btn-voltar-todas',
        onclick: () => {
          calculadora.filtros.conta = -1;
          desenharCalculadora();
        }
      }, 'Ver todas as contas')
    );

    const grade = el('div', { class: 'calc-grade-pokemons-inner' }, ...lista.map(montarCardPokemon));
    container.replaceChildren(avisoConta, grade);
  }
}

function desenharSimulador() {
  if (!window.PokemonCalc) return;
  const sim = calculadora.simulador;
  const esp = window.PokemonCalc.ESPECIES[sim.speciesId] || window.PokemonCalc.ESPECIES[4];
  if (!esp) return;

  const res = window.PokemonCalc.avaliarPokemon({
    speciesId: esp.id,
    nome: esp.nome,
    quality: sim.qualidade,
    potencia: sim.potencia,
    shiny: sim.shiny,
    ivs: sim.ivs
  });

  // Atualiza preview da espécie
  $('#calc-sim-nome').textContent = `${esp.nome} #${esp.id}`;
  const imgSim = $('#calc-sim-img');
  if (imgSim) {
    const spr = spriteDaEspecie(esp.id, 'calc-sim-sprite');
    imgSim.replaceWith(spr);
    spr.id = 'calc-sim-img';
  }

  const tiposWrap = $('#calc-sim-tipos');
  if (tiposWrap) {
    tiposWrap.replaceChildren(...(esp.tipos || []).map((t) => el('span', { class: `chip-tipo tipo-${t.toLowerCase()}` }, t)));
  }
  $('#calc-sim-bases').textContent = `Bases: HP ${esp.baseHp} · ATK ${esp.baseAtk} · DEF ${esp.baseDef} · SPA ${esp.baseSpAtk} · SPD ${esp.baseSpDef} · SPE ${esp.baseSpeed}`;

  // Atualiza sliders e labels
  $('#calc-sim-qualidade-val').textContent = sim.qualidade.toFixed(3);
  $('#calc-sim-qualidade').value = sim.qualidade;

  const bonusP = ['', '(0%)', '(+5%)', '(+10%)', '(+25%)', '(+100%)'];
  $('#calc-sim-potencia-val').textContent = `P${sim.potencia} ${bonusP[sim.potencia] || ''}`;
  document.querySelectorAll('#calc-sim-potencia-botoes button').forEach((b) => {
    b.classList.toggle('ativa', Number(b.dataset.potencia) === sim.potencia);
  });

  $('#calc-sim-shiny').checked = sim.shiny;

  // IVs grid
  const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const rotulos = { hp: 'HP', atk: 'Ataque', def: 'Defesa', spAtk: 'Sp. Atk', spDef: 'Sp. Def', speed: 'Velocidade' };
  const ivTotal = Object.values(sim.ivs).reduce((a, b) => a + Number(b || 0), 0);
  $('#calc-sim-iv-total').textContent = `Total: ${ivTotal}/192`;

  const ivsGrid = $('#calc-sim-ivs-grid');
  if (ivsGrid) {
    ivsGrid.replaceChildren(...keys.map((k) => {
      const val = Number(sim.ivs[k]) || 1;
      const inp = el('input', {
        type: 'range', min: '1', max: '32', step: '1', value: String(val),
        oninput: (e) => {
          sim.ivs[k] = Number(e.target.value);
          desenharSimulador();
        }
      });
      return el('div', { class: 'calc-iv-item' },
        el('div', { class: 'calc-iv-item-topo' },
          el('span', {}, rotulos[k]),
          el('b', {}, String(val))
        ),
        inp
      );
    }));
  }

  // Veredicto e Vocação
  const veredictoBox = $('#calc-sim-veredicto');
  const melhor = res.melhorFormaFinal;
  const tagFuncaoHtml = res.funcao ? `<span class="calc-badge-funcao funcao-${res.funcao.id}">${res.funcao.rotulo}</span> · ` : '';
  if (res.valeAPena) {
    veredictoBox.className = 'calc-sim-veredicto-caixa aprovado';
    veredictoBox.innerHTML = `✅ <strong>VALE A PENA TREINAR!</strong><br><small>Atinge <strong>Nota ${melhor.notaFinal.toFixed(3)}</strong> na forma final <strong>${melhor.nome}</strong> (supera o critério mínimo de 3.5).</small><div class="calc-sim-vocacao-destaque">${tagFuncaoHtml}${res.vocacao?.titulo || ''} · <span class="nota">${res.vocacao?.desc || ''}</span></div>`;
  } else {
    veredictoBox.className = 'calc-sim-veredicto-caixa reprovado';
    veredictoBox.innerHTML = `❌ <strong>NÃO COMPENSA TREINAR</strong><br><small>Atinge apenas <strong>Nota ${melhor.notaFinal.toFixed(3)}</strong> na forma final <strong>${melhor.nome}</strong> (mínimo necessário é 3.5).</small><div class="calc-sim-vocacao-destaque">${tagFuncaoHtml}${res.vocacao?.titulo || ''} · <span class="nota">${res.vocacao?.desc || ''}</span></div>`;
  }

  // Card Atual
  const cardAtual = $('#calc-sim-card-atual');
  const statsAtual = window.PokemonCalc.calcularStatsNivel({
    bases: { hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef, spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed },
    ivs: sim.ivs,
    qualidade: sim.qualidade,
    potencia: sim.potencia,
    shiny: sim.shiny,
    nivel: 100
  });

  cardAtual.replaceChildren(
    el('div', { class: 'calc-comp-topo' },
      spriteDaEspecie(esp.id, 'calc-comp-sprite'),
      el('div', {},
        el('div', { class: 'calc-comp-nome' }, `${esp.nome} #${esp.id}`),
        el('div', { class: 'calc-comp-nota-linha' },
          el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota:'),
          el('span', { class: 'calc-comp-nota-val' }, res.notaAtual.toFixed(3))
        )
      )
    ),
    el('div', { class: 'calc-comp-stats-lista' },
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(statsAtual.hp))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(statsAtual.atk))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(statsAtual.def))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(statsAtual.spAtk))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(statsAtual.spDef))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(statsAtual.speed)))
    )
  );

  // Card Final
  const cardFinal = $('#calc-sim-card-final');
  const statsFinal = melhor.stats100 || statsAtual;

  cardFinal.replaceChildren(
    el('div', { class: 'calc-comp-topo' },
      spriteDaEspecie(melhor.speciesId, 'calc-comp-sprite'),
      el('div', {},
        el('div', { class: 'calc-comp-nome' }, `${melhor.nome} #${melhor.speciesId}`),
        el('div', { class: 'calc-comp-nota-linha' },
          el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota Projetada:'),
          el('span', { class: `calc-comp-nota-val ${melhor.notaFinal >= 3.5 ? '' : 'reprovada'}` }, melhor.notaFinal.toFixed(3))
        )
      )
    ),
    el('div', { class: 'calc-comp-stats-lista' },
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(statsFinal.hp))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(statsFinal.atk))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(statsFinal.def))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(statsFinal.spAtk))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(statsFinal.spDef))),
      el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(statsFinal.speed)))
    )
  );

  // Mega Evolução no Simulador
  const megaSimWrap = $('#calc-sim-mega-wrap');
  if (megaSimWrap) {
    if (res.temMega && res.megas.length > 0) {
      megaSimWrap.hidden = false;
      const megaCards = res.megas.map((m) => {
        return el('div', { class: 'calc-comp-bloco calc-mega-sim-bloco' },
          el('div', { class: 'calc-comp-topo' },
            spriteDaEspecie(m.id, 'calc-comp-sprite'),
            el('div', {},
              el('div', { class: 'calc-comp-nome' }, m.nome),
              el('div', { class: 'calc-mega-pedra-linha' }, `Pedra: ${m.pedra}`),
              el('div', { class: 'calc-comp-nota-linha' },
                el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota Mega:'),
                el('span', { class: 'calc-comp-nota-val' }, m.notaMega.toFixed(3))
              )
            )
          ),
          el('div', { class: 'calc-comp-stats-lista' },
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(m.stats100.hp))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(m.stats100.atk))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(m.stats100.def))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(m.stats100.spAtk))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(m.stats100.spDef))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(m.stats100.speed)))
          )
        );
      });
      $('#calc-sim-mega-grid').replaceChildren(...megaCards);
    } else {
      megaSimWrap.hidden = true;
    }
  }

  // Ramificações (ex: Eevee, Gloom...)
  const ramWrap = $('#calc-sim-ramificacoes-wrap');
  if (res.formasFinais.length > 1) {
    ramWrap.hidden = false;
    const grid = $('#calc-sim-ramificacoes-grid');
    grid.replaceChildren(...res.formasFinais.map((f) => {
      return el('div', { class: `calc-ramificacao-item ${f.notaFinal >= 3.5 ? 'aprovado' : ''}` },
        spriteDaEspecie(f.speciesId, ''),
        el('b', {}, f.nome),
        el('span', { class: `ram-nota ${f.notaFinal >= 3.5 ? '' : 'reprovada'}` }, f.notaFinal.toFixed(3)),
        el('span', { class: 'calc-mini-vocacao' }, f.vocacao?.titulo.split(' ')[0] || '')
      );
    }));
  } else {
    ramWrap.hidden = true;
  }
}

function ativarAbaCalculadora(aba) {
  calculadora.abaAtiva = aba;
  $('#calc-aba-capturados')?.classList.toggle('ativa', aba === 'capturados');
  $('#calc-aba-simulador')?.classList.toggle('ativa', aba === 'simulador');
  $('#calc-painel-capturados').hidden = aba !== 'capturados';
  $('#calc-painel-simulador').hidden = aba !== 'simulador';
  if (aba === 'capturados') desenharCalculadora();
  else desenharSimulador();
}

function inicializarCalculadoraUI() {
  $('#calc-aba-capturados')?.addEventListener('click', () => ativarAbaCalculadora('capturados'));
  $('#calc-aba-simulador')?.addEventListener('click', () => ativarAbaCalculadora('simulador'));

  $('#calc-filtro-apenas-bons')?.addEventListener('change', (e) => {
    calculadora.filtros.apenasBons = e.target.checked;
    desenharCalculadora();
  });

  $('#calc-filtro-local')?.addEventListener('change', (e) => {
    calculadora.filtros.local = e.target.value;
    desenharCalculadora();
  });

  $('#calc-filtro-funcao')?.addEventListener('change', (e) => {
    calculadora.filtros.funcao = e.target.value;
    desenharCalculadora();
  });

  $('#calc-filtro-ordenacao')?.addEventListener('change', (e) => {
    calculadora.filtros.ordenacao = e.target.value;
    desenharCalculadora();
  });

  $('#calc-busca-nome')?.addEventListener('input', (e) => {
    calculadora.filtros.busca = e.target.value.trim();
    desenharCalculadora();
  });

  $('#calc-btn-atualizar')?.addEventListener('click', () => desenharCalculadora());

  // Simulador controles
  $('#calc-sim-escolher-especie')?.addEventListener('click', () => {
    abrirEspecies((esp) => {
      if (esp && esp.id) {
        calculadora.simulador.speciesId = esp.id;
        desenharSimulador();
      }
    });
  });

  $('#calc-sim-qualidade')?.addEventListener('input', (e) => {
    calculadora.simulador.qualidade = Number(e.target.value);
    desenharSimulador();
  });

  document.querySelectorAll('.calc-presets-btn button[data-qualidade]').forEach((b) => {
    b.addEventListener('click', (e) => {
      calculadora.simulador.qualidade = Number(e.target.dataset.qualidade);
      desenharSimulador();
    });
  });

  document.querySelectorAll('#calc-sim-potencia-botoes button').forEach((b) => {
    b.addEventListener('click', (e) => {
      calculadora.simulador.potencia = Number(e.target.dataset.potencia);
      desenharSimulador();
    });
  });

  $('#calc-sim-shiny')?.addEventListener('change', (e) => {
    calculadora.simulador.shiny = e.target.checked;
    desenharSimulador();
  });

  $('#calc-sim-iv-min')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 1;
    desenharSimulador();
  });

  $('#calc-sim-iv-med')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 16;
    desenharSimulador();
  });

  $('#calc-sim-iv-max')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 32;
    desenharSimulador();
  });

  // Modais de Comparação e Sugestão de Equipe & Farm
  $('#calc-btn-abrir-comparador')?.addEventListener('click', () => abrirComparador());
  $('#calc-comparador-fechar')?.addEventListener('click', () => fecharComparador());
  $('#calc-comp-select-1')?.addEventListener('change', () => desenharComparacao());
  $('#calc-comp-select-2')?.addEventListener('change', () => desenharComparacao());

  $('#calc-btn-sugerir-equipe')?.addEventListener('click', () => abrirSugestaoEquipe());
  $('#calc-equipe-fechar')?.addEventListener('click', () => fecharSugestaoEquipe());
  $('#calc-equipe-select-conta')?.addEventListener('change', () => desenharSugestaoEquipeUI());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      fecharComparador();
      fecharSugestaoEquipe();
    }
  });

  $('#calc-modal-comparador')?.addEventListener('click', (e) => {
    if (e.target.id === 'calc-modal-comparador') fecharComparador();
  });

  $('#calc-modal-equipe')?.addEventListener('click', (e) => {
    if (e.target.id === 'calc-modal-equipe') fecharSugestaoEquipe();
  });
}

function abrirComparador(pA = null, pB = null) {
  const todos = obterTodosPokemonsCapturados();
  if (!todos.length) {
    alert('Nenhum Pokémon capturado disponível para comparar.');
    return;
  }

  const modal = $('#calc-modal-comparador');
  if (!modal) return;

  const sel1 = $('#calc-comp-select-1');
  const sel2 = $('#calc-comp-select-2');
  if (!sel1 || !sel2) return;

  sel1.innerHTML = '';
  sel2.innerHTML = '';

  todos.forEach((pk) => {
    const desc = `[${pk.contaNome || 'Conta'}] ${pk.nome} #${pk.speciesId} (Nv.${pk.nivel || 1} | Nota ${pk.notaFinal.toFixed(2)} | Q:${pk.qualidade.toFixed(3)})`;
    const opt1 = el('option', { value: pk.uid }, desc);
    const opt2 = el('option', { value: pk.uid }, desc);
    sel1.appendChild(opt1);
    sel2.appendChild(opt2);
  });

  if (pA && pA.uid) {
    sel1.value = pA.uid;
  } else {
    sel1.value = todos[0].uid;
  }

  if (pB && pB.uid) {
    sel2.value = pB.uid;
  } else if (todos.length > 1) {
    const outro = todos.find(pk => pk.uid !== sel1.value) || todos[0];
    sel2.value = outro.uid;
  } else {
    sel2.value = sel1.value;
  }

  modal.hidden = false;
  desenharComparacao();
}

function fecharComparador() {
  const modal = $('#calc-modal-comparador');
  if (modal) modal.hidden = true;
}

function desenharComparacao() {
  const todos = obterTodosPokemonsCapturados();
  const sel1 = $('#calc-comp-select-1');
  const sel2 = $('#calc-comp-select-2');
  const container = $('#calc-comp-resultado');
  if (!sel1 || !sel2 || !container) return;

  const uid1 = sel1.value;
  const uid2 = sel2.value;
  const pkA = todos.find(p => p.uid === uid1);
  const pkB = todos.find(p => p.uid === uid2);

  if (!pkA || !pkB || !window.PokemonCalc) {
    container.innerHTML = '<p class="vazio">Selecione dois Pokémon para comparar.</p>';
    return;
  }

  const comp = window.PokemonCalc.compararPokemons(pkA, pkB);
  if (!comp) return;

  const renderCardComp = (pk, ehVencedor, lado) => {
    const finalForma = pk.melhorFormaFinal;
    const spriteEl = spriteDaEspecie(pk.speciesId, 'calc-comp-sprite');
    const evolSprite = spriteDaEspecie(finalForma.speciesId, 'calc-comp-evol-sprite');
    const corConta = CORES_CONTAS[pk.contaIndex % CORES_CONTAS.length];

    const ivKeys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
    const ivRotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };

    const ivCols = ivKeys.map(k => {
      const diffInfo = comp.ivDiffs[k];
      const v = diffInfo[lado];
      const venceuStat = diffInfo.vencedor === lado;
      const perdeuStat = diffInfo.vencedor !== 'empate' && diffInfo.vencedor !== lado;
      return el('div', { class: `calc-comp-iv-col ${venceuStat ? 'melhor' : perdeuStat ? 'pior' : ''}` },
        el('span', { class: 'calc-comp-iv-stat-nome' }, ivRotulos[k]),
        el('b', { class: 'calc-comp-iv-val' }, String(v))
      );
    });

    return el('div', { class: `calc-comp-card-pokemon ${ehVencedor ? 'vencedor' : ''}` },
      ehVencedor ? el('div', { class: 'calc-comp-selo-vencedor' }, '🏆 Superior') : null,
      el('div', { class: 'calc-comp-poke-header' },
        el('div', { class: 'calc-comp-sprite-wrap' }, spriteEl),
        el('div', { class: 'calc-comp-poke-info' },
          el('h4', {},
            `${pk.nome} #${pk.speciesId}`,
            pk.shiny ? el('span', {}, ' ✨') : null
          ),
          el('div', { style: 'display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px;' },
            el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, pk.contaNome || `Conta ${pk.contaIndex + 1}`),
            el('span', { class: `calc-tag-funcao funcao-${pk.funcao?.id || 'dano_misto'}` }, pk.funcao?.rotulo || '⚡ Dano Misto'),
            el('span', { class: 'calc-badge-q' }, `Q: ${pk.qualidade.toFixed(3)}`),
            el('span', { class: 'calc-badge-p' }, `P${pk.potencia}`)
          )
        )
      ),
      el('div', { class: 'calc-comp-evolucao-bloco' },
        evolSprite,
        el('div', { class: 'calc-comp-evol-info' },
          el('span', { class: 'calc-comp-evol-nome' }, pk.ehFormaFinal ? 'Forma Final' : `Evolui para: ${finalForma.nome}`),
          el('span', { class: `calc-comp-evol-nota ${finalForma.notaFinal >= 3.5 ? '' : 'reprovada'}` },
            `Nota Final: ${finalForma.notaFinal.toFixed(3)}`
          )
        ),
        el('div', { style: 'text-align: right;' },
          el('small', { style: 'color: var(--texto-suave); font-size: 11px;' }, 'Nota Atual'),
          el('div', { style: 'font-weight: 700; font-size: 13px;' }, pk.notaAtual.toFixed(3))
        )
      ),
      el('div', { class: 'calc-comp-ivs-grid' }, ...ivCols)
    );
  };

  const cardA = renderCardComp(comp.a, comp.vencedor === 'a', 'a');
  const cardB = renderCardComp(comp.b, comp.vencedor === 'b', 'b');

  const grade = el('div', { class: 'calc-comp-grade' }, cardA, cardB);

  const resumoBanner = el('div', { class: 'calc-comp-resumo-banner' },
    el('span', { style: 'font-size: 20px;' }, '💡'),
    el('span', {}, comp.resumo)
  );

  container.innerHTML = '';
  container.appendChild(grade);
  container.appendChild(resumoBanner);
}

function abrirSugestaoEquipe(contaIndex = null) {
  const modal = $('#calc-modal-equipe');
  if (!modal) return;

  const selConta = $('#calc-equipe-select-conta');
  if (selConta) {
    selConta.innerHTML = '';
    const optTodas = el('option', { value: '-1' }, 'Todas as Contas Juntas');
    selConta.appendChild(optTodas);
    contas.forEach((c, idx) => {
      const nome = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      selConta.appendChild(el('option', { value: String(idx) }, nome));
    });

    if (contaIndex != null) {
      selConta.value = String(contaIndex);
    } else if (calculadora.filtros.conta >= 0) {
      selConta.value = String(calculadora.filtros.conta);
    } else {
      selConta.value = '-1';
    }
  }

  modal.hidden = false;
  desenharSugestaoEquipeUI();
}

function fecharSugestaoEquipe() {
  const modal = $('#calc-modal-equipe');
  if (modal) modal.hidden = true;
}

function desenharSugestaoEquipeUI() {
  const container = $('#calc-equipe-conteudo');
  const selConta = $('#calc-equipe-select-conta');
  if (!container || !window.PokemonCalc) return;

  const contaEscolhida = selConta ? Number(selConta.value) : -1;
  let pks = obterTodosPokemonsCapturados();
  if (contaEscolhida >= 0) {
    pks = pks.filter(p => p.contaIndex === contaEscolhida);
  }

  if (!pks.length) {
    container.innerHTML = '<p class="vazio" style="padding: 30px; text-align: center;">Nenhum Pokémon capturado encontrado para esta seleção de conta.</p>';
    return;
  }

  const sugestao = window.PokemonCalc.sugerirEquipe(pks);
  container.innerHTML = '';

  // Banner de Farm Lead
  if (sugestao.farmLead) {
    const lead = sugestao.farmLead;
    const leadSprite = spriteDaEspecie(lead.melhorFormaFinal?.speciesId || lead.speciesId, 'calc-farm-lead-sprite');
    const corConta = CORES_CONTAS[lead.contaIndex % CORES_CONTAS.length];

    const bannerFarm = el('div', { class: 'calc-banner-farm-lead' },
      leadSprite,
      el('div', { class: 'calc-farm-lead-info' },
        el('span', { class: 'calc-farm-lead-tag' }, '🌾 LEAD RECOMENDADO PARA FARM & RUSH'),
        el('h3', { class: 'calc-farm-lead-nome' },
          `${lead.nome} #${lead.speciesId}`,
          lead.shiny ? el('span', {}, ' ✨') : null,
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 11px; margin-left: 6px;` }, lead.contaNome || `Conta ${lead.contaIndex + 1}`)
        ),
        el('p', { class: 'calc-farm-lead-motivo' }, sugestao.motivoFarm),
        el('div', { style: 'display: flex; gap: 10px; margin-top: 6px; font-size: 12px; color: #fde047; flex-wrap: wrap;' },
          el('span', {}, `⚡ Vel (SPE): ${lead.ivs?.speed || 16}/32`),
          el('span', {}, `⚔️ Atk Max: ${Math.max(lead.ivs?.atk || 0, lead.ivs?.spAtk || 0)}/32`),
          el('span', {}, `⭐ Nota Projetada: ${lead.notaFinal.toFixed(2)}`),
          el('span', {}, `🎯 Função: ${lead.funcao?.rotulo || 'Dano'}`)
        )
      )
    );
    container.appendChild(bannerFarm);
  }

  // Barra resumo
  const resumoBar = el('div', { class: 'calc-equipe-resumo-bar' },
    el('span', {}, `Equipe Sugerida (${sugestao.slots.length}/6 Pokémons)`),
    el('span', { class: 'calc-equipe-tier-badge' }, `Classificação Geral: ${sugestao.tier} (Média ${sugestao.notaMedia.toFixed(2)})`)
  );
  container.appendChild(resumoBar);

  // Grade de 6 slots
  const slotsGrid = el('div', { class: 'calc-grid-equipe-slots' },
    ...sugestao.slots.map((slot) => {
      const p = slot.pokemon;
      const finalForma = p.melhorFormaFinal;
      const sprite = spriteDaEspecie(finalForma.speciesId, 'calc-slot-sprite');
      const corConta = CORES_CONTAS[p.contaIndex % CORES_CONTAS.length];

      return el('div', { class: 'calc-slot-card' },
        el('div', { class: 'calc-slot-header' },
          el('span', { class: 'calc-slot-papel' }, slot.papelNome),
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 10px;` }, p.contaNome || `Conta ${p.contaIndex + 1}`)
        ),
        el('div', { class: 'calc-slot-corpo' },
          sprite,
          el('div', { class: 'calc-slot-dados' },
            el('span', { class: 'calc-slot-nome' }, `${p.nome} #${p.speciesId}${p.shiny ? ' ✨' : ''}`),
            el('span', { class: 'calc-slot-nota' }, `Nota ${finalForma.notaFinal.toFixed(2)} (${finalForma.nome})`),
            el('span', { class: `calc-tag-funcao funcao-${p.funcao?.id || 'dano_misto'}`, style: 'font-size: 10px; padding: 1px 5px;' }, p.funcao?.rotulo || '⚡ Dano Misto')
          )
        ),
        el('p', { class: 'calc-slot-desc' }, slot.descricao)
      );
    })
  );
  container.appendChild(slotsGrid);
}

// ------------------------------------------------------------------ 💰 Flip / Revenda (Trader)

const flipEstado = {
  margemPct: 15,
  taxaPct: 15,
  filtroConta: 'todas',
  filtroStatus: 'sniper'
};

let flipIniciado = false;
function iniciarControlesFlip() {
  if (flipIniciado) return;
  flipIniciado = true;

  const inputMargem = $('#flip-margem-input');
  if (inputMargem) {
    inputMargem.addEventListener('input', (e) => {
      const v = Math.max(1, Math.min(100, Number(e.target.value) || 15));
      flipEstado.margemPct = v;
      document.querySelectorAll('.flip-btn-rapido').forEach((b) => {
        b.classList.toggle('ativo', Number(b.dataset.margem) === v);
      });
      desenharTelaFlip();
    });
  }

  document.querySelectorAll('.flip-btn-rapido').forEach((b) => {
    b.addEventListener('click', () => {
      const v = Number(b.dataset.margem) || 15;
      flipEstado.margemPct = v;
      if (inputMargem) inputMargem.value = v;
      document.querySelectorAll('.flip-btn-rapido').forEach((x) => x.classList.toggle('ativo', x === b));
      desenharTelaFlip();
    });
  });

  $('#flip-filtro-conta')?.addEventListener('change', (e) => {
    flipEstado.filtroConta = e.target.value;
    desenharTelaFlip();
  });

  $('#flip-filtro-status')?.addEventListener('change', (e) => {
    flipEstado.filtroStatus = e.target.value;
    desenharTelaFlip();
  });

  $('#flip-btn-recarregar')?.addEventListener('click', () => {
    desenharTelaFlip();
  });
}

function aoAbrirFlip() {
  iniciarControlesFlip();
  desenharTelaFlip();
}

function desenharTelaFlip() {
  const container = $('#flip-grid-pokemons');
  if (!container) return;

  const todos = obterTodosPokemonsCapturados();

  const comprasRecentes = (Array.isArray(compras) ? compras : []).filter((c) =>
    (c.alvo === 'pokemon' || !c.alvo) &&
    (c.resultado === 'ganhou' || c.resultado === 'direta' || c.resultado === 'compra' || c.origem === 'sniper')
  );

  const listaPokemons = todos.map((pk) => {
    const compra = comprasRecentes.find((c) =>
      Number(c.conta) === Number(pk.contaIndex) &&
      (c.nome && pk.nome && (c.nome.toLowerCase().includes(pk.nome.toLowerCase()) || pk.nome.toLowerCase().includes(c.nome.toLowerCase())))
    );

    const precoCompra = compra ? Number(compra.preco) : 0;
    const compradoNoSniper = Boolean(compra);

    const equipeConta = contas[pk.contaIndex]?.controle?.equipe || [];
    const decisao = window.PokemonCalc?.analisarDestinoPokemon ? window.PokemonCalc.analisarDestinoPokemon({
      pokemon: pk,
      equipe: equipeConta,
      margemPct: flipEstado.margemPct,
      taxaMercadoPct: flipEstado.taxaPct,
      precoCompra: precoCompra > 0 ? precoCompra : 35_000_000,
      corteTime: 5
    }) : null;

    return {
      ...pk,
      compra,
      precoCompra,
      compradoNoSniper,
      decisao,
      flip: decisao?.flip || null
    };
  });

  let filtrados = listaPokemons;
  if (flipEstado.filtroConta !== 'todas') {
    const cIdx = Number(flipEstado.filtroConta);
    filtrados = filtrados.filter((p) => Number(p.contaIndex) === cIdx);
  }

  if (flipEstado.filtroStatus === 'sniper') {
    const comRegistro = filtrados.filter((p) => p.compradoNoSniper);
    filtrados = comRegistro.length ? comRegistro : filtrados.filter((p) => p.slot == null);
  } else if (flipEstado.filtroStatus === 'vender') {
    filtrados = filtrados.filter((p) => p.decisao?.acao === 'VENDER' || p.slot == null);
  } else if (flipEstado.filtroStatus === 'manter') {
    filtrados = filtrados.filter((p) => p.decisao?.acao === 'MANTER');
  }

  filtrados.sort((a, b) => {
    if (a.compradoNoSniper && !b.compradoNoSniper) return -1;
    if (!a.compradoNoSniper && b.compradoNoSniper) return 1;
    return (b.notaFinal || 0) - (a.notaFinal || 0);
  });

  let totalQtd = 0;
  let totalInvestimento = 0;
  let totalBruto = 0;
  let totalLucro = 0;

  filtrados.forEach((p) => {
    if (p.flip && p.precoCompra > 0) {
      totalQtd++;
      totalInvestimento += p.precoCompra;
      totalBruto += p.flip.precoVendaSugerido;
      totalLucro += p.flip.lucroLiquidoReal;
    }
  });

  const fmtCoins = (n) => {
    if (n >= 1_000_000) {
      const mi = n / 1_000_000;
      return Number.isInteger(mi) ? `${mi}M Coins` : `${mi.toFixed(1)}M Coins`;
    }
    if (n >= 1000) return `${(n / 1000).toFixed(0)}k Coins`;
    return `${Number(n).toLocaleString('pt-BR')} Coins`;
  };

  const elQtd = $('#flip-metrica-qtd');
  const elInvest = $('#flip-metrica-investimento');
  const elBruto = $('#flip-metrica-bruto');
  const elLucro = $('#flip-metrica-lucro');

  if (elQtd) elQtd.textContent = String(totalQtd || filtrados.length);
  if (elInvest) elInvest.textContent = totalInvestimento > 0 ? fmtCoins(totalInvestimento) : '—';
  if (elBruto) elBruto.textContent = totalBruto > 0 ? fmtCoins(totalBruto) : '—';
  if (elLucro) elLucro.textContent = totalLucro > 0 ? `+${fmtCoins(totalLucro)} (+${flipEstado.margemPct}%)` : '—';

  if (!filtrados.length) {
    container.replaceChildren(el('div', { class: 'flip-vazio-aviso' },
      el('p', {}, 'Nenhum Pokémon encontrado para este filtro.'),
      el('small', {}, 'Ative o Sniper para efetuar compras no mercado ou mude o filtro para "Todos os Pokémons".')
    ));
    return;
  }

  container.replaceChildren(...filtrados.map((p) => montarCardFlip(p)));
}

function montarCardFlip(p) {
  const ehManter = p.decisao?.acao === 'MANTER';
  const flip = p.flip;
  const corConta = CORES_CONTAS[p.contaIndex % CORES_CONTAS.length];

  const ivs = p.ivs || {};
  const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const rotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };
  const ivsEl = el('div', { class: 'sug-revisao-ivs' },
    ...keys.map((k) => {
      const val = Number(ivs[k]) || 1;
      return el('div', { class: `sug-revisao-iv-chip ${val >= 28 ? 'top' : ''}` },
        el('span', { class: 'sug-revisao-iv-nome' }, rotulos[k]),
        el('b', {}, String(val))
      );
    })
  );

  const decisaoEl = el('div', { class: `flip-decisao-box ${ehManter ? 'manter' : 'vender'}` },
    el('div', { class: 'flip-decisao-topo' },
      el('span', {}, ehManter ? '🛡️ UPGRADE DE EQUIPE — GUARDAR' : '💰 PRONTO PARA FLIP — REVENDA'),
      el('span', {}, p.decisao?.posicaoNoTime ? `Posição #${p.decisao.posicaoNoTime} no Time` : '')
    ),
    el('div', { class: 'flip-decisao-motivo' }, p.decisao?.motivo || 'Comparado contra os titulares da conta.')
  );

  const precoPagoTexto = p.precoCompra > 0 ? `${Number(p.precoCompra).toLocaleString('pt-BR')} Coins` : 'Estimado (Depósito)';
  const precoAnuncioTexto = flip?.textoPrecoVenda || `${Number(p.notaFinal >= 3.5 ? 54_000_000 : 25_000_000).toLocaleString('pt-BR')} Coins`;
  const taxaTexto = flip?.taxaPaga ? `-${Number(flip.taxaPaga).toLocaleString('pt-BR')} Coins` : '15%';
  const lucroRealTexto = flip ? `+${flip.textoLucroLiquido}` : `+${flipEstado.margemPct}%`;

  const financasEl = el('div', { class: 'flip-financas-box' },
    el('div', { class: 'flip-financas-linha' },
      el('span', {}, 'Preço de Compra:'),
      el('b', { style: 'color: var(--texto);' }, precoPagoTexto)
    ),
    el('div', { class: 'flip-financas-linha' },
      el('span', {}, `Margem Desejada (+${flipEstado.margemPct}%) & Taxa (15%):`),
      el('span', { style: 'color: #fca5a5;' }, `Taxa: ${taxaTexto}`)
    ),
    el('div', { class: 'flip-financas-destaque' },
      el('div', {},
        el('small', { style: 'display: block; font-size: 10px; color: var(--texto-suave); font-weight: 700;' }, 'PREÇO PARA ANUNCIAR:'),
        el('b', { class: 'flip-preco-anuncio' }, precoAnuncioTexto)
      ),
      el('div', { style: 'text-align: right;' },
        el('small', { style: 'display: block; font-size: 10px; color: var(--texto-suave); font-weight: 700;' }, 'LUCRO LIMPO:'),
        el('b', { class: 'flip-lucro-real' }, lucroRealTexto)
      )
    )
  );

  const btnCopiar = el('button', { class: 'flip-btn-copiar', type: 'button' }, '📋 Copiar Preço de Venda');
  btnCopiar.onclick = () => {
    const valorNumerico = flip?.precoVendaSugerido || 0;
    navigator.clipboard.writeText(String(valorNumerico)).then(() => {
      btnCopiar.textContent = '✅ Preço Copiado!';
      btnCopiar.classList.add('copiado');
      setTimeout(() => {
        btnCopiar.textContent = '📋 Copiar Preço de Venda';
        btnCopiar.classList.remove('copiado');
      }, 2000);
    }).catch(() => {
      prompt('Copie o preço de anúncio:', String(valorNumerico));
    });
  };

  const btnJogo = el('button', { class: 'btn-secundario', style: 'padding: 8px 12px; font-size: 12px;', title: 'Abrir jogo desta conta' }, '🎮 Ver no Jogo');
  btnJogo.onclick = () => {
    irPara('contas');
    contas.forEach((c, j) => c.el.classList.toggle('foco', j === p.contaIndex));
  };

  return el('div', { class: `flip-card ${ehManter ? 'manter' : 'vender'}` },
    el('div', { class: 'flip-card-topo' },
      el('div', { class: 'flip-card-sprite-wrap' },
        spriteDaEspecie(p.speciesId, 'flip-card-sprite')
      ),
      el('div', { class: 'flip-card-ident' },
        el('div', { class: 'flip-card-nome-linha' },
          el('b', { class: 'flip-card-nome' }, `${p.nome} #${p.speciesId}`),
          p.shiny ? el('span', { title: 'Shiny (×3 Stats)' }, '✨') : null,
          el('span', { class: 'flip-card-nivel' }, `Nv. ${p.nivel || 1}`),
          p.compradoNoSniper ? el('span', { class: 'flip-tag-sniper' }, '🛒 Sniper') : null
        ),
        el('div', { class: 'flip-card-badges' },
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 10px;` }, p.contaNome),
          p.funcao ? el('span', { class: `calc-badge-funcao funcao-${p.funcao.id}`, style: 'font-size: 10px; padding: 1px 6px;' }, p.funcao.rotulo) : null,
          el('span', { class: 'calc-badge-q', style: 'font-size: 10px;' }, `Q: ${(Number(p.qualidade) || 1).toFixed(3)}`),
          el('span', { class: 'calc-badge-p', style: 'font-size: 10px;' }, `P${p.potencia || 1}`)
        )
      )
    ),

    el('div', { class: 'sug-revisao-projecao' },
      el('div', { class: 'sug-revisao-proj-col' },
        el('small', {}, 'Nota Atual'),
        el('b', {}, (p.notaAtual || p.nota || 0).toFixed(2))
      ),
      el('span', { style: 'color: var(--texto-suave); font-weight: 700;' }, '➔'),
      el('div', { class: 'sug-revisao-proj-col', style: 'text-align: right;' },
        el('small', {}, p.melhorFormaFinal ? `Evolução (${p.melhorFormaFinal.nome})` : 'Nota Final'),
        el('b', { class: `calc-nota-destaque ${(p.notaFinal || 0) >= 3.5 ? '' : 'reprovada'}` }, (p.notaFinal || 0).toFixed(2))
      )
    ),

    ivsEl,
    decisaoEl,
    financasEl,

    el('div', { class: 'flip-card-acoes' },
      btnCopiar,
      btnJogo
    )
  );
}

// ------------------------------------------------------------------ Início

(async function iniciar() {
  config = await window.central.getConfig();
  window.__pcConfig = config;
  if (window.Sons) window.Sons.aplicarVolume(config.som?.volume ?? 0.7);
  window.central?.onNotificacaoClicada?.(({ focar }) => {
    if (focar) irPara(focar);
  });
  if (typeof window.Notification !== 'undefined' && window.Notification.permission === 'default') {
    window.Notification.requestPermission().catch(() => {});
  }
  montarContas();
  desenharSom();
  montarSniper();
  atualizarResumo();
  enviarSniper();
  montarConfig();
  montarEscala();
  montarConfigSom();
  montarCaptura();
  montarPainelCelular();
  montarHunts();
  montarMercado();
  montarMinigame();
  inicializarCalculadoraUI();
  iniciarControlesFlip();
  await carregarHistoricos();
  desenharFiltroConta();
  desenharSorteios();
  desenharHistoricoCompras();
  desenharHistoricoGlobal();
  carregarCatalogo().then(desenharRegras);
  desenharDashboard();
  setInterval(desenharDashboard, 1000);
  mostrarNovidades();
  for (const b of document.querySelectorAll('.janela-botoes button')) b.addEventListener('click', () => window.central.janela(b.dataset.janela));
  window.central.onJanela(({ maximizada }) => document.body.classList.toggle('maximizada', maximizada));
  montarAlcas();
  // Atualização: aviso no topo (baixando → "Reiniciar e atualizar") e o quadro da aba Config.
  const mostrarAtualizacao = (a) => {
    const b = $('#atualizacao');
    const v = a.versao ? ` ${a.versao}` : '';
    const noTopo = a.estado === 'baixando' || a.estado === 'pronta';
    b.hidden = !noTopo;
    b.classList.toggle('pronta', a.estado === 'pronta');
    b.textContent = a.estado === 'pronta' ? `Reiniciar e atualizar para a${v}` : `Baixando atualização${v} · ${a.pct || 0}%`;
    b.disabled = a.estado !== 'pronta';
    const textos = {
      procurando: 'Procurando…',
      atualizado: 'Você está na versão mais recente.',
      baixando: `Baixando a${v}: ${a.pct || 0}%`,
      pronta: `A${v} está pronta: clique em "Reiniciar e atualizar" no topo.`,
      erro: a.erro || 'Não deu para procurar agora.',
      dev: 'Só o app instalado se atualiza (este está rodando pelo código).'
    };
    $('#estado-atualizacao').textContent = textos[a.estado] || '';
    $('#estado-atualizacao').className = 'nota' + (a.estado === 'erro' ? ' erro' : a.estado === 'atualizado' || a.estado === 'pronta' ? ' ok' : '');
    $('#checar-atualizacao').disabled = a.estado === 'procurando' || a.estado === 'baixando';
  };
  window.central.onAtualizacao(mostrarAtualizacao);
  $('#atualizacao').addEventListener('click', () => window.central.instalarAtualizacao());
  $('#checar-atualizacao').addEventListener('click', async () => mostrarAtualizacao(await window.central.checarAtualizacao()));
  window.central.infoAtualizacao().then((a) => { versaoApp = a.versao || ''; $('#versao-app').textContent = a.versao; if (a.estado !== 'parado') mostrarAtualizacao(a); });
  // Contador discreto: quantas vezes o instalador foi baixado nas Releases do GitHub (sem rastrear ninguém).
  window.central.totalDownloads().then((d) => {
    if (!d || !(d.total > 0)) return;
    $('#downloads-app').textContent = `${fmt(d.total)} downloads no GitHub`;
    $('#downloads-app').hidden = false;
  }).catch(() => { });
  $('.topo').addEventListener('dblclick', (e) => { if (e.target.closest('button, select, input')) return; window.central.janela('maximizar'); });
})();
