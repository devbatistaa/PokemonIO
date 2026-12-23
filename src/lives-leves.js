// Motor leve de Lives (Twitch GQL/Spade + Kick API/WebSocket) sem <webview> de vídeo.
// Permite coletar pontos, baús +50 e bônus PokeIdle (XP, Captura, Shiny) consumindo mínima CPU/RAM.

const TWITCH_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const TWITCH_GQL_URL = 'https://gql.twitch.tv/gql';
const TWITCH_USHER_URL = 'https://usher.ttvnw.net';
const TWITCH_FALLBACK_SPADE = 'https://video-edge-c2a8bc.pdx01.abs.hls.ttvnw.net/v1/segment';
const TWITCH_PLAYBACK_HASH = 'ed230aa1e33e07eebb8928504583da78a5173989fadfb1ac94be06a04f3cdbe9';

const KICK_API_URL = 'https://kick.com';
const KICK_WS_API_URL = 'https://websockets.kick.com';
const KICK_WS_URL = 'wss://websockets.kick.com/viewer/v1/connect';
const KICK_CLIENT_TOKEN = 'e1393935a959b4020a4491574f6490129f678acdaa92760471263db43487f823';

const ULID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const TIPOS_BONUS = ['xp', 'captura', 'shiny'];
const CICLO_PADRAO_MS = 55_000;
const SPADE_CACHE_MS = 6 * 3600_000;
const RATE_LIMIT_BASE_MS = 60_000;
const RATE_LIMIT_MAX_MS = 10 * 60_000;
const KICK_INFO_CACHE_MS = 90_000;
const KICK_REWARDS_CACHE_MS = 5 * 60_000;

const REWARD_REGEX = {
  xp: /\bxp\b|\bexp\b|experi[eê]ncia/i,
  captura: /\bcaptur|\bcatch\b|taxa\s+de\s+captura/i,
  shiny: /\b(shiny|lure)\b/i
};

const QUERY_CANAL_TWITCH =
  'query($login:String!){currentUser{id login} user(login:$login){id stream{id viewersCount game{id name}} ' +
  'channel{self{communityPoints{balance availableClaim{id}}} ' +
  'communityPointsSettings{customRewards{id title prompt cost isEnabled isPaused isInStock cooldownExpiresAt}}}}}';

const QUERY_CANAL_TWITCH_SIMPLES =
  'query($login:String!){currentUser{id login} user(login:$login){id stream{id viewersCount game{id name}} ' +
  'channel{self{communityPoints{balance availableClaim{id}}}}}}';

/** Gera um ULID de 26 caracteres em Crockford Base32 (usado pela Kick em resgates). */
function gerarUlid(agora = Date.now(), rand = Math.random) {
  let t = Math.max(0, Math.floor(agora));
  let tempo = '';
  for (let i = 0; i < 10; i++) {
    tempo = ULID_ALPHABET[t % 32] + tempo;
    t = Math.floor(t / 32);
  }
  let aleatorio = '';
  for (let i = 0; i < 16; i++) {
    aleatorio += ULID_ALPHABET[Math.floor(rand() * 32) % 32];
  }
  return tempo + aleatorio;
}

/** Codifica payload minute-watched do Spade em Base64 UTF-8. */
function codificarPayloadSpade({ channelId, broadcastId, userId, login, game, gameId }) {
  const properties = {
    channel_id: String(channelId),
    broadcast_id: String(broadcastId),
    player: 'site',
    user_id: String(userId),
    live: true,
    channel: String(login),
    hidden: false,
    muted: false,
    volume: 0.5
  };
  if (game && gameId) {
    properties.game = String(game);
    properties.game_id = String(gameId);
  }
  return Buffer.from(JSON.stringify([{ event: 'minute-watched', properties }]), 'utf8').toString('base64');
}

/** Extrai duração em minutos de uma recompensa de live (padrão 60 min). */
function extrairMinutosRecompensa(recompensa) {
  const texto = `${recompensa?.title || ''} ${recompensa?.prompt || recompensa?.description || ''}`;
  const mHoras = texto.match(/\(?\s*(\d+)\s*h(?:rs?|oras?)?\s*\)?/i);
  if (mHoras) {
    const h = Number(mHoras[1]);
    if (h > 0) return h * 60;
  }
  const mMin = texto.match(/\(?\s*(\d+)\s*m(?:in(?:utos?)?)?\s*\)?/i);
  if (mMin) {
    const m = Number(mMin[1]);
    if (m > 0) return m;
  }
  return 60;
}

/** Classifica se uma recompensa pertence ao PokéIdle e qual bônus ativa. */
function classificarRecompensaPokeIdle(recompensa, plataforma = 'twitch') {
  if (!recompensa || typeof recompensa !== 'object') return null;
  const titulo = String(recompensa.title || '');
  const desc = String(plataforma === 'twitch' ? recompensa.prompt || '' : recompensa.description || '');
  const texto = `${titulo} ${desc}`;
  if (!/pokeidle/i.test(texto)) return null;
  for (const tipo of TIPOS_BONUS) {
    if (REWARD_REGEX[tipo].test(titulo) || REWARD_REGEX[tipo].test(texto)) return tipo;
  }
  return null;
}

/** Verifica se a recompensa está ativa, em estoque e fora de recarga. */
function recompensaDisponivel(recompensa, plataforma = 'twitch', agora = Date.now()) {
  if (!recompensa || typeof recompensa !== 'object') return false;
  if (!(Number(recompensa.cost) > 0)) return false;
  if (plataforma === 'twitch') {
    if (recompensa.isEnabled === false || recompensa.isPaused || recompensa.isInStock === false) return false;
    if (recompensa.cooldownExpiresAt) {
      const exp = Date.parse(recompensa.cooldownExpiresAt);
      if (Number.isFinite(exp) && exp > agora) return false;
    }
    return true;
  }
  if (recompensa.is_enabled === false || recompensa.is_paused) return false;
  return true;
}

/** Normaliza token da Kick vindo de cookie (decodificando %7C etc.). */
function normalizarTokenKick(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  try {
    if (/%[0-9a-f]{2}/i.test(s)) s = decodeURIComponent(s);
  } catch { /* mantém bruto */ }
  return s.replace(/^"+|"+$/g, '').trim();
}

