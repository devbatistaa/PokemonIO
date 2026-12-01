'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('Sniper: Sincronização e Multi-Contas no Mesmo Sorteio', () => {
  const coreCode = fs.readFileSync(path.join(__dirname, '../src/renderer/core.js'), 'utf8');
  const sniperCode = fs.readFileSync(path.join(__dirname, '../src/renderer/sniper.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const preloadCode = fs.readFileSync(path.join(__dirname, '../src/preload-game.js'), 'utf8');

  test('core.js exporta reivindicados e enviarCatalogoWebviews', () => {
    assert.ok(coreCode.includes('window.reivindicados = reivindicados;'), 'Deve exportar reivindicados');
    assert.ok(coreCode.includes('window.enviarCatalogoWebviews = enviarCatalogoWebviews;'), 'Deve exportar enviarCatalogoWebviews');
  });

  test('core.js enviarSniper envia margemMs, delayAposLiberarMs e mesmoSorteio', () => {
    assert.ok(coreCode.includes('margemMs: margem'), 'Deve enviar margemMs');
    assert.ok(coreCode.includes('delayAposLiberarMs: margem'), 'Deve enviar delayAposLiberarMs compatível');
    assert.ok(coreCode.includes('mesmoSorteio'), 'Deve enviar mesmoSorteio');
    assert.ok(coreCode.includes('varreduraSeg: varredura'), 'Deve enviar varreduraSeg');
  });

  test('sniper.js possui listeners de configuração para margem, varredura e mesmoSorteio', () => {
    assert.ok(sniperCode.includes("$('#sn-margem')?.addEventListener('change'"), 'Deve escutar alteração de #sn-margem');
    assert.ok(sniperCode.includes("$('#sn-varredura')?.addEventListener('change'"), 'Deve escutar alteração de #sn-varredura');
    assert.ok(sniperCode.includes("$('#sn-mesmo')?.addEventListener('change'"), 'Deve escutar alteração de #sn-mesmo');
    assert.ok(sniperCode.includes("$('#sn-mesmo').checked = sn.mesmoSorteio !== false"), 'Deve inicializar checkbox #sn-mesmo');
  });

  test('preload-game.js possui itens padrão do RMT pré-carregados', () => {
    assert.ok(preloadCode.includes('ITENS_PADRAO_RMT'), 'Deve ter ITENS_PADRAO_RMT definido');
    assert.ok(preloadCode.includes('Key Fragment'), 'Deve conter Key Fragment pré-mapeado');
    assert.ok(preloadCode.includes('Bicycle Fragment'), 'Deve conter Bicycle Fragment pré-mapeado');
    assert.ok(preloadCode.includes('AoE TM Disk Piece'), 'Deve conter AoE TM Disk Piece pré-mapeado');
    assert.ok(preloadCode.includes("c.tipo === 'catalogoItens'"), 'Deve escutar catalogoItens da central');
  });

  test('preload-game.js estende timeout do sorteio para 25s', () => {
    assert.ok(preloadCode.includes('25_000'), 'Timeout de sorteio deve ser 25s');
    assert.ok(preloadCode.includes('Sem resposta do servidor após 25s'), 'Mensagem de timeout deve indicar 25s');
  });

  test('app.js mantém mapaReivindicados persistente e gerencia mesmoSorteio', () => {
    assert.ok(appCode.includes('window.reivindicados = new Map()'), 'Deve garantir mapa persistente em window.reivindicados');
    assert.ok(appCode.includes('!permiteMultiplo && dono && dono.conta !== i'), 'Deve rejeitar contas adicionais apenas se mesmoSorteio for falso');
  });
});
