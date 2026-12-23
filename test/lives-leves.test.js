const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TWITCH_GQL_URL,
  KICK_API_URL,
  KICK_WS_URL,
  gerarUlid,
  codificarPayloadSpade,
  extrairMinutosRecompensa,
  classificarRecompensaPokeIdle,
  recompensaDisponivel,
  lerCredenciaisSessao,
  escolherMelhorRecompensa,
  criarMotorLivesLeves
} = require('../src/lives-leves');

test('gerarUlid gera string de 26 caracteres em Base32 Crockford ordenavel', () => {
  const u1 = gerarUlid(1_700_000_000_000, () => 0.1);
  const u2 = gerarUlid(1_700_000_060_000, () => 0.1);
  assert.equal(u1.length, 26);
  assert.equal(u2.length, 26);
  assert.match(u1, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.ok(u2 > u1);
});

test('codificarPayloadSpade codifica evento minute-watched em Base64 UTF-8', () => {
  const encoded = codificarPayloadSpade({
    channelId: '101',
    broadcastId: '202',
    userId: '303',
    login: 'biscoitao',
    game: 'Pokemon',
    gameId: '99'
  });
  const dec = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  assert.equal(dec[0].event, 'minute-watched');
  assert.equal(dec[0].properties.channel, 'biscoitao');
  assert.equal(dec[0].properties.channel_id, '101');
  assert.equal(dec[0].properties.broadcast_id, '202');
  assert.equal(dec[0].properties.user_id, '303');
  assert.equal(dec[0].properties.game, 'Pokemon');
});

test('classificarRecompensaPokeIdle e extrairMinutosRecompensa identificam XP, Captura e Shiny', () => {
  const rXp = { title: 'PokéIdle - Bonus XP (3h)', prompt: 'Ativa no PokeIdle', cost: 900, isEnabled: true };
  const rCap = { title: 'Bonus Captura', description: 'Para usar no PokeIdle (2 horas)', cost: 600, is_enabled: true };
  const rSh = { title: 'PokeIdle Secret Lure Shiny', prompt: '30 min', cost: 1200, isEnabled: true };
  const rOutro = { title: 'Hydrate 1h', prompt: 'Drink water', cost: 100, isEnabled: true };

  assert.equal(classificarRecompensaPokeIdle(rXp, 'twitch'), 'xp');
  assert.equal(extrairMinutosRecompensa(rXp), 180);

  assert.equal(classificarRecompensaPokeIdle(rCap, 'kick'), 'captura');
  assert.equal(extrairMinutosRecompensa(rCap), 120);

  assert.equal(classificarRecompensaPokeIdle(rSh, 'twitch'), 'shiny');
  assert.equal(extrairMinutosRecompensa(rSh), 30);

  assert.equal(classificarRecompensaPokeIdle(rOutro, 'twitch'), null);
  assert.equal(recompensaDisponivel({ ...rXp, isPaused: true }, 'twitch'), false);
  assert.equal(recompensaDisponivel({ ...rCap, is_paused: true }, 'kick'), false);
});

test('escolherMelhorRecompensa respeita meta de buffer e prioriza bonus mais urgente', () => {
  const agora = 1_700_000_000_000;
  const recompensas = [
    { id: '1', title: 'PokeIdle XP 1h', prompt: 'PokeIdle', cost: 300, isEnabled: true },
    { id: '2', title: 'PokeIdle XP 3h', prompt: 'PokeIdle', cost: 800, isEnabled: true },
    { id: '3', title: 'PokeIdle Captura 1h', prompt: 'PokeIdle', cost: 500, isEnabled: true }
  ];

  // XP já tem 200min (acima da meta 180min), Captura tem 0min -> deve pegar Captura
  const e1 = escolherMelhorRecompensa(recompensas, {
    tiposPreferidos: ['xp', 'captura'],
    saldo: 1000,
    plataforma: 'twitch',
    modoMeta: 'buffer',
    metaMin: 180,
    buffsConta: { skew: 0, twitch: { xp: agora + 200 * 60_000, captura: 0 }, otimista: {} },
    agora
  });
  assert.equal(e1.tipo, 'captura');
  assert.equal(e1.recompensa.id, '3');

  // Déficit grande em XP com saldo suficiente -> pega 3h
  const e2 = escolherMelhorRecompensa(recompensas, {
    tiposPreferidos: ['xp'],
    saldo: 1000,
    plataforma: 'twitch',
    modoMeta: 'buffer',
    metaMin: 240,
    buffsConta: { skew: 0, twitch: { xp: 0 }, otimista: {} },
    agora
  });
  assert.equal(e2.recompensa.id, '2');

  // Todos acima da meta -> não gasta pontos
  const e3 = escolherMelhorRecompensa(recompensas, {
    tiposPreferidos: ['xp', 'captura'],
    saldo: 5000,
    plataforma: 'twitch',
    modoMeta: 'buffer',
    metaMin: 180,
    buffsConta: { skew: 0, twitch: { xp: agora + 240 * 60_000, captura: agora + 200 * 60_000 }, otimista: {} },
    agora
  });
  assert.equal(e3.recompensa, null);
  assert.match(e3.motivo, /já atingida/);
});

test('lerCredenciaisSessao extrai tokens Twitch e Kick dos cookies da sessao', async () => {
  const sesMock = {
    cookies: {
      async get({ domain }) {
        if (domain === 'twitch.tv') {
          return [
            { name: 'auth-token', value: 'tw_secret_123' },
            { name: 'unique_id', value: 'dev_abc' },
            { name: 'login', value: 'treinador1' }
          ];
        }
        return [{ name: 'session_token', value: '999%7Ckick_bearer_xyz' }];
      }
    }
  };
  const creds = await lerCredenciaisSessao(sesMock);
  assert.equal(creds.twitchToken, 'tw_secret_123');
  assert.equal(creds.twitchDeviceId, 'dev_abc');
  assert.equal(creds.twitchLogin, 'treinador1');
  assert.equal(creds.kickToken, '999|kick_bearer_xyz');
});

test('motor leve Twitch consulta GQL, coleta bau +50, envia Spade e resgata bonus PokeIdle', async () => {
  const chamadas = [];
  const agora = 1_700_000_000_000;
  const fetchMock = async (url, opts = {}) => {
    chamadas.push({ url, opts });
    if (url === TWITCH_GQL_URL) {
      const body = JSON.parse(opts.body);
      if (body.query.includes('claimCommunityPoints')) {
        return { ok: true, status: 200, async json() { return { data: { claimCommunityPoints: { claim: { id: 'claim_1' } } } }; } };
      }
      if (body.query.includes('redeemCommunityPointsCustomReward')) {
        return { ok: true, status: 200, async json() { return { data: { redeemCommunityPointsCustomReward: { redemption: { id: 'red_1' } } } }; } };
      }
      if (body.operationName === 'PlaybackAccessToken') {
        return { ok: false, status: 404, async json() { return {}; } };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            data: {
              currentUser: { id: 'u99', login: 'treinador1' },
              user: {
                id: 'c10',
                stream: { id: 'b55', viewersCount: 320, game: { id: 'g1', name: 'Pokemon' } },
                channel: {
                  self: { communityPoints: { balance: 1000, availableClaim: { id: 'claim_1' } } },
                  communityPointsSettings: {
                    customRewards: [
                      { id: 'rew_xp', title: 'PokeIdle XP 3h', prompt: 'Bonus PokeIdle', cost: 600, isEnabled: true, isPaused: false, isInStock: true }
                    ]
                  }
                }
              }
            }
          };
        }
      };
    }
    if (url === 'https://www.twitch.tv/biscoitao') {
      return { ok: true, status: 200, async text() { return '{"spade_url":"https://spade.twitch.test/track"}'; } };
    }
    if (url === 'https://spade.twitch.test/track') {
      return { ok: true, status: 204, async text() { return ''; } };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const motor = criarMotorLivesLeves({
    agoraFn: () => agora,
    fetchFn: fetchMock,
    getSession: () => ({
      cookies: {
        async get({ domain }) {
          if (domain === 'twitch.tv') return [{ name: 'auth-token', value: 'tok_tw' }, { name: 'unique_id', value: 'dev1' }];
          return [];
        }
      }
    })
  });

  const est = await motor.iniciar(0, {
    twitch: ['biscoitao'],
    kick: [],
    config: { autoBau: true, autoRecompensa: true, bonusTipos: ['xp'], metaHoras: 3, modoMeta: 'buffer' }
  });
  motor.pararTodos();

  const ch = est.status.twitch.biscoitao;
  assert.equal(ch.aoVivo, true);
  assert.equal(ch.bausColetados, 1);
  assert.equal(ch.minutosAssistidos, 1);
  assert.equal(ch.resgates, 1);
  assert.equal(ch.saldo, 450); // 1000 + 50 (bau) - 600 (resgate)
  assert.ok(chamadas.some((c) => c.url === 'https://spade.twitch.test/track'));
});

test('motor leve Twitch sinaliza precisaVisual quando IntegrityCheckFailed bloqueia bau', async () => {
  const fetchMock = async (url, opts = {}) => {
    if (url === TWITCH_GQL_URL) {
      const body = JSON.parse(opts.body);
      if (body.query.includes('claimCommunityPoints')) {
        return {
          ok: true,
          status: 200,
          async json() { return { errors: [{ extensions: { code: 'IntegrityCheckFailed' } }] }; }
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            data: {
              currentUser: { id: 'u99', login: 'treinador1' },
              user: {
                id: 'c10',
                stream: null,
                channel: {
                  self: { communityPoints: { balance: 200, availableClaim: { id: 'c_blocked' } } },
                  communityPointsSettings: { customRewards: [] }
                }
              }
            }
          };
        }
      };
    }
    return { ok: false, status: 404 };
  };

  const motor = criarMotorLivesLeves({
    fetchFn: fetchMock,
    getSession: () => ({
      cookies: {
        async get({ domain }) {
          return domain === 'twitch.tv' ? [{ name: 'auth-token', value: 'tok_tw' }] : [];
        }
      }
    })
  });

  const est = await motor.iniciar(0, {
    twitch: ['canalx'],
    config: { autoBau: true, autoRecompensa: false }
  });
  motor.pararTodos();

  assert.equal(est.status.twitch.canalx.bausColetados, 0);
  assert.equal(est.status.twitch.canalx.precisaVisual, true);
});