/** Lê tokens de autenticação Twitch e Kick a partir da Electron Session da conta. */
async function lerCredenciaisSessao(ses) {
  const out = { twitchToken: '', twitchDeviceId: '', twitchLogin: '', kickToken: '' };
  if (!ses || !ses.cookies || typeof ses.cookies.get !== 'function') return out;
  try {
    const twCookies = await ses.cookies.get({ domain: 'twitch.tv' });
    for (const c of Array.isArray(twCookies) ? twCookies : []) {
      if (!c?.value) continue;
      if (c.name === 'auth-token' && !out.twitchToken) out.twitchToken = String(c.value).trim();
      else if (c.name === 'unique_id' && !out.twitchDeviceId) out.twitchDeviceId = String(c.value).trim();
      else if (c.name === 'login' && !out.twitchLogin) out.twitchLogin = String(c.value).trim();
    }
  } catch { /* ignora erro de leitura Twitch */ }
  try {
    const kkCookies = await ses.cookies.get({ domain: 'kick.com' });
    for (const c of Array.isArray(kkCookies) ? kkCookies : []) {
      if (!c?.value) continue;
      if (c.name === 'session_token' || c.name === 'kick_session') {
        const tok = normalizarTokenKick(c.value);
        if (tok && (!out.kickToken || c.name === 'session_token')) out.kickToken = tok;
      }
    }
  } catch { /* ignora erro de leitura Kick */ }
  return out;
}

/** Estima o relógio atual do servidor de jogo e os minutos restantes de um bônus específico. */
function calcularRestanteBonusMin(buffsConta, plataforma, tipo, agora = Date.now()) {
  if (!buffsConta || typeof buffsConta !== 'object') return 0;
  const skew = Number(buffsConta.skew) || 0;
  const agoraEst = agora - skew;
  let ate = 0;

  const bloco = buffsConta[plataforma];
  if (bloco && bloco[tipo] != null) ate = Math.max(ate, Number(bloco[tipo]) || 0);

  const otimista = buffsConta.otimista?.[plataforma]?.[tipo];
  if (otimista != null) ate = Math.max(ate, Number(otimista) || 0);

  if (!ate && Array.isArray(buffsConta.itens)) {
    for (const item of buffsConta.itens) {
      if (!item || !item.id) continue;
      const id = String(item.id);
      const bate =
        (plataforma === 'twitch' && tipo === 'xp' && id === 'twitch') ||
        (plataforma === 'kick' && tipo === 'xp' && id === 'kick') ||
        (plataforma === 'kick' && tipo === 'captura' && id === 'kickCaptura') ||
        (plataforma === 'kick' && tipo === 'shiny' && id === 'kickShiny');
      if (bate && Number(item.ate) > ate) ate = Number(item.ate);
    }
  }
  return Math.max(0, (ate - agoraEst) / 60_000);
}

/**
 * Escolhe a melhor recompensa PokeIdle disponível para resgate considerando os bônus desejados,
 * meta de horas ativas no jogo e saldo atual de pontos do canal.
 */
function escolherMelhorRecompensa(recompensas, opcoes = {}) {
  const {
    tiposPreferidos = ['xp'],
    saldo = 0,
    plataforma = 'twitch',
    modoMeta = 'buffer',
    metaMin = 180,
    buffsConta = null,
    agora = Date.now(),
    forcar = false
  } = opcoes;

  const tipos = (Array.isArray(tiposPreferidos) ? tiposPreferidos : [tiposPreferidos])
    .map((t) => String(t || '').trim().toLowerCase())
    .filter((t) => TIPOS_BONUS.includes(t));
  if (!tipos.length) return { recompensa: null, tipo: null, motivo: 'nenhum bônus selecionado' };

  const lista = Array.isArray(recompensas) ? recompensas : [];
  const disponiveis = [];
  for (const r of lista) {
    const tipo = classificarRecompensaPokeIdle(r, plataforma);
    if (!tipo || !tipos.includes(tipo)) continue;
    if (!recompensaDisponivel(r, plataforma, agora)) continue;
    disponiveis.push({ r, tipo, cost: Number(r.cost), minutos: extrairMinutosRecompensa(r) });
  }
  if (!disponiveis.length) return { recompensa: null, tipo: null, motivo: 'sem recompensa PokéIdle ativa' };

  const metaEfetiva = forcar
    ? Infinity
    : modoMeta === 'sempre'
      ? 24 * 60
      : modoMeta === 'acabar'
        ? 3
        : Math.max(15, Number(metaMin) || 180);

  // Ordena tipos desejados colocando primeiro os que estão com menos tempo restante (mais urgentes).
  const ordenados = [...tipos]
    .map((tipo, idx) => ({
      tipo,
      idx,
      restanteMin: calcularRestanteBonusMin(buffsConta, plataforma, tipo, agora)
    }))
    .sort((a, b) => {
      const precA = a.restanteMin < metaEfetiva ? 0 : 1;
      const precB = b.restanteMin < metaEfetiva ? 0 : 1;
      if (precA !== precB) return precA - precB;
      return a.restanteMin - b.restanteMin || a.idx - b.idx;
    });

  let menorFaltando = null;
  for (const alvo of ordenados) {
    if (alvo.restanteMin >= metaEfetiva) continue;
    const doTipo = disponiveis
      .filter((d) => d.tipo === alvo.tipo)
      .sort((a, b) => a.cost - b.cost);
    if (!doTipo.length) continue;

    const pagaveis = doTipo.filter((d) => d.cost <= saldo);
    if (pagaveis.length > 0) {
      // Quando há déficit grande e saldo permite, pega a maior duração dentro do déficit; senão, a mais barata.
      const deficit = Math.max(0, metaEfetiva - alvo.restanteMin);
      const dentroDeficit = Number.isFinite(deficit)
        ? pagaveis.filter((d) => d.minutos <= deficit + 30)
        : [];
      const escolhida = dentroDeficit.length > 0
        ? dentroDeficit[dentroDeficit.length - 1]
        : pagaveis[0];
      return {
        recompensa: escolhida.r,
        tipo: alvo.tipo,
        duracaoMin: escolhida.minutos,
        motivo: ''
      };
    }

    const maisBarata = doTipo[0];
    const falta = Math.max(0, maisBarata.cost - saldo);
    if (!menorFaltando || falta < menorFaltando.falta) {
      menorFaltando = { falta, tipo: alvo.tipo, cost: maisBarata.cost };
    }
  }

  if (menorFaltando) {
    return {
      recompensa: null,
      tipo: menorFaltando.tipo,
      motivo: `Faltam ${menorFaltando.falta} pts para ${menorFaltando.tipo.toUpperCase()}`
    };
  }
  return { recompensa: null, tipo: null, motivo: 'meta de bônus já atingida' };
}

