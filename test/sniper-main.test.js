'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const PokemonCalc = require('../src/renderer/pokemon-calc');
const { criarMotor } = require('./harness/motor');

describe('PokemonCalc: Tabela Main por ATK / SP.ATK de Nascimento', () => {
  test('classificarValorTierMain classifica corretamente todas as faixas da tabela', () => {
    assert.equal(PokemonCalc.classificarValorTierMain(399).rotulo, 'Ruim');
    assert.equal(PokemonCalc.classificarValorTierMain(400).rotulo, 'Ok');
    assert.equal(PokemonCalc.classificarValorTierMain(499).rotulo, 'Ok');
    assert.equal(PokemonCalc.classificarValorTierMain(500).rotulo, 'Muito Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(599).rotulo, 'Muito Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(600).rotulo, 'Shiny Ruim');
    assert.equal(PokemonCalc.classificarValorTierMain(699).rotulo, 'Shiny Ruim');
    assert.equal(PokemonCalc.classificarValorTierMain(700).rotulo, 'Shiny Ok');
    assert.equal(PokemonCalc.classificarValorTierMain(799).rotulo, 'Shiny Ok');
    assert.equal(PokemonCalc.classificarValorTierMain(800).rotulo, 'Shiny Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(899).rotulo, 'Shiny Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(900).rotulo, 'Shiny Muito Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(999).rotulo, 'Shiny Muito Bom');
    assert.equal(PokemonCalc.classificarValorTierMain(1000).rotulo, 'Shiny Insano');
  });

  test('classificarTierMainNascimento usa ATK para atacante físico e SP.ATK para atacante especial na evolução final', () => {
    // Gible (#443) -> Garchomp (físico: baseAtk 130, baseSpAtk 80)
    const gibleForte = PokemonCalc.classificarTierMainNascimento({
      speciesId: 443,
      qualidade: 1.6,
      potencia: 5,
      shiny: false,
      ivs: { hp: 28, atk: 31, def: 28, spAtk: 15, spDef: 25, speed: 30 }
    });
    assert.equal(gibleForte.statChave, 'ATK');
    assert.ok(gibleForte.valor >= 500 && gibleForte.valor <= 599, `Esperado Muito Bom (500–599), obtido ${gibleForte.valor}`);
    assert.equal(gibleForte.rotulo, 'Muito Bom');
    assert.equal(gibleForte.ehMain, true);

    // Gengar (#94, especial: baseSpAtk 130) shiny P4
    const gengarShiny = PokemonCalc.classificarTierMainNascimento({
      speciesId: 94,
      qualidade: 1.5,
      potencia: 4,
      shiny: true,
      ivs: { hp: 28, atk: 12, def: 25, spAtk: 31, spDef: 28, speed: 31 }
    });
    assert.equal(gengarShiny.statChave, 'SP.ATK');
    assert.ok(gengarShiny.valor >= 900, `Esperado >= 900 para Gengar Shiny P4, obtido ${gengarShiny.valor}`);
  });

  test('analisarSinergiaStats rejeita abaixo de atkNascimentoMin e aprova a partir do limiar', () => {
    const fraco = PokemonCalc.analisarSinergiaStats({
      speciesId: 6, // Charizard
      qualidade: 1.0,
      potencia: 1,
      shiny: false,
      ivs: { hp: 20, atk: 20, def: 20, spAtk: 20, spDef: 20, speed: 20 }
    }, { atkNascimentoMin: 500 });
    assert.equal(fraco.aprovado, false);

    const forte = PokemonCalc.analisarSinergiaStats({
      speciesId: 445, // Garchomp P5 Q1.6 ATK 31 -> >550
      qualidade: 1.6,
      potencia: 5,
      shiny: false,
      ivs: { hp: 28, atk: 31, def: 28, spAtk: 15, spDef: 25, speed: 30 }
    }, { atkNascimentoMin: 500 });
    assert.equal(forte.aprovado, true);
    assert.ok(forte.tierMain.valor >= 500);
  });
});

describe('Sniper Motor: filtro Main (atkNascimentoMin >= 500)', () => {
  test('compra apenas Pokémon cujo ATK/SP.ATK de nascimento atinja 500+', async () => {
    const m = await criarMotor();
    m.comando({
      tipo: 'sniper',
      ativo: true,
      regras: [{
        id: 'main500',
        ativa: true,
        tipo: 'pokemon',
        atkNascimentoMin: 500,
        maxGold: 5000,
        maxGemas: 0,
        maxQtd: 0,
        compradas: 0
      }],
      margemMs: 800,
      varreduraSeg: 20
    });
    m.pacote({ t: 'estado', servidorAgora: m.agora(), gold: 10_000 });

    m.pacote({
      t: 'market',
      aba: 'anuncios',
      anuncios: [
        {
          id: 8501,
          tipo: 'pokemon',
          ficha: {
            speciesId: 445,
            nome: 'Garchomp Fraco',
            bases: { hp: 108, atk: 130, def: 95, spAtk: 80, spDef: 85, speed: 102 },
            quality: 1.0,
            potencia: 2,
            shiny: false,
            ivs: { hp: 25, atk: 20, def: 25, spAtk: 15, spDef: 20, speed: 25 }
          },
          preco: 1000,
          moeda: 'gold',
          qtd: 1,
          compravelEm: 0,
          estado: 'aberto'
        },
        {
          id: 8502,
          tipo: 'pokemon',
          ficha: {
            speciesId: 445,
            nome: 'Garchomp Main',
            bases: { hp: 108, atk: 130, def: 95, spAtk: 80, spDef: 85, speed: 102 },
            quality: 1.6,
            potencia: 5,
            shiny: false,
            ivs: { hp: 28, atk: 31, def: 28, spAtk: 15, spDef: 25, speed: 30 }
          },
          preco: 1000,
          moeda: 'gold',
          qtd: 1,
          compravelEm: 0,
          estado: 'aberto'
        }
      ]
    });

    m.comando({ tipo: 'reivindicacao', id: 8502, ok: true });
    await m.avancar(20);

    const compras = m.enviadosDo('market.comprar');
    assert.equal(compras.length, 1);
    assert.equal(compras[0].id, 8502);
  });

  test('perfis competitivos PvP (DPS Fisico, DPS Especial e Tanque) filtram corretamente pelos 6 IVs minimos', async () => {
    // Perfil Tanque / Suporte: ATK 10, SPE 15, SPA 10, HP 25, DEF 25, SPD 25
    const m = await criarMotor();
    m.comando({
      tipo: 'sniper',
      ativo: true,
      regras: [{
        id: 'pvp_tanque',
        ativa: true,
        tipo: 'pokemon',
        funcaoDesejada: 'tank',
        ivAtkMin: 10,
        ivSpeMin: 15,
        ivSpAtkMin: 10,
        ivHpMin: 25,
        ivDefMin: 25,
        ivSpDefMin: 25,
        maxGold: 5000,
        maxGemas: 0,
        maxQtd: 0,
        compradas: 0
      }],
      margemMs: 800,
      varreduraSeg: 20
    });
    m.pacote({ t: 'estado', servidorAgora: m.agora(), gold: 10_000 });

    m.pacote({
      t: 'market',
      aba: 'anuncios',
      anuncios: [
        {
          id: 8601,
          tipo: 'pokemon',
          ficha: {
            speciesId: 143,
            nome: 'Snorlax Def Baixa',
            bases: { hp: 160, atk: 110, def: 65, spAtk: 65, spDef: 110, speed: 30 },
            ivs: { hp: 30, atk: 12, def: 20, spAtk: 10, spDef: 28, speed: 16 } // def 20 < 25
          },
          preco: 1000,
          moeda: 'gold',
          qtd: 1,
          compravelEm: 0,
          estado: 'aberto'
        },
        {
          id: 8602,
          tipo: 'pokemon',
          ficha: {
            speciesId: 143,
            nome: 'Snorlax Tanque Ideal',
            bases: { hp: 160, atk: 110, def: 65, spAtk: 65, spDef: 110, speed: 30 },
            ivs: { hp: 26, atk: 10, def: 25, spAtk: 10, spDef: 25, speed: 15 }
          },
          preco: 1000,
          moeda: 'gold',
          qtd: 1,
          compravelEm: 0,
          estado: 'aberto'
        }
      ]
    });

    m.comando({ tipo: 'reivindicacao', id: 8602, ok: true });
    await m.avancar(20);

    const compras = m.enviadosDo('market.comprar');
    assert.equal(compras.length, 1);
    assert.equal(compras[0].id, 8602);
  });
});
