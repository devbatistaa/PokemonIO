// Processo principal: janela da central, sessões isoladas das 4 contas e configuração.
const { app, BrowserWindow, ipcMain, shell, session, net, screen, safeStorage, Notification, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { interpretarRespostaSniperTelegram } = require('./renderer/relatorio-telegram');
const diagnostico = require('./diagnostico');

process.on('uncaughtException', (err) => {
  console.error('[Main] Exceção não capturada:', err);
});

// A pasta de dados é sempre pokeidle-central dentro do appData (Windows: %APPDATA%; Linux: ~/.config), rodando pelo código ou pelo instalador
// (o instalador usa o nome "PokeIdle Central", e mudar a pasta faria todas as contas caírem).
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'pokeidle-central'));
// Linux: deixa o Chromium escolher entre Wayland e X11 sozinho.
if (process.platform === 'linux') app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
// Windows: registra o AppUserModelId para notificações nativas da área de trabalho
if (process.platform === 'win32') app.setAppUserModelId('com.pokeidlecentral.app');
// Otimizações de desempenho do Chromium para reduzir consumo de memória e evitar falhas de driver GPU no Windows (tela azul)
const USAR_GPU = process.env.POKEIDLE_GPU === '1';
if (process.platform === 'win32' && !USAR_GPU) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-compositing');
  app.commandLine.appendSwitch('disable-accelerated-video-decode');
  app.commandLine.appendSwitch('disable-accelerated-video-encode');
}
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('disable-component-update');
// Janela opaca (sem transparência) para quem não tem compositor ou está sem aceleração de GPU: POKEIDLE_OPACO=1.
const OPACO = process.env.POKEIDLE_OPACO === '1' || (process.platform === 'win32' && !USAR_GPU);
const atualizador = require('./atualizador');
const credenciais = require('./credenciais');
const sessaoNavegador = require('./sessao-navegador');
const navegadores = require('./navegadores');
const armazem = require('./armazem');
const livesOnline = require('./lives-online');
const { criarMotorLivesLeves } = require('./lives-leves');
const MinigameVisual = require('./minigame-visual');
const minigameVisual = new MinigameVisual(app.getPath('userData'));

const GAME_ORIGIN = 'https://pokeidle.io/';
// Cada conta tem a sua partição: cookies do jogo, da Twitch e da Kick ficam separados por conta.
const GAME_PARTITIONS = ['persist:conta1', 'persist:conta2', 'persist:conta3', 'persist:conta4'];
const LIVE_ORIGINS = ['https://www.twitch.tv/', 'https://kick.com/'];
// Popups que precisam ficar dentro do app (login e vínculo de Twitch/Kick feitos pelo próprio jogo).
const POPUP_HOSTS = ['pokeidle.io', 'id.twitch.tv', 'www.twitch.tv', 'kick.com', 'id.kick.com'];

const DEFAULT_CONFIG = {
  contas: [{ nome: 'Conta 1' }, { nome: 'Conta 2' }, { nome: 'Conta 3' }, { nome: 'Conta 4' }],
  zoom: [1, 1, 1, 1],
  mudo: [false, false, false, false],
  layoutJogo: '2x2',
  contaDestaqueJogo: 0,
  zoomAutoJogo: true,
  barrasCompactasJogo: false,
  sniper: {
    margemMs: 150,
    varreduraSeg: 20,
    // Ligado por padrão: todas as contas configuradas entram no mesmo sorteio para maximizar chances
    mesmoSorteio: true,
    // Notificações nativas no desktop quando encontrar ou comprar Pokémon
    notificacoes: true,
    notificarItens: false,
    // Um sniper por conta, cada um com as suas regras.
    contas: [0, 1, 2, 3].map(() => ({ ativo: false, regras: [] }))
  },
  // Abrir sozinha a live que entrar no ar, numa conta só (a que você assiste).
  autoLive: { ativo: false, conta: 0 },
  // A cada 5 min: fecha as lives abertas que saíram do ar e recarrega (F5) as que seguem no ar.
  manterLives: true,
  // Aba Captura: lançar bolas nos pokémons caídos, por conta. modo 'capturar' (até capturar) ou 'sempre'.
  // reposicao: compra na loja do jogo quando a bola/poção fica abaixo de `abaixoDe` (limite 0 = sempre).
  captura: {
    contas: [0, 1, 2, 3].map(() => ({
      ativo: false, modo: 'capturar', ballId: 1, reposicao: {
        bola: { ativo: false, id: 1, abaixoDe: 50, qtd: 1000, limite: 0 },
        pocao: { ativo: false, id: 200, abaixoDe: 50, qtd: 1000, limite: 0 }
      }
    }))
  },
  // Farm Top Catch semanal (competição de espécies únicas capturadas com bola)
  topCatch: {
    contas: [0, 1, 2, 3].map(() => ({
      ativo: false,
      semanaId: '',
      capturados: {},
      regioes: ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'],
      tempoMaximoHuntMin: 0,
      avancarAoCapturar: 'huntCompleta',
      huntInicioEm: null,
      huntsPularTemp: [],
      historicoSemanas: [],
      shinyAlvoAtivo: false,
      shinyAlvoPokeId: 0,
      shinyAlvoNome: '',
      shinyAlvoHuntSlug: '',
      shinyAlvoHuntNome: ''
    }))
  },
  // Farm de Drops na Outland (sobe o degrau automaticamente conforme o nível do treinador)
  farmDrops: {
    contas: [0, 1, 2, 3].map(() => ({
      ativo: false,
      preferencia: 'auto', // 'auto' (4x -> 2x -> melhor) | 'escolhido'
      huntSlugAlvo: '',
      huntNomeAlvo: '',
      subirTierAuto: true,
      lancarBolas: false,
      busca: ''
    }))
  },
  // Rotinas diárias e avançadas por conta: Auto-Prey por região, Torre Eterna, Passe, Boss/Safari, PvP, Raid, Treinador e Objetivos
  rotinasAuto: {
    contas: [0, 1, 2, 3].map(() => ({
      preyAuto: false,
      preyRegiao: 'todas',
      torreAutoEscolher: false,
      torreAutoEntrar: false,
      torreAutoTrocar: true,
      torreAlvo: 20,
      torreRegiao: '',
      torreEscolhaComum: 'dano',
      torreEscolhaChefe: 'cura',
      torreEscolhaChefePokemonId: 0,
      passeAuto: true,
      bossAutoAtivo: false,
      bossPremio: 'mega',
      safariAutoAtivo: false,
      safariReserva: 6,
      misticoAutoAtivo: false,
      pvpAutoFila: false,
      pvpAutoTime: false,
      raidAutoInscrever: false,
      raidAutoTime: false,
      showdownAutoInscrever: false,
      treinadorAtivarCasas: false,
      treinadorAutoEvoluir: false,
      autoEstenderAnuncios: false,
      objetivos: { modo: 'off', foco: 'xp', fila: [], idxAtual: 0, abatesBase: 0, inicioEm: 0 }
    }))
  },
  // Última versão cujo cartão de novidades você já viu.
  novidadesVistas: null,
  // Qualidade das lives da Twitch (Modo Visual): 'chat', '160p30', '360p30', '480p30' ou 'auto'.
  qualidadeLives: '160p30',
  // Modo de Lives: 'leve' (protocolo sem vídeo, consumo mínimo) ou 'visual' (webview 160p30).
  livesModo: 'leve',
  livesAutoBau: true,
  livesAutoRecompensa: 'auto',
  livesBonusTipos: ['xp'],
  livesMetaHoras: 3,
  livesModoMeta: 'buffer',
  // Navegador/perfil que o "Pelo navegador" abre, por conta ('padrao' = o do Windows).
  navegadorLogin: ['padrao', 'padrao', 'padrao', 'padrao'],
  // Conta em que "Assistir" e "Abrir todas" abrem as lives.
  contaLives: 0,
  // Aba Mercado: atualizar sozinha e procurar ofertas abaixo da média (sem regra; sempre pede aprovação).
  radar: { ativo: false, conta: 0, desconto: 30, moedaMedia: 'orb', minVendas: 5, auto: true, minutos: 2 },
  // Escala da interface da central: 'auto' (a maior que cabe na tela) ou 1, 0.9, 0.8, 0.75.
  escalaInterface: 'auto',
  // Posição e tamanho da janela da central ao fechar (null = ainda não salvou).
  janela: null,
  sorteios: [],
  // Mini Game: automação e adivinhação nas 4 contas.
  minigame: {
    ativo: false,
    contas: [true, true, true, true],
    delayAleatorio: true,
    dividirDuasOpcoes: true
  },
  telegram: {
    ativo: false,
    token: '',
    chatId: '',
    contas: [true, true, true, true],
    notificarShinyVisto: true,
    notificarShinyCapturado: true,
    notificarColecao: true,
    notificarDropsRaros: true,
    notificarOutlandTier: true,
    notificarAlertasFarm: true,
    notificarTopCatchMarcos: true,
    notificarSniper: false,
    aprovarSniperTelegram: false,
    itensFiltro: '',
    tiposPokemonFiltro: '',
    topCatchMarcosFiltro: '200, 300, 400, 500, 600',
    relatorioAtivo: false,
    relatorioIntervaloMin: 60
  },
  // Sinais sonoros inteligentes e customizados da Central
  som: {
    ativo: true,
    volume: 0.7,
    silenciarJogo: true,
    eventos: {
      shinyVisto: true,
      shinyCapturado: true,
      dropRaro: true,
      sniper: true,
      topCatch: true,
      captura: true,
      alertaSemBolas: true,
      minigame: true
    }
  }
};

