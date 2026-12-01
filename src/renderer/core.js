// ------------------------------------------------------------------ 🌐 NEXO Core: Estado, Helpers e Navegação
// Compartilhado por todos os módulos da interface.

const GAME_URL = 'https://pokeidle.io/app';
const PARTICOES = ['persist:conta1', 'persist:conta2', 'persist:conta3', 'persist:conta4'];
const MAX_LOG = 400;
const CORES_CONTAS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316'];

// Estado global da aplicação
let config = null;
const contas = [];        // { el, webview, info, estado, lives, pronta }
const estadoLives = {};   // "plataforma:canal" -> { plataforma, nome, aoVivo, viewers }
let livesCarregadas = false;
let twitchLogado = [false, false, false, false];
let twitchUsuario = ['', '', '', ''];
let livesMudas = false;
let editando = 0;         // conta cujo sniper está aberto na aba Sniper
const reivindicados = new Map(); // offerId -> { conta, em }: um anúncio, uma conta
const acoesJogoEmCurso = new Map(); // pedido -> resolver
const historicoContas = [[], [], [], []]; // logs recentes de cada conta

// Celular: o Registro de cada conta (últimas 100 linhas) e o que mudou desde o último envio ao painel.
const registroCelular = [[], [], [], []];
const celularSujo = { hunts: new Set(), registro: new Set(), mercado: false };
let mercadoEnviadoEm = 0;
let versaoApp = '';

// Constantes compartilhadas do Mercado e Sniper
const COMISSAO = 0.15;

const ROTULO_RESULTADO = {
  aguardando: 'aguardando…',
  ganhou: 'ganhou',
  perdeu: 'perdeu',
  recusado: 'recusado',
  vendido: 'vendido',
  'sem resposta': 'sem resposta'
};

const ROTULO_HISTORICO = {
  ganhou: 'comprado',
  perdeu: 'perdeu',
  recusado: 'recusado',
  vendido: 'vendido',
  'sem resposta': 'sem resposta'
};

const CATEGORIAS_MERCADO = [
  ['', 'Todas'],
  ['fragment', 'Fragmentos'],
  ['boss', 'Tokens'],
  ['ticket', 'Tickets'],
  ['casa', 'Casas'],
  ['bicicleta', 'Bicicletas'],
  ['box', 'Caixas']
];

// Dados do mercado e catálogo
let compras = [];
const historicoGlobal = new Map();
const sorteiosAbertos = new Map();
const catalogo = { nossos: {}, jogo: {}, categorias: [], pronto: false };
const especies = { lista: [], prontos: false };

// ------------------------------------------------------------------ DOM Helpers

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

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

const numBR = (n) => {
  if (n == null || isNaN(n)) return '0';
  const num = Number(n);
  if (num >= 1_000_000) {
    const mi = num / 1_000_000;
    return Number.isInteger(mi) ? `${mi}M` : `${mi.toFixed(1)}M`;
  }
  return num.toLocaleString('pt-BR');
};

const nomeMoeda = (m) => (m === 'orb' ? 'Gemas' : 'Coins');
const rotuloMoeda = (m) => (m === 'orb' ? 'G' : 'C');