function parseRetryAfterMs(headerVal, agora = Date.now()) {
  if (headerVal == null) return null;
  const raw = String(headerVal).trim();
  if (!raw) return null;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Math.ceil(Number(raw) * 1000);
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? Math.max(0, parsed - agora) : null;
}

function headersKick(token) {
  return {
    Accept: 'application/json',
    Origin: 'https://kick.com',
    Referer: 'https://kick.com/',
    'x-app-platform': 'web',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

function enviarWsJson(ws, obj) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
    return true;
  }
  return false;
}

function normalizarListaCanais(lista) {
  const out = [];
  const vistos = new Set();
  for (const raw of Array.isArray(lista) ? lista : []) {
    const ch = String(raw || '').trim().toLowerCase();
    if (!ch || vistos.has(ch)) continue;
    vistos.add(ch);
    out.push(ch);
  }
  return out;
}

/**
 * Cria o motor central do Modo Leve de Lives (Twitch + Kick) para múltiplas contas.
 */
function criarMotorLivesLeves(deps = {}) {
  const getSession = deps.getSession || (() => null);
  const createWebSocket = deps.createWebSocket || (typeof WebSocket === 'function' ? (u) => new WebSocket(u) : null);
  const onEstado = typeof deps.onEstado === 'function' ? deps.onEstado : () => {};
  const agoraFn = deps.agoraFn || (() => Date.now());
  const cicloMs = Math.max(15_000, Number(deps.intervaloCicloMs) || CICLO_PADRAO_MS);
  const logger = deps.logger || (() => {});

  const rateLimit = {
    twitch: { blockedUntil: 0, consecutive: 0 },
    kick: { blockedUntil: 0, consecutive: 0 }
  };
  let spadeCache = { url: '', expiraEm: 0 };
  const kickInfoCache = new Map();
  const kickRewardsCache = new Map();
  const contas = new Map();
  let emissorAgendado = null;

  function usarFetch(contaIdx) {
    if (typeof deps.fetchFn === 'function') return deps.fetchFn;
    const ses = getSession(contaIdx);
    if (ses && typeof ses.fetch === 'function') return ses.fetch.bind(ses);
    return fetch;
  }

  function registrarRateLimit(plataforma, headerRetryAfter) {
    const b = rateLimit[plataforma];
    if (!b) return 0;
    const agora = agoraFn();
    b.consecutive += 1;
    const parsed = parseRetryAfterMs(headerRetryAfter, agora);
    const espera = parsed != null
      ? Math.min(RATE_LIMIT_MAX_MS, Math.max(15_000, parsed))
      : Math.min(RATE_LIMIT_MAX_MS, RATE_LIMIT_BASE_MS * (2 ** Math.min(3, b.consecutive - 1)));
    b.blockedUntil = agora + espera;
    return espera;
  }

  function limparRateLimit(plataforma) {
    const b = rateLimit[plataforma];
    if (!b) return;
    b.blockedUntil = 0;
    b.consecutive = 0;
  }

  function rateLimitAtivo(plataforma) {
    const b = rateLimit[plataforma];
    if (!b) return 0;
    return Math.max(0, b.blockedUntil - agoraFn());
  }

  function garantirEstadoCanal(stConta, plataforma, canal) {
    const mapa = stConta.status[plataforma];
    if (!mapa[canal]) {
      mapa[canal] = {
        canal,
        plataforma,
        aoVivo: null,
        saldo: null,
        ultimoPingEm: 0,
        wsAberta: false,
        minutosAssistidos: 0,
        bausColetados: 0,
        resgates: 0,
        ultimaAcao: '',
        observacao: '',
        erro: '',
        precisaVisual: false,
        recompensasPokeIdle: 0,
        atualizadoEm: 0
      };
    }
    return mapa[canal];
  }

  function garantirConta(contaIdx) {
    const idx = Number(contaIdx) || 0;
    if (!contas.has(idx)) {
      contas.set(idx, {
        contaIdx: idx,
        ativo: false,
        executando: false,
        canais: { twitch: [], kick: [] },
        config: { autoBau: true, autoRecompensa: true, bonusTipos: ['xp'], metaHoras: 3, modoMeta: 'buffer' },
        logado: { twitch: false, twitchUsuario: '', kick: false },
        buffsConta: { twitch: {}, kick: {}, skew: 0, otimista: { twitch: {}, kick: {} }, itens: [] },
        status: { twitch: {}, kick: {} },
        twitchLastPing: new Map(),
        twitchHlsCache: new Map(),
        twitchSeenSegs: new Set(),
        twitchClaimConfirmados: new Set(),
        twitchClaimRetryAt: new Map(),
        twitchRedeemCooldownAt: 0,
        kickSockets: new Map(),
        timerCiclo: null,
        timerKickWs: null
      });
    }
    return contas.get(idx);
  }

  function agendarEmissao() {
    if (emissorAgendado) return;
    emissorAgendado = setTimeout(() => {
      emissorAgendado = null;
      try {
        onEstado(obterEstado());
      } catch { /* ignora erro de ouvinte */ }
    }, 80);
    if (emissorAgendado.unref) emissorAgendado.unref();
  }

  async function chamadaTwitchGql(contaIdx, { token, deviceId }, body) {
    const rlRest = rateLimitAtivo('twitch');
    if (rlRest > 0) return { erro: `Limite Twitch (${Math.ceil(rlRest / 1000)}s)`, rateLimited: true };

    const headers = {
      'Client-Id': TWITCH_CLIENT_ID,
      'Content-Type': 'text/plain;charset=UTF-8'
    };
    if (token) headers.Authorization = `OAuth ${token}`;
    if (deviceId) headers['X-Device-Id'] = deviceId;

    try {
      const res = await usarFetch(contaIdx)(TWITCH_GQL_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000)
      });
      if (res.status === 429) {
        const espera = registrarRateLimit('twitch', res.headers?.get?.('retry-after'));
        return { erro: `Twitch 429 (aguardando ${Math.ceil(espera / 1000)}s)`, rateLimited: true };
      }
      if (!res.ok) return { erro: `Twitch HTTP ${res.status}` };
      limparRateLimit('twitch');
      const json = await res.json().catch(() => null);
      if (!json) return { erro: 'Resposta GQL inválida' };
      const integrity = (json.errors || []).some((e) => /integrity/i.test(e?.extensions?.code || e?.message || ''));
      if (integrity) return { ...json, integrityFailed: true };
      return json;
    } catch (e) {
      return { erro: e?.message || 'Falha de rede Twitch' };
    }
  }

  async function descobrirSpadeUrl(contaIdx, login) {
    const agora = agoraFn();
    if (spadeCache.url && agora < spadeCache.expiraEm) return spadeCache.url;
    try {
      const f = usarFetch(contaIdx);
      const res = await f(`https://www.twitch.tv/${encodeURIComponent(login)}`, {
        method: 'GET',
        signal: AbortSignal.timeout(8000)
      });
      if (res.ok) {
        const html = await res.text();
        const direto = html.match(/"spade_url"\s*:\s*"(.*?)"/);
        if (direto) {
          const url = direto[1].replace(/\\\//g, '/');
          spadeCache = { url, expiraEm: agora + SPADE_CACHE_MS };
          return url;
        }
        const cfgMatch = html.match(/(https?:\/\/[^"'\s]+\/config\/settings[^"'\s]*?\.js)/);
        if (cfgMatch) {
          const cfgRes = await f(cfgMatch[1], { method: 'GET', signal: AbortSignal.timeout(8000) });
          if (cfgRes.ok) {
            const js = await cfgRes.text();
            const spadeMatch = js.match(/"spade_url"\s*:\s*"(.*?)"/);
            if (spadeMatch) {
              const url = spadeMatch[1].replace(/\\\//g, '/');
              spadeCache = { url, expiraEm: agora + SPADE_CACHE_MS };
              return url;
            }
          }
        }
      }
    } catch { /* usa fallback */ }
    spadeCache = { url: TWITCH_FALLBACK_SPADE, expiraEm: agora + 15 * 60_000 };
    return TWITCH_FALLBACK_SPADE;
  }

  async function tocarSegmentoHlsTwitch(stConta, creds, login) {
    try {
      const agora = agoraFn();
      const cache = stConta.twitchHlsCache.get(login);
      let playlistUri = cache && agora - cache.em < 5 * 60_000 ? cache.uri : '';
      const f = usarFetch(stConta.contaIdx);

      if (!playlistUri) {
        const tokRes = await chamadaTwitchGql(stConta.contaIdx, creds, {
          operationName: 'PlaybackAccessToken',
          variables: { login, isLive: true, isVod: false, vodID: '', playerType: 'site', platform: 'web' },
          extensions: { persistedQuery: { version: 1, sha256Hash: TWITCH_PLAYBACK_HASH } }
        });
        const acc = tokRes?.data?.streamPlaybackAccessToken;
        if (!acc?.value || !acc?.signature) return false;
        const masterUrl =
          `${TWITCH_USHER_URL}/api/channel/hls/${encodeURIComponent(login)}.m3u8` +
          `?sig=${encodeURIComponent(acc.signature)}&token=${encodeURIComponent(acc.value)}` +
          `&allow_source=true&allow_audio_only=true&player=twitchweb&type=any&p=${Math.floor(Math.random() * 9_000_000) + 1_000_000}`;
        const mRes = await f(masterUrl, { method: 'GET', signal: AbortSignal.timeout(7000) });
        if (!mRes.ok) return false;
        const linhas = (await mRes.text()).replace(/\r\n/g, '\n').split('\n');
        let menorBw = Infinity;
        for (let i = 0; i < linhas.length; i++) {
          if (!linhas[i].startsWith('#EXT-X-STREAM-INF:')) continue;
          const uri = linhas[i + 1]?.trim();
          if (!uri || uri.startsWith('#')) continue;
          const bwM = linhas[i].match(/BANDWIDTH=(\d+)/);
          const bw = bwM ? Number(bwM[1]) : Infinity;
          if (bw < menorBw || !playlistUri) {
            menorBw = bw;
            playlistUri = new URL(uri, masterUrl).toString();
          }
        }
        if (!playlistUri) return false;
        stConta.twitchHlsCache.set(login, { em: agora, uri: playlistUri });
      }

      const pRes = await f(playlistUri, { method: 'GET', signal: AbortSignal.timeout(7000) });
      if (!pRes.ok) {
        stConta.twitchHlsCache.delete(login);
        return false;
      }
      const segs = (await pRes.text()).replace(/\r\n/g, '\n').split('\n').filter((l) => l && !l.startsWith('#'));
      const ultimo = segs[segs.length - 1];
      if (!ultimo) return false;
      const segUrl = new URL(ultimo, playlistUri).toString();
      if (stConta.twitchSeenSegs.has(segUrl)) return true;
      const hRes = await f(segUrl, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      if (hRes.ok) {
        if (stConta.twitchSeenSegs.size >= 120) stConta.twitchSeenSegs.clear();
        stConta.twitchSeenSegs.add(segUrl);
      }
      return Boolean(hRes.ok);
    } catch {
      return false;
    }
  }

  async function executarPassoTwitch(stConta, login, creds, opcoes = {}) {
    const canal = String(login || '').trim().toLowerCase();
    const st = garantirEstadoCanal(stConta, 'twitch', canal);
    const agora = agoraFn();
    const token = creds.twitchToken;
    const deviceId = creds.twitchDeviceId;

    let res = await chamadaTwitchGql(stConta.contaIdx, { token, deviceId }, {
      query: QUERY_CANAL_TWITCH,
      variables: { login: canal }
    });
    if ((!res?.data?.user && res?.errors?.length) || res?.integrityFailed) {
      const simples = await chamadaTwitchGql(stConta.contaIdx, { token, deviceId }, {
        query: QUERY_CANAL_TWITCH_SIMPLES,
        variables: { login: canal }
      });
      if (simples?.data?.user) res = simples;
    }

    if (res?.erro) {
      st.erro = res.erro;
      st.atualizadoEm = agora;
      return st;
    }
    const user = res?.data?.user;
    if (!user?.id) {
      st.erro = res?.errors?.[0]?.message || 'canal não encontrado';
      st.atualizadoEm = agora;
      return st;
    }

    const userId = res?.data?.currentUser?.id || null;
    const channelId = user.id;
    const stream = user.stream;
    const broadcastId = stream?.id || null;
    const cp = user.channel?.self?.communityPoints;
    const recompensas = user.channel?.communityPointsSettings?.customRewards || [];

    st.aoVivo = Boolean(broadcastId);
    st.erro = token && !userId ? 'sessão Twitch não reconhecida' : '';
    st.precisaVisual = Boolean(token && !userId);
    let saldo = typeof cp?.balance === 'number' ? cp.balance : null;
    if (saldo !== null) st.saldo = saldo;
    st.recompensasPokeIdle = recompensas.filter((r) => classificarRecompensaPokeIdle(r, 'twitch')).length;

    // 1) Coletar caixinha +50 pts
    const claimId = cp?.availableClaim?.id;
    const retryClaim = stConta.twitchClaimRetryAt.get(canal) || 0;
    if (stConta.config.autoBau && token && claimId && !stConta.twitchClaimConfirmados.has(claimId) && agora >= retryClaim) {
      const claimRes = await chamadaTwitchGql(stConta.contaIdx, { token, deviceId }, {
        query: 'mutation($i:ClaimCommunityPointsInput!){claimCommunityPoints(input:$i){claim{id}}}',
        variables: { i: { channelID: channelId, claimID: claimId } }
      });
      const claimData = claimRes?.data?.claimCommunityPoints;
      if (claimData?.claim?.id && !claimRes?.integrityFailed && !claimRes?.erro) {
        stConta.twitchClaimConfirmados.add(claimId);
        if (stConta.twitchClaimConfirmados.size > 150) {
          const primeiro = stConta.twitchClaimConfirmados.values().next().value;
          stConta.twitchClaimConfirmados.delete(primeiro);
        }
        st.bausColetados += 1;
        st.ultimaAcao = 'Baú +50 coletado';
        if (saldo !== null) {
          saldo += 50;
          st.saldo = saldo;
        }
        st.precisaVisual = false;
      } else {
        const codigoErro = claimRes?.integrityFailed
          ? 'IntegrityCheckFailed'
          : (claimData?.error?.code || claimRes?.errors?.[0]?.message || claimRes?.erro || 'falha no baú');
        if (/integrity/i.test(String(codigoErro))) {
          st.precisaVisual = true;
          st.observacao = 'Twitch pediu verificação visual no baú';
          stConta.twitchClaimRetryAt.set(canal, agora + 20 * 60_000);
        } else {
          stConta.twitchClaimRetryAt.set(canal, agora + 60_000);
        }
      }
    }

    // 2) Enviar ping Spade (minute-watched) + optional touch HLS segment
    const ultimoPing = stConta.twitchLastPing.get(canal) || 0;
    if (broadcastId && userId && (opcoes.forcar || agora - ultimoPing >= 48_000)) {
      try {
        const spadeUrl = await descobrirSpadeUrl(stConta.contaIdx, canal);
        const encoded = codificarPayloadSpade({
          channelId,
          broadcastId,
          userId,
          login: canal,
          game: stream?.game?.name || '',
          gameId: stream?.game?.id || ''
        });
        const pRes = await usarFetch(stConta.contaIdx)(spadeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(encoded)}`,
          signal: AbortSignal.timeout(8000)
        });
        if (pRes.ok) {
          stConta.twitchLastPing.set(canal, agora);
          st.ultimoPingEm = agora;
          st.minutosAssistidos += 1;
          await tocarSegmentoHlsTwitch(stConta, { token, deviceId }, canal);
        }
      } catch { /* retry no próximo ciclo */ }
    }

    // 3) Auto-resgatar recompensa PokéIdle se saldo + meta justificarem
    const querResgatar = opcoes.resgatarAgora || stConta.config.autoRecompensa;
    if (querResgatar && token && saldo !== null && agora >= stConta.twitchRedeemCooldownAt) {
      const escolha = escolherMelhorRecompensa(recompensas, {
        tiposPreferidos: opcoes.tipos || stConta.config.bonusTipos,
        saldo,
        plataforma: 'twitch',
        modoMeta: stConta.config.modoMeta,
        metaMin: Number(stConta.config.metaHoras || 3) * 60,
        buffsConta: stConta.buffsConta,
        agora,
        forcar: Boolean(opcoes.resgatarAgora)
      });
      st.observacao = escolha.motivo || st.observacao;
      if (escolha.recompensa) {
        const txId = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
        const redRes = await chamadaTwitchGql(stConta.contaIdx, { token, deviceId }, {
          query: 'mutation($i:RedeemCommunityPointsCustomRewardInput!){redeemCommunityPointsCustomReward(input:$i){redemption{id} error{code}}}',
          variables: {
            i: {
              channelID: channelId,
              cost: escolha.recompensa.cost,
              prompt: escolha.recompensa.prompt ?? null,
              rewardID: escolha.recompensa.id,
              title: escolha.recompensa.title,
              transactionID: txId
            }
          }
        });
        const redData = redRes?.data?.redeemCommunityPointsCustomReward;
        if (redData?.redemption?.id && !redData?.error && !redRes?.integrityFailed && !redRes?.erro) {
          st.saldo = Math.max(0, saldo - escolha.recompensa.cost);
          st.resgates += 1;
          st.ultimaAcao = `Resgatou ${escolha.recompensa.title}`;
          st.observacao = '';
          const baseOtimista = Math.max(
            Number(stConta.buffsConta.otimista.twitch[escolha.tipo]) || 0,
            agora - (Number(stConta.buffsConta.skew) || 0)
          );
          stConta.buffsConta.otimista.twitch[escolha.tipo] = baseOtimista + (escolha.duracaoMin || 60) * 60_000;
          stConta.twitchRedeemCooldownAt = agora + 90_000;
        } else {
          const msgErro = redRes?.integrityFailed
            ? 'IntegrityCheckFailed'
            : (redData?.error?.code || redRes?.errors?.[0]?.message || redRes?.erro || 'erro no resgate');
          if (/integrity/i.test(String(msgErro))) {
            st.precisaVisual = true;
            st.observacao = 'Resgate bloqueado por checagem anti-robô (use Modo Visual)';
            stConta.twitchRedeemCooldownAt = agora + 15 * 60_000;
          } else {
            st.observacao = `Resgate falhou: ${msgErro}`;
            stConta.twitchRedeemCooldownAt = agora + 60_000;
          }
        }
      }
    }

    st.atualizadoEm = agoraFn();
    return st;
  }

  async function buscarInfoKick(contaIdx, slug, headers, forcar = false) {
    const agora = agoraFn();
    const cached = kickInfoCache.get(slug);
    if (!forcar && cached && agora - cached.em < KICK_INFO_CACHE_MS) return { ok: true, info: cached.data };
    const f = usarFetch(contaIdx);
    try {
      let res = await f(`${KICK_API_URL}/api/v2/channels/${encodeURIComponent(slug)}/info`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok && res.status !== 429 && res.status !== 401 && res.status !== 403) {
        res = await f(`${KICK_API_URL}/api/v2/channels/${encodeURIComponent(slug)}`, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(8000)
        });
      }
      if (res.status === 429) {
        const espera = registrarRateLimit('kick', res.headers?.get?.('retry-after'));
        return { ok: false, erro: `Kick 429 (${Math.ceil(espera / 1000)}s)` };
      }
      if (!res.ok) return { ok: false, erro: `Kick HTTP ${res.status}` };
      limparRateLimit('kick');
      const raw = await res.json().catch(() => null);
      const info = raw?.data && raw?.id == null ? raw.data : raw;
      kickInfoCache.set(slug, { em: agora, data: info });
      return { ok: true, info };
    } catch (e) {
      return { ok: false, erro: e?.message || 'Falha de rede Kick' };
    }
  }

  async function buscarRecompensasKick(contaIdx, slug, headers, forcar = false) {
    const agora = agoraFn();
    const cached = kickRewardsCache.get(slug);
    if (!forcar && cached && agora - cached.em < KICK_REWARDS_CACHE_MS) return cached.rewards;
    try {
      const res = await usarFetch(contaIdx)(`${KICK_API_URL}/api/v2/channels/${encodeURIComponent(slug)}/rewards`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (res.status === 429) {
        registrarRateLimit('kick', res.headers?.get?.('retry-after'));
        return cached?.rewards || [];
      }
      if (!res.ok) return cached?.rewards || [];
      const json = await res.json().catch(() => null);
      const rewards = Array.isArray(json?.data) ? json.data : [];
      kickRewardsCache.set(slug, { em: agora, rewards });
      return rewards;
    } catch {
      return cached?.rewards || [];
    }
  }

  function enviarEventosSocketKick(stConta, conn, forcar = false) {
    if (!conn?.ws || conn.ws.readyState !== 1) return false;
    const agora = agoraFn();
    if (forcar || agora - conn.lastHandshakeAt >= 15_000) {
      enviarWsJson(conn.ws, { type: 'channel_handshake', data: { message: { channelId: String(conn.channelId) } } });
      conn.lastHandshakeAt = agora;
    }
    if (forcar || agora - conn.lastPingAt >= 30_000) {
      enviarWsJson(conn.ws, { type: 'ping' });
      conn.lastPingAt = agora;
    }
    if (forcar || agora - conn.lastWatchAt >= 115_000) {
      const enviado = enviarWsJson(conn.ws, {
        type: 'user_event',
        data: {
          message: {
            name: 'tracking.user.watch.livestream',
            channel_id: conn.channelId,
            livestream_id: conn.livestreamId,
            vod_id: conn.vodId
          }
        }
      });
      if (enviado) {
        conn.lastWatchAt = agora;
        const st = garantirEstadoCanal(stConta, 'kick', conn.slug);
        st.ultimoPingEm = agora;
        st.minutosAssistidos += 2;
      }
    }
    return true;
  }

  function garantirTimerWsKick(stConta) {
    if (stConta.timerKickWs) return;
    stConta.timerKickWs = setInterval(() => {
      if (!stConta.ativo || stConta.kickSockets.size === 0) {
        clearInterval(stConta.timerKickWs);
        stConta.timerKickWs = null;
        return;
      }
      for (const [, conn] of stConta.kickSockets) enviarEventosSocketKick(stConta, conn, false);
    }, 15_000);
    if (stConta.timerKickWs.unref) stConta.timerKickWs.unref();
  }

  async function garantirSocketKick(stConta, slug, { token, channelId, livestreamId, vodId, forcar = false }) {
    if (!createWebSocket) return false;
    let conn = stConta.kickSockets.get(slug);
    const agora = agoraFn();
    const obsoleta = conn && (!conn.ws || conn.ws.readyState > 1 || conn.token !== token || (conn.ws.readyState === 0 && agora - conn.createdAt > 15_000));
    if (obsoleta) {
      try { conn.ws?.close?.(); } catch { /* ignore */ }
      stConta.kickSockets.delete(slug);
      conn = null;
    }
    if (!conn) {
      try {
        const tRes = await usarFetch(stConta.contaIdx)(`${KICK_WS_API_URL}/viewer/v1/token`, {
          method: 'GET',
          headers: { ...headersKick(token), 'X-CLIENT-TOKEN': KICK_CLIENT_TOKEN },
          signal: AbortSignal.timeout(8000)
        });
        if (!tRes.ok) return false;
        const tJson = await tRes.json().catch(() => null);
        const viewerToken = tJson?.data?.token;
        if (!viewerToken) return false;

        const ws = createWebSocket(`${KICK_WS_URL}?token=${encodeURIComponent(viewerToken)}`);
        conn = {
          slug,
          ws,
          token,
          createdAt: agora,
          channelId,
          livestreamId,
          vodId,
          lastHandshakeAt: 0,
          lastPingAt: 0,
          lastWatchAt: 0
        };
        stConta.kickSockets.set(slug, conn);
        const aoAbrir = () => {
          try {
            enviarEventosSocketKick(stConta, conn, true);
            const st = garantirEstadoCanal(stConta, 'kick', slug);
            st.wsAberta = true;
            agendarEmissao();
          } catch { /* ignore */ }
        };
        const aoFechar = () => {
          if (stConta.kickSockets.get(slug) === conn) stConta.kickSockets.delete(slug);
          const st = stConta.status.kick[slug];
          if (st) {
            st.wsAberta = false;
            agendarEmissao();
          }
        };
        if (typeof ws.addEventListener === 'function') {
          ws.addEventListener('open', aoAbrir);
          ws.addEventListener('close', aoFechar);
          ws.addEventListener('error', aoFechar);
        } else {
          ws.onopen = aoAbrir;
          ws.onclose = aoFechar;
          ws.onerror = aoFechar;
        }
      } catch {
        return false;
      }
    } else {
      conn.channelId = channelId;
      conn.livestreamId = livestreamId;
      conn.vodId = vodId;
    }
    garantirTimerWsKick(stConta);
    return enviarEventosSocketKick(stConta, conn, forcar);
  }

  async function executarPassoKick(stConta, rawSlug, creds, opcoes = {}) {
    const slug = String(rawSlug || '').trim().toLowerCase();
    const st = garantirEstadoCanal(stConta, 'kick', slug);
    const agora = agoraFn();
    const token = creds.kickToken;

    const rlRest = rateLimitAtivo('kick');
    if (rlRest > 0) {
      st.erro = `Limite Kick (${Math.ceil(rlRest / 1000)}s)`;
      st.atualizadoEm = agora;
      return st;
    }

    const headers = headersKick(token);
    const infoRes = await buscarInfoKick(stConta.contaIdx, slug, headers, Boolean(opcoes.forcar));
    if (!infoRes.ok || !infoRes.info) {
      st.erro = infoRes.erro || 'canal não encontrado na Kick';
      if (/403|401/.test(st.erro)) st.precisaVisual = true;
      st.atualizadoEm = agora;
      return st;
    }

    const info = infoRes.info;
    const channelId = info.id;
    const livestream = info.livestream;
    const aoVivo = Boolean(livestream && livestream.is_live !== false);
    st.aoVivo = aoVivo;
    st.erro = '';

    if (aoVivo && channelId) {
      await garantirSocketKick(stConta, slug, {
        token,
        channelId,
        livestreamId: livestream?.id || null,
        vodId: null,
        forcar: Boolean(opcoes.forcar)
      });
      const conn = stConta.kickSockets.get(slug);
      st.wsAberta = Boolean(conn?.ws && conn.ws.readyState === 1);
    } else {
      const conn = stConta.kickSockets.get(slug);
      if (conn) {
        try { conn.ws?.close?.(); } catch { /* ignore */ }
        stConta.kickSockets.delete(slug);
      }
      st.wsAberta = false;
    }

    if (!token) {
      st.observacao = 'Faça login na Kick pelo Modo Visual para coletar/resgatar pontos';
      st.precisaVisual = true;
      st.atualizadoEm = agoraFn();
      return st;
    }

    let pontos = null;
    try {
      const pRes = await usarFetch(stConta.contaIdx)(`${KICK_API_URL}/api/v2/channels/${encodeURIComponent(slug)}/points`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (pRes.status === 429) {
        const espera = registrarRateLimit('kick', pRes.headers?.get?.('retry-after'));
        st.erro = `Kick 429 (${Math.ceil(espera / 1000)}s)`;
        st.atualizadoEm = agoraFn();
        return st;
      }
      if (pRes.ok) {
        const pJson = await pRes.json().catch(() => null);
        if (typeof pJson?.data?.points === 'number') {
          pontos = pJson.data.points;
          st.saldo = pontos;
          st.precisaVisual = false;
        }
      } else if (pRes.status === 401 || pRes.status === 403) {
        st.erro = `Sessão Kick expirada (${pRes.status})`;
        st.precisaVisual = true;
      }
    } catch { /* falha silenciosa nos pontos */ }

    const rewards = await buscarRecompensasKick(stConta.contaIdx, slug, headers, Boolean(opcoes.resgatarAgora));
    st.recompensasPokeIdle = rewards.filter((r) => classificarRecompensaPokeIdle(r, 'kick')).length;

    const querResgatar = opcoes.resgatarAgora || stConta.config.autoRecompensa;
    if (querResgatar && typeof pontos === 'number') {
      const escolha = escolherMelhorRecompensa(rewards, {
        tiposPreferidos: opcoes.tipos || stConta.config.bonusTipos,
        saldo: pontos,
        plataforma: 'kick',
        modoMeta: stConta.config.modoMeta,
        metaMin: Number(stConta.config.metaHoras || 3) * 60,
        buffsConta: stConta.buffsConta,
        agora,
        forcar: Boolean(opcoes.resgatarAgora)
      });
      st.observacao = escolha.motivo || '';
      if (escolha.recompensa) {
        try {
          const rRes = await usarFetch(stConta.contaIdx)(
            `${KICK_API_URL}/api/v2/channels/${encodeURIComponent(slug)}/rewards/${encodeURIComponent(escolha.recompensa.id)}/redeem`,
            {
              method: 'POST',
              headers: { ...headers, 'Content-Type': 'application/json' },
              body: JSON.stringify({ transaction_id: gerarUlid(agora), message: '' }),
              signal: AbortSignal.timeout(8000)
            }
          );
          if (rRes.ok) {
            st.saldo = Math.max(0, pontos - escolha.recompensa.cost);
            st.resgates += 1;
            st.ultimaAcao = `Resgatou ${escolha.recompensa.title}`;
            st.observacao = '';
            const baseOtimista = Math.max(
              Number(stConta.buffsConta.otimista.kick[escolha.tipo]) || 0,
              agora - (Number(stConta.buffsConta.skew) || 0)
            );
            stConta.buffsConta.otimista.kick[escolha.tipo] = baseOtimista + (escolha.duracaoMin || 60) * 60_000;
          } else if (rRes.status === 429) {
            const espera = registrarRateLimit('kick', rRes.headers?.get?.('retry-after'));
            st.observacao = `Limite Kick (${Math.ceil(espera / 1000)}s)`;
          } else {
            st.observacao = `Resgate Kick HTTP ${rRes.status}`;
          }
        } catch (e) {
          st.observacao = e?.message || 'Falha ao resgatar na Kick';
        }
      }
    }

    st.atualizadoEm = agoraFn();
    return st;
  }

  async function executarCicloConta(contaIdx, opcoes = {}) {
    const stConta = garantirConta(contaIdx);
    if (stConta.executando && !opcoes.resgatarAgora) return obterEstadoConta(stConta);
    stConta.executando = true;
    try {
      const ses = getSession(stConta.contaIdx);
      const creds = await lerCredenciaisSessao(ses);
      stConta.logado = {
        twitch: Boolean(creds.twitchToken),
        twitchUsuario: creds.twitchLogin || '',
        kick: Boolean(creds.kickToken)
      };

      const listaTw = opcoes.plataforma === 'kick' ? [] : stConta.canais.twitch;
      const listaKk = opcoes.plataforma === 'twitch' ? [] : stConta.canais.kick;

      for (const ch of listaTw) {
        if (opcoes.canal && opcoes.canal !== ch) continue;
        if (!stConta.ativo && !opcoes.forcar && !opcoes.resgatarAgora) break;
        await executarPassoTwitch(stConta, ch, creds, opcoes);
      }
      for (const slug of listaKk) {
        if (opcoes.canal && opcoes.canal !== slug) continue;
        if (!stConta.ativo && !opcoes.forcar && !opcoes.resgatarAgora) break;
        await executarPassoKick(stConta, slug, creds, opcoes);
      }
      agendarEmissao();
    } catch (e) {
      logger(`Erro no ciclo leve conta ${contaIdx}: ${e?.message || e}`);
    } finally {
      stConta.executando = false;
    }
    return obterEstadoConta(stConta);
  }

  function limparCanaisInativos(stConta) {
    const setTw = new Set(stConta.canais.twitch);
    const setKk = new Set(stConta.canais.kick);
    for (const k of Object.keys(stConta.status.twitch)) if (!setTw.has(k)) delete stConta.status.twitch[k];
    for (const k of Object.keys(stConta.status.kick)) if (!setKk.has(k)) delete stConta.status.kick[k];
    for (const [slug, conn] of stConta.kickSockets) {
      if (!setKk.has(slug)) {
        try { conn.ws?.close?.(); } catch { /* ignore */ }
        stConta.kickSockets.delete(slug);
      }
    }
  }

  async function iniciar(contaIdx, { twitch = [], kick = [], config = {} } = {}) {
    const stConta = garantirConta(contaIdx);
    stConta.canais = {
      twitch: normalizarListaCanais(twitch),
      kick: normalizarListaCanais(kick)
    };
    stConta.config = {
      ...stConta.config,
      ...config,
      bonusTipos: Array.isArray(config.bonusTipos) && config.bonusTipos.length
        ? config.bonusTipos.filter((t) => TIPOS_BONUS.includes(t))
        : stConta.config.bonusTipos
    };
    limparCanaisInativos(stConta);
    stConta.ativo = stConta.canais.twitch.length > 0 || stConta.canais.kick.length > 0;

    if (stConta.timerCiclo) {
      clearInterval(stConta.timerCiclo);
      stConta.timerCiclo = null;
    }
    if (stConta.ativo) {
      stConta.timerCiclo = setInterval(() => {
        if (stConta.ativo) executarCicloConta(stConta.contaIdx);
      }, cicloMs);
      if (stConta.timerKickWs) {
        clearInterval(stConta.timerKickWs);
        stConta.timerKickWs = null;
      }
      if (stConta.timerCiclo.unref) stConta.timerCiclo.unref();
      await executarCicloConta(stConta.contaIdx, { forcar: true });
    } else {
      parar(stConta.contaIdx);
    }
    return obterEstadoConta(stConta);
  }

  function parar(contaIdx) {
    const stConta = garantirConta(contaIdx);
    stConta.ativo = false;
    if (stConta.timerCiclo) {
      clearInterval(stConta.timerCiclo);
      stConta.timerCiclo = null;
    }
    if (stConta.timerKickWs) {
      clearInterval(stConta.timerKickWs);
      stConta.timerKickWs = null;
    }
    for (const [, conn] of stConta.kickSockets) {
      try { conn.ws?.close?.(); } catch { /* ignore */ }
    }
    stConta.kickSockets.clear();
    for (const st of Object.values(stConta.status.kick)) st.wsAberta = false;
    agendarEmissao();
    return obterEstadoConta(stConta);
  }

  function pararTodos() {
    if (emissorAgendado) {
      clearTimeout(emissorAgendado);
      emissorAgendado = null;
    }
    for (const idx of contas.keys()) parar(idx);
  }

  function atualizarConfig(contaIdx, cfgParcial = {}) {
    const alvos = contaIdx == null ? [...contas.keys()] : [Number(contaIdx) || 0];
    for (const idx of alvos) {
      const stConta = garantirConta(idx);
      stConta.config = {
        ...stConta.config,
        ...cfgParcial,
        bonusTipos: Array.isArray(cfgParcial.bonusTipos) && cfgParcial.bonusTipos.length
          ? cfgParcial.bonusTipos.filter((t) => TIPOS_BONUS.includes(t))
          : stConta.config.bonusTipos
      };
    }
    agendarEmissao();
  }

  function atualizarBuffsJogo(contaIdx, buffs = {}) {
    const stConta = garantirConta(contaIdx);
    const agora = agoraFn();
    const agoraServidor = Number(buffs.agoraServidor) || 0;
    const skew = agoraServidor > 0 ? agora - agoraServidor : stConta.buffsConta.skew;
    stConta.buffsConta = {
      ...stConta.buffsConta,
      skew,
      itens: Array.isArray(buffs.itens) ? buffs.itens : stConta.buffsConta.itens,
      twitch: buffs.twitchBonus && typeof buffs.twitchBonus === 'object' ? { ...buffs.twitchBonus } : stConta.buffsConta.twitch,
      kick: buffs.kickBonus && typeof buffs.kickBonus === 'object' ? { ...buffs.kickBonus } : stConta.buffsConta.kick
    };
  }

  async function resgatarAgora(contaIdx, opcoes = {}) {
    return executarCicloConta(contaIdx, { ...opcoes, resgatarAgora: true, forcar: true });
  }

  function obterEstadoConta(stConta) {
    const canaisTw = Object.values(stConta.status.twitch);
    const canaisKk = Object.values(stConta.status.kick);
    const todos = [...canaisTw, ...canaisKk];
    return {
      contaIdx: stConta.contaIdx,
      ativo: stConta.ativo,
      canais: { twitch: [...stConta.canais.twitch], kick: [...stConta.canais.kick] },
      config: { ...stConta.config },
      logado: { ...stConta.logado },
      status: {
        twitch: { ...stConta.status.twitch },
        kick: { ...stConta.status.kick }
      },
      resumo: {
        totalCanais: todos.length,
        aoVivo: todos.filter((c) => c.aoVivo === true).length,
        bausColetados: todos.reduce((s, c) => s + (c.bausColetados || 0), 0),
        resgates: todos.reduce((s, c) => s + (c.resgates || 0), 0),
        minutosAssistidos: todos.reduce((s, c) => s + (c.minutosAssistidos || 0), 0)
      }
    };
  }

  function obterEstado() {
    const out = {};
    for (const [idx, stConta] of contas) out[idx] = obterEstadoConta(stConta);
    return out;
  }

  return {
    iniciar,
    parar,
    pararTodos,
    atualizarConfig,
    atualizarBuffsJogo,
    executarCicloConta,
    resgatarAgora,
    obterEstado
  };
}

module.exports = {
  TWITCH_CLIENT_ID,
  TWITCH_GQL_URL,
  KICK_API_URL,
  KICK_WS_URL,
  TIPOS_BONUS,
  gerarUlid,
  codificarPayloadSpade,
  extrairMinutosRecompensa,
  classificarRecompensaPokeIdle,
  recompensaDisponivel,
  lerCredenciaisSessao,
  calcularRestanteBonusMin,
  escolherMelhorRecompensa,
  criarMotorLivesLeves
};