// Escala da interface: só a janela da central (os <webview> das contas têm zoom próprio).
const ESCALAS = [1, 0.9, 0.8, 0.75];
// Tamanho da interface na escala 100%, e o mínimo da janela nessa escala.
const TAMANHO_BASE = { largura: 1600, altura: 950 };
const TAMANHO_MINIMO = { largura: 1100, altura: 700 };
// Folga, em pixels, que o Automático deixa livre em cada dimensão da área útil do monitor.
const FOLGA_TELA = 24;

// A caixinha da Cloudflare (login do jogo) não carrega para um navegador que se anuncia como
// "Electron/..." ou com o nome do app. Fica a identificação do Chrome que o Electron já embute.
const UA_CHROME = app.userAgentFallback.replace(/\s(pokeidle-central|Electron)\/\S+/g, '');
app.userAgentFallback = UA_CHROME;

function configurarSessaoChrome(ses) {
  try { ses.setUserAgent(UA_CHROME); } catch {}
  const ver = (UA_CHROME.match(/Chrome\/(\d+)/) || [])[1] || '134';
  const chUa = `"Google Chrome";v="${ver}", "Chromium";v="${ver}", "Not_A Brand";v="24"`;
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['https://kick.com/*', 'https://*.kick.com/*', 'https://www.twitch.tv/*', 'https://*.twitch.tv/*', 'https://accounts.google.com/*'] },
    (details, cb) => {
      const headers = { ...details.requestHeaders };
      headers['User-Agent'] = UA_CHROME;
      if ('sec-ch-ua' in headers) headers['sec-ch-ua'] = chUa;
      if ('Sec-CH-UA' in headers) headers['Sec-CH-UA'] = chUa;
      cb({ requestHeaders: headers });
    }
  );
}

// Um app só: abrir o .bat de novo com ele aberto só traz a janela que já existe (dois apps eram 8 jogos rodando).
const instanciaUnica = app.requestSingleInstanceLock();
if (!instanciaUnica) {
  app.quit();
} else {
  app.on('second-instance', () => {
    try {
      if (win && !win.isDestroyed()) {
        try {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
          return;
        } catch { }
      }
      createWindow();
    } catch (e) {
      console.error('[Main] Erro ao reabrir janela em second-instance:', e);
    }
  });
}

let win = null;
let config = null;

function configPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

