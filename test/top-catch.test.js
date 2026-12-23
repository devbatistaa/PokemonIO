const test = require('node:test');
const assert = require('node:assert/strict');

// Funções puras que espelham o motor do Top Catch
function obterSemanaBRT(timestamp = Date.now()) {
  const msOffset = -3 * 3600 * 1000;
  const brtDate = new Date(timestamp + msOffset);
  const day = brtDate.getUTCDay();
  const ano = brtDate.getUTCFullYear();
  const mes = brtDate.getUTCMonth();
  const dia = brtDate.getUTCDate();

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

function classificarEfetividadeTopCatch(h) {
  const pct4x = Number(h?.pct4x ?? 0);
  const pctSuperEfetivo = Number(h?.pctSuperEfetivo ?? 0);
  const efetividadeMax = Number(h?.efetividadeMax ?? 0);
  const vantagem = Number(h?.vantagem ?? 1);
  const tem4x = Boolean(h?.tem4x || pct4x > 0 || efetividadeMax >= 4);
  const tem2x = Boolean(!tem4x && (pctSuperEfetivo > 0 || efetividadeMax >= 2 || vantagem >= 2));
  const tier = tem4x ? 0 : (tem2x ? 1 : 2);
  return { tier, pct4x, pctSuperEfetivo, vantagem };
}

function filtrarEOrdenarHuntsTopCatch(hunts, regioesPermitidas, ordemRegiaoFn) {
  return hunts
    .filter((h) => {
      if (!h || !h.slug || h.slug === 'centro_pokemon') return false;
      if (!h.liberada) return false;
      const reg = h.regiao || 'kanto';
      if (!regioesPermitidas.includes(reg)) return false;
      return Array.isArray(h.especies) && h.especies.length > 0;
    })
    .sort((a, b) => {
      const diffNv = (Number(a.nivel) || 0) - (Number(b.nivel) || 0);
      if (diffNv !== 0) return diffNv;
      const efA = classificarEfetividadeTopCatch(a);
      const efB = classificarEfetividadeTopCatch(b);
      if (efA.tier !== efB.tier) return efA.tier - efB.tier;
      if (efB.pct4x !== efA.pct4x) return efB.pct4x - efA.pct4x;
      if (efB.pctSuperEfetivo !== efA.pctSuperEfetivo) return efB.pctSuperEfetivo - efA.pctSuperEfetivo;
      if (efB.vantagem !== efA.vantagem) return efB.vantagem - efA.vantagem;
      const regA = a.regiao || 'kanto';
      const regB = b.regiao || 'kanto';
      return ordemRegiaoFn(regA) - ordemRegiaoFn(regB);
    });
}

function calcularStatusHunts(huntsCandidatas, capturados) {
  return huntsCandidatas.map((h) => {
    const faltam = (h.especies || []).filter((e) => !capturados[e.pokeId]);
    return {
      slug: h.slug,
      nome: h.nome,
      regiao: h.regiao,
      faltam,
      completa: faltam.length === 0
    };
  });
}

test('Top Catch: Cálculo de semana no Horário de Brasília (BRT, UTC-3)', async (t) => {
  await t.test('Domingo 00:01 BRT inicia uma nova semana', () => {
    // 2026-11-08 às 03:01 UTC = 2026-11-08 às 00:01 BRT (Domingo)
    const sem = obterSemanaBRT(Date.UTC(2026, 10, 8, 3, 1, 0));
    assert.equal(sem.semanaId, 'semana_2026-11-08');
    assert.equal(new Date(sem.inicioMs).toISOString(), '2026-11-08T03:00:00.000Z');
    assert.equal(new Date(sem.fimMs).toISOString(), '2026-11-15T02:59:59.999Z');
  });

  await t.test('Sábado 23:59 BRT ainda pertence à mesma semana', () => {
    // 2026-11-08 às 02:59 UTC = 2026-11-07 às 23:59 BRT (Sábado)
    const sem = obterSemanaBRT(Date.UTC(2026, 10, 8, 2, 59, 0));
    assert.equal(sem.semanaId, 'semana_2026-11-01');
  });

  await t.test('Quarta-feira calcula o domingo anterior como início', () => {
    // 2026-11-04 às 20:00 BRT (Quarta)
    const sem = obterSemanaBRT(Date.UTC(2026, 10, 4, 23, 0, 0));
    assert.equal(sem.semanaId, 'semana_2026-11-01');
    assert.ok(sem.diasRestantes >= 3 && sem.diasRestantes <= 4);
  });
});

test('Top Catch: Ordenação de rotas e seleção de alvos', async (t) => {
  const REGIOES = ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh'];
  const ordemRegiao = (id) => REGIOES.indexOf(id);

  const huntsExemplo = [
    { slug: 'floresta_viridian', nome: 'Floresta de Viridian', regiao: 'kanto', nivel: 5, liberada: true, especies: [{ pokeId: 10, nome: 'Caterpie' }, { pokeId: 25, nome: 'Pikachu' }] },
    { slug: 'rota_01', nome: 'Rota 1', regiao: 'kanto', nivel: 1, liberada: true, especies: [{ pokeId: 16, nome: 'Pidgey' }, { pokeId: 19, nome: 'Rattata' }] },
    { slug: 'outland_floresta', nome: 'Outland Floresta', regiao: 'outland', nivel: 150, liberada: true, especies: [{ pokeId: 2123, nome: 'Furious Scizor' }] },
    { slug: 'rota_29', nome: 'Rota 29', regiao: 'johto', nivel: 200, liberada: true, especies: [{ pokeId: 161, nome: 'Sentret' }] },
    { slug: 'rota_101', nome: 'Rota 101', regiao: 'hoenn', nivel: 500, liberada: false, especies: [{ pokeId: 263, nome: 'Zigzagoon' }] },
    { slug: 'centro_pokemon', nome: 'Centro Pokémon', regiao: 'kanto', nivel: 0, liberada: true, especies: [] }
  ];

  await t.test('Filtra hunts bloqueadas e o Centro Pokémon, ordenando Kanto -> Outland -> Johto pelo nível', () => {
    const ordenadas = filtrarEOrdenarHuntsTopCatch(huntsExemplo, ['kanto', 'outland', 'johto', 'hoenn'], ordemRegiao);
    assert.equal(ordenadas.length, 4);
    assert.equal(ordenadas[0].slug, 'rota_01'); // Kanto Nv 1
    assert.equal(ordenadas[1].slug, 'floresta_viridian'); // Kanto Nv 5
    assert.equal(ordenadas[2].slug, 'outland_floresta'); // Outland Nv 150
    assert.equal(ordenadas[3].slug, 'rota_29'); // Johto Nv 200
  });

  await t.test('Identifica espécies faltantes e hunts completas', () => {
    const capturados = {
      16: { nome: 'Pidgey', pokeId: 16 },
      19: { nome: 'Rattata', pokeId: 19 }
    };
    const candidatas = filtrarEOrdenarHuntsTopCatch(huntsExemplo, ['kanto', 'johto', 'hoenn'], ordemRegiao);
    const status = calcularStatusHunts(candidatas, capturados);

    assert.equal(status[0].slug, 'rota_01');
    assert.equal(status[0].completa, true); // Rota 1 tem Pidgey e Rattata, ambos capturados!
    assert.equal(status[0].faltam.length, 0);

    assert.equal(status[1].slug, 'floresta_viridian');
    assert.equal(status[1].completa, false);
    assert.equal(status[1].faltam.length, 2); // Caterpie e Pikachu pendentes

    assert.equal(status[2].slug, 'rota_29');
    assert.equal(status[2].completa, false);
    assert.equal(status[2].faltam.length, 1); // Sentret pendente
  });

  await t.test('Pula para a primeira hunt que tem espécies faltantes', () => {
    const capturados = {
      16: { nome: 'Pidgey', pokeId: 16 },
      19: { nome: 'Rattata', pokeId: 19 },
      10: { nome: 'Caterpie', pokeId: 10 },
      25: { nome: 'Pikachu', pokeId: 25 }
    };
    const candidatas = filtrarEOrdenarHuntsTopCatch(huntsExemplo, ['kanto', 'johto', 'hoenn'], ordemRegiao);
    const status = calcularStatusHunts(candidatas, capturados);

    const proxima = status.find((x) => !x.completa);
    assert.ok(proxima);
    assert.equal(proxima.slug, 'rota_29'); // Rota 1 e Floresta concluídas, vai direto para Johto!
  });

  await t.test('Ordena por 1- Nível, 2- 4×, 3- 2× sem pular nível antes de concluir', () => {
    const mesmas = [
      { slug: 'nv1_neutro', nome: 'Nv1 Neutro', regiao: 'kanto', nivel: 1, liberada: true, especies: [{ pokeId: 1, nome: 'A' }] },
      { slug: 'nv1_2x', nome: 'Nv1 2x', regiao: 'kanto', nivel: 1, liberada: true, pctSuperEfetivo: 1, efetividadeMax: 2, especies: [{ pokeId: 2, nome: 'B' }] },
      { slug: 'nv1_4x', nome: 'Nv1 4x', regiao: 'kanto', nivel: 1, liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, especies: [{ pokeId: 3, nome: 'C' }] },
      { slug: 'nv5_4x', nome: 'Nv5 4x', regiao: 'kanto', nivel: 5, liberada: true, tem4x: true, pct4x: 1, efetividadeMax: 4, especies: [{ pokeId: 4, nome: 'D' }] }
    ];
    const ordenadas = filtrarEOrdenarHuntsTopCatch(mesmas, ['kanto'], ordemRegiao);
    assert.deepEqual(ordenadas.map((h) => h.slug), ['nv1_4x', 'nv1_2x', 'nv1_neutro', 'nv5_4x']);
  });

  await t.test('Detecta conclusão quando todas as espécies dos mapas liberados forem capturadas', () => {
    const capturados = {
      16: { nome: 'Pidgey', pokeId: 16 },
      19: { nome: 'Rattata', pokeId: 19 },
      10: { nome: 'Caterpie', pokeId: 10 },
      25: { nome: 'Pikachu', pokeId: 25 },
      161: { nome: 'Sentret', pokeId: 161 }
    };
    const candidatas = filtrarEOrdenarHuntsTopCatch(huntsExemplo, ['kanto', 'johto', 'hoenn'], ordemRegiao);
    const status = calcularStatusHunts(candidatas, capturados);

    const proxima = status.find((x) => !x.completa);
    assert.equal(proxima, undefined); // Todas completas!
  });
});

test('Top Catch: Seleção e prioridade de Pokébola (Ultra Ball, Reposição e Sincronização)', async (t) => {
  function resolverBolaTopCatch(capCfg, tc) {
    return Number(capCfg.ballId || (capCfg.reposicao?.bola?.ativo ? capCfg.reposicao.bola.id : null) || tc?.ballId || 1);
  }

  await t.test('Respeita a bola escolhida na Captura (Ultra Ball = 4) mesmo se tc.ballId legado for 1', () => {
    const capCfg = { ballId: 4, reposicao: { bola: { ativo: false, id: 1 } } };
    const tc = { ballId: 1 };
    assert.equal(resolverBolaTopCatch(capCfg, tc), 4);
  });

  await t.test('Usa a bola da reposição automática quando estiver ativa', () => {
    const capCfg = { ballId: null, reposicao: { bola: { ativo: true, id: 4 } } };
    const tc = {};
    assert.equal(resolverBolaTopCatch(capCfg, tc), 4);
  });

  await t.test('Fallback para Poké Ball (1) quando nenhuma outra for selecionada', () => {
    const capCfg = {};
    const tc = {};
    assert.equal(resolverBolaTopCatch(capCfg, tc), 1);
  });
});

test('Top Catch: Persistência de tempoMaximoHuntMin e avancarAoCapturar', async (t) => {
  const PADRAO = () => ({
    ativo: false,
    semanaId: '',
    capturados: {},
    regioes: ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'],
    tempoMaximoHuntMin: 10,
    avancarAoCapturar: 'huntCompleta',
    huntInicioEm: null,
    huntsPularTemp: [],
    historicoSemanas: []
  });

  await t.test('Mescla propriedades ausentes com os padrões sem sobrescrever customizações', () => {
    const legadoSemCamposNovos = { ativo: true, semanaId: 'semana_2026-11-15' };
    const mesclado = { ...PADRAO(), ...legadoSemCamposNovos };
    assert.equal(mesclado.tempoMaximoHuntMin, 10);
    assert.equal(mesclado.avancarAoCapturar, 'huntCompleta');
  });

  await t.test('Preserva tempoMaximoHuntMin customizado (ex: 15 min e 0 min sem limite)', () => {
    const contaCom15 = { ...PADRAO(), tempoMaximoHuntMin: 15 };
    assert.equal(contaCom15.tempoMaximoHuntMin, 15);

    const contaSemLimite = { ...PADRAO(), tempoMaximoHuntMin: 0 };
    assert.equal(contaSemLimite.tempoMaximoHuntMin, 0);
  });

  await t.test('Preserva avancarAoCapturar customizado (cadaCaptura vs huntCompleta)', () => {
    const contaRapida = { ...PADRAO(), avancarAoCapturar: 'cadaCaptura' };
    assert.equal(contaRapida.avancarAoCapturar, 'cadaCaptura');

    const contaCompleta = { ...PADRAO(), avancarAoCapturar: 'huntCompleta' };
    assert.equal(contaCompleta.avancarAoCapturar, 'huntCompleta');
  });

  await t.test('Regra de timeout em executarCicloTopCatch: tempoMaxMin = 0 não estoura tempo', () => {
    const tcSemLimite = { tempoMaximoHuntMin: 0, huntInicioEm: Date.now() - 3600000 };
    const tempoMaxMs = (Number(tcSemLimite.tempoMaximoHuntMin) || 0) * 60000;
    const estourou = tempoMaxMs > 0 && (Date.now() - tcSemLimite.huntInicioEm >= tempoMaxMs);
    assert.equal(estourou, false);
  });

  await t.test('Regra de timeout em executarCicloTopCatch: tempoMaxMin = 15 estoura após 15 min', () => {
    const agora = Date.now();
    const tcCom15 = { tempoMaximoHuntMin: 15, huntInicioEm: agora - 16 * 60000 };
    const tempoMaxMs = (Number(tcCom15.tempoMaximoHuntMin) || 0) * 60000;
    const estourou = tempoMaxMs > 0 && (agora - tcCom15.huntInicioEm >= tempoMaxMs);
    assert.equal(estourou, true);
  });
});

test('Top Catch: regressão da Conta 4 muda de rota ao capturar e no loop sem ReferenceError', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'captura.js'), 'utf8');

  const enviadas = [];
  const semanaAtual = obterSemanaBRT();
  let loopFn = null;

  const fazerConta = (idx, slug) => ({
    pronta: true,
    estado: { conectado: true, huntSlug: slug, hunt: slug, captura: { ativo: true, modo: 'topCatch' } },
    webview: {
      send: (_canal, msg) => {
        enviadas.push({ idx, msg });
        if (msg.tipo === 'acaoJogo' && msg.pedido) {
          setImmediate(() => {
            sandbox.acoesJogoEmCurso.get(msg.pedido)?.({ ok: true });
          });
        }
      }
    }
  });

  const sandbox = {
    window: {},
    document: { querySelector: () => null, getElementById: () => null, body: { append: () => {} } },
    $: () => null,
    el: () => ({}),
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Boolean,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval: (fn) => { loopFn = fn; return 1; },
    clearInterval: () => {},
    NOMES_BOLA: { 1: 'Poké Ball', 4: 'Ultra Ball' },
    REPOSICAO_PADRAO: () => ({ bola: { ativo: false, id: 1, abaixoDe: 20, qtd: 50, limite: 0 }, pocao: { ativo: false }, revive: { ativo: false } }),
    acoesJogoEmCurso: new Map(),
    especies: { pronto: true, lista: [{ id: 10, nome: 'Caterpie' }, { id: 16, nome: 'Pidgey' }] },
    contas: [fazerConta(0, 'rota_1'), fazerConta(1, 'rota_1'), fazerConta(2, 'rota_1'), fazerConta(3, 'rota_1')],
    config: {
      captura: {
        contas: [0, 1, 2, 3].map(() => ({ ativo: true, modo: 'topCatch', ballId: 4 }))
      },
      topCatch: {
        contas: [0, 1, 2, 3].map(() => ({
          ativo: true,
          semanaId: semanaAtual.semanaId,
          regioes: ['kanto'],
          capturados: {},
          tempoMaximoHuntMin: 0,
          avancarAoCapturar: 'huntCompleta',
          huntsPularTemp: []
        }))
      }
    },
    salvar: async () => {},
    adicionarLog: () => {},
    desenharDashboard: () => {},
    fmt: (n) => String(n),
    curto: (n) => String(n),
    curtoMoeda: (n) => String(n),
    confirm: () => true
  };
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);

  const huntsExemplo = [
    { slug: 'rota_1', nome: 'Rota 1', regiao: 'kanto', nivel: 1, liberada: true, especies: [{ pokeId: 10, nome: 'Caterpie' }] },
    { slug: 'rota_2', nome: 'Rota 2', regiao: 'kanto', nivel: 5, liberada: true, especies: [{ pokeId: 16, nome: 'Pidgey' }] }
  ];
  for (let i = 0; i < 4; i++) {
    sandbox.hunts.dados[i] = { hunts: huntsExemplo, pokemons: [] };
  }

  sandbox.montarCaptura();
  assert.ok(typeof loopFn === 'function', 'montarCaptura deve registrar loop do Top Catch');

  // Captura na Conta 4 (índice 3) deve disparar mudança de rota sem lançar ReferenceError
  const nova = sandbox.aoCapturarPokemonTopCatch(3, { pokeId: 10, nome: 'Caterpie', huntSlug: 'rota_1' });
  assert.equal(nova, true);
  await new Promise((r) => setTimeout(r, 80));

  const viagemCap = enviadas.find((x) => x.idx === 3 && x.msg.tipo === 'acaoJogo' && x.msg.acao === 'hunt');
  assert.ok(viagemCap, 'Ao capturar o último Pokémon da rota, Conta 4 deve viajar para próxima rota');
  assert.equal(viagemCap.msg.params.slug, 'rota_2');

  // Loop rodando com Contas 1..3 em hunt incompleta NÃO pode travar nem impedir Conta 4 de avançar
  enviadas.length = 0;
  sandbox.contas[3].estado.huntSlug = 'rota_2';
  sandbox.config.topCatch.contas[3].capturados[16] = { pokeId: 16, nome: 'Pidgey' };
  sandbox.hunts.dados[3] = {
    hunts: [
      ...huntsExemplo,
      { slug: 'rota_3', nome: 'Rota 3', regiao: 'kanto', nivel: 10, liberada: true, especies: [{ pokeId: 19, nome: 'Rattata' }] }
    ],
    pokemons: []
  };

  assert.doesNotThrow(() => loopFn());
  await new Promise((r) => setTimeout(r, 80));
  const viagemLoop = enviadas.find((x) => x.idx === 3 && x.msg.tipo === 'acaoJogo' && x.msg.acao === 'hunt');
  assert.ok(viagemLoop, 'Loop do Top Catch deve alcançar Conta 4 mesmo com Contas 1..3 em rotas incompletas');
  assert.equal(viagemLoop.msg.params.slug, 'rota_3');
});