function dataHora(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function horaMinSec(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('pt-BR');
}

function agoraFmt() {
  return new Date().toLocaleTimeString('pt-BR');
}

const numeroOuVazio = (v) => {
  if (v == null) return '';
  const n = Number(String(v ?? '').replace(',', '.'));
  return String(v ?? '').trim() === '' || !isFinite(n) ? '' : n;
};

// ------------------------------------------------------------------ Persistência & IPC

async function salvar(parcial) {
  config = await window.central.setConfig(parcial);
  window.config = config;
  window.__pcConfig = config;
}

async function salvarConta(i, parcial) {
  if (!config || !Array.isArray(config.contas)) return;
  const lista = config.sniper.contas.map((c, j) => (j === i ? { ...c, ...parcial } : c));
  return salvar({ sniper: { ...config.sniper, contas: lista } });
}

function atualizarSeloSniper() {
  const ligadas = (config?.sniper?.contas || []).filter((c) => c && c.ativo).length;
  const selo = $('#selo-sniper');
  if (selo) {
    selo.textContent = ligadas > 0 ? (ligadas === 1 ? 'on' : `${ligadas} on`) : 'off';
    selo.classList.toggle('on', ligadas > 0);
  }
}

function enviarSniper() {
  atualizarSeloSniper();
  if (!config || !config.sniper) return;
  const margem = Number.isFinite(Number(config.sniper.margemMs))
    ? Math.max(0, Math.min(2500, Number(config.sniper.margemMs)))
    : (Number.isFinite(Number(config.sniper.delayAposLiberarMs)) ? Math.max(0, Math.min(2500, Number(config.sniper.delayAposLiberarMs))) : 800);
  const varredura = Number.isFinite(Number(config.sniper.varreduraSeg))
    ? Math.max(10, Math.min(120, Number(config.sniper.varreduraSeg)))
    : (Number.isFinite(Number(config.sniper.varreduraSegundos)) ? Math.max(10, Math.min(120, Number(config.sniper.varreduraSegundos))) : 20);
  const mesmoSorteio = config.sniper.mesmoSorteio !== false;

  contas.forEach((c, i) => {
    if (!c.pronta || !config.sniper.contas[i]) return;
    const sn = config.sniper.contas[i];
    c.webview.send('central', {
      tipo: 'sniper',
      ativo: Boolean(sn.ativo),
      regras: sn.regras || [],
      margemMs: margem,
      delayAposLiberarMs: margem,
      varreduraSeg: varredura,
      varreduraSegundos: varredura,
      mesmoSorteio,
      radar: Boolean(config.radar?.ativo)
    });
  });
}

function enviarCatalogoWebviews(targetIdx = null) {
  const listaItens = window.catalogo?.lista || [];
  if (!listaItens.length) return;
  const payload = {
    tipo: 'catalogoItens',
    itens: listaItens.map((it) => ({ id: it.id, name: it.name, category: it.category }))
  };
  if (targetIdx !== null) {
    if (contas[targetIdx]?.pronta && contas[targetIdx]?.webview) {
      contas[targetIdx].webview.send('central', payload);
    }
  } else {
    contas.forEach((c) => {
      if (c.pronta && c.webview) c.webview.send('central', payload);
    });
  }
}

function dispararNotificacao({ titulo, corpo, tag, focar }) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(titulo, {
      body: corpo,
      tag,
      icon: 'https://pokeidle.io/assets/site/assets/ui/ball-ultra.png'
    });
    if (focar) {
      n.onclick = () => {
        window.focus();
        irPara(focar);
      };
    }
  } catch (e) {
    console.warn('[notificacao]', e);
  }
}

// ------------------------------------------------------------------ Log das Contas

function ehLogDeCompra(item) {
  if (!item) return false;
  const msg = String(item.msg || item.texto || '');
  const nivel = String(item.nivel || '');

  // Exclui expressamente tudo que é de Hunts, Captura, Top Catch, Drop Raro, Shiny, Mini Game
  if (/\[Hunts\]|\[Top Catch\]|\[Captura\]|\[Shiny\]|\[Drop Raro\]|\[Mini Game\]/i.test(msg)) return false;
  if (/hunt|pokébola|pokebola|lançar bola|abates\/h|drop raro|shiny visto|minigame|viajou para/i.test(msg)) return false;

  // Eventos genuínos de Sniper / Sorteio / Mercado / Compra
  if (['disparo', 'agendado', 'recusado'].includes(nivel)) return true;
  if (nivel === 'comprado' && !/captura|capturado|drop|shiny/i.test(msg)) return true;
  if (/sorteio|sniper|compra|comprad|mercado|anúncio|anuncio|flip|lance|oferta|disparo|agendado|sugestão|aprovad/i.test(msg)) return true;
  if (/saldo insuficiente|loja lotada/i.test(msg)) return true;

  return false;
}