// true quando ainda não havia config.json ao abrir: instalação nova (o cartão de novidades não aparece).
let configNova = false;
function loadConfig() {
  configNova = !fs.existsSync(configPath());
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    const sniper = { ...DEFAULT_CONFIG.sniper, ...(raw.sniper || {}) };
    // Garante que mesmoSorteio esteja sempre ativo por padrão mesmo em configs antigas ou migradas
    sniper.mesmoSorteio = true;
    if (!Array.isArray(sniper.contas) || sniper.contas.length !== 4) {
      // Config da versão de sniper único: as regras vão para a conta que estava escolhida.
      const contas = structuredClone(DEFAULT_CONFIG.sniper.contas);
      if (raw.sniperConta >= 0 && raw.sniper) {
        contas[raw.sniperConta] = { ativo: Boolean(raw.sniper.ativo), regras: raw.sniper.regras || [] };
      }
      sniper.contas = contas;
    }
    // Diamantes saíram do Mercado da Comunidade do jogo: regras antigas do tipo 'diamante' são descartadas.
    sniper.contas = sniper.contas.map((c) => ({ ...c, regras: (c.regras || []).filter((r) => r && r.tipo !== 'diamante') }));
    delete sniper.ativo;
    delete sniper.regras;
    const topCatch = { ...DEFAULT_CONFIG.topCatch, ...(raw.topCatch || {}) };
    if (!Array.isArray(topCatch.contas) || topCatch.contas.length !== 4) {
      topCatch.contas = structuredClone(DEFAULT_CONFIG.topCatch.contas);
    } else {
      topCatch.contas = topCatch.contas.map((c, idx) => ({
        ...DEFAULT_CONFIG.topCatch.contas[idx],
        ...(c || {})
      }));
    }
    const farmDrops = { ...DEFAULT_CONFIG.farmDrops, ...(raw.farmDrops || {}) };
    if (!Array.isArray(farmDrops.contas) || farmDrops.contas.length !== 4) {
      farmDrops.contas = structuredClone(DEFAULT_CONFIG.farmDrops.contas);
    } else {
      farmDrops.contas = farmDrops.contas.map((c, idx) => ({
        ...DEFAULT_CONFIG.farmDrops.contas[idx],
        ...(c || {})
      }));
    }
    const rotinasAuto = { ...DEFAULT_CONFIG.rotinasAuto, ...(raw.rotinasAuto || {}) };
    if (!Array.isArray(rotinasAuto.contas) || rotinasAuto.contas.length !== 4) {
      rotinasAuto.contas = structuredClone(DEFAULT_CONFIG.rotinasAuto.contas);
    } else {
      rotinasAuto.contas = rotinasAuto.contas.map((c, idx) => ({
        ...DEFAULT_CONFIG.rotinasAuto.contas[idx],
        ...(c || {})
      }));
    }
    const som = {
      ...DEFAULT_CONFIG.som,
      ...(raw.som || {}),
      eventos: { ...DEFAULT_CONFIG.som.eventos, ...(raw.som?.eventos || {}) }
    };
    const { sniperConta, painelCelular: _pcLegado, ...resto } = raw;
    return {
      ...DEFAULT_CONFIG, ...resto, sniper, topCatch, farmDrops, rotinasAuto, som,
      escalaInterface: escalaValida(resto.escalaInterface),
      janela: janelaValida(resto.janela),
      minigame: { ...DEFAULT_CONFIG.minigame, ...(raw.minigame || {}) },
      telegram: { ...DEFAULT_CONFIG.telegram, ...(raw.telegram || {}) }
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

let timerSaveConfig = null;
let dirConfigCriado = false;
function flushConfigSync() {
  if (!config) return;
  if (timerSaveConfig) {
    clearTimeout(timerSaveConfig);
    timerSaveConfig = null;
  }
  try {
    if (!dirConfigCriado) {
      fs.mkdirSync(path.dirname(configPath()), { recursive: true });
      dirConfigCriado = true;
    }
    fs.writeFileSync(configPath(), JSON.stringify(config, null, 2));
  } catch { }
}

function saveConfig(imediato = false) {
  if (imediato) return flushConfigSync();
  if (timerSaveConfig) clearTimeout(timerSaveConfig);
  timerSaveConfig = setTimeout(async () => {
    timerSaveConfig = null;
    if (!config) return;
    try {
      const p = configPath();
      if (!dirConfigCriado) {
        await fs.promises.mkdir(path.dirname(p), { recursive: true });
        dirConfigCriado = true;
      }
      await fs.promises.writeFile(p, JSON.stringify(config, null, 2));
    } catch { }
  }, 350);
}

function escalaValida(v) {
  return v === 'auto' || ESCALAS.includes(v) ? v : 'auto';
}

// Retângulo da janela salvo na config; null quando faltar algum número (config antiga ou corrompida).
function janelaValida(j) {
  const ok = Boolean(j) && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(j[k])) && j.width > 0 && j.height > 0;
  return ok ? { x: j.x, y: j.y, width: j.width, height: j.height, maximizada: Boolean(j.maximizada) } : null;
}

// Retângulo salvo, se ainda cabe num monitor: pelo menos metade dele dentro da área útil de algum display.
// Ajustado ao mínimo da escala e para não passar da área útil; null quando não cabe.
function retanguloSalvo() {
  const s = config.janela;
  if (!s) return null;
  let area = null;
  let maiorSobreposicao = 0;
  for (const d of screen.getAllDisplays()) {
    const a = d.workArea;
    const w = Math.min(s.x + s.width, a.x + a.width) - Math.max(s.x, a.x);
    const h = Math.min(s.y + s.height, a.y + a.height) - Math.max(s.y, a.y);
    if (w > 0 && h > 0 && w * h > maiorSobreposicao) { area = a; maiorSobreposicao = w * h; }
  }
  if (!area || maiorSobreposicao < (s.width * s.height) / 2) return null;
  const f = fatorDaEscala(area);
  const largura = Math.min(Math.max(Math.round(TAMANHO_MINIMO.largura * f), Math.round(s.width)), area.width);
  const altura = Math.min(Math.max(Math.round(TAMANHO_MINIMO.altura * f), Math.round(s.height)), area.height);
  const x = Math.min(Math.max(Math.round(s.x), area.x), area.x + area.width - largura);
  const y = Math.min(Math.max(Math.round(s.y), area.y), area.y + area.height - altura);
  return { x, y, width: largura, height: altura, maximizada: s.maximizada };
}

// Guarda posição e tamanho em config.janela (o retângulo normal, se estiver maximizada). Minimizada, não guarda.
function salvarJanela() {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  const maximizada = win.isMaximized();
  const r = maximizada ? win.getNormalBounds() : win.getBounds();
  config.janela = { x: r.x, y: r.y, width: r.width, height: r.height, maximizada };
  saveConfig();
}
// Com debounce, para não gravar a cada pixel arrastado.
let timerJanela = null;
function agendarSalvarJanela() {
  clearTimeout(timerJanela);
  timerJanela = setTimeout(salvarJanela, 500);
}

// Automático: a maior escala em que a interface base cabe na área útil do monitor (senão, 75%).
function fatorDaEscala(area) {
  if (config.escalaInterface !== 'auto') return config.escalaInterface;
  const livreL = area.width - FOLGA_TELA;
  const livreA = area.height - FOLGA_TELA;
  return ESCALAS.find((f) => TAMANHO_BASE.largura * f <= livreL && TAMANHO_BASE.altura * f <= livreA) ?? 0.75;
}

// Tamanho e posição de uma janela nova: a interface base na escala, centralizada no monitor principal.
function retanguloPadrao() {
  const area = screen.getPrimaryDisplay().workArea;
  const f = fatorDaEscala(area);
  const largura = Math.min(Math.round(TAMANHO_BASE.largura * f), area.width);
  const altura = Math.min(Math.round(TAMANHO_BASE.altura * f), area.height);
  return {
    x: area.x + Math.round((area.width - largura) / 2),
    y: area.y + Math.round((area.height - altura) / 2),
    width: largura,
    height: altura
  };
}

// Aplica a escala na janela da central e ajusta o tamanho mínimo a ela.
function aplicarEscala() {
  if (!win || win.isDestroyed()) return;
  const f = fatorDaEscala(screen.getDisplayMatching(win.getBounds()).workArea);
  win.webContents.setZoomFactor(f);
  win.setMinimumSize(Math.round(TAMANHO_MINIMO.largura * f), Math.round(TAMANHO_MINIMO.altura * f));
}

function createWindow() {
  const r = retanguloSalvo() || retanguloPadrao();
  win = new BrowserWindow({
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
    // Começa escondida: a escala é aplicada antes de a janela aparecer (sem piscar 100% e depois a escala).
    show: false,
    // Sem a moldura do Windows: o topo do app é a barra (arrasta a janela) e tem os botões de
    // minimizar, maximizar e fechar. Transparente para os cantos arredondados aparecerem no Windows 10.
    frame: false,
    transparent: !OPACO,
    backgroundColor: OPACO ? '#08080D' : '#00000000',
    title: 'NEXO — Estratégia. Evolução. Vitória.',
    webPreferences: {
      preload: path.join(__dirname, 'preload-host.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: true,
      backgroundThrottling: true
    }
  });
  win.setMenuBarVisibility(false);
  aplicarEscala();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Mostra quando a interface estiver pronta; se o evento não vier, mostra depois de 3 s.
  let mostrada = false;
  const avisarJanela = () => { if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('janela:estado', { maximizada: win.isMaximized() }); };
  const avisarVisibilidade = (visivel) => { if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('janela:visibilidade', Boolean(visivel)); };
  const mostrar = () => {
    if (mostrada || !win || win.isDestroyed()) return;
    mostrada = true;
    aplicarEscala();
    // Maximizada na última vez: maximize() já mostra a janela (no Windows ela apareceria antes da hora se viesse antes).
    if (r.maximizada) win.maximize();
    else win.show();
    avisarVisibilidade(true);
  };
  win.once('ready-to-show', mostrar);
  setTimeout(mostrar, 3000);
  // Maximizada, a janela perde os cantos arredondados (encosta nas bordas da tela).
  win.on('maximize', () => { avisarJanela(); avisarVisibilidade(true); });
  win.on('unmaximize', avisarJanela);
  win.on('minimize', () => avisarVisibilidade(false));
  win.on('restore', () => avisarVisibilidade(true));
  win.on('hide', () => avisarVisibilidade(false));
  win.on('show', () => avisarVisibilidade(true));
  win.webContents.on('did-finish-load', () => {
    aplicarEscala();
    avisarJanela();
    if (win.isVisible() && !win.isMinimized()) avisarVisibilidade(true);
  });
  // A escala Automática depende do monitor: recalcula só quando a janela troca de monitor.
  let idMonitor = screen.getDisplayMatching(win.getBounds()).id;
  const verificarMonitor = () => {
    if (!win || win.isDestroyed()) return;
    const id = screen.getDisplayMatching(win.getBounds()).id;
    if (id !== idMonitor) { idMonitor = id; aplicarEscala(); }
  };
  // Posição e tamanho: salvos com debounce, e de novo ao fechar (gravação síncrona).
  const aoMudarJanela = () => { verificarMonitor(); agendarSalvarJanela(); };
  win.on('move', aoMudarJanela);
  win.on('resize', aoMudarJanela);
  win.on('maximize', agendarSalvarJanela);
  win.on('unmaximize', agendarSalvarJanela);
  win.on('focus', () => {
    if (win && !win.isDestroyed()) {
      win.flashFrame(false);
      if (!win.isMinimized()) avisarVisibilidade(true);
    }
  });
  win.on('close', () => { clearTimeout(timerJanela); salvarJanela(); flushConfigSync(); });
  win.on('closed', () => { livesLeves.pararTodos(); win = null; });
}

// A janela transparente não redimensiona pela borda do Windows: as alças do app pedem o tamanho novo aqui.
// O zoom vai junto: com zoom ≠ 1 os movimentos do mouse chegam em pixels CSS, e o lado do renderer converte.
ipcMain.handle('janela:limites', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  return w && { ...w.getBounds(), zoom: w.webContents.getZoomFactor() };
});
ipcMain.on('janela:redimensionar', (e, b) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || w.isMaximized() || !b) return;
  const [minL, minA] = w.getMinimumSize();
  const largura = Math.max(minL, Math.round(b.width));
  const altura = Math.max(minA, Math.round(b.height));
  // Ao puxar pela esquerda/topo, o lado oposto fica parado mesmo quando bate no tamanho mínimo.
  const x = b.ancoraDireita != null ? b.ancoraDireita - largura : Math.round(b.x);
  const y = b.ancoraBaixo != null ? b.ancoraBaixo - altura : Math.round(b.y);
  w.setBounds({ x, y, width: largura, height: altura });
});

