const test = require('node:test');
const assert = require('node:assert/strict');
const {
  escolherPreyPorRegiao,
  avaliarPasseDiario,
  escolherMelhorBoss,
  avaliarEventosTemporarios,
  avaliarFilaObjetivos,
  selecionarMelhoresTime,
  avaliarPvpERaid,
  avaliarTreinadorAuto,
  listarAnunciosParaEstender,
  analisarCarteiraMercado
} = require('../src/renderer/automacoes-extras');

test('escolherPreyPorRegiao filtra pela regiao escolhida e evita duplicata da outra cartela', () => {
  const hunts = [
    { slug: 'kanto_1', regiao: 'kanto', liberada: true, especies: [{ pokeId: 25 }] },
    { slug: 'johto_1', regiao: 'johto', liberada: true, especies: [{ pokeId: 152 }, { pokeId: 155 }] }
  ];
  const pick = escolherPreyPorRegiao([25, 152, 155], {
    regiaoPreferida: 'johto',
    outraCartelaPk: 152,
    hunts
  });
  assert.equal(pick, 155);
});

test('avaliarPasseDiario exige treinador nivel >= 10 e nao resgatado hoje', () => {
  assert.equal(avaliarPasseDiario({ disponivel: true }, 9).podeResgatar, false);
  assert.equal(avaliarPasseDiario({ resgatadoHoje: true }, 120).podeResgatar, false);
  assert.equal(avaliarPasseDiario({ disponivel: true, resgatadoHoje: false }, 120).podeResgatar, true);
});

test('escolherMelhorBoss e avaliarEventosTemporarios escolhem boss por premio e lotes de safari', () => {
  const boss = escolherMelhorBoss([
    { key: 'kanto_1', regiao: 'kanto', premio: 'Mega Stone' },
    { key: 'hoenn_1', regiao: 'hoenn', premio: 'TM Disk' }
  ], 3500, 'tm');
  assert.equal(boss.key, 'hoenn_1');

  const acaoMistico = avaliarEventosTemporarios(
    { itensEspeciais: { ticketMistico: 2, ticketSafari: 18 } },
    { bolas: { 4: 10 } },
    { autoMistico: true, autoSafari: true, safariReserva: 6 }
  );
  assert.equal(acaoMistico.tipo, 'misticoEntrar');

  const acaoSafari = avaliarEventosTemporarios(
    { itensEspeciais: { ticketMistico: 0, ticketSafari: 20 } },
    { bolas: { 4: 10 } },
    { autoMistico: true, autoSafari: true, safariReserva: 6 }
  );
  assert.deepEqual(acaoSafari, { tipo: 'safariEntrar', tickets: 12 });
});

test('avaliarFilaObjetivos avanca na fila quando nivel ou abates atingem a meta', () => {
  const r = avaliarFilaObjetivos({
    modo: 'fila',
    idxAtual: 0,
    fila: [
      { slug: 'kanto_cerulean', nome: 'Cerulean', metaTipo: 'nivel', metaValor: 100 },
      { slug: 'johto_ecruteak', nome: 'Ecruteak', metaTipo: 'tempo', metaValor: 30 }
    ]
  }, {
    huntSlug: 'kanto_cerulean',
    tel: { ativo: { nivel: 105 }, abates: 40 }
  }, {
    hunts: [
      { slug: 'kanto_cerulean', liberada: true },
      { slug: 'johto_ecruteak', liberada: true }
    ]
  });
  assert.equal(r.acao, 'avancar');
  assert.equal(r.novoIdx, 1);
  assert.equal(r.slug, 'johto_ecruteak');
});

test('avaliarPvpERaid e selecionarMelhoresTime geram fila PvP, Raid, Showdown e equipe top 5', () => {
  const time = selecionarMelhoresTime([
    { id: 1, nome: 'A', poder: 1000 },
    { id: 2, nome: 'B', poder: 4000 },
    { id: 3, nome: 'C', poder: 3000 }
  ], 2);
  assert.deepEqual(time.map((p) => p.id), [2, 3]);

  const mon = Date.UTC(2026, 11, 21, 15, 0, 0); // segunda-feira 12:00 BRT
  const acs = avaliarPvpERaid({
    pvp: { na: false },
    raid: { inscrito: false },
    itensEspeciais: { tokensBoss: 2 }
  }, { pvpAutoFila: true, raidAutoInscrever: true }, mon, 500);
  assert.ok(acs.some((a) => a.tipo === 'pvpEntrar'));
  assert.ok(acs.some((a) => a.tipo === 'raidInscrever'));
});

test('avaliarTreinadorAuto, listarAnunciosParaEstender e analisarCarteiraMercado funcionam juntos', () => {
  const acs = avaliarTreinadorAuto({
    casa: { lista: [{ id: 10, emUso: false, raridade: 'epica' }] }
  }, [
    { id: 50, nome: 'Charmeleon', nivel: 40, evolveLevel: 36, evolvesToId: 6, shiny: false }
  ], { treinadorAtivarCasas: true, treinadorAutoEvoluir: true });
  assert.ok(acs.some((a) => a.tipo === 'casaUsar' && a.casaId === 10));
  assert.ok(acs.some((a) => a.tipo === 'pokemonEvoluir' && a.pokemonId === 50));

  const ext = listarAnunciosParaEstender([
    { id: 700, horasRestantes: 2 },
    { id: 701, horasRestantes: 12 }
  ]);
  assert.equal(ext.length, 1);
  assert.equal(ext[0].id, 700);

  const carteira = analisarCarteiraMercado([
    { id: 1, nome: 'Pidgey', nivel: 10, nota: 2.1, shiny: false, ativo: false },
    { id: 2, nome: 'Gengar', nivel: 80, nota: 4.1, shiny: true, ativo: true }
  ]);
  const pidgey = carteira.find((x) => x.id === 1);
  const gengar = carteira.find((x) => x.id === 2);
  assert.equal(pidgey.acao, 'sacrificar');
  assert.equal(gengar.acao, 'proteger');
});
