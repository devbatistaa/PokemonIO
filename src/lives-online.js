// Verifica em tempo real quais canais da Twitch e da Kick estão ao vivo antes de abrir webviews.

const TWITCH_GQL_URL = 'https://gql.twitch.tv/gql';
const TWITCH_WEB_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const KICK_API_V2 = 'https://kick.com/api/v2/channels/';
const REGEX_LOGIN_TWITCH = /^[a-z0-9_]{1,50}$/;
const REGEX_SLUG_KICK = /^[a-z0-9_-]{1,60}$/;

function normalizarLista(canais, regex) {
  const unicos = [];
  const vistos = new Set();
  for (const raw of Array.isArray(canais) ? canais : []) {
    const ch = String(raw || '').trim().toLowerCase();
    if (!ch || vistos.has(ch)) continue;
    vistos.add(ch);
    unicos.push({ canal: ch, valido: regex.test(ch) });
  }
  return unicos;
}

function interpretarRespostaTwitch(canaisLote, data) {
  const mapa = {};
  canaisLote.forEach((canal, idx) => {
    const usuario = data && data[`c${idx}`];
    if (!data || usuario === undefined) {
      mapa[canal] = { canal, online: null, viewers: 0 };
      return;
    }
    const stream = usuario && usuario.stream;
    const online = Boolean(stream && (stream.id || stream.type === 'live'));
    mapa[canal] = {
      canal,
      online,
      viewers: online ? (Number(stream.viewersCount) || 0) : 0
    };
  });
  return mapa;
}

async function verificarTwitch(canais, fetchFn = fetch) {
  const lista = normalizarLista(canais, REGEX_LOGIN_TWITCH);
  const resultado = {};
  const validos = [];
  for (const item of lista) {
    if (!item.valido) resultado[item.canal] = { canal: item.canal, online: false, viewers: 0 };
    else validos.push(item.canal);
  }
  if (!validos.length) return resultado;

  for (let i = 0; i < validos.length; i += 25) {
    const lote = validos.slice(i, i + 25);
    const campos = lote.map((c, idx) => `c${idx}: user(login: "${c}") { id stream { id viewersCount type } }`).join('\n');
    const query = `query {\n${campos}\n}`;
    try {
      const res = await fetchFn(TWITCH_GQL_URL, {
        method: 'POST',
        headers: {
          'Client-Id': TWITCH_WEB_CLIENT_ID,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(6500)
      });
      if (!res || !res.ok) {
        for (const c of lote) resultado[c] = { canal: c, online: null, viewers: 0 };
        continue;
      }
      const json = await res.json().catch(() => null);
      Object.assign(resultado, interpretarRespostaTwitch(lote, json && json.data));
    } catch {
      for (const c of lote) resultado[c] = { canal: c, online: null, viewers: 0 };
    }
  }
  return resultado;
}

function interpretarCanalKick(canal, statusHttp, json) {
  if (statusHttp === 404) return { canal, online: false, viewers: 0 };
  if (!json || typeof json !== 'object') return { canal, online: null, viewers: 0 };
  const live = json.livestream;
  if (live && live.is_live !== false) {
    return { canal, online: true, viewers: Number(live.viewer_count) || 0 };
  }
  return { canal, online: false, viewers: 0 };
}

async function verificarKick(canais, fetchFn = fetch) {
  const lista = normalizarLista(canais, REGEX_SLUG_KICK);
  const resultado = {};
  const validos = [];
  for (const item of lista) {
    if (!item.valido) resultado[item.canal] = { canal: item.canal, online: false, viewers: 0 };
    else validos.push(item.canal);
  }
  if (!validos.length) return resultado;

  const CONCORRENCIA = 5;
  for (let i = 0; i < validos.length; i += CONCORRENCIA) {
    const bloco = validos.slice(i, i + CONCORRENCIA);
    const respostas = await Promise.all(bloco.map(async (canal) => {
      try {
        const res = await fetchFn(`${KICK_API_V2}${encodeURIComponent(canal)}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(6500)
        });
        if (!res) return { canal, online: null, viewers: 0 };
        if (res.status === 404) return { canal, online: false, viewers: 0 };
        if (!res.ok) return { canal, online: null, viewers: 0 };
        const json = await res.json().catch(() => null);
        return interpretarCanalKick(canal, res.status, json);
      } catch {
        return { canal, online: null, viewers: 0 };
      }
    }));
    for (const r of respostas) resultado[r.canal] = r;
  }
  return resultado;
}

function filtrarCanaisParaAbrir(canaisSelecionados, mapaVerificado = {}, mapaJogo = {}) {
  const abrir = [];
  const offline = [];
  const indeterminados = [];
  const vistos = new Set();
  for (const raw of Array.isArray(canaisSelecionados) ? canaisSelecionados : []) {
    const canal = String(raw || '').trim().toLowerCase();
    if (!canal || vistos.has(canal)) continue;
    vistos.add(canal);
    const ver = mapaVerificado[canal];
    const jogo = mapaJogo[canal];
    if (ver && ver.online === true) {
      abrir.push(canal);
    } else if (ver && ver.online === false) {
      offline.push(canal);
    } else if (jogo && jogo.aoVivo === true) {
      abrir.push(canal);
    } else if (jogo && jogo.aoVivo === false) {
      offline.push(canal);
    } else {
      indeterminados.push(canal);
    }
  }
  return { abrir, offline, indeterminados };
}

module.exports = {
  verificarTwitch,
  verificarKick,
  interpretarRespostaTwitch,
  interpretarCanalKick,
  filtrarCanaisParaAbrir
};