ipcMain.handle('janela:acao', (e, acao) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  if (acao === 'minimizar') w.minimize();
  else if (acao === 'maximizar') { if (w.isMaximized()) w.unmaximize(); else w.maximize(); }
  else if (acao === 'fechar') w.close();
});

// Só deixa nascer <webview> nas partições das contas, apontando para o jogo ou para Twitch/Kick (Lives).
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event, webPreferences, params) => {
    const src = String(params.src || '');
    const known = GAME_PARTITIONS.includes(params.partition);
    const isGame = known && src.startsWith(GAME_ORIGIN);
    const isLive = known && LIVE_ORIGINS.some((o) => src.startsWith(o));
    if (!isGame && !isLive) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preloadURL;
    if (isGame) {
      webPreferences.preload = path.join(__dirname, 'preload-game.js');
    } else {
      delete webPreferences.preload;
    }
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    // O jogo, o sniper e os vídeos das lives continuam em ritmo normal fora de foco.
    webPreferences.backgroundThrottling = false;
  });

  contents.setWindowOpenHandler(({ url }) => {
    let host = '';
    try { host = new URL(url).hostname; } catch { return { action: 'deny' }; }
    if (POPUP_HOSTS.includes(host)) return { action: 'allow' };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
});

ipcMain.handle('config:get', () => config);
// Em quais contas a Twitch está logada dentro do app (cookie de login da Twitch na sessão da conta).
ipcMain.handle('twitch:logado', () => Promise.all(GAME_PARTITIONS.map(async (p) => {
  try {
    const ses = session.fromPartition(p);
    const token = await ses.cookies.get({ url: 'https://www.twitch.tv', name: 'auth-token' });
    // O cookie "login" da Twitch guarda o nome do usuário (não é credencial).
    const login = await ses.cookies.get({ url: 'https://www.twitch.tv', name: 'login' });
    return { logado: token.length > 0, usuario: login.length ? login[0].value : '' };
  } catch {
    return { logado: false, usuario: '' };
  }
})));
// Em quais contas a Kick está logada dentro do app (cookies de sessão da Kick na partição da conta).
ipcMain.handle('kick:logado', () => Promise.all(GAME_PARTITIONS.map(async (p) => {
  try {
    const ses = session.fromPartition(p);
    const lista = await ses.cookies.get({ domain: 'kick.com' });
    const logado = lista.some((c) => c.value && (
      c.name === 'kick_session'
      || c.name === 'session_token'
      || (/session|token|auth/i.test(c.name) && !/^(XSRF-TOKEN|__cf_bm|cf_clearance)$/i.test(c.name))
    ));
    return { logado, totalCookies: lista.length };
  } catch {
    return { logado: false, totalCookies: 0 };
  }
})));
ipcMain.handle('lives:verificarOnline', async (_e, { twitch = [], kick = [], contaIdx = 0 } = {}) => {
  const particao = GAME_PARTITIONS[Number(contaIdx)] || GAME_PARTITIONS[0];
  const ses = session.fromPartition(particao);
  const kickFetch = typeof ses?.fetch === 'function' ? ses.fetch.bind(ses) : net.fetch;
  const [resTw, resKk] = await Promise.all([
    livesOnline.verificarTwitch(twitch, net.fetch),
    livesOnline.verificarKick(kick, kickFetch)
  ]);
  return { twitch: resTw, kick: resKk };
});

const livesLeves = criarMotorLivesLeves({
  getSession: (contaIdx) => {
    const p = GAME_PARTITIONS[Number(contaIdx)] || GAME_PARTITIONS[0];
    return p ? session.fromPartition(p) : null;
  },
  onEstado: (estado) => {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send('lives:estadoLeve', estado);
    }
  }
});

ipcMain.handle('lives:leveIniciar', (_e, dados = {}) => {
  const contaIdx = Number(dados.contaIdx ?? config.contaLives ?? 0) || 0;
  return livesLeves.iniciar(contaIdx, {
    twitch: dados.twitch || [],
    kick: dados.kick || [],
    config: dados.config || {}
  });
});
ipcMain.handle('lives:leveParar', (_e, contaIdx) => (
  contaIdx == null ? livesLeves.pararTodos() : livesLeves.parar(Number(contaIdx) || 0)
));
ipcMain.handle('lives:leveStatus', () => livesLeves.obterEstado());
ipcMain.handle('lives:leveConfig', (_e, { contaIdx = null, config: cfg } = {}) => {
  livesLeves.atualizarConfig(contaIdx, cfg || {});
  return livesLeves.obterEstado();
});
ipcMain.on('lives:leveBuffs', (_e, contaIdx, buffs) => {
  livesLeves.atualizarBuffsJogo(Number(contaIdx) || 0, buffs || {});
});
ipcMain.handle('lives:leveResgatar', (_e, { contaIdx = 0, plataforma, canal, tipos } = {}) => (
  livesLeves.resgatarAgora(Number(contaIdx) || 0, { plataforma, canal, tipos })
));
// Buffers em memória + escrita assíncrona com debounce para nunca bloquear o processo principal.
const debugBuffers = new Map();
const debugTimers = new Map();
function agendarEscritaDebug(nomeArq, dados, ehLista = false, limite = 300) {
  try {
    if (ehLista) {
      let lista = debugBuffers.get(nomeArq);
      if (!Array.isArray(lista)) lista = [];
      lista.push(dados);
      if (lista.length > limite) lista.splice(0, lista.length - limite);
      debugBuffers.set(nomeArq, lista);
    } else {
      debugBuffers.set(nomeArq, dados);
    }
    if (debugTimers.has(nomeArq)) return;
    debugTimers.set(nomeArq, setTimeout(async () => {
      debugTimers.delete(nomeArq);
      const conteudo = debugBuffers.get(nomeArq);
      if (conteudo === undefined) return;
      try {
        await fs.promises.writeFile(path.join(app.getPath('userData'), nomeArq), JSON.stringify(conteudo));
      } catch { }
    }, 3000));
  } catch { }
}

