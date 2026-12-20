'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const rel = require('../src/renderer/relatorio-telegram.js');

describe('Telegram: Relatório Periódico de Farm e Progresso', () => {
  test('formatarRelatorioTelegram calcula deltas do período, XP p/ próximo nível e raros obtidos', () => {
    const agora = 1_765_000_000_000;
    const umaHoraAtras = agora - 3_600_000;
    const telAntes = {
      inicio: umaHoraAtras - 1000,
      nivel: 500,
      goldGanho: 1_000_000,
      xpPokemon: 10_000_000,
      xpTreinador: 2_000_000,
      abates: 400,
      shiniesVistos: 0,
      shiniesCapturados: 0,
      drops: { boss: 1, chave: 0, shinyStone: 0, bike: 0, ovoShiny: 0, mystic: 0 }
    };
    const snap = rel.criarSnapshot(telAntes, umaHoraAtras);
    snap.extras['Mega Stone Box'] = 1;

    const telAgora = {
      inicio: umaHoraAtras - 1000,
      nivel: 500,
      hunt: 'Ancient Pupitar · Outland',
      goldGanho: 3_500_000,
      goldH: 2_500_000,
      xpPokemon: 22_000_000,
      xpTreinador: 5_000_000,
      xpH: 3_000_000,
      abates: 1_400,
      shiniesVistos: 1,
      shiniesCapturados: 1,
      drops: { boss: 3, chave: 1, shinyStone: 0, bike: 0, ovoShiny: 0, mystic: 0 },
      ativo: {
        nome: 'Charizard',
        nivel: 1996,
        xp: 4_000_000,
        xpProx: 10_000_000
      }
    };

    const texto = rel.formatarRelatorioTelegram({
      intervaloMin: 60,
      agora,
      contasInfo: [
        { idx: 0, nome: 'Taudo 1', habilitada: true, conectado: true, tel: telAgora, snapshot: snap },
        { idx: 1, nome: 'Taudo 2', habilitada: true, conectado: false, tel: null, snapshot: null },
        { idx: 2, nome: 'Taudo 3', habilitada: false, conectado: true, tel: telAgora, snapshot: snap }
      ]
    });

    assert.ok(texto.includes('última 1h'), 'Deve exibir o cabeçalho do período de 1h');
    assert.ok(texto.includes('Taudo 1'), 'Deve incluir conta habilitada conectada');
    assert.ok(texto.includes('Ancient Pupitar'), 'Deve mostrar rota atual');
    assert.ok(texto.includes('+2,5M'), 'Deve calcular delta de Gold ganho no período');
    assert.ok(texto.includes('+12M'), 'Deve calcular delta de XP Pokémon no período');
    assert.ok(texto.includes('faltam 6M XP p/ Nv 1.997'), 'Deve informar quanto XP falta pro próximo nível');
    assert.ok(texto.includes('2× Boss Token'), 'Deve calcular diferença de Boss Tokens na hora');
    assert.ok(texto.includes('1× Frag. Chave'), 'Deve calcular Frag. Chave ganho na hora');
    assert.ok(texto.includes('1× Mega Stone Box'), 'Deve incluir drops raros extras registrados');
    assert.ok(texto.includes('1× Shiny capturado'), 'Deve destacar shiny capturado no período');
    assert.ok(texto.includes('Taudo 2') && texto.includes('offline'), 'Deve indicar conta offline');
    assert.ok(!texto.includes('Taudo 3'), 'Não deve incluir conta desmarcada');
  });

  test('calcularTextoProximoNivel usa fallback do Treinador quando Pokémon não traz xpProx', () => {
    const txt = rel.calcularTextoProximoNivel({
      nivel: 1167,
      xpAtual: 15_000_000,
      xpProx: 20_000_000,
      xpH: 10_000_000,
      ativo: { nome: 'Venusaur', nivel: 1173 }
    }, 5_000_000, 10_000_000, 1);

    assert.ok(txt.includes('Treinador Nv 1.167'));
    assert.ok(txt.includes('faltam 5M XP p/ Nv 1.168'));
    assert.ok(txt.includes('~30 min'));
  });
});

