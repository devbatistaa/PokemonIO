'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('Top Catch: Tela Dedicada e Dashboard Limpo', () => {
  const dashCode = fs.readFileSync(path.join(__dirname, '../src/renderer/dashboard.js'), 'utf8');
  const tcCode = fs.readFileSync(path.join(__dirname, '../src/renderer/top-catch.js'), 'utf8');
  const htmlCode = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const coreCode = fs.readFileSync(path.join(__dirname, '../src/renderer/core.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');

  test('Dashboard está limpo sem layout espremido (sem banner no topo nem blocos pesados nos cartões)', () => {
    assert.ok(!htmlCode.includes('id="dash-tc-banner-geral"'), 'index.html não deve ter banner espremendo o dashboard');
    assert.ok(!dashCode.includes('desenharBannerTopCatchGeral'), 'dashboard.js não deve desenhar banner');
    assert.ok(!dashCode.includes('dash-tc-sanfona-mapas'), 'dashboard.js não deve ter sanfonas espremendo os cartões');
    assert.ok(!dashCode.includes('secaoTopCatch'), 'dashboard.js não deve poluir os cartões com bloco de top catch');
  });

  test('index.html mantém a seção de dados do Top Catch e oculta as abas removidas da barra', () => {
    assert.ok(!htmlCode.includes('data-vista="topcatch"'), 'Botão data-vista="topcatch" deve ter sido removido da barra');
    assert.ok(!htmlCode.includes('data-vista="minigame"'), 'Botão data-vista="minigame" deve ter sido removido da barra');
    assert.ok(htmlCode.includes('id="vista-topcatch"'), 'Deve conter <section id="vista-topcatch">');
    assert.ok(htmlCode.includes('id="topcatch-dock-contas"'), 'Deve conter dock de contas do Top Catch');
    assert.ok(htmlCode.includes('id="topcatch-status-conta-conteudo"'), 'Deve conter coluna de status');
    assert.ok(htmlCode.includes('id="topcatch-grade-mapas"'), 'Deve conter grid espaçoso de mapas');
    assert.ok(htmlCode.includes('src="top-catch.js"'), 'Deve carregar top-catch.js');
  });

  test('top-catch.js implementa toda a lógica de Top Catch com dock de contas e filtros baseados no Sniper', () => {
    assert.ok(tcCode.includes('function obterDadosTopCatchConta('), 'Deve definir obterDadosTopCatchConta');
    assert.ok(tcCode.includes('function montarTopCatch()'), 'Deve definir montarTopCatch');
    assert.ok(tcCode.includes('function desenharTopCatch()'), 'Deve definir desenharTopCatch');
    assert.ok(tcCode.includes('function desenharDockContasTopCatch()'), 'Deve definir desenharDockContasTopCatch');
    assert.ok(tcCode.includes('function desenharStatusTopCatchConta()'), 'Deve definir desenharStatusTopCatchConta');
    assert.ok(tcCode.includes('function desenharGradeMapasTopCatch()'), 'Deve definir desenharGradeMapasTopCatch');
    assert.ok(tcCode.includes('viajarParaHunt'), 'Deve suportar viagem rápida para as rotas');
  });

  test('core.js e app.js conectam a navegação e o ciclo de vida do Top Catch', () => {
    assert.ok(coreCode.includes("nomeVista === 'topcatch'"), 'core.js deve acionar Top Catch em irPara');
    assert.ok(appCode.includes('montarTopCatch'), 'app.js deve inicializar montarTopCatch no boot');
    assert.ok(appCode.includes('vista-topcatch'), 'app.js deve atualizar Top Catch ao capturar pokémon se a tela estiver aberta');
  });

  test('Lógica pura: Cálculo de status de mapas pendentes vs concluídos', () => {
    const huntsMock = [
      {
        slug: 'rota_01', nome: 'Rota 1', regiao: 'kanto', nivel: 1, liberada: true,
        especies: [{ pokeId: 16, nome: 'Pidgey' }, { pokeId: 19, nome: 'Rattata' }]
      },
      {
        slug: 'floresta_viridian', nome: 'Floresta Viridian', regiao: 'kanto', nivel: 5, liberada: true,
        especies: [{ pokeId: 10, nome: 'Caterpie' }, { pokeId: 13, nome: 'Weedle' }, { pokeId: 25, nome: 'Pikachu' }]
      },
      {
        slug: 'outland_floresta', nome: 'Outland Floresta', regiao: 'outland', nivel: 150, liberada: true,
        especies: [{ pokeId: 2123, nome: 'Furious Scizor' }]
      }
    ];

    // Simula capturados: Pidgey (16) e Weedle (13) já capturados
    const capturadosMock = { 16: 1732000000000, 13: 1732000000000 };

    const resultado = huntsMock.map((h) => {
      const faltam = h.especies.filter((e) => !capturadosMock[e.pokeId]);
      return {
        slug: h.slug,
        nome: h.nome,
        total: h.especies.length,
        faltam,
        qtdFaltam: faltam.length,
        completa: faltam.length === 0
      };
    });

    // Rota 1: Pidgey pego, falta Rattata (1/2) -> pendente
    const r1 = resultado.find((x) => x.slug === 'rota_01');
    assert.equal(r1.qtdFaltam, 1);
    assert.equal(r1.completa, false);
    assert.equal(r1.faltam[0].nome, 'Rattata');

    // Floresta Viridian: Weedle pego, faltam Caterpie e Pikachu (2/3) -> pendente
    const fv = resultado.find((x) => x.slug === 'floresta_viridian');
    assert.equal(fv.qtdFaltam, 2);
    assert.equal(fv.completa, false);

    // Se capturarmos Furious Scizor (2123), Outland Floresta vira 100% concluída
    capturadosMock[2123] = Date.now();
    const outlandFaltam = huntsMock[2].especies.filter((e) => !capturadosMock[e.pokeId]);
    assert.equal(outlandFaltam.length, 0);
  });
});