ipcMain.handle('debug:telemetria', (_e, dados) => {
  agendarEscritaDebug('telemetria-debug.json', dados, false);
});
ipcMain.handle('debug:lives', (_e, dados) => {
  agendarEscritaDebug('lives-debug.json', dados, false);
});
ipcMain.handle('debug:mercado', (_e, dados) => {
  agendarEscritaDebug('mercado-anuncios-debug.json', dados, true, 300);
});
ipcMain.handle('debug:minigame', (_e, dados) => {
  agendarEscritaDebug('minigame-debug.json', dados, true, 300);
  if (dados && dados.pacote && dados.pacote.t === 'mg') {
    agendarEscritaDebug('minigame-mg.json', dados, true, 300);
  }
});
ipcMain.handle('minigame:resolverVisual', async (_e, { tipo, img, candidatosIds }) => {
  return minigameVisual.resolver(tipo, img, candidatosIds);
});
ipcMain.handle('navegador:listar', () => navegadores.listar());
// Total de downloads dos instaladores nas Releases do GitHub (público, sem identificar ninguém). Cache de 6 h.
let cacheDownloads = null;
ipcMain.handle('downloads:total', async () => {
  if (cacheDownloads && Date.now() - cacheDownloads.em < 6 * 3_600_000) return cacheDownloads;
  try {
    const res = await net.fetch('https://api.github.com/repos/devbatistaa/PokemonIO/releases?per_page=100', { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return cacheDownloads;
    let total = 0;
    for (const r of await res.json()) for (const a of r.assets || []) if (/\.(exe|AppImage|deb)$/i.test(a.name)) total += Number(a.download_count) || 0;
    cacheDownloads = { total, em: Date.now() };
  } catch { /* sem internet: fica sem o número */ }
  return cacheDownloads;
});
ipcMain.handle('navegador:entrar', (_e, i, servico) => {
  try { sessaoNavegador.pedir(i, servico, (config.navegadorLogin || [])[i]); return { ok: true }; }
  catch (err) { return { ok: false, motivo: err.message }; }
});
// Catálogo de itens: o público do jogo (/assets/items.json) mais os itens próprios que a conta
// recebe ao conectar. Os dois ficam em cache para o seletor funcionar com o jogo fechado.
const arquivoCache = (nome) => path.join(app.getPath('userData'), nome);
ipcMain.handle('catalogo:get', async () => {
  let base = null;
  try {
    const res = await net.fetch('https://pokeidle.io/assets/items.json');
    if (res.ok) {
      base = (await res.json()).items;
      fs.writeFileSync(arquivoCache('itens-cache.json'), JSON.stringify(base));
    }
  } catch { /* sem internet: usa o cache */ }
  if (!base) {
    try { base = JSON.parse(fs.readFileSync(arquivoCache('itens-cache.json'), 'utf8')); } catch { base = []; }
  }
  let nossos = [];
  try { nossos = JSON.parse(fs.readFileSync(arquivoCache('itens-nossos.json'), 'utf8')); } catch { /* ainda não veio */ }
  return { base, nossos };
});
// Espécies para o seletor do sniper: as listas públicas do jogo, só a Pokédex nacional (1–1025).
// As variantes de Outland (#2001+) e as cópias de Orre ficam fora de propósito.
ipcMain.handle('especies:get', async () => {
  const cache = arquivoCache('especies-cache.json');
  try {
    const listas = await Promise.all(['creatures.json', 'creatures-novos.json'].map((f) =>
      net.fetch(`https://pokeidle.io/assets/${f}`).then((r) => (r.ok ? r.json() : { creatures: [] }))));
    const porId = new Map();
    for (const l of listas) {
      for (const c of (l && l.creatures) || []) {
        const id = Number(c.pokeId);
        if (id >= 1 && id <= 1025 && c.name && !porId.has(id)) {
          porId.set(id, {
            id,
            nome: c.name,
            raridade: c.rarity || '',
            tipos: [c.type1, c.type2].filter(Boolean),
            attacks: Array.isArray(c.attacks) ? c.attacks.map((a) => ({
              name: a.name,
              power: Number(a.power) || 40,
              type: a.type,
              category: a.category,
              cooldownMs: Number(a.cooldownMs) || 2000,
              learnLevel: Number(a.learnLevel) || 1
            })) : []
          });
        }
      }
    }
    const especies = [...porId.values()].sort((a, b) => a.id - b.id);
    if (especies.length) fs.writeFileSync(cache, JSON.stringify(especies));
    return especies;
  } catch {
    try {
      const data = JSON.parse(fs.readFileSync(cache, 'utf8'));
      if (Array.isArray(data) && data.length && data[0].attacks) return data;
    } catch {}
    // Fallback: carregar de arquivos locais se existirem
    try {
      const local = path.join(__dirname, 'creatures.json');
      if (fs.existsSync(local)) {
        const parsed = JSON.parse(fs.readFileSync(local, 'utf8'));
        const porId = new Map();
        for (const c of (parsed && parsed.creatures) || []) {
          const id = Number(c.pokeId);
          if (id >= 1 && id <= 1025 && c.name && !porId.has(id)) {
            porId.set(id, {
              id,
              nome: c.name,
              raridade: c.rarity || '',
              tipos: [c.type1, c.type2].filter(Boolean),
              attacks: Array.isArray(c.attacks) ? c.attacks.map((a) => ({
                name: a.name,
                power: Number(a.power) || 40,
                type: a.type,
                category: a.category,
                cooldownMs: Number(a.cooldownMs) || 2000,
                learnLevel: Number(a.learnLevel) || 1
              })) : []
            });
          }
        }
        return [...porId.values()].sort((a, b) => a.id - b.id);
      }
    } catch {}
    return [];
  }
});

// Sprites das espécies, desenhados com o módulo de sprites do próprio jogo numa janela escondida
// na página pública (sem login). Cada sprite fica em cache no disco.
let janelaSprites = null;
let spritesProntos = null;
function rendererDeSprites() {
  if (!spritesProntos) {
    janelaSprites = new BrowserWindow({ show: false, webPreferences: { partition: 'persist:sprites', backgroundThrottling: false } });
    spritesProntos = janelaSprites.loadURL('https://pokeidle.io/')
      .then(() => janelaSprites.webContents.executeJavaScript(`window.__sprites = import('/sprites.mjs'); true`))
      .catch((err) => { spritesProntos = null; throw err; });
  }
  return spritesProntos;
}
// A janela de sprites é uma página inteira do jogo: fecha sozinha depois de 1 minuto sem uso.
let timerSprites = null;
function agendarFechamentoSprites() {
  clearTimeout(timerSprites);
  timerSprites = setTimeout(() => {
    if (janelaSprites && !janelaSprites.isDestroyed()) janelaSprites.destroy();
    janelaSprites = null;
    spritesProntos = null;
  }, 60_000);
}
// A imagem "nossa" do pokémon (a da Pokédex aberta, PokeAPI), só para os nº 1 a 1025, normal ou shiny.
// Baixada uma vez e guardada no cache; quem não existe lá (404) fica marcado para não perguntar de novo.
ipcMain.handle('sprites:nosso', async (_e, dex, shiny) => {
  dex = Number(dex);
  if (!(Number.isInteger(dex) && dex >= 1 && dex <= 1025)) return null;
  const pasta = arquivoCache('sprites-pokedex');
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, `${dex}${shiny ? 's' : ''}.txt`);
  if (fs.existsSync(arq)) return fs.readFileSync(arq, 'utf8') || null;
  try {
    const res = await net.fetch(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? 'shiny/' : ''}${dex}.png`);
    if (res.status === 404) { fs.writeFileSync(arq, ''); return null; }
    if (!res.ok) return null;
    const url = 'data:image/png;base64,' + Buffer.from(await res.arrayBuffer()).toString('base64');
    fs.writeFileSync(arq, url);
    return url;
  } catch { return null; } // sem internet: fica o sprite do jogo
});

ipcMain.handle('sprites:pegar', async (_e, ids) => {
  const pasta = arquivoCache('sprites');
  fs.mkdirSync(pasta, { recursive: true });
  const out = {};
  const faltam = [];
  for (const id of (ids || []).map(Number).filter((n) => n > 0 && n < 100000).slice(0, 60)) {
    const arq = path.join(pasta, `${id}.txt`);
    if (fs.existsSync(arq)) out[id] = fs.readFileSync(arq, 'utf8') || null;
    else faltam.push(id);
  }
  if (faltam.length) {
    try {
      await rendererDeSprites();
      agendarFechamentoSprites();
      const novos = await janelaSprites.webContents.executeJavaScript(`(async () => {
        const m = await window.__sprites;
        const out = {};
        for (const id of ${JSON.stringify(faltam)}) {
          try {
            const s = await m.carregarOutfit(60000 + id);
            const q = s && m.quadrosDe(s, 3)[0];
            if (!q || !s.imagens[q.pagina]) { out[id] = ''; continue; }
            const c = document.createElement('canvas');
            c.width = q.w; c.height = q.h;
            const x = c.getContext('2d');
            x.imageSmoothingEnabled = false;
            x.drawImage(s.imagens[q.pagina], q.x, q.y, q.w, q.h, 0, 0, q.w, q.h);
            out[id] = c.toDataURL('image/png');
          } catch { out[id] = ''; }
        }
        return out;
      })()`);
      for (const [id, url] of Object.entries(novos)) {
        fs.writeFileSync(path.join(pasta, `${id}.txt`), url || '');
        out[id] = url || null;
      }
    } catch { /* sem internet: fica sem sprite */ }
  }
  return out;
});

ipcMain.handle('catalogo:salvarNossos', (_e, lista) => {
  if (Array.isArray(lista) && lista.length) fs.writeFileSync(arquivoCache('itens-nossos.json'), JSON.stringify(lista));
});
ipcMain.handle('cred:listar', () => credenciais.listar());
ipcMain.handle('cred:salvar', (_e, i, servico, usuario, senha) => {
  try { credenciais.salvar(i, servico, usuario, senha); return { ok: true }; }
  catch (err) { return { ok: false, motivo: err.message }; }
});
ipcMain.handle('cred:apagar', (_e, i, servico) => credenciais.apagar(i, servico));
ipcMain.handle('cred:preencher', (_e, idWebContents, i, servico) => credenciais.preencher(idWebContents, i, servico));
ipcMain.handle('config:set', (_e, parcial) => {
  const mudouEscala = Boolean(parcial) && 'escalaInterface' in parcial;
  const mudouTelegram = Boolean(parcial) && 'telegram' in parcial;
  config = { ...config, ...parcial };
  if (mudouEscala) config.escalaInterface = escalaValida(config.escalaInterface);
  saveConfig();
  if (mudouEscala) aplicarEscala();
  if (mudouTelegram) sincronizarPollingTelegram();
  return config;
});

// O login do jogo vem num cookie de SESSÃO, que o Chromium apaga ao fechar o app (as contas caíam
// a cada reabertura). Nas sessões das contas, esses cookies do jogo/Twitch/Kick ganham validade de
// 30 dias; quem decide se o login ainda vale continua sendo o servidor.
const DOMINIOS_LOGIN = /(^|\.)(pokeidle\.io|twitch\.tv|kick\.com)$/;
const VALIDADE_LOGIN_S = 30 * 86_400;
function manterLoginAoFechar(ses) {
  ses.cookies.on('changed', (_e, cookie, _causa, removido) => {
    if (removido || !cookie.session) return;
    const dominio = String(cookie.domain || '').replace(/^\./, '');
    if (!DOMINIOS_LOGIN.test(dominio)) return;
    ses.cookies.set({
      url: `https://${dominio}${cookie.path || '/'}`,
      name: cookie.name,
      value: cookie.value,
      domain: cookie.hostOnly ? undefined : cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      expirationDate: Date.now() / 1000 + VALIDADE_LOGIN_S
    }).catch(() => { });
  });
}