function adicionarLog(i, dados) {
  if (!historicoContas[i]) historicoContas[i] = [];
  const logItem = {
    em: dados.em || Date.now(),
    nivel: dados.nivel || 'info',
    msg: dados.msg || dados.texto || String(dados)
  };
  historicoContas[i].unshift(logItem);
  if (historicoContas[i].length > MAX_LOG) historicoContas[i].pop();

  // Atualiza streams no dock (Sniper e Mercado)
  const streams = document.querySelectorAll(`.dock-conta-stream[id$="-log-${i}"]`);
  for (const stream of streams) {
    const ehDockSniper = stream.id.startsWith('sniper-dock-contas');
    if (ehDockSniper && !ehLogDeCompra(logItem)) {
      continue; // Não adiciona eventos de hunt ao dock do Sniper
    }

    const elVazio = stream.querySelector('.dock-log-vazio');
    if (elVazio) elVazio.remove();
    const itemEl = el('div', { class: `dock-log-item nivel-${logItem.nivel}` },
      el('span', { class: 'dock-log-hora' }, horaMinSec(logItem.em)),
      el('span', { class: 'dock-log-msg' }, logItem.msg)
    );
    stream.prepend(itemEl);
    while (stream.children.length > 50) stream.lastElementChild.remove();
  }
}

// ------------------------------------------------------------------ Ícones e Sprites

function spriteDaEspecie(speciesId, classe = 'ico-regra', shiny = false) {
  const idNum = Number(speciesId) || 0;
  if (!idNum) return null;
  const dexBase = idNum > 13000 && idNum < 14100 ? idNum - 13000 : (idNum >= 3001 && idNum <= 3999 ? idNum - 3000 : (idNum >= 9001 && idNum <= 9999 ? idNum - 9000 : idNum));
  const pokeApiUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${dexBase}.png`;
  const cached = !shiny && window.especies?.sprites?.get(idNum);
  const img = el('img', {
    class: classe,
    'data-especie': shiny ? '' : String(idNum),
    src: cached || pokeApiUrl,
    alt: `#${idNum}`,
    onerror: (e) => {
      if (e.target.dataset.fallbackUsed) {
        e.target.style.display = 'none';
      } else {
        e.target.dataset.fallbackUsed = '1';
        e.target.src = pokeApiUrl;
      }
    }
  });
  if (!shiny && !cached && typeof window.pedirSprite === 'function') {
    window.pedirSprite(idNum);
  }
  return img;
}

function iconeDoItem(icon) {
  const i = String(icon || '');
  if (!i) return '';
  if (i.startsWith('/img/')) return 'https://pokeidle.io' + i;
  if (i.startsWith('/assets/site/')) return 'https://pokeidle.io' + i;
  if (i.startsWith('/assets/')) return 'https://pokeidle.io/assets/site' + i;
  if (i.startsWith('site/assets/')) return 'https://pokeidle.io/assets/' + i;
  return 'https://pokeidle.io/assets/site/assets/items/' + i;
}

function iconeDaRegra(r) {
  const itemId = Number(r.itemId) || 0;
  if (itemId > 0) {
    return el('img', {
      class: 'ico-regra',
      src: `https://pokeidle.io/img/itens/${itemId}.png`,
      alt: `#${itemId}`,
      onerror: (e) => { e.target.style.display = 'none'; }
    });
  }
  return null;
}

// ------------------------------------------------------------------ Navegação entre Abas

