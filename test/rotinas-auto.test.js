const test = require('node:test');
const assert = require('node:assert/strict');
const Rotinas = require('../src/renderer/rotinas-auto.js');
const { criarMotor } = require('./harness/motor');

test('podeEntrarNaTorre valida tokens, uso diario e alvo valido', () => {
  assert.equal(Rotinas.custoTokensTorre(30), 3);
  assert.equal(Rotinas.custoTokensTorre(100), 10);

  assert.equal(Rotinas.podeEntrarNaTorre(null, { ativa: false, usadaHoje: false }, 5, 30).ok, true);
  assert.equal(Rotinas.podeEntrarNaTorre(null, { ativa: false, usadaHoje: false }, 2, 30).motivo, 'sem_tokens');
  assert.equal(Rotinas.podeEntrarNaTorre(null, { ativa: false, usadaHoje: true }, 10, 30).motivo, 'usada_hoje');
  assert.equal(Rotinas.podeEntrarNaTorre({ andar: 4, alvo: 20 }, null, 10, 20).motivo, 'ja_na_torre');
});

test('decidirEscolhaTorre escolhe opcao comum e chefe com fallback seguro', () => {
  const comum = Rotinas.decidirEscolhaTorre(
    { andar: 3, escolha: { tipo: 'comum', ate: 9999 } },
    { escolhaComum: 'defesa' }
  );
  assert.deepEqual(comum, { chave: '3:9999', tipo: 'comum', andar: 3, opcao: 'defesa', pokemonId: null });

  // Reviver sem pokemon caido cai para cura
  const chefeSemCaido = Rotinas.decidirEscolhaTorre(
    { andar: 10, escolha: { tipo: 'chefe', ate: 8888 } },
    { escolhaChefe: 'reviver' },
    [{ id: 1, hp: 200, ativo: true }]
  );
  assert.equal(chefeSemCaido.opcao, 'cura');
  assert.equal(chefeSemCaido.pokemonId, null);

  // Reviver com caido escolhe o caido
  const chefeComCaido = Rotinas.decidirEscolhaTorre(
    { andar: 10, escolha: { tipo: 'chefe', ate: 8888 } },
    { escolhaChefe: 'reviver' },
    [{ id: 1, hp: 200, ativo: true }, { id: 2, hp: 0, ativo: false }]
  );
  assert.equal(chefeComCaido.opcao, 'reviver');
  assert.equal(chefeComCaido.pokemonId, 2);

  // AoE envia o pokemon ativo
  const chefeAoe = Rotinas.decidirEscolhaTorre(
    { andar: 20, escolha: { tipo: 'chefe', ate: 7777 } },
    { escolhaChefe: 'aoe' },
    [{ id: 55, hp: 500, ativo: true }]
  );
  assert.equal(chefeAoe.opcao, 'aoe');
  assert.equal(chefeAoe.pokemonId, 55);
});

test('decidirAcaoPrey solicita roletada gratis e escolhe melhor pokemon da hunt atual ou liberada', () => {
  const acaoRolar = Rotinas.decidirAcaoPrey(
    { dia: '2026-12-20', liberadas: 2, cartelas: [null, null] },
    { diaAtual: '2026-12-20' }
  );
  assert.deepEqual(acaoRolar, { tipo: 'roletarGratis', cartela: 0, dia: '2026-12-20' });

  const acaoEscolher = Rotinas.decidirAcaoPrey(
    {
      dia: '2026-12-20',
      liberadas: 1,
      cartelas: [{ bonus: 'dano', est: 4, lista: [10, 25, 130, 2010], pk: null }]
    },
    {
      diaAtual: '2026-12-20',
      huntAtualEspecies: [2010],
      hunts: [{ slug: 'out_scizor', liberada: true, tem4x: true, especies: [{ pokeId: 2010 }] }]
    }
  );
  assert.deepEqual(acaoEscolher, { tipo: 'escolher', cartela: 0, dia: '2026-12-20', pk: 2010 });
});