app.on('before-quit', () => {
  pararPollingTelegram();
  for (const p of GAME_PARTITIONS) session.fromPartition(p).cookies.flushStore().catch(() => { });
  if (historicoCompras) historicoCompras.fechar();
  if (historicoGlobal) historicoGlobal.fechar();
});

// Histórico de compras (sorteios e reposição) e histórico global do mercado: cada um num arquivo
// próprio na pasta de dados, com limite de registros. Abertos ao iniciar o app.
let historicoCompras = null;
let historicoGlobal = null;
const DIA_MS = 24 * 3600_000;
ipcMain.handle('historico:compras', () => (historicoCompras ? historicoCompras.lista() : []));
ipcMain.handle('historico:registrarCompras', (_e, lista) => {
  if (historicoCompras && Array.isArray(lista)) historicoCompras.adicionar(lista.slice(0, 500));
});
ipcMain.handle('historico:global', () => (historicoGlobal ? historicoGlobal.lista() : []));
ipcMain.handle('historico:registrarGlobal', (_e, lista) => {
  if (historicoGlobal && Array.isArray(lista)) historicoGlobal.adicionar(lista.slice(0, 2000));
});
// Cartão de novidades: true quando é a primeira abertura nesta pasta de dados.
ipcMain.handle('config:nova', () => configNova);

// Notificações nativas do sistema operacional (área de trabalho / Windows Action Center)
ipcMain.handle('notificacao:enviar', (_e, dados) => {
  try {
    if (!Notification.isSupported()) return false;
    const { titulo, corpo, tag, focar } = dados || {};
    const notif = new Notification({
      title: titulo || 'NEXO',
      body: corpo || '',
      silent: false
    });

    notif.on('click', () => {
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
        if (focar && win.webContents && !win.webContents.isDestroyed()) {
          win.webContents.send('notificacao:clicada', { tag, focar });
        }
      }
    });

    notif.show();

    if (win && !win.isDestroyed() && !win.isFocused()) {
      win.flashFrame(true);
    }
    return true;
  } catch (err) {
    console.warn('[Main] Falha ao enviar notificação:', err);
    return false;
  }
});