test('Top Catch: desenharCaptura(true) abre Top Catch mesmo se window.janelaOculta iniciar true no boot', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'captura.js'), 'utf8');

  const fazerNo = (tag = 'div') => {
    const classSet = new Set();
    const no = {
      tagName: String(tag).toUpperCase(),
      children: [],
      dataset: {},
      style: {},
      classList: {
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        toggle: (c, f) => (f ? classSet.add(c) : classSet.delete(c)),
        contains: (c) => classSet.has(c)
      },
      set className(v) { classSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c)); },
      get className() { return [...classSet].join(' '); },
      replaceChildren: (...args) => { no.children = args.flat().filter(Boolean); },
      addEventListener: () => {},
      contains: () => false
    };
    return no;
  };

  const vistaCap = fazerNo('section');
  vistaCap.classList.add('ativa');
  const grade = fazerNo('div');
  const navAbas = fazerNo('div');
  const elementos = { '#vista-captura': vistaCap, '#captura-grade': grade, '#captura-abas-contas': navAbas };

  const sandbox = {
    window: {},
    document: { hidden: false, querySelector: (s) => elementos[s] || null, activeElement: null },
    $: (s) => elementos[s] || null,
    el: (tag, attrs, ...filhos) => {
      const n = fazerNo(tag);
      if (attrs && attrs.class) n.className = attrs.class;
      n.replaceChildren(...filhos);
      return n;
    },
    console, Date, Math, Number, String, Array, Object, Set, Map, Boolean, Promise, setTimeout, clearTimeout,
    setInterval: () => 1, clearInterval: () => {},
    NOMES_BOLA: { 1: 'Poké Ball', 4: 'Ultra Ball' },
    REPOSICAO_PADRAO: () => ({ bola: { ativo: false, id: 1, abaixoDe: 20, qtd: 50, limite: 0 }, pocao: { ativo: false }, revive: { ativo: false } }),
    acoesJogoEmCurso: new Map(),
    especies: { pronto: true, lista: [] },
    contas: [0, 1, 2, 3].map(() => ({ pronta: true, estado: { conectado: true, captura: { bolas: { 1: 10 } } }, webview: { send: () => {} } })),
    config: {
      captura: { contas: [0, 1, 2, 3].map(() => ({ ativo: true, modo: 'topCatch', ballId: 4 })) },
      topCatch: { contas: [0, 1, 2, 3].map(() => ({ ativo: true, capturados: {} })) }
    },
    salvar: async () => {}, adicionarLog: () => {}, desenharDashboard: () => {},
    fmt: String, curto: String, curtoMoeda: String, confirm: () => true
  };
  sandbox.window = sandbox;
  sandbox.janelaOculta = true; // Simula boot com janela ainda marcada como oculta

  vm.runInNewContext(code, sandbox);
  sandbox.montarCaptura();

  // Na tela única, todas as seções (Captura, Top Catch, Farm de Drops e Rotinas) aparecem juntas com switches
  assert.equal(sandbox.janelaOculta, false, 'Desenho explícito com aba visível deve destravar janelaOculta');
  assert.equal(grade.children.length, 1, 'Deve renderizar o cartão de Captura & Top Catch');
  assert.ok(grade.children[0].className.includes('modo-top-catch'), 'Deve abrir com layout Top Catch');

  const serializado = JSON.stringify(grade.children[0]);
  assert.ok(serializado.includes('cap-tela-unica-grid'), 'Deve renderizar a grade única');
  assert.ok(serializado.includes('Farm Top Catch'), 'Switch/card do Top Catch deve estar sempre visível');
  assert.ok(serializado.includes('Farm de Drops'), 'Switch/card do Farm de Drops deve estar sempre visível');
  assert.ok(serializado.includes('cap-rotinas-secao'), 'Rotinas devem estar sempre visíveis na tela única');

  // Alternar switches entre Top Catch, Captura Contínua, Parar e Farm de Drops deve funcionar sem travar
  await sandbox.alternarModoTopCatch(0);
  assert.equal(sandbox.config.captura.contas[0].modo, 'capturar');
  assert.equal(sandbox.config.topCatch.contas[0].ativo, false);
  assert.ok(!grade.children[0].className.includes('modo-top-catch'), 'Desligar switch Top Catch sai do modo Top Catch');

  await sandbox.mudarCaptura(0, { modo: 'sempre' });
  assert.equal(sandbox.config.captura.contas[0].modo, 'sempre');

  await sandbox.alternarModoFarmDrops(0);
  assert.equal(sandbox.config.captura.contas[0].modo, 'farmDrops');
  assert.equal(sandbox.config.farmDrops.contas[0].ativo, true);
  assert.ok(grade.children[0].className.includes('modo-farm-drops'));

  await sandbox.alternarModoTopCatch(0);
  assert.equal(sandbox.config.captura.contas[0].modo, 'topCatch');
  assert.equal(sandbox.config.topCatch.contas[0].ativo, true);
  assert.equal(sandbox.config.farmDrops.contas[0].ativo, false, 'Ligar Top Catch desliga Farm de Drops');
  assert.ok(grade.children[0].className.includes('modo-top-catch'));

  const cssCode = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'styles.css'), 'utf8');
  assert.ok(/\.cap-switch-card-topo/.test(cssCode), 'CSS deve estilizar os switches em tela única');
});




