'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const solver = require('../src/renderer/minigame-solver.js');

test('regiaoDe mapeia corretamente as 9 gerações', () => {
  assert.equal(solver.regiaoDe(1), 'kanto');
  assert.equal(solver.regiaoDe(151), 'kanto');
  assert.equal(solver.regiaoDe(152), 'johto');
  assert.equal(solver.regiaoDe(251), 'johto');
  assert.equal(solver.regiaoDe(252), 'hoenn');
  assert.equal(solver.regiaoDe(386), 'hoenn');
  assert.equal(solver.regiaoDe(387), 'sinnoh');
  assert.equal(solver.regiaoDe(493), 'sinnoh');
  assert.equal(solver.regiaoDe(494), 'unova');
  assert.equal(solver.regiaoDe(649), 'unova');
  assert.equal(solver.regiaoDe(650), 'kalos');
  assert.equal(solver.regiaoDe(721), 'kalos');
  assert.equal(solver.regiaoDe(722), 'alola');
  assert.equal(solver.regiaoDe(809), 'alola');
  assert.equal(solver.regiaoDe(810), 'galar');
  assert.equal(solver.regiaoDe(905), 'galar');
  assert.equal(solver.regiaoDe(906), 'paldea');
  assert.equal(solver.regiaoDe(1025), 'paldea');
});

test('normalizarNome remove acentos, caracteres especiais e minúsculas', () => {
  assert.equal(solver.normalizarNome('Pikachu'), 'pikachu');
  assert.equal(solver.normalizarNome('Mr. Mime'), 'mrmime');
  assert.equal(solver.normalizarNome("Farfetch'd"), 'farfetchd');
  assert.equal(solver.normalizarNome('Flabébé'), 'flabebe');
  assert.equal(solver.normalizarNome('Type: Null'), 'typenull');
  assert.equal(solver.normalizarNome('Nidoran♀'), 'nidoran');
});

test('formatarPadrao formata a primeira letra com traços para as restantes', () => {
  assert.equal(solver.formatarPadrao('R', 5), 'R _ _ _ _');
  assert.equal(solver.formatarPadrao('p', 7), 'P _ _ _ _ _ _');
  assert.equal(solver.formatarPadrao('', 5), '');
  assert.equal(solver.formatarPadrao('A', 0), '');
});

test('resolverCandidatos filtra e acha Riolu com dicas da rodada', () => {
  const mockPokedex = [
    { id: 391, nome: 'Monferno', tipos: ['FIRE', 'FIGHTING'], raridade: 'UNCOMMON' },
    { id: 392, nome: 'Infernape', tipos: ['FIRE', 'FIGHTING'], raridade: 'RARE' },
    { id: 447, nome: 'Riolu', tipos: ['FIGHTING'], raridade: 'UNCOMMON' },
    { id: 448, nome: 'Lucario', tipos: ['STEEL', 'FIGHTING'], raridade: 'RARE' },
    { id: 453, nome: 'Croagunk', tipos: ['POISON', 'FIGHTING'], raridade: 'COMMON' }
  ];

  // Com dicas de tipo e região
  const cands1 = solver.resolverCandidatos({ tipos: ['FIGHTING'], regiao: 'sinnoh' }, mockPokedex);
  assert.equal(cands1.length, 5);
  // Prioriza mono-tipo primeiro
  assert.equal(cands1[0].nome, 'Riolu');

  // Com primeira letra R
  const cands2 = solver.resolverCandidatos({ tipos: ['FIGHTING'], regiao: 'sinnoh', letra: 'R' }, mockPokedex);
  assert.equal(cands2.length, 1);
  assert.equal(cands2[0].nome, 'Riolu');

  // Com tamanho 5
  const cands3 = solver.resolverCandidatos({ tipos: ['FIGHTING'], regiao: 'sinnoh', tamanho: 5 }, mockPokedex);
  assert.equal(cands3.length, 1);
  assert.equal(cands3[0].nome, 'Riolu');
});