async function chamarTelegramApi(token, metodo, body = null, { signal = null } = {}) {
  const tk = String(token || '').trim();
  if (!tk) return { ok: false, motivo: 'Token vazio.' };
  try {
    const opcoes = body != null
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }
      : { method: 'GET', signal };
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(tk)}/${metodo}`, opcoes);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) return { ok: false, status: res.status, motivo: json.description || `HTTP ${res.status}` };
    return { ok: true, result: json.result };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, abortado: true, motivo: 'Abortado' };
    return { ok: false, motivo: err.message || 'Erro de rede' };
  }
}

async function enviarMensagemTelegramApi(token, chatId, texto, extras = {}) {
  const tk = String(token || '').trim();
  const cid = String(chatId || '').trim();
  if (!tk || !cid || !texto) return { ok: false, motivo: 'Token ou Chat ID vazio.' };
  const r = await chamarTelegramApi(tk, 'sendMessage', {
    chat_id: cid,
    text: String(texto).slice(0, 4000),
    ...extras
  });
  if (!r.ok) return { ok: false, motivo: r.motivo };
  return { ok: true, messageId: r.result?.message_id || null };
}

const tgEstadoPolling = {
  ativo: false,
  rodando: false,
  pausadoDeteccao: false,
  chave: '',
  offset: 0,
  abortController: null
};
const tgPerguntasPendentes = new Map(); // offerId -> { offerId, messageId, chatId, token, nome, precoStr, criadaEm, resolvida }
const tgMsgParaOffer = new Map(); // String(messageId) -> offerId

function limparPerguntasExpiradasTelegram() {
  const agora = Date.now();
  for (const [id, item] of tgPerguntasPendentes) {
    const limite = item.resolvida ? 5 * 60_000 : 30 * 60_000;
    if (agora - item.criadaEm > limite) {
      tgPerguntasPendentes.delete(id);
      if (item.messageId) tgMsgParaOffer.delete(String(item.messageId));
    }
  }
}

function removerBotoesPerguntaTelegram(token, chatId, messageId) {
  if (!token || !chatId || !messageId) return;
  chamarTelegramApi(token, 'editMessageReplyMarkup', {
    chat_id: chatId,
    message_id: Number(messageId),
    reply_markup: { inline_keyboard: [] }
  }).catch(() => {});
}

function emitirAcaoSniperParaRenderer(offerId, aprovar) {
  if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
    win.webContents.send('telegram:acaoSniper', { offerId: String(offerId), aprovar: Boolean(aprovar) });
  }
}

async function concluirPerguntaSniperViaTelegram({ offerId, aprovar, token, chatId, replyToMessageId = null }) {
  const chaveId = String(offerId || '');
  const item = tgPerguntasPendentes.get(chaveId);
  if (!item || item.resolvida) return false;
  item.resolvida = true;
  item.criadaEm = Date.now();
  removerBotoesPerguntaTelegram(item.token || token, item.chatId || chatId, item.messageId);
  emitirAcaoSniperParaRenderer(chaveId, aprovar);
  const label = item.nome ? `${item.nome}${item.precoStr ? ` (${item.precoStr})` : ''}` : `#${chaveId}`;
  const msg = aprovar
    ? `✅ Compra autorizada! Enviando ordem de ${label} para o jogo.`
    : `❌ Oferta ignorada: ${label}.`;
  await enviarMensagemTelegramApi(token, chatId, msg, replyToMessageId ? { reply_to_message_id: Number(replyToMessageId) } : {});
  return true;
}

async function processarAtualizacaoTelegram(upd, token, chatId) {
  if (!upd || typeof upd !== 'object') return;
  limparPerguntasExpiradasTelegram();

  if (upd.callback_query) {
    const q = upd.callback_query;
    const chatOrigem = q.message?.chat?.id;
    const data = String(q.data || '');
    if (chatOrigem != null && String(chatOrigem) !== String(chatId)) return;
    if (!data.startsWith('sniper_ok:') && !data.startsWith('sniper_no:')) return;
    const aprovar = data.startsWith('sniper_ok:');
    const offerId = data.slice(aprovar ? 'sniper_ok:'.length : 'sniper_no:'.length);
    const ok = await concluirPerguntaSniperViaTelegram({
      offerId,
      aprovar,
      token,
      chatId,
      replyToMessageId: q.message?.message_id || null
    });
    await chamarTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: q.id,
      text: ok ? (aprovar ? '✅ Comprando no jogo!' : '❌ Oferta ignorada.') : 'Esta oferta já foi finalizada.'
    });
    if (!ok && q.message?.message_id) {
      removerBotoesPerguntaTelegram(token, chatId, q.message.message_id);
    }
    return;
  }

  const msg = upd.message;
  if (!msg || !msg.text || msg.from?.is_bot) return;
  if (String(msg.chat?.id) !== String(chatId)) return;

  const comando = interpretarRespostaSniperTelegram(msg.text);
  if (!comando) return;
  const aprovar = comando === 'comprar';

  let offerIdAlvo = null;
  if (msg.reply_to_message?.message_id != null) {
    offerIdAlvo = tgMsgParaOffer.get(String(msg.reply_to_message.message_id)) || null;
  }
  if (!offerIdAlvo) {
    const agora = Date.now();
    for (const item of [...tgPerguntasPendentes.values()].reverse()) {
      if (!item.resolvida && agora - item.criadaEm <= 15 * 60_000) {
        offerIdAlvo = item.offerId;
        break;
      }
    }
  }

  if (!offerIdAlvo) {
    await enviarMensagemTelegramApi(token, chatId, 'ℹ️ Nenhuma oferta do Sniper aguardando aprovação no momento.', {
      reply_to_message_id: msg.message_id
    });
    return;
  }

  const ok = await concluirPerguntaSniperViaTelegram({
    offerId: offerIdAlvo,
    aprovar,
    token,
    chatId,
    replyToMessageId: msg.message_id
  });
  if (!ok) {
    await enviarMensagemTelegramApi(token, chatId, 'ℹ️ Esta oferta já foi finalizada ou removida.', {
      reply_to_message_id: msg.message_id
    });
  }
}

async function executarLoopPollingTelegram(minhaChave, token, chatId) {
  tgEstadoPolling.rodando = true;
  let backoffMs = 2500;
  try {
    // Descarta fila antiga ao ligar para evitar que "sim" antigo dispare compra acidental
    const acInicial = new AbortController();
    tgEstadoPolling.abortController = acInicial;
    const dreno = await chamarTelegramApi(token, `getUpdates?timeout=0&limit=100&offset=${tgEstadoPolling.offset || 0}`, null, {
      signal: acInicial.signal
    });
    if (dreno.ok && Array.isArray(dreno.result) && dreno.result.length) {
      const ultimoId = dreno.result[dreno.result.length - 1]?.update_id;
      if (Number.isFinite(Number(ultimoId))) tgEstadoPolling.offset = Number(ultimoId) + 1;
    }

    while (tgEstadoPolling.ativo && !tgEstadoPolling.pausadoDeteccao && tgEstadoPolling.chave === minhaChave) {
      const ac = new AbortController();
      tgEstadoPolling.abortController = ac;
      const allowed = encodeURIComponent(JSON.stringify(['message', 'callback_query']));
      const r = await chamarTelegramApi(
        token,
        `getUpdates?timeout=25&limit=20&offset=${tgEstadoPolling.offset}&allowed_updates=${allowed}`,
        null,
        { signal: ac.signal }
      );
      if (r.abortado || !tgEstadoPolling.ativo || tgEstadoPolling.chave !== minhaChave) break;
      if (!r.ok) {
        const espera = r.status === 409 ? 6000 : backoffMs;
        backoffMs = Math.min(15000, Math.round(backoffMs * 1.5));
        await new Promise((res) => setTimeout(res, espera));
        continue;
      }
      backoffMs = 2500;
      const lista = Array.isArray(r.result) ? r.result : [];
      for (const upd of lista) {
        if (Number.isFinite(Number(upd?.update_id))) {
          tgEstadoPolling.offset = Math.max(tgEstadoPolling.offset, Number(upd.update_id) + 1);
        }
        await processarAtualizacaoTelegram(upd, token, chatId);
      }
    }
  } finally {
    tgEstadoPolling.abortController = null;
    tgEstadoPolling.rodando = false;
  }
}

function pararPollingTelegram() {
  tgEstadoPolling.ativo = false;
  tgEstadoPolling.chave = '';
  try { tgEstadoPolling.abortController?.abort(); } catch {}
  tgEstadoPolling.abortController = null;
}