describe('Telegram & Sniper: Limiar de aprovação e resposta interativa', () => {
  test('precisaAprovacaoSniper respeita chave manual e limiar opcional por moeda', () => {
    assert.equal(rel.precisaAprovacaoSniper({ aprovar: true }, 1000, 'gold'), true);
    assert.equal(rel.precisaAprovacaoSniper({ aprovar: false }, 1000, 'gold'), false);

    const regraLimiar = {
      aprovar: false,
      aprovarApartirGold: 200_000_000,
      aprovarApartirGemas: 50
    };
    assert.equal(rel.precisaAprovacaoSniper(regraLimiar, 150_000_000, 'gold'), false);
    assert.equal(rel.precisaAprovacaoSniper(regraLimiar, 200_000_000, 'gold'), true);
    assert.equal(rel.precisaAprovacaoSniper(regraLimiar, 250_000_000, 'gold'), true);
    assert.equal(rel.precisaAprovacaoSniper(regraLimiar, 49, 'orb'), false);
    assert.equal(rel.precisaAprovacaoSniper(regraLimiar, 50, 'orb'), true);
  });

  test('formatarPerguntaSniperTelegram inclui conta, pokemon, level, IVs, preco e pergunta', () => {
    const msg = rel.formatarPerguntaSniperTelegram({
      id: 987,
      nome: 'Garchomp',
      speciesId: 445,
      nivel: 1850,
      potencia: 4,
      qualidade: 2.35,
      notaFinal: 4.82,
      shiny: true,
      ivTotal: 175,
      ivs: { hp: 29, atk: 31, def: 28, spatk: 27, spdef: 29, spd: 31 },
      preco: 250_000_000,
      moeda: 'gold',
      qtd: 1
    }, 'Conta 2');

    assert.ok(msg.includes('Conta 2'));
    assert.ok(msg.includes('Garchomp'));
    assert.ok(msg.includes('Nv 1.850'));
    assert.ok(msg.includes('IVs (175/192)'));
    assert.ok(msg.includes('ATK 31'));
    assert.ok(msg.includes('250M Coins'));
    assert.ok(msg.includes('Deseja comprar no jogo?'));
  });

  test('interpretarRespostaSniperTelegram reconhece sim/nao com acento e ignora conversa normal', () => {
    assert.equal(rel.interpretarRespostaSniperTelegram('sim'), 'comprar');
    assert.equal(rel.interpretarRespostaSniperTelegram('Sim!'), 'comprar');
    assert.equal(rel.interpretarRespostaSniperTelegram('COMPRAR'), 'comprar');
    assert.equal(rel.interpretarRespostaSniperTelegram('não'), 'ignorar');
    assert.equal(rel.interpretarRespostaSniperTelegram('nao'), 'ignorar');
    assert.equal(rel.interpretarRespostaSniperTelegram('ignorar'), 'ignorar');
    assert.equal(rel.interpretarRespostaSniperTelegram('quanto custou aquele outro?'), null);
  });

  test('formatarPerguntaSniperTelegram inclui custo medio estimado do Pokemon e vendas recentes', () => {
    const linhasHist = [
      { id: 1, tipo: 'pokemon', nome: 'Garchomp', moeda: 'gold', bruto: 300_000_000 },
      { id: 2, tipo: 'pokemon', nome: 'Garchomp', moeda: 'gold', bruto: 340_000_000 },
      { id: 3, tipo: 'pokemon', nome: 'Pikachu', moeda: 'gold', bruto: 10_000_000 }
    ];
    const mediaPokemon = rel.resumirMediaPokemonHistorico(linhasHist, 'Garchomp');
    assert.deepEqual(mediaPokemon, {
      totalVendas: 2,
      qtdCoins: 2,
      mediaCoins: 320_000_000,
      qtdGemas: 0,
      mediaGemas: 0
    });

    const msg = rel.formatarPerguntaSniperTelegram({
      id: 988,
      nome: 'Garchomp',
      speciesId: 445,
      tipos: ['DRAGON', 'GROUND'],
      funcao: { rotulo: '⚔️ Atacante Físico' },
      nivel: 1850,
      potencia: 4,
      qualidade: 1.4,
      notaFinal: 3.85,
      shiny: true,
      ivTotal: 175,
      ivs: { hp: 29, atk: 31, def: 28, spatk: 27, spdef: 29, spd: 31 },
      preco: 250_000_000,
      moeda: 'gold',
      qtd: 1,
      estMercado: {
        minCoins: 300_000_000,
        maxCoins: 450_000_000,
        textoCoins: '300M – 450M Coins',
        textoGemas: '125 – 188 Gemas',
        cotacaoGemaCoins: 2_400_000
      },
      mediaMercadoPokemon: mediaPokemon
    }, 'Conta 2');

    assert.ok(msg.includes('Tipo: Dragão (DRAGON) / Terra (GROUND)'));
    assert.ok(msg.includes('Função no time: ⚔️ Atacante Físico'));
    assert.ok(msg.includes('Valor estimado: 300M – 450M Coins'));
    assert.ok(msg.includes('~17% abaixo do valor estimado'));
    assert.ok(msg.includes('Vendas recentes (24h): média 320M Coins (2×)'));
  });

  test('formatarResultadoCompraTelegram cobre entrada em sorteio, vitoria, derrota e compra direta', () => {
    const entrou = rel.formatarResultadoCompraTelegram({
      contaNome: 'Conta 2', nome: 'Garchomp', tipo: 'sorteio', resultado: 'aguardando', preco: 250_000_000, moeda: 'gold'
    });
    const ganhouSorteio = rel.formatarResultadoCompraTelegram({
      contaNome: 'Conta 2', nome: 'Garchomp', tipo: 'sorteio', resultado: 'ganhou', preco: 250_000_000, moeda: 'gold'
    });
    const perdeuSorteio = rel.formatarResultadoCompraTelegram({
      contaNome: 'Conta 2', nome: 'Garchomp', tipo: 'sorteio', resultado: 'perdeu', preco: 250_000_000, moeda: 'gold', motivo: 'vendido para outro jogador'
    });
    const compraDireta = rel.formatarResultadoCompraTelegram({
      contaNome: 'Conta 2', nome: 'Shiny Stone', tipo: 'direta', resultado: 'ganhou', preco: 50, moeda: 'orb'
    });

    assert.ok(entrou.includes('Entrou no sorteio de Garchomp'));
    assert.ok(ganhouSorteio.includes('GANHOU o sorteio de Garchomp'));
    assert.ok(perdeuSorteio.includes('Perdeu o sorteio de Garchomp'));
    assert.ok(perdeuSorteio.includes('vendido para outro jogador'));
    assert.ok(compraDireta.includes('Compra realizada com sucesso: Shiny Stone (50 Gemas)'));
  });

  test('formatarRelatorioTelegram inclui saldos, capturas, buffs com tempo, Top Catch, Sniper e resumo geral', () => {
    const agora = 1_765_000_000_000;
    const umaHoraAtras = agora - 3_600_000;
    const snap = rel.criarSnapshot({
      inicio: umaHoraAtras - 1000,
      nivel: 2117,
      goldGanho: 1_000_000,
      xpPokemon: 10_000_000,
      xpTreinador: 10_000_000,
      abates: 500,
      capturas: 20,
      gastos: { bolas: 500 },
      ativo: { nome: 'Charizard', nivel: 2101 }
    }, umaHoraAtras, { topCatchQtd: 290 });

    const tel1 = {
      inicio: umaHoraAtras - 1000,
      nivel: 2118,
      xpAtual: 100_000_000,
      xpProx: 250_000_000,
      hunt: 'Scizor · Kanto · Nv 470',
      goldGanho: 3_590_000,
      goldH: 2_530_000,
      xpPokemon: 160_450_000,
      xpTreinador: 160_450_000,
      xpH: 147_150_000,
      abates: 2043,
      capturas: 78,
      gastos: { bolas: 1900 },
      buffs: {
        xpPk: 2.35,
        xpTr: 2.35,
        agoraServidor: agora,
        itens: [
          { rotulo: 'Kick · XP', ate: agora + 25 * 60_000 },
          { rotulo: 'Shiny Lure', ate: agora + 75 * 60_000 },
          { rotulo: 'Expirado', ate: agora - 1000 }
        ]
      },
      ativo: { nome: 'Charizard', nivel: 2103, xp: 10_000_000, xpProx: 40_000_000 }
    };

    const texto = rel.formatarRelatorioTelegram({
      intervaloMin: 60,
      agora,
      contasInfo: [
        {
          idx: 0, nome: 'TauDo', habilitada: true, conectado: true,
          gold: 185_000_000, gemas: 120, diamantes: 5,
          captura: { ativo: true, ballId: 4, bolas: { 4: 2450 } },
          topCatch: { ativo: true, pausadoShiny: false, especiesSemana: 304 },
          sniper: { ativo: true, agendados: 2 },
          tel: tel1, snapshot: snap
        },
        {
          idx: 1, nome: 'Conta 2', habilitada: true, conectado: true,
          gold: 50_000_000, gemas: 10,
          tel: { ...tel1, abates: 1500, capturas: 40 }, snapshot: snap
        }
      ]
    });

    assert.ok(texto.includes('Saldo: 185M C · 120 G · 5 💎'));
    assert.ok(texto.includes('58 cap.'));
    assert.ok(texto.includes('Charizard: 🎉 Upou +2 nv (2.101 → 2.103)'));
    assert.ok(texto.includes('Treinador: 🎉 Upou +1 nv (2.117 → 2.118)'));
    assert.ok(texto.includes('Kick · XP (25m)'));
    assert.ok(texto.includes('Shiny Lure (1h15m)'));
    assert.ok(!texto.includes('Expirado'));
    assert.ok(texto.includes('Top Catch: Ativo (304 esp. · +14 na hora)'));
    assert.ok(texto.includes('Captura ON (Ultra Ball: 2.450 · -1.400 bolas)'));
    assert.ok(texto.includes('Sniper ON (2 fila)'));
    assert.ok(texto.includes('📌 Total (2/2 on):'));
  });
});