test('motor preload-game envia prey.roletar, prey.escolher e comandos da Torre Eterna', async () => {
  const m = await criarMotor();
  m.pacote({
    t: 'welcome',
    hunts: [{ slug: 'rota_1', nome: 'Rota 1', nivel: 5, regiao: 'kanto', especies: [] }]
  });
  m.pacote({
    t: 'estado',
    level: 100,
    items: { 70000: 5 },
    prey: { dia: '2026-12-20', cartelas: [null] },
    automation: { preyCartela2: 1 }
  });

  m.comando({ tipo: 'acaoJogo', acao: 'preyRoletar', params: { cartela: 0, dia: '2026-12-20' }, pedido: 1 });
  assert.deepEqual(m.enviadosDo('prey.roletar'), [{ t: 'prey.roletar', cartela: 0, categoria: 'tudo', dia: '2026-12-20', n: 0 }]);

  m.comando({ tipo: 'acaoJogo', acao: 'preyEscolher', params: { cartela: 0, dia: '2026-12-20', pk: 25 }, pedido: 2 });
  assert.deepEqual(m.enviadosDo('prey.escolher'), [{ t: 'prey.escolher', cartela: 0, dia: '2026-12-20', pk: 25 }]);

  m.comando({ tipo: 'acaoJogo', acao: 'torreInfo', params: {}, pedido: 3 });
  assert.deepEqual(m.enviadosDo('torre.info'), [{ t: 'torre.info' }]);

  m.comando({ tipo: 'acaoJogo', acao: 'torreEntrar', params: { alvo: 30 }, pedido: 4 });
  assert.deepEqual(m.enviadosDo('torre.entrar'), [{ t: 'torre.entrar', alvo: 30 }]);

  m.comando({ tipo: 'acaoJogo', acao: 'torreEscolher', params: { opcao: 'aoe', pokemonId: 99 }, pedido: 5 });
  assert.deepEqual(m.enviadosDo('torre.escolher'), [{ t: 'torre.escolher', opcao: 'aoe', pokemonId: 99 }]);
});

test('escolherMelhorPokemonPorVantagem escolhe 4x do mapa, pula caido e evita troca sem ganho relevante', () => {
  const equipe = [
    { id: 1, nome: 'Charizard', nivel: 2000, hp: 1000, tipos: ['FIRE', 'FLYING'] },
    { id: 2, nome: 'Venusaur', nivel: 2000, hp: 1000, tipos: ['GRASS', 'POISON'] },
    { id: 3, nome: 'Raichu', nivel: 2000, hp: 0, tipos: ['ELECTRIC'] }
  ];
  const inimigosAguaTerra = [
    { s: 0, hp: 500, tipos: ['WATER', 'GROUND'] },
    { s: 1, hp: 500, tipos: ['WATER', 'ROCK'] }
  ];

  const res = Rotinas.escolherMelhorPokemonPorVantagem(equipe, inimigosAguaTerra, { ativoId: 1 });
  assert.equal(res.trocar, true);
  assert.equal(res.alvo.id, 2);

  const contraGyarados = [{ s: 0, hp: 500, tipos: ['WATER', 'FLYING'] }];
  const resCaido = Rotinas.escolherMelhorPokemonPorVantagem(equipe, contraGyarados, { ativoId: 1 });
  assert.notEqual(resCaido.alvo.id, 3);
});

test('preload-game troca pokemon ativo por vantagem na Torre Eterna ao receber inimigos do andar', async () => {
  const m = await criarMotor();
  m.comando({ tipo: 'rotinas', torreAutoTrocar: true });
  m.pacote({
    t: 'estado',
    activeId: 101,
    torre: { andar: 7, alvo: 20 },
    pokemons: [
      { id: 101, nome: 'Charizard', slot: 0, level: 2000, hp: 1000, tipos: ['FIRE', 'FLYING'] },
      { id: 102, nome: 'Venusaur', slot: 1, level: 2000, hp: 1000, tipos: ['GRASS', 'POISON'] }
    ]
  });
  m.pacote({
    t: 'campo',
    mobs: [
      { s: 0, hp: 800, types: ['WATER', 'GROUND'] },
      { s: 1, hp: 800, types: ['WATER', 'ROCK'] }
    ]
  });

  const trocas = m.enviadosDo('team.active');
  assert.equal(trocas.length, 1);
  assert.equal(trocas[0].pokemonId, 102);

  m.avancar(2500);
  m.pacote({
    t: 'campo',
    mobs: [{ s: 0, hp: 800, types: ['WATER', 'GROUND'] }]
  });
  assert.equal(m.enviadosDo('team.active').length, 1);
});

