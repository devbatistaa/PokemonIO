import test from 'node:test';
import assert from 'node:assert/strict';
import pkg from '../src/renderer/pokemon-calc.js';
const { calcularPrecoVendaFlip, analisarDestinoPokemon } = pkg;

test('Flip por Conta: Cálculo e Paridade Estrita de Moedas (Coins e Gemas)', () => {
  const pkElite = {
    speciesId: 6,
    nome: 'Charizard',
    notaFinal: 3.8,
    notaAtual: 3.8,
    shiny: false
  };

  // 1. Pokémon comprado em Coins (ex: pechincha comprada por 5 Coins)
  // O preço sugerido de revenda NÃO pode ser 7 Coins, deve respeitar o piso de mercado (>= 90M)
  const flipCoins = calcularPrecoVendaFlip({
    precoCompra: 5,
    margemPct: 15,
    taxaMercadoPct: 15,
    moeda: 'gold',
    pokemon: pkElite
  });

  assert.equal(flipCoins.moeda, 'gold');
  assert.ok(flipCoins.precoVendaSugerido >= 90_000_000, `Preço em coins deve ser >= 90M, obteve ${flipCoins.precoVendaSugerido}`);
  assert.ok(flipCoins.lucroLiquidoReal > 0);

  // 2. Pokémon comprado em Gemas (ex: comprado por 10 Gemas)
  const flipGemas = calcularPrecoVendaFlip({
    precoCompra: 10,
    margemPct: 15,
    taxaMercadoPct: 15,
    moeda: 'orb',
    pokemon: { speciesId: 150, nome: 'Mewtwo', notaFinal: 3.8, notaAtual: 3.8, shiny: false }
  });

  assert.equal(flipGemas.moeda, 'orb');
  assert.ok(flipGemas.precoVendaSugerido >= 25, `Preço em gemas deve respeitar o piso mín de 25 Gemas, obteve ${flipGemas.precoVendaSugerido}`);
  assert.ok(flipGemas.lucroLiquidoReal > 0);
});

test('Flip por Conta: Proteção de Equipe vs Depot para Auto-Anúncio', () => {
  const equipeTitular = [
    { id: 101, speciesId: 150, nome: 'Mewtwo 1', slot: 0, notaFinal: 4.5 },
    { id: 102, speciesId: 150, nome: 'Mewtwo 2', slot: 1, notaFinal: 4.4 },
    { id: 103, speciesId: 150, nome: 'Mewtwo 3', slot: 2, notaFinal: 4.3 },
    { id: 104, speciesId: 150, nome: 'Mewtwo 4', slot: 3, notaFinal: 4.2 },
    { id: 105, speciesId: 150, nome: 'Mewtwo 5', slot: 4, notaFinal: 4.1 }
  ];

  const pkDepot = {
    id: 201,
    speciesId: 150,
    nome: 'Mewtwo Reserva',
    slot: null,
    nota: 3.75,
    notaFinal: 3.75,
    qualidade: 1.0,
    potencia: 1,
    ivs: { hp: 30, atk: 32, def: 25, spAtk: 32, spDef: 25, speed: 32 }
  };

  // Pokémon no time NÃO pode ser vendido sob nenhuma hipótese
  const decisaoTime = analisarDestinoPokemon({
    pokemon: { ...pkDepot, slot: 0 },
    equipe: equipeTitular,
    precoCompra: 10_000_000,
    moeda: 'gold'
  });
  assert.equal(decisaoTime.acao, 'MANTER');
  assert.ok(decisaoTime.intocavel);

  // Pokémon no Depot (slot null) com nota inferior à equipe completa é elegível para venda
  const decisaoDepot = analisarDestinoPokemon({
    pokemon: pkDepot,
    equipe: equipeTitular,
    corteTime: 5,
    precoCompra: 5,
    moeda: 'gold'
  });
  assert.equal(decisaoDepot.acao, 'VENDER');
  assert.ok(!decisaoDepot.intocavel);
  assert.ok(decisaoDepot.flip.precoVendaSugerido >= 90_000_000);
});

test('Flip por Conta: Identificação de Regras Flip em config.sniper.contas[j].regras', () => {
  const configMock = {
    sniper: {
      contas: [
        {
          ativo: true,
          regras: [
            { id: 'r1', tipo: 'flip', ativa: true, autoAnunciar: true, limiteVagasLoja: 3, descontoFlip: 70 },
            { id: 'r2', tipo: 'item', ativa: true }
          ]
        },
        {
          ativo: true,
          regras: [
            { id: 'r3', tipo: 'pokemon', ativa: true }
          ]
        }
      ]
    }
  };

  // Conta 0 tem regra flip ativa com auto-anúncio
  const regrasConta0 = configMock.sniper.contas[0].regras;
  const temFlipConta0 = regrasConta0.some(r => r.ativa && r.tipo === 'flip' && r.autoAnunciar !== false);
  assert.equal(temFlipConta0, true);

  // Conta 1 NÃO tem regra flip
  const regrasConta1 = configMock.sniper.contas[1].regras;
  const temFlipConta1 = regrasConta1.some(r => r.ativa && r.tipo === 'flip' && r.autoAnunciar !== false);
  assert.equal(temFlipConta1, false);
});
