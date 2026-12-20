const test = require('node:test');
const assert = require('node:assert/strict');
const FarmDrops = require('../src/renderer/farm-drops.js');
const HuntCalc = require('../src/renderer/pokemon-hunt-calc.js');
const { criarMotor } = require('./harness/motor');

function fazerHuntOutland(slug, nome, { nivel = 150, tem4x = false, tem2x = false, killsH = 1200, goldH = 3000000, umHit = false } = {}) {
  return {
    slug,
    nome,
    area: 'outland',
    regiao: 'outland',
    nivel,
    liberada: true,
    killsH,
    goldH,
    pct4x: tem4x ? 100 : 0,
    pctSuperEfetivo: tem2x ? 100 : (tem4x ? 100 : 0),
    efetividadeMax: tem4x ? 4 : (tem2x ? 2 : 1),
    vantagem: tem4x ? 4 : (tem2x ? 2 : 1),
    tem4x,
    especies: [{ pokeId: 2001, nome, pontos: 10, tipos: tem4x ? ['Bug', 'Steel'] : (tem2x ? ['Grass'] : ['Normal']) }]
  };
}

test('maiorTierOutlandDisponivel calcula desbloqueio, proximo degrau e virada ao upar', () => {
  const abaixo = FarmDrops.maiorTierOutlandDisponivel(null, 120);
  assert.equal(abaixo.desbloqueado, false);
  assert.equal(abaixo.proximo.numero, 1);
  assert.equal(abaixo.niveisRestantes, 30);

  const nv1500 = FarmDrops.maiorTierOutlandDisponivel(null, 1500);
  assert.equal(nv1500.desbloqueado, true);
  assert.equal(nv1500.atual.rotulo, 'Outland 6');
  assert.equal(nv1500.atual.tier, 106);
  assert.equal(nv1500.atual.mult, 1.5);
  assert.equal(nv1500.proximo.rotulo, 'Outland 7');
  assert.equal(nv1500.proximo.nivel, 1800);

  const nv1990 = FarmDrops.maiorTierOutlandDisponivel(null, 1990);
  assert.equal(nv1990.atual.rotulo, 'Outland 7');
  assert.equal(nv1990.proximo.rotulo, 'Outland 8');
  assert.equal(nv1990.niveisRestantes, 10);

  const nv2000 = FarmDrops.maiorTierOutlandDisponivel(null, 2000);
  assert.equal(nv2000.atual.rotulo, 'Outland 8');
  assert.equal(nv2000.atual.tier, 108);
  assert.equal(nv2000.atual.mult, 1.85);
});

test('escolherAlvoFarmDrops prioriza 4x, depois 2x e detecta mudanca automatica ao subir de nivel', () => {
  const hunts = [
    { slug: 'kanto_cerulean', nome: 'Cerulean', area: 'kanto', regiao: 'kanto', nivel: 30, liberada: true, especies: [{ pokeId: 25, nome: 'Pikachu', pontos: 10 }] },
    fazerHuntOutland('out_1x', 'Outland 1x Rápida', { killsH: 1800 }),
    fazerHuntOutland('out_2x', 'Outland 2x', { tem2x: true, killsH: 1500 }),
    fazerHuntOutland('out_4x_lenta', 'Outland 4x A', { tem4x: true, killsH: 1100 }),
    fazerHuntOutland('out_4x_rapida', 'Outland 4x B', { tem4x: true, killsH: 1450 })
  ];

  // Estava na Outland 7 (tier 107) em Kanto no Nv 1990, upou para Nv 2000 (desbloqueou Outland 8, tier 108)
  const res = FarmDrops.escolherAlvoFarmDrops(
    { hunts, nivelTreinador: 2000, farmEventoPct: 0 },
    { preferencia: 'auto', subirTierAuto: true },
    { nivel: 2000, outlandTier: 107, huntSlug: 'kanto_cerulean' }
  );

  assert.equal(res.ok, true);
  assert.equal(res.tierAlvo.tier, 108);
  assert.equal(res.tierAlvo.rotulo, 'Outland 8');
  assert.equal(res.precisaMudarTier, true);
  assert.equal(res.precisaMudarHunt, true);
  assert.equal(res.hunt.slug, 'out_4x_rapida');
  assert.equal(res.hunt.ef.rotuloVantagem, '4×');
  assert.ok(res.chancesDrops.token.horasPorDrop > 0);
});

