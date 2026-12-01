const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

test('Sniper & Mercado: Filtro de Logs e Dashboard de Decisões', async (t) => {
  // Carrega core.js
  const coreSrc = fs.readFileSync('src/renderer/core.js', 'utf8');
  const mockWindow = {
    historicoContas: [[], [], [], []],
    config: { contas: [{ nome: 'Conta 1' }] }
  };
  const mockDocument = {
    querySelectorAll: () => []
  };

  const sandbox = {
    window: mockWindow,
    document: mockDocument,
    console,
    Date,
    MAX_LOG: 200,
    horaMinSec: (t) => '12:00:00',
    historicoContas: [[], [], [], []]
  };
  vm.createContext(sandbox);
  vm.runInContext(coreSrc, sandbox);

  await t.test('ehLogDeCompra deve filtrar e rejeitar eventos de hunts, captura e drops', () => {
    const ehLog = sandbox.window.ehLogDeCompra;
    assert.equal(typeof ehLog, 'function', 'ehLogDeCompra deve ser uma função');

    // Casos que DEVEM ser rejeitados (hunts, captura, drops, shinies)
    assert.equal(ehLog({ msg: '[Hunts] Mudando para a hunt Viridian Forest...' }), false);
    assert.equal(ehLog({ msg: '[Hunts] Mudou para a hunt Diglett Cave!' }), false);
    assert.equal(ehLog({ msg: '⏭️ [Top Catch] Hunt viridian pulada pelo treinador.' }), false);
    assert.equal(ehLog({ msg: '🎯 [Top Catch] Pidgey capturado!' }), false);
    assert.equal(ehLog({ msg: '✨ [Shiny] Um Pokémon Shiny (Rattata) foi visto em campo!' }), false);
    assert.equal(ehLog({ msg: '💎 [Drop Raro] 1× Water Stone obtido!' }), false);
    assert.equal(ehLog({ msg: '⚠️ [Captura] Pokébolas esgotadas!' }), false);
    assert.equal(ehLog({ msg: '[Mini Game] Palpite enviado' }), false);

    // Casos que DEVEM ser aceitos (compras, sniper, sorteios, mercado)
    assert.equal(ehLog({ msg: '🎲 [Sorteio] Entrou no sorteio: Master Ball', nivel: 'agendado' }), true);
    assert.equal(ehLog({ msg: '🎲 [Sorteio] Charizard → Ganhou', nivel: 'comprado' }), true);
    assert.equal(ehLog({ msg: '🛒 [Compra] Comprou 1× Mega Stone', nivel: 'comprado' }), true);
    assert.equal(ehLog({ msg: '⚡ Sniper ligado nesta conta.', nivel: 'info' }), true);
    assert.equal(ehLog({ msg: '📦 [Mercado] Pacote enviado: anúncio', nivel: 'info' }), true);
    assert.equal(ehLog({ msg: '[Flip Mercado] Anunciando Pokémon #6 por 100M', nivel: 'info' }), true);
    assert.equal(ehLog({ msg: 'Sugestão: 1× Fire Stone por 1.000 Coins', nivel: 'info' }), true);
    assert.equal(ehLog({ msg: 'Aprovado: 1× Dragonite', nivel: 'info' }), true);
  });

  await t.test('Dashboard de Mercado: Cálculo de KPIs, Saldos e Filtro Ambos/Compras/Vendas', () => {
    const mercadoSrc = fs.readFileSync('src/renderer/mercado.js', 'utf8');

    // Mock ambiente para mercado.js
    const mockDOM = {
      querySelector: () => null,
      querySelectorAll: () => []
    };
    const ctxMercado = {
      window: {
        numBR: (n) => String(n),
        nomeMoeda: (m) => m === 'orb' ? 'Gemas' : 'Coins',
        config: { contas: [{ nome: 'Conta 1' }] }
      },
      document: mockDOM,
      $: () => null,
      $$: () => [],
      el: () => ({ append: () => {} }),
      setInterval: () => {},
      clearInterval: () => {},
      historicoGlobal: new Map(),
      console,
      Date,
      Math
    };
    vm.createContext(ctxMercado);
    vm.runInContext(mercadoSrc, ctxMercado);

    const opsExemplo = [
      {
        uid: '1',
        em: Date.now(),
        tipo: 'compra',
        resultado: 'comprado',
        total: 5000,
        moeda: 'gold',
        conta: 0
      },
      {
        uid: '2',
        em: Date.now(),
        tipo: 'compra',
        resultado: 'comprado',
        total: 10,
        moeda: 'orb',
        conta: 0
      },
      {
        uid: '3',
        em: Date.now(),
        tipo: 'venda',
        resultado: 'vendido',
        total: 12000,
        moeda: 'gold',
        conta: 0
      },
      {
        uid: '4',
        em: Date.now(),
        tipo: 'venda',
        resultado: 'vendido',
        total: 25,
        moeda: 'orb',
        conta: 0
      },
      {
        uid: '5',
        em: Date.now(),
        tipo: 'sorteio',
        resultado: 'ganhou',
        total: 1000,
        moeda: 'gold',
        conta: 0
      },
      {
        uid: '6',
        em: Date.now(),
        tipo: 'sorteio',
        resultado: 'perdeu',
        total: 2000,
        moeda: 'gold',
        conta: 0
      }
    ];

    const kpis = ctxMercado.calcularKpisMercado(opsExemplo);
    assert.equal(kpis.compras, 3, 'Deve contar 3 compras (2 compras normais + 1 sorteio ganho)');
    assert.equal(kpis.vendas, 2, 'Deve contar 2 vendas');
    assert.equal(kpis.gastoGold, 6000, 'Gasto em gold deve ser 5000 + 1000 = 6000');
    assert.equal(kpis.gastoOrb, 10, 'Gasto em orb deve ser 10');
    assert.equal(kpis.receitaGold, 12000, 'Receita em gold deve ser 12000');
    assert.equal(kpis.receitaOrb, 25, 'Receita em orb deve ser 25');
    assert.equal(kpis.saldoGold, 6000, 'Saldo líquido gold = 12000 - 6000 = +6000');
    assert.equal(kpis.saldoOrb, 15, 'Saldo líquido orb = 25 - 10 = +15');
    assert.equal(kpis.sorteiosGanhos, 1, '1 sorteio ganho');
    assert.equal(kpis.sorteiosPerdidos, 1, '1 sorteio perdido');
    assert.equal(kpis.taxaVit, 50, 'Taxa de vitória deve ser 50% (1 de 2)');
  });
});
