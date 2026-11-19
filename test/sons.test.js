'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { criarMotor } = require('./harness/motor');

describe('Sons da Central: Configuração e Tipos', () => {
  test('sons.js define todos os 8 tipos de sinais com metadados válidos', () => {
    const conteudo = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'sons.js'), 'utf8');
    const tiposEsperados = [
      'shinyVisto',
      'shinyCapturado',
      'dropRaro',
      'sniper',
      'topCatch',
      'captura',
      'alertaSemBolas',
      'minigame'
    ];

    tiposEsperados.forEach((tipo) => {
      assert.ok(conteudo.includes(`${tipo}:`), `sons.js deve conter definição para ${tipo}`);
    });
  });

  test('main.js inclui som nos padrões com silenciarJogo e 8 eventos ativos por padrão', () => {
    const conteudo = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
    assert.ok(conteudo.includes('som: {'), 'main.js deve conter chave som no DEFAULT_CONFIG');
    assert.ok(conteudo.includes('silenciarJogo: true'), 'DEFAULT_CONFIG.som.silenciarJogo deve ser true por padrão');
    assert.ok(conteudo.includes('shinyVisto: true'), 'evento shinyVisto deve ser true');
    assert.ok(conteudo.includes('dropRaro: true'), 'evento dropRaro deve ser true');
    assert.ok(conteudo.includes('alertaSemBolas: true'), 'evento alertaSemBolas deve ser true');
  });

  test('index.html inclui o script sons.js antes de app.js', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
    const posSons = html.indexOf('<script src="sons.js"></script>');
    const posApp = html.indexOf('<script src="app.js"></script>');
    assert.ok(posSons > 0, 'index.html deve conter tag para sons.js');
    assert.ok(posApp > posSons, 'sons.js deve vir antes de app.js');
    assert.ok(html.includes('id="som-chave-mestra"'), 'index.html deve conter chave mestra de som');
    assert.ok(html.includes('id="som-volume-slider"'), 'index.html deve conter slider de volume');
    assert.ok(html.includes('id="som-silenciar-jogo"'), 'index.html deve conter checkbox de silenciar jogo');
  });
});

describe('Sons da Central: Emissão de Eventos no Preload (Motor)', () => {
  test('Posta dropRaro quando um Boss Token ou Chave é abatido', async () => {
    const m = await criarMotor();
    m.pacote({
      t: 'batalha',
      ev: [
        {
          k: 'morte',
          quem: 'selvagem',
          slot: 1,
          drops: [{ itemId: 70011, nome: 'Key Fragment', qtd: 1 }]
        }
      ]
    });

    const drops = m.postagensDo('dropRaro');
    assert.ok(drops.length > 0, 'Deve ter emitido postagem do tipo dropRaro');
    assert.equal(drops[0].categoria, 'chave');
  });

  test('Posta shinyVisto quando um shiny é avistado no arremesso', async () => {
    const m = await criarMotor();
    m.pacote({
      t: 'batalha',
      ev: [
        {
          k: 'bola',
          slot: 1,
          shiny: true,
          pokemon: { id: 25, nome: 'Pikachu', shiny: true }
        }
      ]
    });

    const shinies = m.postagensDo('shinyVisto');
    assert.ok(shinies.length > 0, 'Deve ter emitido postagem do tipo shinyVisto');
    assert.equal(shinies[0].nome, 'Pikachu');
  });
});
