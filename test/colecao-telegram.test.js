'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { criarMotor } = require('./harness/motor');

describe('Telegram Coleção: notifica só quando vai para coleção e nunca quando sai para depot', () => {
  test('evento colecao com naColecao=false (mandar para depot) NÃO deve notificar; naColecao=true deve notificar com nome', async () => {
    const m = await criarMotor();
    m.pacote({
      t: 'welcome',
      estado: {
        servidorAgora: m.agora(),
        pokemons: [
          { id: 405580188, speciesId: 445, nome: 'Garchomp', level: 100, naColecao: true }
        ]
      }
    });

    // Mandar da coleção para o depot
    m.pacote({
      t: 'batalha',
      ev: [{ k: 'colecao', id: 405580188, naColecao: false, pasta: null }]
    });
    assert.equal(m.postagensDo('colecaoAdicionada').length, 0, 'Não deve notificar quando naColecao=false');

    // Adicionar novamente à coleção
    m.pacote({
      t: 'batalha',
      ev: [{ k: 'colecao', id: 405580188, naColecao: true, pasta: 'favoritos' }]
    });
    const adicionados = m.postagensDo('colecaoAdicionada');
    assert.equal(adicionados.length, 1);
    assert.equal(adicionados[0].nome, 'Garchomp');
    assert.equal(adicionados[0].pokeId, 445);
  });

  test('captura automática enviada para coleção (paraDepot=false sem vendidoAuto) deve marcar colecao=true sem duplicar com delta', async () => {
    const m = await criarMotor();
    m.pacote({
      t: 'welcome',
      estado: { servidorAgora: m.agora(), pokemons: [] }
    });

    m.pacote({
      t: 'batalha',
      ev: [
        { k: 'bola', ballId: 4, slot: 10, sucesso: true },
        {
          k: 'capturado',
          pokemon: { id: 999001, nome: 'Lucario', speciesId: 448, shiny: false },
          paraDepot: false
        }
      ]
    });

    // Se logo depois chegar o estado delta com o mesmo Pokémon na coleção, não deve duplicar
    m.pacote({
      t: 'estado',
      pokemons: [
        { id: 999001, speciesId: 448, nome: 'Lucario', naColecao: true }
      ]
    });

    const caps = m.postagensDo('capturouPokemon').filter((c) => c.pokeId === 448);
    assert.equal(caps.length, 1);
    assert.equal(caps[0].colecao, true);
    assert.equal(m.postagensDo('colecaoAdicionada').length, 0, 'Não deve disparar notificação duplicada pelo delta');
  });

  test('estado delta movendo pokémon novo para naColecao=true sem evento k:colecao deve disparar colecaoAdicionada', async () => {
    const m = await criarMotor();
    m.pacote({
      t: 'welcome',
      estado: {
        servidorAgora: m.agora(),
        pokemons: [{ id: 1001, speciesId: 25, nome: 'Pikachu', naColecao: false }]
      }
    });

    // Novo estado mostra Pokémon adicionado na coleção pela regra do jogo
    m.pacote({
      t: 'estado',
      pokemons: [{ id: 1002, speciesId: 94, nome: 'Gengar', naColecao: true }]
    });

    const cols = m.postagensDo('colecaoAdicionada');
    assert.equal(cols.length, 1);
    assert.equal(cols[0].nome, 'Gengar');
    assert.equal(cols[0].pokeId, 94);
  });

  test('aviso de remoção para depot NÃO deve disparar colecaoAdicionada', async () => {
    const m = await criarMotor();
    m.pacote({ t: 'welcome', estado: { servidorAgora: m.agora(), pokemons: [] } });
    m.pacote({
      t: 'batalha',
      ev: [{ k: 'aviso', msg: 'Pokémon movido da coleção para o depot' }]
    });
    assert.equal(m.postagensDo('colecaoAdicionada').length, 0);
  });
});