test('escolherAlvoFarmDrops cai para 2x quando nao ha hunt 4x disponivel', () => {
  const hunts = [
    fazerHuntOutland('out_1x', 'Outland Normal', { killsH: 1900 }),
    fazerHuntOutland('out_2x_a', 'Outland Fraco 2x', { tem2x: true, killsH: 1300 }),
    fazerHuntOutland('out_2x_b', 'Outland Rápido 2x', { tem2x: true, killsH: 1550 })
  ];

  const res = FarmDrops.escolherAlvoFarmDrops(
    { hunts, nivelTreinador: 1600 },
    { preferencia: 'auto', subirTierAuto: true },
    { nivel: 1600, outlandTier: 106, huntSlug: 'out_1x' }
  );

  assert.equal(res.ok, true);
  assert.equal(res.precisaMudarTier, false);
  assert.equal(res.precisaMudarHunt, true);
  assert.equal(res.hunt.slug, 'out_2x_b');
  assert.equal(res.hunt.ef.rotuloVantagem, '2×');
});

test('escolherAlvoFarmDrops respeita alvo escolhido manualmente e simula efetividade real', () => {
  const charizard = {
    id: 1,
    ativo: true,
    nome: 'Charizard',
    nivel: 2000,
    tipos: ['FIRE', 'FLYING'],
    potencia: 5,
    quality: 1.6,
    stats: { hp: 4500, atk: 4300, def: 4100, spAtk: 5200, spDef: 4300, speed: 5100 },
    attacks: [
      { name: 'Flamethrower', power: 90, type: 'FIRE', category: 'SPECIAL', cooldownMs: 2000, learnLevel: 1 }
    ]
  };
  const hunts = [
    {
      slug: 'out_furious_scizor',
      nome: 'Furious Scizor',
      area: 'outland',
      regiao: 'outland',
      nivel: 150,
      liberada: true,
      especies: [{ pokeId: 2010, nome: 'Furious Scizor', pontos: 10, tipos: ['BUG', 'STEEL'], experience: 500 }]
    },
    {
      slug: 'out_blastoise',
      nome: 'Furious Blastoise',
      area: 'outland',
      regiao: 'outland',
      nivel: 150,
      liberada: true,
      especies: [{ pokeId: 2011, nome: 'Furious Blastoise', pontos: 10, tipos: ['WATER'], experience: 500 }]
    }
  ];

  // Auto com Charizard deve escolher Furious Scizor (4x fraqueza a Fogo)
  const autoRes = FarmDrops.escolherAlvoFarmDrops(
    { hunts, nivelTreinador: 2000, pokemons: [charizard] },
    { preferencia: 'auto', subirTierAuto: true },
    { nivel: 2000, outlandTier: 108, huntSlug: '' },
    HuntCalc
  );
  assert.equal(autoRes.ok, true);
  assert.equal(autoRes.hunt.slug, 'out_furious_scizor');
  assert.equal(autoRes.hunt.ef.tem4x, true);

  // Modo escolhido manualmente vai no alvo especificado
  const manualRes = FarmDrops.escolherAlvoFarmDrops(
    { hunts, nivelTreinador: 2000, pokemons: [charizard] },
    { preferencia: 'escolhido', huntSlugAlvo: 'out_blastoise', subirTierAuto: true },
    { nivel: 2000, outlandTier: 108, huntSlug: 'out_furious_scizor' },
    HuntCalc
  );
  assert.equal(manualRes.ok, true);
  assert.equal(manualRes.hunt.slug, 'out_blastoise');
  assert.equal(manualRes.precisaMudarHunt, true);
});

test('motor preload-game executa outlandTier e hunt respeitando nivel do treinador', async () => {
  const m = await criarMotor();
  m.pacote({
    t: 'welcome',
    outlandTiers: FarmDrops.OUTLAND_TIERS_PADRAO,
    hunts: [
      { slug: 'kanto_1', nome: 'Rota 1', nivel: 5, regiao: 'kanto', especies: [] },
      { slug: 'outland_scizor', nome: 'Furious Scizor', area: 'outland', nivel: 150, especies: [] }
    ]
  });
  m.pacote({ t: 'estado', level: 1850, huntSlug: 'kanto_1', outlandTier: 106 });

  m.comando({ tipo: 'acaoJogo', acao: 'outlandTier', params: { tier: 108 }, pedido: 1 });
  assert.equal(m.postagensDo('acaoResultado').at(-1).ok, false);
  assert.deepEqual(m.enviadosDo('outland.tier'), []);

  m.comando({ tipo: 'acaoJogo', acao: 'outlandTier', params: { tier: 107 }, pedido: 2 });
  assert.deepEqual(m.enviadosDo('outland.tier'), [{ t: 'outland.tier', tier: 107 }]);
  assert.equal(m.postagensDo('acaoResultado').at(-1).ok, true);

  m.comando({ tipo: 'acaoJogo', acao: 'hunt', params: { slug: 'outland_scizor' }, pedido: 3 });
  assert.deepEqual(m.enviadosDo('hunt.select'), [{ t: 'hunt.select', slug: 'outland_scizor' }]);
  assert.equal(m.postagensDo('acaoResultado').at(-1).ok, true);
});