test('motor leve Kick conecta viewer WebSocket, envia tracking e resgata recompensa', async () => {
  const wsEnviados = [];
  let wsFechado = false;
  const fetchMock = async (url, opts = {}) => {
    if (url === `${KICK_API_URL}/api/v2/channels/yetz/info`) {
      return {
        ok: true,
        status: 200,
        async json() { return { id: 777, livestream: { id: 888, is_live: true } }; }
      };
    }
    if (url.startsWith('https://websockets.kick.com/viewer/v1/token')) {
      return { ok: true, status: 200, async json() { return { data: { token: 'ws_tok_1' } }; } };
    }
    if (url === `${KICK_API_URL}/api/v2/channels/yetz/points`) {
      return { ok: true, status: 200, async json() { return { data: { points: 900 } }; } };
    }
    if (url === `${KICK_API_URL}/api/v2/channels/yetz/rewards`) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            data: [
              { id: 'kr_1', title: 'PokeIdle Captura (1h)', description: 'Bonus PokeIdle', cost: 400, is_enabled: true, is_paused: false }
            ]
          };
        }
      };
    }
    if (url === `${KICK_API_URL}/api/v2/channels/yetz/rewards/kr_1/redeem`) {
      const b = JSON.parse(opts.body);
      assert.equal(b.transaction_id.length, 26);
      return { ok: true, status: 200, async json() { return { data: { id: 'ok' } }; } };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  let ultimoWsUrl = '';
  const createWsMock = (url) => {
    ultimoWsUrl = url;
    return {
      readyState: 1,
      send(msg) { wsEnviados.push(JSON.parse(msg)); },
      close() { wsFechado = true; this.readyState = 3; },
      addEventListener() {}
    };
  };

  const motor = criarMotorLivesLeves({
    fetchFn: fetchMock,
    createWebSocket: createWsMock,
    getSession: () => ({
      cookies: {
        async get({ domain }) {
          return domain === 'kick.com' ? [{ name: 'session_token', value: 'kk_tok' }] : [];
        }
      }
    })
  });

  const est = await motor.iniciar(0, {
    kick: ['yetz'],
    config: { autoRecompensa: true, bonusTipos: ['captura'], metaHoras: 3, modoMeta: 'buffer' }
  });

  const ch = est.status.kick.yetz;
  assert.equal(ch.aoVivo, true);
  assert.equal(ch.wsAberta, true);
  assert.equal(ch.resgates, 1);
  assert.equal(ch.saldo, 500);
  assert.equal(ultimoWsUrl, `${KICK_WS_URL}?token=ws_tok_1`);
  assert.ok(wsEnviados.some((m) => m.type === 'channel_handshake'));
  assert.ok(wsEnviados.some((m) => m.type === 'user_event' && m.data?.message?.name === 'tracking.user.watch.livestream'));

  motor.parar(0);
  assert.equal(wsFechado, true);
});
