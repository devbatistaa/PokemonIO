'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Regras = require('../src/renderer/regras');
const { criarMotor } = require('./harness/motor');

const pedidos = (m) => m.enviadosDo('market.item');

describe('Regras: Suporte a múltiplos itens e Todos os Itens', () => {
  test('cria regra com múltiplos itemIds e alvo descritivo', () => {
    const dados = {
      alvo: 'Bronze Boss Token, Water Stone',
      itemId: 0,
      itemIds: [91003, 105],
      todosItens: false,
      modo: 'fixo',
      maxGold: 50000,
      maxGemas: 0,
      maxQtd: 10
    };
    const r = Regras.regraDeItem(dados).valor;
    assert.ok(r.id);
    assert.equal(r.tipo, 'item');
    assert.deepEqual(r.itemIds, [91003, 105]);
    assert.equal(Boolean(r.todosItens), false);
    assert.equal(r.alvo, 'Bronze Boss Token, Water Stone');
  });

  test('cria regra para Todos os Itens no fixo com teto', () => {
    const dados = {
      alvo: 'Todos os Itens',
      itemId: 0,
      itemIds: [],
      todosItens: true,
      modo: 'fixo',
      maxGold: 1000,
      maxGemas: 5,
      maxQtd: 0
    };
    const r = Regras.regraDeItem(dados).valor;
    assert.equal(r.todosItens, true);
    assert.equal(r.itemIds, undefined);
  });

  test('regra com múltiplos itens permite alvo longo até 500 caracteres', () => {
    const muitosNomes = Array.from({ length: 15 }, (_, i) => `Item de Teste Longo ${i + 1}`).join(', ');
    assert.ok(muitosNomes.length > 100);
    const dados = {
      alvo: muitosNomes,
      itemId: 0,
      itemIds: [1, 2, 3],
      modo: 'fixo',
      maxGold: 100,
      maxGemas: 0,
      maxQtd: 0
    };
    const res = Regras.regraDeItem(dados);
    assert.equal(res.erro, undefined);
    assert.equal(res.valor.alvo, muitosNomes);
  });
});

describe('Motor Sniper: Varredura com múltiplos itens e fragmentos de Boss Token', () => {
  test('dispara requisição para qualquer item que conste em itemIds', async () => {
    const m = await criarMotor({
      itensPublicos: [
        { id: 91001, name: 'Fragmento de Boss Token' },
        { id: 105, name: 'Water Stone' },
        { id: 200, name: 'Small Potion' }
      ]
    });

    const regraMulti = {
      id: 'r-multi',
      ativa: true,
      tipo: 'item',
      alvo: 'Fragmento de Boss Token, Water Stone',
      itemId: 0,
      itemIds: [91001, 105],
      modo: 'fixo',
      maxGold: 2000,
      maxGemas: 0,
      maxQtd: 0,
      compradas: 0
    };

    m.comando({ tipo: 'sniper', ativo: true, regras: [regraMulti], margemMs: 800 });

    // Resumo com ofertas para 91001 e 105 (ambos abaixo do teto) e 200 (não está na regra)
    m.pacote({
      t: 'market',
      aba: 'itens',
      resumo: {
        91001: { minGold: 1500, minOrb: 0, anuncios: 1 },
        105: { minGold: 800, minOrb: 0, anuncios: 2 },
        200: { minGold: 50, minOrb: 0, anuncios: 1 }
      }
    });

    const reqs = pedidos(m);
    assert.equal(reqs.length, 2);
    assert.ok(reqs.some((x) => x.itemId === 91001 && x.moeda === 'gold'));
    assert.ok(reqs.some((x) => x.itemId === 105 && x.moeda === 'gold'));
    assert.ok(!reqs.some((x) => x.itemId === 200));
  });

  test('regra com todosItens busca todos os itens com preço abaixo do teto', async () => {
    const m = await criarMotor();

    const regraTodos = {
      id: 'r-todos',
      ativa: true,
      tipo: 'item',
      alvo: 'Todos os Itens',
      itemId: 0,
      itemIds: [],
      todosItens: true,
      modo: 'fixo',
      maxGold: 500,
      maxGemas: 0,
      maxQtd: 0,
      compradas: 0
    };

    m.comando({ tipo: 'sniper', ativo: true, regras: [regraTodos], margemMs: 800 });

    m.pacote({
      t: 'market',
      aba: 'itens',
      resumo: {
        101: { minGold: 300, minOrb: 0, anuncios: 1 },
        102: { minGold: 450, minOrb: 0, anuncios: 1 },
        103: { minGold: 900, minOrb: 0, anuncios: 1 } // Acima do teto (500)
      }
    });

    const reqs = pedidos(m);
    assert.equal(reqs.length, 2);
    assert.ok(reqs.some((x) => x.itemId === 101));
    assert.ok(reqs.some((x) => x.itemId === 102));
    assert.ok(!reqs.some((x) => x.itemId === 103));
  });

  test('reconhece Fragmento de Boss Token pelo nome (PT e EN) de forma flexível', async () => {
    const m = await criarMotor({
      itensPublicos: [
        { id: 91001, name: 'Boss Token Fragment' }
      ]
    });

    // Usuário configurou com nome em português: "Fragmento de Boss Token"
    const regraFragPT = {
      id: 'r-frag',
      ativa: true,
      tipo: 'item',
      alvo: 'Fragmento de Boss Token',
      itemId: 0,
      modo: 'fixo',
      maxGold: 5000,
      maxGemas: 0,
      maxQtd: 0,
      compradas: 0
    };

    m.comando({ tipo: 'sniper', ativo: true, regras: [regraFragPT], margemMs: 800 });

    m.pacote({
      t: 'market',
      aba: 'itens',
      resumo: {
        91001: { minGold: 4000, minOrb: 0, anuncios: 1 }
      }
    });

    const reqs = pedidos(m);
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].itemId, 91001);
  });
});
