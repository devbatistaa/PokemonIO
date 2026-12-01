'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('Sniper Catálogo & Seleção de Alvos', () => {
  const sniperCode = fs.readFileSync(path.join(__dirname, '../src/renderer/sniper.js'), 'utf8');

  test('sniper.js possui listeners de clique para abrir catálogo e espécies', () => {
    assert.ok(sniperCode.includes("$('#abrir-catalogo')?.addEventListener('click'"), 'Deve conter listener para #abrir-catalogo');
    assert.ok(sniperCode.includes("$('#abrir-especies')?.addEventListener('click'"), 'Deve conter listener para #abrir-especies');
  });

  test('sniper.js possui listeners de toolbar para catálogo de itens (limpar, marcar visíveis, desmarcar)', () => {
    assert.ok(sniperCode.includes("$('#catalogo-limpar-sel')?.addEventListener('click'"), 'Deve conter listener para #catalogo-limpar-sel');
    assert.ok(sniperCode.includes("$('#catalogo-marcar-visiveis')?.addEventListener('click'"), 'Deve conter listener para #catalogo-marcar-visiveis');
    assert.ok(sniperCode.includes("$('#catalogo-desmarcar-visiveis')?.addEventListener('click'"), 'Deve conter listener para #catalogo-desmarcar-visiveis');
  });

  test('sniper.js atualiza contador de itens visíveis e rótulo de filtro em desenharCatalogo', () => {
    assert.ok(sniperCode.includes('catalogo-qtd-visiveis'), 'Deve atualizar #catalogo-qtd-visiveis');
    assert.ok(sniperCode.includes('catalogo-rotulo-filtro'), 'Deve atualizar #catalogo-rotulo-filtro');
  });

  test('sniper.js gerencia chips e inputs ocultos em atualizarItensEscolhidosNoForm e atualizarEspecieEscolhidaNoForm', () => {
    assert.ok(sniperCode.includes('function atualizarItensEscolhidosNoForm'), 'Deve definir atualizarItensEscolhidosNoForm');
    assert.ok(sniperCode.includes('function atualizarEspecieEscolhidaNoForm'), 'Deve definir atualizarEspecieEscolhidaNoForm');
    assert.ok(sniperCode.includes('chip-item-escolhido'), 'Deve estilizar chips de itens escolhidos');
  });

  test('sniper.js serializa e desserializa itemIds e todosItens no formulário de regras', () => {
    assert.ok(sniperCode.includes("f.get('todosItens') === 'true'"), 'Deve ler todosItens no submit');
    assert.ok(sniperCode.includes("f.get('itemIds')"), 'Deve ler itemIds no submit');
    assert.ok(sniperCode.includes('r.todosItens'), 'Deve restaurar todosItens ao editar');
    assert.ok(sniperCode.includes('r.itemIds'), 'Deve restaurar itemIds ao editar');
  });
});