test('decidirEscolhaTorre envia recompensa do chefe para o pokemon escolhido e fallback seguro', () => {
  const equipe = [
    { id: 10, nome: 'Charizard', hp: 500, ativo: true },
    { id: 20, nome: 'Blastoise', hp: 0, ativo: false },
    { id: 30, nome: 'Venusaur', hp: 0, ativo: false }
  ];

  // AoE direcionado para um Pokémon específico (id 30) mesmo não sendo o ativo
  const aoeAlvo = Rotinas.decidirEscolhaTorre(
    { andar: 10, escolha: { tipo: 'chefe', ate: 9999 } },
    { escolhaChefe: 'aoe', escolhaChefePokemonId: 30 },
    equipe
  );
  assert.equal(aoeAlvo.opcao, 'aoe');
  assert.equal(aoeAlvo.pokemonId, 30);

  // Reviver direcionado para o caído específico (id 30 em vez do primeiro caído id 20)
  const revAlvo = Rotinas.decidirEscolhaTorre(
    { andar: 20, escolha: { tipo: 'chefe', ate: 8888 } },
    { escolhaChefe: 'reviver', escolhaChefePokemonId: 30 },
    equipe
  );
  assert.equal(revAlvo.opcao, 'reviver');
  assert.equal(revAlvo.pokemonId, 30);

  // Se o Pokémon escolhido para reviver ainda estiver vivo (id 10), faz fallback para outro caído (id 20)
  const revFallback = Rotinas.decidirEscolhaTorre(
    { andar: 20, escolha: { tipo: 'chefe', ate: 7777 } },
    { escolhaChefe: 'reviver', escolhaChefePokemonId: 10 },
    equipe
  );
  assert.equal(revFallback.opcao, 'reviver');
  assert.equal(revFallback.pokemonId, 20);
});

test('estimarProbabilidadeAndaresTorre calcula probabilidade decrescente por andar e calibra com historico do dia', () => {
  const equipe2k = [
    { id: 1, slot: 0, nivel: 2100, quality: 1.5, potencia: 3, tipos: ['GRASS', 'POISON'] },
    { id: 2, slot: 1, nivel: 1900, quality: 1.3, potencia: 2, tipos: ['WATER', 'ICE'] },
    { id: 3, slot: 2, nivel: 1850, quality: 1.2, potencia: 2, tipos: ['FIRE', 'FLYING'] },
    { id: 4, slot: 3, nivel: 1700, quality: 1.2, potencia: 2, tipos: ['ELECTRIC'] },
    { id: 5, slot: 4, nivel: 1650, quality: 1.1, potencia: 1, tipos: ['GROUND'] }
  ];

  const prev = Rotinas.estimarProbabilidadeAndaresTorre(equipe2k, { regiao: 'kanto', usadaHoje: true, hoje: { andarMax: 15 } });
  assert.equal(prev.regiao, 'kanto');
  assert.equal(prev.andares.length, 7);
  const a10 = prev.andares.find((x) => x.andar === 10);
  const a20 = prev.andares.find((x) => x.andar === 20);
  const a50 = prev.andares.find((x) => x.andar === 50);
  const a100 = prev.andares.find((x) => x.andar === 100);
  assert.ok(a10.chance >= 80, `Andar 10 deveria ser seguro (>=80%), veio ${a10.chance}`);
  assert.ok(a20.chance <= 60, `Andar 20 após cair no 15 não pode dar garantido, veio ${a20.chance}`);
  assert.ok(a50.chance < 15, `Andar 50 deve ser muito baixo, veio ${a50.chance}`);
  assert.ok(a10.chance >= a20.chance && a20.chance >= a50.chance && a50.chance >= a100.chance);
  assert.ok(prev.resumo.includes('Rotação Kanto'));
});
