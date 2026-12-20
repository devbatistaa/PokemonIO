const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../src/renderer/pokemon-calc.js');

describe('Calculadora Pokémon e Projeção de Evoluções', () => {
  test('Deve calcular com precisão a nota de Charizard da telemetria real (3.138)', () => {
    const res = calc.avaliarPokemon({
      id: 41422252,
      speciesId: 6, // Charizard
      nome: 'Charizard',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.notaAtual, 3.138);
    assert.equal(res.melhorFormaFinal.nome, 'Charizard');
    assert.equal(res.melhorFormaFinal.notaFinal, 3.138);
    assert.equal(res.ehFormaFinal, true);
    assert.equal(res.valeAPena, false); // 3.138 < 3.5
  });

  test('Deve projetar evolução de Charmander até Charizard e manter os ancestrais', () => {
    const res = calc.avaliarPokemon({
      id: 100,
      speciesId: 4, // Charmander
      nome: 'Charmander',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.notaAtual, 2.495);
    assert.equal(res.melhorFormaFinal.nome, 'Charizard');
    assert.equal(res.melhorFormaFinal.notaFinal, 3.138);
    assert.equal(res.ehFormaFinal, false);
    assert.equal(res.valeAPena, false);
  });

  test('Deve calcular Blastoise da Conta 2 com Nota >= 3.5 e classificar como "Vale a Pena"', () => {
    const res = calc.avaliarPokemon({
      id: 65712778,
      speciesId: 9, // Blastoise
      nome: 'Blastoise',
      quality: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 }
    });

    assert.equal(res.notaAtual, 3.698);
    assert.equal(res.melhorFormaFinal.notaFinal, 3.698);
    assert.equal(res.valeAPena, true); // 3.698 >= 3.5 -> VALE A PENA!
  });

  test('Deve calcular projeção para todas as 8 evoluções de Eevee', () => {
    const res = calc.avaliarPokemon({
      speciesId: 133, // Eevee
      nome: 'Eevee',
      quality: 1.6,
      potencia: 3,
      shiny: false,
      ivs: { hp: 30, atk: 30, def: 30, spAtk: 30, spDef: 30, speed: 30 }
    });

    assert.equal(res.formasFinais.length, 8);
    const nomesFinais = res.formasFinais.map((f) => f.nome);
    assert.ok(nomesFinais.includes('Vaporeon'));
    assert.ok(nomesFinais.includes('Jolteon'));
    assert.ok(nomesFinais.includes('Flareon'));
    assert.ok(nomesFinais.includes('Espeon'));
    assert.ok(nomesFinais.includes('Umbreon'));
    assert.ok(nomesFinais.includes('Leafeon'));
    assert.ok(nomesFinais.includes('Glaceon'));
    assert.ok(nomesFinais.includes('Sylveon'));

    assert.ok(res.melhorFormaFinal.notaFinal >= 3.5);
    assert.equal(res.valeAPena, true);
  });

  test('Não deve considerar Mega Evoluções como formas finais', () => {
    // Lucario (448) não deve tentar evoluir para Mega Lucario (3448)
    const formas = calc.obterFormasFinais(448);
    assert.equal(formas.length, 1);
    assert.equal(formas[0].nome, 'Lucario');

    // Gengar (94) não deve tentar evoluir para Mega Gengar (3094)
    const formasGengar = calc.obterFormasFinais(94);
    assert.equal(formasGengar.length, 1);
    assert.equal(formasGengar[0].nome, 'Gengar');
  });

  test('Deve calcular stats de nível 100 com precisão', () => {
    const stats = calc.calcularStatsNivel({
      bases: { hp: 100, atk: 100, def: 100, spAtk: 100, spDef: 100, speed: 100 },
      ivs: { hp: 32, atk: 32, def: 32, spAtk: 32, spDef: 32, speed: 32 },
      qualidade: 1.0,
      potencia: 1,
      shiny: false,
      nivel: 100
    });
    // (100 + 64) * 1 * 1 = 164
    assert.equal(stats.hp, 164);
    assert.equal(stats.atk, 164);
  });

  test('Deve projetar notas de Mega Evolução corretamente', () => {
    const res = calc.avaliarPokemon({
      speciesId: 6, // Charizard
      nome: 'Charizard',
      quality: 1.398,
      potencia: 2,
      shiny: false,
      ivs: { hp: 22, atk: 26, def: 20, spAtk: 24, spDef: 29, speed: 20 }
    });

    assert.equal(res.temMega, true);
    assert.equal(res.megas.length, 2); // Mega Charizard Y e Mega Charizard X
    assert.ok(res.megas[0].notaMega > 0);
    assert.ok(res.megas[0].pedra.includes('Charizardite'));

    // Blastoise tem Mega Blastoise
    const resBlast = calc.avaliarPokemon({
      speciesId: 9, // Blastoise
      nome: 'Blastoise',
      quality: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 }
    });
    assert.equal(resBlast.temMega, true);
    assert.equal(resBlast.megas[0].nome, 'Mega Blastoise');
    assert.ok(resBlast.megas[0].notaMega >= 3.7);
  });

  test('Deve classificar a vocação correta (Farm vs PvP vs Versátil)', () => {
    const gengar = calc.avaliarPokemon({ speciesId: 94, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(gengar.vocacao.tag, 'farm');

    const blissey = calc.avaliarPokemon({ speciesId: 242, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(blissey.vocacao.tag, 'pvp');

    const garchomp = calc.avaliarPokemon({ speciesId: 445, quality: 1.2, potencia: 1, iv: 100 });
    assert.equal(garchomp.vocacao.tag, 'versatil');
  });

  test('Deve classificar as Funções Competitivas (Tank, Dano Especial, Dano Físico, Dano Misto)', () => {
    const snorlax = calc.avaliarPokemon({ speciesId: 143, quality: 1.5, potencia: 2, iv: 160 });
    assert.equal(snorlax.funcao.id, 'tank');
    assert.equal(snorlax.funcao.rotulo, '🛡️ Tank');
    assert.ok(snorlax.resumoFuncao.includes('Snorlax'));
    assert.ok(snorlax.resumoFuncao.includes('função: Tank / Muralha'));

    const gengar = calc.avaliarPokemon({ speciesId: 94, quality: 1.4, potencia: 2, iv: 150 });
    assert.equal(gengar.funcao.id, 'dano_spatk');

    const machamp = calc.avaliarPokemon({ speciesId: 68, quality: 1.4, potencia: 2, iv: 150 });
    assert.equal(machamp.funcao.id, 'dano_atk');

    const lucario = calc.avaliarPokemon({ speciesId: 448, quality: 1.4, potencia: 2, iv: 150 });
    assert.equal(lucario.funcao.id, 'dano_misto');
  });

  test('Deve analisar sinergia de stats para o Sniper (Nota 3.3+ e IVs 28+)', () => {
    // Snorlax Tank com HP 31 e Def 29
    const snorlaxBom = {
      speciesId: 143,
      quality: 1.55,
      potencia: 2,
      ivs: { hp: 31, atk: 18, def: 29, spAtk: 10, spDef: 28, speed: 12 }
    };
    const analiseSnorlax = calc.analisarSinergiaStats(snorlaxBom, {
      funcaoDesejada: 'tank',
      notaProjetadaMin: 3.3,
      ivChaveMin: 28
    });
    assert.equal(analiseSnorlax.aprovado, true);
    assert.equal(analiseSnorlax.funcao.id, 'tank');
    assert.ok(analiseSnorlax.notaFinal >= 3.3);

    // Gastly que evolui para Gengar (Dano Especial) com Sp. Atk 31
    const gastlyBom = {
      speciesId: 92,
      quality: 1.5,
      potencia: 2,
      ivs: { hp: 28, atk: 10, def: 18, spAtk: 31, spDef: 20, speed: 30 }
    };
    const analiseGastly = calc.analisarSinergiaStats(gastlyBom, {
      funcaoDesejada: 'dano_spatk',
      notaProjetadaMin: 3.3,
      ivChaveMin: 28
    });
    assert.equal(analiseGastly.aprovado, true);
    assert.equal(analiseGastly.formaFinalNome, 'Gengar');
    assert.equal(analiseGastly.funcao.id, 'dano_spatk');
    assert.equal(analiseGastly.ivPrincipal, 31);

    // Gastly com Sp. Atk baixo (15) deve ser reprovado para Dano Especial
    const gastlyRuim = {
      speciesId: 92,
      quality: 1.5,
      potencia: 2,
      ivs: { hp: 28, atk: 31, def: 18, spAtk: 15, spDef: 20, speed: 30 }
    };
    const analiseGastlyRuim = calc.analisarSinergiaStats(gastlyRuim, {
      funcaoDesejada: 'dano_spatk',
      notaProjetadaMin: 3.3,
      ivChaveMin: 28
    });
    assert.equal(analiseGastlyRuim.aprovado, false);
    assert.ok(analiseGastlyRuim.motivo.includes('abaixo do mínimo'));
  });

  test('Deve comparar dois Pokémons e apontar o vencedor e diferenças de stats', () => {
    const charizardA = calc.avaliarPokemon({ speciesId: 6, quality: 1.5, potencia: 2, iv: 160, ivs: { hp: 30, atk: 20, def: 20, spAtk: 31, spDef: 20, speed: 31 } });
    const blastoiseB = calc.avaliarPokemon({ speciesId: 9, quality: 1.2, potencia: 1, iv: 100, ivs: { hp: 20, atk: 15, def: 20, spAtk: 15, spDef: 20, speed: 10 } });

    const comp = calc.compararPokemons(charizardA, blastoiseB);
    assert.ok(comp);
    assert.equal(comp.vencedor, 'a');
    assert.ok(comp.diffNotaFinal > 0);
    assert.equal(comp.ivDiffs.spAtk.diff, 16);
    assert.ok(comp.resumo.includes('Charizard'));
  });

  test('Deve sugerir equipe equilibrada de 6 Pokémon e coroar o Lead de Farm', () => {
    const time = [
      { speciesId: 94, quality: 1.5, potencia: 2, ivs: { hp: 25, atk: 15, def: 18, spAtk: 31, spDef: 20, speed: 31 }, nome: 'Gengar' }, // Farm / SpAtk
      { speciesId: 143, quality: 1.5, potencia: 2, ivs: { hp: 32, atk: 20, def: 30, spAtk: 10, spDef: 30, speed: 10 }, nome: 'Snorlax' }, // Tank 1
      { speciesId: 208, quality: 1.4, potencia: 1, ivs: { hp: 28, atk: 25, def: 31, spAtk: 10, spDef: 25, speed: 8 }, nome: 'Steelix' }, // Tank 2
      { speciesId: 68, quality: 1.5, potencia: 2, ivs: { hp: 28, atk: 31, def: 22, spAtk: 10, spDef: 20, speed: 25 }, nome: 'Machamp' }, // Atk
      { speciesId: 65, quality: 1.4, potencia: 1, ivs: { hp: 20, atk: 10, def: 15, spAtk: 30, spDef: 20, speed: 30 }, nome: 'Alakazam' }, // SpAtk 2
      { speciesId: 448, quality: 1.5, potencia: 2, ivs: { hp: 25, atk: 28, def: 20, spAtk: 28, spDef: 20, speed: 28 }, nome: 'Lucario' } // Versátil
    ];

    const sugestao = calc.sugerirEquipe(time);
    assert.ok(sugestao);
    assert.equal(sugestao.slots.length, 6);
    assert.ok(sugestao.farmLead);
    assert.equal(sugestao.farmLead.nome, 'Gengar'); // High SpAtk & Speed
    assert.ok(sugestao.notaMedia >= 3.0);
    assert.ok(sugestao.motivoFarm.includes('Gengar'));
  });

  test('Deve sugerir Meganium Lv 600 como Lead de Farm Atual por maior dano real, mas apontar Alakazam Lv 100 como maior potencial se upar para o mesmo nível', () => {
    const time = [
      {
        speciesId: 154, // Meganium
        nome: 'Meganium',
        nivel: 600,
        quality: 1.4,
        potencia: 2,
        ivs: { hp: 25, atk: 25, def: 25, spAtk: 25, spDef: 25, speed: 25 }
      },
      {
        speciesId: 65, // Alakazam
        nome: 'Alakazam',
        nivel: 100,
        quality: 1.5,
        potencia: 2,
        ivs: { hp: 20, atk: 15, def: 18, spAtk: 31, spDef: 20, speed: 31 }
      }
    ];

    const sugestao = calc.sugerirEquipe(time, { modo: 'atual' });
    assert.ok(sugestao);
    // Lead de Farm Atual deve ser Meganium devido ao Nível 600 e dano real imediato nas hunts
    assert.equal(sugestao.farmLeadAtual.nome, 'Meganium');
    assert.equal(sugestao.farmLead.nome, 'Meganium');

    // Lead de Potencial Futuro deve ser Alakazam
    assert.equal(sugestao.farmLeadPotencial.nome, 'Alakazam');

    // Comparativo didático de Farm
    assert.ok(sugestao.comparativoFarm);
    assert.equal(sugestao.comparativoFarm.mesmoLead, false);
    assert.equal(sugestao.comparativoFarm.leadAtual.nome, 'Meganium');
    assert.equal(sugestao.comparativoFarm.leadPotencial.nome, 'Alakazam');
    assert.equal(sugestao.comparativoFarm.leadPotencial.nivelComparado, 600);
    assert.ok(sugestao.comparativoFarm.leadPotencial.diffDanoPct > 0);

    // Textos informativos
    assert.ok(sugestao.motivoFarmAtual.includes('Meganium'));
    assert.ok(sugestao.motivoFarmPotencial.includes('Alakazam'));
    assert.ok(sugestao.motivoFarm.includes('Meganium'));
    assert.ok(sugestao.motivoFarm.includes('Alakazam'));
  });

  test('Não deve sugerir Alakazam com IV fraco (SpAtk 10) para superar Meganium com IV perfeito (SpAtk 32) e Nota 4.0+', () => {
    const time = [
      {
        speciesId: 154, // Meganium do usuário
        nome: 'Meganium',
        nivel: 692,
        qualidade: 1.737,
        potencia: 2,
        iv: 169,
        ivs: { hp: 30, atk: 25, def: 31, spAtk: 32, spDef: 24, speed: 27 }
      },
      {
        speciesId: 65, // Alakazam do usuário com SpAtk IV 10
        nome: 'Alakazam',
        nivel: 285,
        qualidade: 1.789,
        potencia: 2,
        iv: 126,
        ivs: { hp: 19, atk: 16, def: 28, spAtk: 10, spDef: 25, speed: 28 }
      }
    ];

    const sugestao = calc.sugerirEquipe(time, { modo: 'atual' });
    assert.ok(sugestao);
    // Meganium deve ser coroada como campeã de ambos devido aos IVs perfeitos (SpAtk 32) e Nota 4.003
    assert.equal(sugestao.farmLeadAtual.nome, 'Meganium');
    assert.equal(sugestao.farmLeadPotencial.nome, 'Meganium');
    assert.equal(sugestao.comparativoFarm.mesmoLead, true);
    assert.ok(sugestao.motivoFarm.includes('Meganium'));
  });

  test('Deve detectar a pegadinha da Mega Evolução em Dragonite com Sp.Atk IV baixo (10) e alertar que o dano cai', () => {
    const dragonite = calc.avaliarPokemon({
      speciesId: 149, // Dragonite
      nome: 'Dragonite',
      nivel: 158,
      potencia: 3,
      qualidade: 1.800,
      iv: 120,
      ivs: { hp: 31, atk: 21, def: 22, spAtk: 10, spDef: 15, speed: 21 }
    });

    assert.ok(dragonite.temMega);
    assert.equal(dragonite.megas.length, 1);
    const megaDragonite = dragonite.megas[0];
    assert.equal(megaDragonite.nome, 'Mega Dragonite');
    assert.equal(megaDragonite.mudouTipoAtaque, true); // Físico -> Especial
    assert.equal(megaDragonite.valeAPenaMega, false); // Não compensa!
    assert.ok(megaDragonite.alertaPegadinha.includes('PEGADINHA DA MEGA'));
    assert.ok(megaDragonite.alertaPegadinha.includes('IV 10'));
  });

  test('Deve estimar o valor de mercado (Coins e Gemas) com precisão para Hypno (exemplo 42M -> 45M a 50M ou 20 Gemas)', () => {
    // Hypno com nota ~3.3 comprado por 42.000.000
    const hypno = {
      speciesId: 97, // Hypno
      nome: 'Hypno',
      qualidade: 1.0,
      potencia: 1,
      shiny: false,
      ivs: { hp: 20, atk: 20, def: 20, spAtk: 20, spDef: 20, speed: 20 },
      nota: 3.32
    };

    const est = calc.estimarValorMercado(hypno, 42_000_000);
    assert.ok(est);
    assert.ok(est.minCoins >= 45_000_000, `minCoins esperado >= 45M, recebido ${est.minCoins}`);
    assert.ok(est.maxCoins <= 52_000_000 && est.maxCoins >= 48_000_000, `maxCoins esperado ~50M, recebido ${est.maxCoins}`);
    assert.ok(est.minGemas >= 18 && est.maxGemas <= 22, `Gemas esperadas ~20, recebido ${est.minGemas}-${est.maxGemas}`);
    assert.ok(est.textoCoins.includes('M Coins'));
    assert.ok(est.textoGemas.includes('Gemas'));
  });

  test('Deve calcular preço de venda Flip (+15% líquido descontando a taxa real de 15% do mercado)', () => {
    // Comprou por 40.000.000, margem 15% líquido, taxa real do mercado de 15%
    const flip = calc.calcularPrecoVendaFlip({
      precoCompra: 40_000_000,
      margemPct: 15,
      taxaMercadoPct: 15,
      moeda: 'gold'
    });

    assert.ok(flip);
    assert.equal(flip.precoCompra, 40_000_000);
    assert.equal(flip.margemPct, 15);
    assert.equal(flip.taxaMercadoPct, 15);
    // Lucro desejado = 40M * 0.15 = 6M => Líquido = 46M
    // Preço bruto = 46M / 0.85 = ~54.117.647 => arredondado 54.1M
    assert.ok(flip.precoVendaSugerido >= 54_000_000 && flip.precoVendaSugerido <= 55_000_000);
    assert.ok(flip.valorLiquidoRecebido >= 45_900_000);
    assert.ok(flip.margemRealPct >= 14.8 && flip.margemRealPct <= 15.5);
  });

  test('Deve decidir entre MANTER e VENDER comparando com time de 5 pokémons (usando taxa padrão de 15%)', () => {
    // Time do jogador com 5 pokémons (do mais forte ao mais fraco)
    const equipe = [
      { speciesId: 6, nome: 'Charizard', nota: 3.8, notaFinal: 3.8, slot: 0 },
      { speciesId: 9, nome: 'Blastoise', nota: 3.6, notaFinal: 3.6, slot: 1 },
      { speciesId: 3, nome: 'Venusaur', nota: 3.4, notaFinal: 3.4, slot: 2 },
      { speciesId: 65, nome: 'Alakazam', nota: 3.2, notaFinal: 3.2, slot: 3 }, // 4º titular
      { speciesId: 143, nome: 'Snorlax', nota: 3.1, notaFinal: 3.1, slot: 4 }  // 5º titular
    ];

    // Caso 1: Comprou um Gengar com nota 3.3 (mais forte que o 4º titular Alakazam 3.2)
    const gengar = {
      speciesId: 94,
      nome: 'Gengar',
      qualidade: 1.35,
      potencia: 2,
      nota: 3.3,
      notaFinal: 3.3
    };

    const analiseGengar = calc.analisarDestinoPokemon({
      pokemon: gengar,
      equipe,
      corteTime: 5,
      margemPct: 15,
      taxaMercadoPct: 15,
      precoCompra: 30_000_000
    });

    assert.equal(analiseGengar.acao, 'MANTER');
    assert.equal(analiseGengar.ehUpgrade, true);
    assert.equal(analiseGengar.posicaoNoTime, 4);
    assert.ok(analiseGengar.motivo.includes('Mais forte que o 4º titular'));

    // Caso 2: Comprou um Hypno com nota 2.9 (inferior aos 5 do time)
    const hypnoFraco = {
      speciesId: 97,
      nome: 'Hypno',
      qualidade: 1.1,
      potencia: 1,
      nota: 2.9,
      notaFinal: 2.9
    };

    const analiseHypno = calc.analisarDestinoPokemon({
      pokemon: hypnoFraco,
      equipe,
      corteTime: 5,
      margemPct: 15,
      taxaMercadoPct: 15,
      precoCompra: 20_000_000
    });

    assert.equal(analiseHypno.acao, 'VENDER');
    assert.equal(analiseHypno.ehUpgrade, false);
    assert.equal(analiseHypno.posicaoNoTime, 6);
    assert.ok(analiseHypno.motivo.includes('Inferior aos 5 titulares'));
    assert.ok(analiseHypno.flip.precoVendaSugerido > 20_000_000);
  });

  test('Deve projetar stats, HP de Combate (12x) e poder no nível 2000 com golpes da espécie', () => {
    const calcRenderer = require('../src/renderer/pokemon-calc.js');
    const golpes = [
      { name: 'Solar Beam', power: 120, type: 'GRASS', category: 'SPECIAL', cooldownMs: 31200, learnLevel: 16 },
      { name: 'Petal Bloom', power: 600, type: 'GRASS', category: 'SPECIAL', cooldownMs: 60000, learnLevel: 1 }
    ];
    const p100 = calcRenderer.projetarCombateNivel({
      speciesId: 3,
      qualidade: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 },
      attacks: golpes,
      nivel: 100
    });
    const p2000 = calcRenderer.projetarCombateNivel({
      speciesId: 3,
      qualidade: 1.6,
      potencia: 2,
      shiny: false,
      ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 },
      attacks: golpes,
      nivel: 2000
    });

    assert.equal(p2000.nivel, 2000);
    assert.equal(p2000.hpCombate, p2000.stats.hp * 12);
    assert.ok(p2000.stats.spAtk >= p100.stats.spAtk * 19);
    assert.ok(p2000.poderFarm > p100.poderFarm * 19);
    assert.equal(p2000.melhorGolpe.nome, 'Petal Bloom');
    assert.ok(p2000.melhorGolpe.dps > p100.melhorGolpe.dps);
  });

  test('parsearFichaTexto extrai apenas o bloco de stats/IVs colado do jogo e Nv com milhar', () => {
    const calcRenderer = require('../src/renderer/pokemon-calc.js');
    const blocoIvs = `HP\n5.484\nIV 13\nATK\n7.869\nIV 22\nDEF\n5.122\nIV 15\nSP.ATK\n3.585\nIV 11\nSP.DEF\n5.215\nIV 16\nSPD\n3.863\nIV 13`;
    const r = calcRenderer.parsearFichaTexto(blocoIvs);
    assert.deepEqual(r.ivs, { hp: 13, atk: 22, def: 15, spAtk: 11, spDef: 16, speed: 13 });
    assert.equal(r.encontrados.ivs, 6);
    assert.equal(r.encontrados.especie, false);

    const fichaMil = calcRenderer.parsearFichaTexto('Venusaur\nNv 1.173\nP2\nqualidade\n1,600');
    assert.equal(fichaMil.speciesId, 3);
    assert.equal(fichaMil.nivel, 1173);
    assert.equal(fichaMil.potencia, 2);
    assert.equal(fichaMil.quality, 1.6);
  });

  test('parseNumeroCompacto e projetarTrocaSimulador projetam PvE da loja para o Nv 2000 e comparam com atual', () => {
    const calcRenderer = require('../src/renderer/pokemon-calc.js');
    assert.equal(calcRenderer.parseNumeroCompacto('1.200'), 1200);
    assert.equal(calcRenderer.parseNumeroCompacto('418 mil'), 418000);
    assert.equal(calcRenderer.parseNumeroCompacto('2,1 mi'), 2100000);
    assert.equal(calcRenderer.parseNumeroCompacto('44 mi'), 44000000);

    const ficha = calcRenderer.parsearFichaTexto('Chandelure\nNv 100\nP5\nqualidade\n1,600\nPoder no PvE\n⚔ 1.200');
    assert.equal(ficha.poderPve, 1200);

    const sim = calcRenderer.projetarTrocaSimulador({
      candidato: {
        speciesId: 609, // Chandelure
        nivelAtual: 100,
        poderPveAtual: 1200,
        qualidade: 1.6,
        potencia: 5,
        shiny: false,
        ivs: { hp: 20, atk: 16, def: 16, spAtk: 25, spDef: 16, speed: 25 }
      },
      atual: {
        speciesId: 3, // Venusaur P2 Q1.6 no Nv 2000
        nome: 'Venusaur',
        nivel: 2000,
        qualidade: 1.6,
        potencia: 2,
        shiny: false,
        ivs: { hp: 27, atk: 27, def: 27, spAtk: 27, spDef: 27, speed: 27 },
        poderPve: 10_000_000
      },
      nivelAlvo: 2000,
      usarFormaFinal: true
    });

    assert.equal(sim.pvePorNivelMin, 1200 * 400); // 20^2 * 1200
    assert.equal(sim.pvePorNivelMax, 1200 * 8000); // 20^3 * 1200 = 9.6M
    assert.ok(sim.compAtual.diffAtaquePct > 50);
    assert.ok(sim.pveProporcionalAoAtual > 10_000_000);
    assert.equal(sim.veredito.classe, 'aprovado');
  });
});

