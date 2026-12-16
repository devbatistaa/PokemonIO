'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { criarMotor } = require('./harness/motor');

const MARGEM = 800;
const regraTipo = (extra = {}) => ({
  id: 'tipo1',
  ativa: true,
  tipo: 'pokemon',
  maxGold: 5000,
  maxGemas: 0,
  maxQtd: 0,
  compradas: 0,
  ...extra
});

describe('Sniper: filtro por tipo de Pokémon (Ginásio / Time)', () => {
  test('regra com 1 tipo envia elementos no market.listar e compra apenas Pokémon daquele tipo', async () => {
    const m = await criarMotor();
    m.comando({
      tipo: 'sniper',
      ativo: true,
      regras: [regraTipo({ tiposPokemon: ['NORMAL'] })],
      margemMs: MARGEM,
      varreduraSeg: 20
    });
    m.pacote({ t: 'estado', servidorAgora: m.agora(), gold: 10_000 });

    await m.avancar(300);
    const listagens = m.enviadosDo('market.listar');
    assert.ok(listagens.length >= 1, 'Deve enviar market.listar ao varrer');
    assert.deepEqual(listagens[0].elementos, ['NORMAL']);

    m.pacote({
      t: 'market',
      aba: 'anuncios',
      anuncios: [
        { id: 8101, tipo: 'pokemon', ficha: { speciesId: 6, nome: 'Charizard', tipos: ['FIRE', 'FLYING'], level: 100 }, preco: 1000, moeda: 'gold', qtd: 1, compravelEm: 0, estado: 'aberto' },
        { id: 8102, tipo: 'pokemon', ficha: { speciesId: 143, nome: 'Snorlax', tipos: ['NORMAL'], level: 100 }, preco: 1000, moeda: 'gold', qtd: 1, compravelEm: 0, estado: 'aberto' }
      ]
    });

    m.comando({ tipo: 'reivindicacao', id: 8102, ok: true });
    await m.avancar(20);

    const compras = m.enviadosDo('market.comprar');
    assert.equal(compras.length, 1);
    assert.equal(compras[0].id, 8102);
  });

  test('regra com múltiplos tipos aceita qualquer um dos tipos escolhidos', async () => {
    const m = await criarMotor();
    m.comando({
      tipo: 'sniper',
      ativo: true,
      regras: [regraTipo({ tiposPokemon: ['FIRE', 'DRAGON'] })],
      margemMs: MARGEM,
      varreduraSeg: 20
    });
    m.pacote({ t: 'estado', servidorAgora: m.agora(), gold: 10_000 });

    await m.avancar(300);
    const listagens = m.enviadosDo('market.listar');
    assert.deepEqual(listagens[0].elementos, []);

    m.pacote({
      t: 'market',
      aba: 'anuncios',
      anuncios: [
        { id: 8201, tipo: 'pokemon', ficha: { speciesId: 130, nome: 'Gyarados', tipos: ['WATER', 'FLYING'], level: 100 }, preco: 1000, moeda: 'gold', qtd: 1, compravelEm: 0, estado: 'aberto' },
        { id: 8202, tipo: 'pokemon', ficha: { speciesId: 149, nome: 'Dragonite', tipos: ['DRAGON', 'FLYING'], level: 100 }, preco: 1000, moeda: 'gold', qtd: 1, compravelEm: 0, estado: 'aberto' }
      ]
    });

    m.comando({ tipo: 'reivindicacao', id: 8202, ok: true });
    await m.avancar(20);

    const compras = m.enviadosDo('market.comprar');
    assert.equal(compras.length, 1);
    assert.equal(compras[0].id, 8202);
  });
});
