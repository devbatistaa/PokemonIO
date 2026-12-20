const test = require('node:test');
const assert = require('node:assert/strict');
const {
  verificarTwitch,
  verificarKick,
  filtrarCanaisParaAbrir
} = require('../src/lives-online');

test('Lives Online: verificarTwitch identifica canais ao vivo, offline e inválidos via GQL', async () => {
  const fakeFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    assert.match(body.query, /c0: user\(login: "streamer_on"\)/);
    assert.match(body.query, /c1: user\(login: "streamer_off"\)/);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          c0: { id: '1', stream: { id: 's1', viewersCount: 342, type: 'live' } },
          c1: { id: '2', stream: null },
          c2: null
        }
      })
    };
  };

  const res = await verificarTwitch(['Streamer_On', 'streamer_off', 'naoexiste', 'invalido!@#'], fakeFetch);
  assert.deepEqual(res.streamer_on, { canal: 'streamer_on', online: true, viewers: 342 });
  assert.deepEqual(res.streamer_off, { canal: 'streamer_off', online: false, viewers: 0 });
  assert.deepEqual(res.naoexiste, { canal: 'naoexiste', online: false, viewers: 0 });
  assert.deepEqual(res['invalido!@#'], { canal: 'invalido!@#', online: false, viewers: 0 });
});

test('Lives Online: verificarTwitch retorna online=null se a API falhar', async () => {
  const res = await verificarTwitch(['canal_a'], async () => ({ ok: false, status: 503 }));
  assert.deepEqual(res.canal_a, { canal: 'canal_a', online: null, viewers: 0 });
});

test('Lives Online: verificarKick identifica canal ao vivo, offline, 404 e bloqueio 403', async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith('/vivo')) {
      return { ok: true, status: 200, json: async () => ({ livestream: { is_live: true, viewer_count: 120 } }) };
    }
    if (url.endsWith('/off')) {
      return { ok: true, status: 200, json: async () => ({ livestream: null }) };
    }
    if (url.endsWith('/sumiu')) {
      return { ok: false, status: 404 };
    }
    return { ok: false, status: 403 };
  };

  const res = await verificarKick(['vivo', 'off', 'sumiu', 'protegido'], fakeFetch);
  assert.deepEqual(res.vivo, { canal: 'vivo', online: true, viewers: 120 });
  assert.deepEqual(res.off, { canal: 'off', online: false, viewers: 0 });
  assert.deepEqual(res.sumiu, { canal: 'sumiu', online: false, viewers: 0 });
  assert.deepEqual(res.protegido, { canal: 'protegido', online: null, viewers: 0 });
});

test('Lives Online: filtrarCanaisParaAbrir separa ao vivo, offline e indeterminados com fallback do jogo', () => {
  const ver = {
    a: { online: true },
    b: { online: false },
    c: { online: null },
    d: { online: null },
    e: { online: null }
  };
  const jogo = {
    c: { aoVivo: true },
    d: { aoVivo: false }
  };
  const r = filtrarCanaisParaAbrir(['a', 'b', 'c', 'd', 'e'], ver, jogo);
  assert.deepEqual(r.abrir, ['a', 'c']);
  assert.deepEqual(r.offline, ['b', 'd']);
  assert.deepEqual(r.indeterminados, ['e']);
});