function sincronizarPollingTelegram() {
  const tg = config?.telegram || {};
  const token = String(tg.token || '').trim();
  const chatId = String(tg.chatId || '').trim();
  const deveRodar = Boolean(tg.ativo && tg.aprovarSniperTelegram && token && chatId && !tgEstadoPolling.pausadoDeteccao);
  if (!deveRodar) {
    pararPollingTelegram();
    return;
  }
  const novaChave = `${token}|${chatId}`;
  if (tgEstadoPolling.ativo && tgEstadoPolling.chave === novaChave && tgEstadoPolling.rodando) return;
  if (tgEstadoPolling.chave !== novaChave) {
    pararPollingTelegram();
    tgEstadoPolling.offset = 0;
  }
  tgEstadoPolling.ativo = true;
  tgEstadoPolling.chave = novaChave;
  if (!tgEstadoPolling.rodando) {
    executarLoopPollingTelegram(novaChave, token, chatId).catch((err) => {
      console.warn('[Telegram] Erro no polling do bot:', err?.message || err);
    });
  }
}

ipcMain.handle('telegram:detectarChat', async (_e, token) => {
  const tk = String(token || '').trim();
  if (!tk) return { ok: false, motivo: 'Cole o Token do Bot antes de detectar.' };
  tgEstadoPolling.pausadoDeteccao = true;
  try { tgEstadoPolling.abortController?.abort(); } catch {}
  await new Promise((res) => setTimeout(res, 150));
  try {
    const r = await chamarTelegramApi(tk, 'getUpdates?limit=15');
    if (!r.ok) return { ok: false, motivo: r.motivo };
    const lista = Array.isArray(r.result) ? r.result : [];
    for (let k = lista.length - 1; k >= 0; k--) {
      const msg = lista[k]?.message || lista[k]?.channel_post || lista[k]?.my_chat_member;
      const chat = msg?.chat;
      if (chat && chat.id != null) {
        const titulo = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || String(chat.id);
        return { ok: true, chatId: String(chat.id), titulo, tipo: chat.type || 'private' };
      }
    }
    return { ok: false, motivo: 'Nenhuma mensagem encontrada. Mande /start para o bot (ou escreva no grupo com o bot) e tente de novo.' };
  } catch (err) {
    return { ok: false, motivo: err.message || 'Erro ao consultar Telegram' };
  } finally {
    tgEstadoPolling.pausadoDeteccao = false;
    sincronizarPollingTelegram();
  }
});

ipcMain.handle('telegram:enviar', async (_e, dados = {}) => {
  const tg = config?.telegram || {};
  const token = dados.token != null ? dados.token : tg.token;
  const chatId = dados.chatId != null ? dados.chatId : tg.chatId;
  return enviarMensagemTelegramApi(token, chatId, dados.texto || '');
});

ipcMain.handle('telegram:perguntarSniper', async (_e, dados = {}) => {
  const tg = config?.telegram || {};
  const token = String(dados.token != null ? dados.token : tg.token || '').trim();
  const chatId = String(dados.chatId != null ? dados.chatId : tg.chatId || '').trim();
  const offerId = String(dados.offerId || '').trim();
  if (!token || !chatId || !offerId || !dados.texto) return { ok: false, motivo: 'Dados incompletos.' };
  limparPerguntasExpiradasTelegram();
  const r = await enviarMensagemTelegramApi(token, chatId, dados.texto, {
    reply_markup: {
      inline_keyboard: [[
        { text: '✅ Comprar', callback_data: `sniper_ok:${offerId}` },
        { text: '❌ Ignorar', callback_data: `sniper_no:${offerId}` }
      ]]
    }
  });
  if (!r.ok) return r;
  tgPerguntasPendentes.set(offerId, {
    offerId,
    messageId: r.messageId,
    chatId,
    token,
    nome: String(dados.nome || ''),
    precoStr: String(dados.precoStr || ''),
    criadaEm: Date.now(),
    resolvida: false
  });
  if (r.messageId) tgMsgParaOffer.set(String(r.messageId), offerId);
  sincronizarPollingTelegram();
  return { ok: true, messageId: r.messageId };
});

ipcMain.handle('telegram:atualizarPerguntaSniper', async (_e, dados = {}) => {
  const offerId = String(dados.offerId || '').trim();
  const item = tgPerguntasPendentes.get(offerId);
  if (!item || item.resolvida) return { ok: false };
  item.resolvida = true;
  item.criadaEm = Date.now();
  removerBotoesPerguntaTelegram(item.token, item.chatId, item.messageId);
  return { ok: true };
});

ipcMain.handle('diagnostico:exportar', async (_e, extras = {}) => {
  try {
    let telemetriaDebug = null;
    const debugPath = path.join(app.getPath('userData'), 'telemetria-debug.json');
    if (fs.existsSync(debugPath)) {
      try {
        telemetriaDebug = JSON.parse(fs.readFileSync(debugPath, 'utf8'));
      } catch {
        telemetriaDebug = { erroLeitura: 'Arquivo telemetria-debug.json inválido.' };
      }
    }
    const pacote = diagnostico.montarPacoteDiagnostico({
      versao: app.getVersion(),
      config: config || DEFAULT_CONFIG,
      telemetriaDebug,
      logsContas: Array.isArray(extras?.logsContas) ? extras.logsContas : [],
      resumoContas: Array.isArray(extras?.resumoContas) ? extras.resumoContas : []
    });
    const nomePadrao = `pokeidle-central-diagnostico-v${app.getVersion()}.json`;
    const r = await dialog.showSaveDialog(win, {
      title: 'Exportar Diagnóstico do PokéIdle Central',
      defaultPath: path.join(app.getPath('downloads'), nomePadrao),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false, cancelado: true };
    fs.writeFileSync(r.filePath, JSON.stringify(pacote, null, 2), 'utf8');
    return { ok: true, caminho: r.filePath };
  } catch (err) {
    return { ok: false, motivo: err?.message || 'Erro ao exportar diagnóstico.' };
  }
});

async function limparCacheParticao(particao) {
  try {
    const ses = session.fromPartition(particao);
    await ses.clearCache();
    await ses.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
  } catch (err) {
    console.warn('[Main] Falha ao limpar cache da partição:', particao, err?.message || err);
  }
}

ipcMain.handle('conta:limparCache', async (_e, idx) => {
  const particao = GAME_PARTITIONS[Number(idx)];
  if (!particao) return false;
  await limparCacheParticao(particao);
  return true;
});

async function iniciarApp() {
  if (win && !win.isDestroyed()) return;
  config = loadConfig();
  historicoCompras = armazem.abrirArmazem(arquivoCache('historico-compras.json'), { limite: 2000 });
  historicoGlobal = armazem.abrirArmazem(arquivoCache('historico-global.json'), {
    limite: 5000, chave: 'id', filtrar: (x) => Number(x.em) >= Date.now() - DIA_MS
  });
  for (const p of GAME_PARTITIONS) {
    const ses = session.fromPartition(p);
    manterLoginAoFechar(ses);
    configurarSessaoChrome(ses);
  }
  await Promise.all(GAME_PARTITIONS.map(limparCacheParticao));
  createWindow();
  // Monitor com outra densidade (DPI) ou resolução: a escala Automática é recalculada.
  screen.on('display-metrics-changed', () => aplicarEscala());
  sessaoNavegador.iniciar(GAME_PARTITIONS, (recebido) => {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) win.webContents.send('navegador:sessao', recebido);
  });
  if (win && !win.isDestroyed()) atualizador.iniciar(win);
  // Carrega sprites em memória e só inicia preload se o minigame estiver configurado como ativo
  minigameVisual.carregarCacheDisco();
  if (config.minigame && config.minigame.ativo) {
    setTimeout(() => {
      minigameVisual.iniciarPreload(rendererDeSprites, () => janelaSprites);
    }, 5000);
  }
  sincronizarPollingTelegram();
}

app.whenReady().then(() => {
  if (!instanciaUnica) return;
  iniciarApp();
});

app.on('window-all-closed', () => app.quit());
