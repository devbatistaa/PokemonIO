(function initFarmDrops(globalScope) {
  const ID_BASE_OUTLAND = 100;

  // Mesma escada oficial de /shared/outland-tiers.mjs do jogo
  const ESCADA_OUTLAND = [
    [150, 1], [500, 1.1], [750, 1.15], [1000, 1.25], [1250, 1.3],
    [1500, 1.5], [1800, 1.65], [2000, 1.85], [2250, 2], [2500, 2.15],
    [3000, 2.3], [3250, 2.45], [3500, 2.6], [4000, 2.75], [5000, 3],
    [6000, 3.25], [7000, 3.5], [8000, 3.75], [10000, 4], [11000, 4.25],
    [12000, 4.5], [14000, 5], [15000, 5.25], [17000, 6], [19000, 6.5],
    [21000, 7], [24000, 7.5], [28000, 8], [32000, 8.5], [36000, 9],
    [38000, 9.5], [40000, 10], [41000, 10.5], [43000, 11], [45000, 12],
    [48000, 13], [52000, 14], [58000, 16], [60000, 17], [65000, 20]
  ];

  const DEGRAU_ANTIGO = {
    1: 150, 2: 1000, 3: 2000, 4: 4000,
    5: 8000, 6: 16000, 7: 24000, 8: 36000
  };

  const OUTLAND_TIERS_PADRAO = ESCADA_OUTLAND.map(([nivel, mult], idx) => ({
    tier: ID_BASE_OUTLAND + idx + 1,
    numero: idx + 1,
    rotulo: `Outland ${idx + 1}`,
    nivel,
    mult
  }));

  function normalizarTiersOutland(tiersServidor) {
    const fonte = Array.isArray(tiersServidor) && tiersServidor.length
      ? tiersServidor
      : OUTLAND_TIERS_PADRAO;
    return fonte
      .filter((x) => x && Number(x.nivel) > 0)
      .map((x, idx) => {
        const tier = Number(x.tier) || (ID_BASE_OUTLAND + idx + 1);
        const numero = Number(x.numero) || (tier > ID_BASE_OUTLAND ? tier - ID_BASE_OUTLAND : idx + 1);
        return {
          tier,
          numero,
          rotulo: x.rotulo || `Outland ${numero}`,
          nivel: Number(x.nivel),
          mult: Number(x.mult) || 1
        };
      })
      .sort((a, b) => a.nivel - b.nivel || a.numero - b.numero);
  }

  function resolverTierPorValor(tiers, valorTier) {
    const lista = normalizarTiersOutland(tiers);
    const n = Number(valorTier);
    if (!Number.isFinite(n) || n <= 0) return lista[0];
    if (Object.prototype.hasOwnProperty.call(DEGRAU_ANTIGO, n)) {
      const nivelAntigo = DEGRAU_ANTIGO[n];
      let achado = lista[0];
      for (const t of lista) {
        if (t.nivel <= nivelAntigo) achado = t;
      }
      return achado;
    }
    return lista.find((x) => x.tier === n) || lista.find((x) => x.numero === n) || lista[0];
  }

  function maiorTierOutlandDisponivel(tiersServidor, nivelTreinador) {
    const tiers = normalizarTiersOutland(tiersServidor);
    const nv = Math.max(0, Number(nivelTreinador) || 0);
    const primeiro = tiers[0];

    if (nv < primeiro.nivel) {
      return {
        desbloqueado: false,
        atual: { ...primeiro, desbloqueado: false },
        proximo: primeiro,
        niveisRestantes: Math.max(0, primeiro.nivel - nv),
        progressoPct: Math.min(99, Math.max(0, Math.round((nv / primeiro.nivel) * 100))),
        indiceAtual: -1,
        totalTiers: tiers.length
      };
    }

    let indiceAtual = 0;
    for (let i = tiers.length - 1; i >= 0; i--) {
      if (nv >= tiers[i].nivel) {
        indiceAtual = i;
        break;
      }
    }

    const atual = { ...tiers[indiceAtual], desbloqueado: true };
    const proximo = tiers[indiceAtual + 1] || null;
    let niveisRestantes = 0;
    let progressoPct = 100;

    if (proximo) {
      const span = Math.max(1, proximo.nivel - atual.nivel);
      const avançado = Math.max(0, nv - atual.nivel);
      niveisRestantes = Math.max(0, proximo.nivel - nv);
      progressoPct = Math.min(99, Math.max(0, Math.round((avançado / span) * 100)));
    }

    return {
      desbloqueado: true,
      atual,
      proximo,
      niveisRestantes,
      progressoPct,
      indiceAtual,
      totalTiers: tiers.length
    };
  }

  function obterCalculadoraHunts(huntCalcParam) {
    if (huntCalcParam && typeof huntCalcParam.simularHunt === 'function') return huntCalcParam;
    if (typeof globalScope !== 'undefined' && globalScope.PokemonHuntCalc) return globalScope.PokemonHuntCalc;
    return null;
  }

  function avaliarHuntOutlandDrops(h, d, huntCalcParam) {
    const calc = obterCalculadoraHunts(huntCalcParam);
    const pk = (d?.pokemons || []).find((p) => p.ativo) || (d?.pokemons || [])[0] || null;
    let sim = null;

    if (pk && calc && typeof calc.simularHunt === 'function') {
      const ctxSim = {
        nivelTreinador: Number(d?.nivelTreinador) || 0,
        diaSazonal: d?.diaSazonal || (typeof globalScope !== 'undefined' ? globalScope.diaSazonalAtual : null) || null,
        tabelaTipos: d?.tabelaTipos || {},
        diagonal: d?.diagonal || {},
        ritmoFator: d?.ritmo?.slug === h.slug ? d.ritmo.fator : 1,
        multXpPk: Number(d?.multXpPk) || 1,
        multXpTr: Number(d?.multXpTr) || 1,
        bonusLootPct: Number(d?.bonusLootPct) || 0
      };
      sim = calc.simularHunt(pk, h, ctxSim);
    }

    const pct4x = Number(sim?.pct4x ?? h?.pct4x ?? 0);
    const pctSuperEfetivo = Number(sim?.pctSuperEfetivo ?? h?.pctSuperEfetivo ?? 0);
    const efetividadeMax = Number(sim?.efetividadeMax ?? h?.efetividadeMax ?? 0);
    const vantagem = Number(sim?.vantagem ?? h?.vantagem ?? 1);
    const tem4x = Boolean(sim?.tem4x || h?.tem4x || pct4x > 0 || efetividadeMax >= 4);
    const tem2x = Boolean(!tem4x && (pctSuperEfetivo > 0 || efetividadeMax >= 2 || vantagem >= 2));
    const tierEfetividade = tem4x ? 0 : (tem2x ? 1 : 2);

    const kph = Number(sim?.kph ?? h?.killsH ?? 0);
    const ouroLiquidoH = Number(sim?.ouroLiquidoH ?? h?.goldH ?? 0);
    const umHit = Boolean(sim?.umHit);
    const perigoSazonal = Boolean(sim?.perigoSazonal);
    const inviavel = Boolean(sim?.inviavel);
    const segura = !inviavel && !umHit && !perigoSazonal;

    return {
      sim,
      tierEfetividade,
      rotuloVantagem: tem4x ? '4×' : (tem2x ? '2×' : `${Math.round(vantagem * 10) / 10}×`),
      tem4x,
      tem2x,
      pct4x,
      pctSuperEfetivo,
      vantagem,
      kph,
      ouroLiquidoH,
      umHit,
      perigoSazonal,
      inviavel,
      segura
    };
  }

  function ordenarHuntsOutland(lista) {
    return lista.slice().sort((a, b) =>
      Number(b.liberada) - Number(a.liberada) ||
      a.ef.tierEfetividade - b.ef.tierEfetividade ||
      Number(b.ef.segura) - Number(a.ef.segura) ||
      Number(a.ef.umHit) - Number(b.ef.umHit) ||
      b.ef.pct4x - a.ef.pct4x ||
      b.ef.pctSuperEfetivo - a.ef.pctSuperEfetivo ||
      b.ef.kph - a.ef.kph ||
      b.ef.ouroLiquidoH - a.ef.ouroLiquidoH
    );
  }

  function listarHuntsOutland(d, huntCalcParam, nivelOverride = null) {
    const todas = Array.isArray(d?.hunts) ? d.hunts : [];
    const nivelTr = Number(nivelOverride ?? d?.nivelTreinador) || 0;
    const enriquecidas = todas
      .filter((h) => h && h.slug && h.slug !== 'centro_pokemon' && (h.area === 'outland' || h.regiao === 'outland') && Array.isArray(h.especies) && h.especies.length > 0)
      .map((h) => {
        const nivelHunt = Number(h.nivel) || 150;
        const liberada = nivelTr > 0
          ? (nivelTr >= 150 && nivelHunt <= nivelTr && h.liberada !== false)
          : Boolean(h.liberada);
        const ef = avaliarHuntOutlandDrops(h, d, huntCalcParam);
        const principal = [...h.especies].sort((a, b) => (Number(b.pontos) || 1) - (Number(a.pontos) || 1))[0] || null;
        return {
          ...h,
          liberada,
          principal,
          ef
        };
      });
    return ordenarHuntsOutland(enriquecidas);
  }

  function calcularChancesOutland(multTier, farmEventoPct = 0, kph = 0) {
    const m = Math.max(1, Number(multTier) || 1) * (1 + Math.max(0, Number(farmEventoPct) || 0) / 100);
    const k = Math.max(0, Number(kph) || 0);
    const item = (nome, baseChance) => {
      const chance = baseChance * m;
      const porHora = k * chance;
      return {
        nome,
        chance,
        umEm: chance > 0 ? Math.round(1 / chance) : null,
        porHora,
        horasPorDrop: porHora > 0 ? Math.round((1 / porHora) * 10) / 10 : null
      };
    };
    return {
      multTotal: Math.round(m * 100) / 100,
      token: item('Bronze Boss Token', 0.0001),
      chave: item('Frag. Chave', 0.000004),
      shiny: item('Frag. Shiny Stone', 0.000004),
      bike: item('Frag. Bicicleta', 0.000004),
      osso: item('Osso do Sacrifício', 0.000004)
    };
  }

  function escolherAlvoFarmDrops(d, fdConfig = {}, estadoAtual = {}, huntCalcParam = null) {
    const tiers = normalizarTiersOutland(d?.outlandTiers);
    const nivelTreinador = Number(estadoAtual?.nivel ?? d?.nivelTreinador) || 0;
    const infoTier = maiorTierOutlandDisponivel(tiers, nivelTreinador);

    if (!infoTier.desbloqueado) {
      return {
        ok: false,
        motivo: 'outland_bloqueada',
        mensagem: `Outland libera no Nv ${infoTier.proximo.nivel} (atual: Nv ${nivelTreinador}).`,
        infoTier,
        tierAtual: infoTier.atual,
        tierAlvo: infoTier.atual,
        precisaMudarTier: false,
        precisaMudarHunt: false,
        huntsOutland: []
      };
    }

    const subirTierAuto = fdConfig?.subirTierAuto !== false;
    const tierAtualBruto = estadoAtual?.outlandTier || d?.outlandTier || d?.outland?.tier || 0;
    const tierAtual = tierAtualBruto ? resolverTierPorValor(tiers, tierAtualBruto) : null;

    let tierAlvo = infoTier.atual;
    if (!subirTierAuto && tierAtual && nivelTreinador >= tierAtual.nivel) {
      tierAlvo = tierAtual;
    }

    const precisaMudarTier = Boolean(
      tierAlvo &&
      subirTierAuto &&
      (!tierAtual || Number(tierAtual.tier) !== Number(tierAlvo.tier))
    );

    const huntsOutland = listarHuntsOutland(d, huntCalcParam, nivelTreinador);
    const liberadas = huntsOutland.filter((h) => h.liberada);

    if (!liberadas.length) {
      return {
        ok: false,
        motivo: 'sem_hunts_outland',
        mensagem: 'Nenhuma hunt da Outland disponível ou carregada ainda.',
        infoTier,
        tierAtual: tierAtual || infoTier.atual,
        tierAlvo,
        precisaMudarTier,
        precisaMudarHunt: false,
        huntsOutland
      };
    }

    const preferencia = fdConfig?.preferencia === 'escolhido' ? 'escolhido' : 'auto';
    let huntEscolhida = null;

    if (preferencia === 'escolhido' && fdConfig?.huntSlugAlvo) {
      huntEscolhida = liberadas.find((h) => h.slug === fdConfig.huntSlugAlvo) || null;
      if (!huntEscolhida) {
        const travada = huntsOutland.find((h) => h.slug === fdConfig.huntSlugAlvo);
        return {
          ok: false,
          motivo: 'alvo_nao_liberado',
          mensagem: travada
            ? `${travada.nome || travada.slug} libera no Nv ${travada.nivel}.`
            : 'O pokémon/hunt escolhido não está disponível na Outland.',
          infoTier,
          tierAtual: tierAtual || infoTier.atual,
          tierAlvo,
          precisaMudarTier,
          precisaMudarHunt: false,
          huntsOutland
        };
      }
    } else {
      const seguras = liberadas.filter((h) => h.ef.segura);
      const semHit = liberadas.filter((h) => !h.ef.umHit);
      const pool = seguras.length ? seguras : (semHit.length ? semHit : liberadas);

      const lista4x = pool.filter((h) => h.ef.tem4x);
      const lista2x = pool.filter((h) => !h.ef.tem4x && h.ef.tem2x);

      if (lista4x.length) {
        huntEscolhida = ordenarHuntsOutland(lista4x)[0];
      } else if (lista2x.length) {
        huntEscolhida = ordenarHuntsOutland(lista2x)[0];
      } else {
        huntEscolhida = ordenarHuntsOutland(pool)[0];
      }
    }

    const huntAtualSlug = estadoAtual?.huntSlug || '';
    const precisaMudarHunt = Boolean(huntEscolhida && huntEscolhida.slug !== huntAtualSlug);

    const total4x = liberadas.filter((h) => h.ef.tem4x && h.ef.segura).length;
    const total2x = liberadas.filter((h) => h.ef.tem2x && h.ef.segura).length;
    const chancesDrops = calcularChancesOutland(tierAlvo.mult, d?.farmEventoPct || 0, huntEscolhida?.ef?.kph || 0);

    return {
      ok: true,
      infoTier,
      tierAtual: tierAtual || infoTier.atual,
      tierAlvo,
      precisaMudarTier,
      precisaMudarHunt,
      hunt: huntEscolhida,
      total4x,
      total2x,
      totalOutland: liberadas.length,
      chancesDrops,
      huntsOutland
    };
  }

  const api = {
    ID_BASE_OUTLAND,
    OUTLAND_TIERS_PADRAO,
    normalizarTiersOutland,
    resolverTierPorValor,
    maiorTierOutlandDisponivel,
    avaliarHuntOutlandDrops,
    listarHuntsOutland,
    calcularChancesOutland,
    escolherAlvoFarmDrops
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.FarmDrops = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