function irPara(nomeVista) {
  if (!nomeVista) return;
  document.querySelectorAll('.abas button').forEach((b) => {
    b.classList.toggle('ativa', b.dataset.vista === nomeVista);
  });
  document.querySelectorAll('.vista').forEach((v) => {
    v.classList.toggle('ativa', v.id === `vista-${nomeVista}`);
  });

  if (nomeVista === 'dashboard') {
    if (typeof window.desenharDashboard === 'function') window.desenharDashboard();
    if (typeof window.pedirDashboard === 'function') window.pedirDashboard();
  } else if (nomeVista === 'mercado') {
    if (typeof window.aoAbrirMercado === 'function') window.aoAbrirMercado();
    if (typeof window.desenharDockContas === 'function') window.desenharDockContas();
  } else if (nomeVista === 'calculadora') {
    if (typeof window.aoAbrirCalculadora === 'function') window.aoAbrirCalculadora();
    if (typeof window.desenharCalculadora === 'function') window.desenharCalculadora();
  } else if (nomeVista === 'sniper') {
    if (typeof window.desenharSniper === 'function') window.desenharSniper();
    if (typeof window.desenharRegras === 'function') window.desenharRegras();
    if (typeof window.desenharDockContas === 'function') window.desenharDockContas();
  } else if (nomeVista === 'topcatch') {
    if (typeof window.aoAbrirTopCatch === 'function') window.aoAbrirTopCatch();
    if (typeof window.desenharTopCatch === 'function') window.desenharTopCatch();
  } else if (nomeVista === 'hunts') {
    if (typeof window.desenharHunts === 'function') window.desenharHunts();
    if (typeof window.pedirHunts === 'function') window.pedirHunts();
  } else if (nomeVista === 'captura') {
    if (typeof window.desenharCaptura === 'function') window.desenharCaptura();
  } else if (nomeVista === 'minigame') {
    if (typeof window.aoAbrirMinigame === 'function') window.aoAbrirMinigame();
  } else if (nomeVista === 'config') {
    if (typeof window.desenharConfig === 'function') window.desenharConfig();
  }

  garantirVerificacao();
}

function inicializarNavegacaoAbas() {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  const navAbas = document.querySelector('.abas');
  if (navAbas && typeof navAbas.addEventListener === 'function') {
    navAbas.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-vista]');
      if (btn && btn.dataset && btn.dataset.vista) {
        irPara(btn.dataset.vista);
      }
    });
  } else if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.abas button').forEach((b) => {
      if (typeof b.addEventListener === 'function') {
        b.addEventListener('click', () => {
          if (b.dataset && b.dataset.vista) irPara(b.dataset.vista);
        });
      }
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', inicializarNavegacaoAbas);
  } else {
    inicializarNavegacaoAbas();
  }
}

const contaVisivel = (c) => $('#vista-contas')?.classList.contains('ativa') &&
  (!$('#grade')?.classList.contains('solo') || c.el?.classList.contains('foco'));

function garantirVerificacao() {
  setTimeout(() => {
    for (const c of contas) {
      if (!c.pronta || c.carregouVisivel || (c.estado && c.estado.conectado) || !contaVisivel(c)) continue;
      c.carregouVisivel = true;
      c.webview?.reload();
    }
  }, 50);
}

// Exportações explícitas no window para módulos do renderer
window.$ = $;
window.$$ = $$;
window.el = el;
window.fmt = fmt;
window.numBR = numBR;
window.nomeMoeda = nomeMoeda;
window.dataHora = dataHora;
window.iconeDoItem = iconeDoItem;
window.dispararNotificacao = dispararNotificacao;
window.adicionarLog = adicionarLog;
window.ehLogDeCompra = ehLogDeCompra;
window.salvar = salvar;
window.irPara = irPara;
window.inicializarNavegacaoAbas = inicializarNavegacaoAbas;
window.config = config;
window.contas = contas;
window.CORES_CONTAS = CORES_CONTAS;
window.PARTICOES = PARTICOES;
window.compras = compras;
window.sorteiosAbertos = sorteiosAbertos;
window.reivindicados = reivindicados;
window.historicoGlobal = historicoGlobal;
window.catalogo = catalogo;
window.especies = especies;
window.celularSujo = celularSujo;
window.registroCelular = registroCelular;
window.historicoContas = historicoContas;
window.salvarConta = salvarConta;
window.enviarSniper = enviarSniper;
window.atualizarSeloSniper = atualizarSeloSniper;
window.enviarCatalogoWebviews = enviarCatalogoWebviews;
window.contaVisivel = contaVisivel;
window.garantirVerificacao = garantirVerificacao;
window.COMISSAO = COMISSAO;
window.ROTULO_RESULTADO = ROTULO_RESULTADO;
window.ROTULO_HISTORICO = ROTULO_HISTORICO;
window.CATEGORIAS_MERCADO = CATEGORIAS_MERCADO;

