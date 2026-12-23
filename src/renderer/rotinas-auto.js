(function initRotinasAuto(globalScope) {
  const TORRE_ALVOS = [10, 20, 30, 40, 50, 60, 100];
  const DESLOCAMENTO_BRT_MS = 3 * 3600_000;

  function chaveDiaBRT(agoraMs = Date.now()) {
    return new Date(agoraMs - DESLOCAMENTO_BRT_MS).toISOString().slice(0, 10);
  }

  function custoTokensTorre(alvo) {
    const n = Number(alvo);
    if (!TORRE_ALVOS.includes(n)) return null;
    return n === 100 ? 10 : Math.floor(n / 10);
  }

  function podeEntrarNaTorre(torre, torreInfo, tokensDisponiveis, alvo = 20) {
    if (torre) return { ok: false, motivo: 'ja_na_torre' };
    if (torreInfo?.ativa) return { ok: false, motivo: 'torre_ativa' };
    if (torreInfo?.usadaHoje) return { ok: false, motivo: 'usada_hoje' };
    const custo = custoTokensTorre(alvo);
    if (custo == null) return { ok: false, motivo: 'alvo_invalido' };
    if (Number(tokensDisponiveis || 0) < custo) return { ok: false, motivo: 'sem_tokens', custo };
    return { ok: true, custo, alvo: Number(alvo) };
  }

  function decidirEscolhaTorre(torre, cfgTorre = {}, equipe = []) {
    const esc = torre && torre.escolha;
    if (!esc || !esc.tipo) return null;
    const andar = Number(torre.andar) || 0;
    const ate = Number(esc.ate) || 0;
    const chave = `${andar}:${ate}`;

    if (esc.tipo === 'comum') {
      const opcao = cfgTorre.escolhaComum === 'defesa' ? 'defesa' : 'dano';
      return { chave, tipo: 'comum', andar, opcao, pokemonId: null };
    }

    if (esc.tipo === 'chefe') {
      const lista = Array.isArray(equipe) ? equipe : [];
      const pref = cfgTorre.escolhaChefe || 'cura';
      const prefId = Number(cfgTorre.escolhaChefePokemonId) || 0;
      const preferido = prefId > 0 ? lista.find((p) => p && Number(p.id) === prefId) : null;

      if (pref === 'reviver') {
        const caido = (preferido && Number(preferido.hp) <= 0)
          ? preferido
          : lista.find((p) => p && Number(p.hp) <= 0);
        if (caido && caido.id != null) {
          return {
            chave,
            tipo: 'chefe',
            andar,
            opcao: 'reviver',
            pokemonId: Number(caido.id),
            pokemonNome: caido.nome || caido.name || `#${caido.id}`
          };
        }
      }
      if (pref === 'aoe') {
        const alvoPk = preferido || lista.find((p) => p && p.ativo) || lista[0];
        if (alvoPk && alvoPk.id != null) {
          return {
            chave,
            tipo: 'chefe',
            andar,
            opcao: 'aoe',
            pokemonId: Number(alvoPk.id),
            pokemonNome: alvoPk.nome || alvoPk.name || `#${alvoPk.id}`
          };
        }
      }
      return { chave, tipo: 'chefe', andar, opcao: 'cura', pokemonId: null, pokemonNome: null };
    }

    return null;
  }

  function escolherMelhorPokemonPrey(listaOpcoes = [], contexto = {}) {
    if (!Array.isArray(listaOpcoes) || !listaOpcoes.length) return null;
    const ids = listaOpcoes.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return null;

    // 1. Preferência explícita em espécies da hunt atual
    const huntAtualIds = new Set((contexto.huntAtualEspecies || []).map(Number));
    const naHuntAtual = ids.find((id) => huntAtualIds.has(id));
    if (naHuntAtual) return naHuntAtual;

    // 2. Hunts da lista (prioriza liberada + menor nível / mais forte vantagem se disponível)
    const hunts = Array.isArray(contexto.hunts) ? contexto.hunts : [];
    const liberadas = hunts.filter((h) => h && h.liberada && h.slug !== 'centro_pokemon');

    for (const h of liberadas) {
      if (h.tem4x && Array.isArray(h.especies)) {
        const ach = ids.find((id) => h.especies.some((e) => Number(e.pokeId) === id));
        if (ach) return ach;
      }
    }

    for (const h of liberadas) {
      if (Array.isArray(h.especies)) {
        const ach = ids.find((id) => h.especies.some((e) => Number(e.pokeId) === id));
        if (ach) return ach;
      }
    }

    return ids[0];
  }

  function decidirAcaoPrey(preyState, contexto = {}) {
    if (!preyState || typeof preyState !== 'object') return null;
    const dia = String(preyState.dia || contexto.diaAtual || chaveDiaBRT());
    const liberadas = Math.max(1, Number(preyState.liberadas) || 1);
    const cartelas = Array.isArray(preyState.cartelas) ? preyState.cartelas : [];

    for (let idx = 0; idx < liberadas; idx++) {
      const c = cartelas[idx] || null;
      const semBonus = !c || (!c.bonus && (!Array.isArray(c.lista) || c.lista.length === 0));
      if (semBonus) {
        return { tipo: 'roletarGratis', cartela: idx, dia };
      }
      if (Array.isArray(c.lista) && c.lista.length > 0 && c.pk == null) {
        const pk = escolherMelhorPokemonPrey(c.lista, contexto);
        if (pk) {
          return { tipo: 'escolher', cartela: idx, dia, pk };
        }
      }
    }
    return null;
  }

  const TABELA_TIPOS = {
    NORMAL: { ROCK: 0.5, GHOST: 0, STEEL: 0.5 },
    FIRE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 2, BUG: 2, ROCK: 0.5, DRAGON: 0.5, STEEL: 2 },
    WATER: { FIRE: 2, WATER: 0.5, GRASS: 0.5, GROUND: 2, ROCK: 2, DRAGON: 0.5 },
    ELECTRIC: { WATER: 2, ELECTRIC: 0.5, GRASS: 0.5, GROUND: 0, FLYING: 2, DRAGON: 0.5 },
    GRASS: { FIRE: 0.5, WATER: 2, GRASS: 0.5, POISON: 0.5, GROUND: 2, FLYING: 0.5, BUG: 0.5, ROCK: 2, DRAGON: 0.5, STEEL: 0.5 },
    ICE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 0.5, GROUND: 2, FLYING: 2, DRAGON: 2, STEEL: 0.5 },
    FIGHTING: { NORMAL: 2, ICE: 2, POISON: 0.5, FLYING: 0.5, PSYCHIC: 0.5, BUG: 0.5, ROCK: 2, GHOST: 0, DARK: 2, STEEL: 2, FAIRY: 0.5 },
    POISON: { GRASS: 2, POISON: 0.5, GROUND: 0.5, ROCK: 0.5, GHOST: 0.5, STEEL: 0, FAIRY: 2 },
    GROUND: { FIRE: 2, ELECTRIC: 2, GRASS: 0.5, POISON: 2, FLYING: 0, BUG: 0.5, ROCK: 2, STEEL: 2 },
    FLYING: { ELECTRIC: 0.5, GRASS: 2, FIGHTING: 2, BUG: 2, ROCK: 0.5, STEEL: 0.5 },
    PSYCHIC: { FIGHTING: 2, POISON: 2, PSYCHIC: 0.5, DARK: 0, STEEL: 0.5 },
    BUG: { FIRE: 0.5, GRASS: 2, FIGHTING: 0.5, POISON: 0.5, FLYING: 0.5, PSYCHIC: 2, GHOST: 0.5, DARK: 2, STEEL: 0.5, FAIRY: 0.5 },
    ROCK: { FIRE: 2, ICE: 2, FIGHTING: 0.5, GROUND: 0.5, FLYING: 2, BUG: 2, STEEL: 0.5 },
    GHOST: { NORMAL: 0, PSYCHIC: 2, GHOST: 2, DARK: 0.5 },
    DRAGON: { DRAGON: 2, STEEL: 0.5, FAIRY: 0 },
    DARK: { FIGHTING: 0.5, PSYCHIC: 2, GHOST: 2, DARK: 0.5, FAIRY: 0.5 },
    STEEL: { FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, ICE: 2, ROCK: 2, STEEL: 0.5, FAIRY: 2 },
    FAIRY: { FIRE: 0.5, FIGHTING: 2, POISON: 0.5, DRAGON: 2, DARK: 2, STEEL: 0.5 }
  };

  const DIAGONAL_TIPOS = {
    FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, GRASS: 0.5, ICE: 0.5, POISON: 0.5, PSYCHIC: 0.5, DARK: 0.5, STEEL: 0.5,
    GHOST: 2, DRAGON: 2
  };

  function normalizarTiposLista(obj) {
    if (!obj) return [];
    const bruto = Array.isArray(obj.tipos) ? obj.tipos
      : (Array.isArray(obj.types) ? obj.types : [obj.type1, obj.type2]);
    return bruto
      .map((t) => (typeof t === 'string' ? t : t?.type || t?.name || '').trim().toUpperCase())
      .filter(Boolean);
  }

  function efetividadeTipos(atq, def1, def2, tabelaTipos = null, diagonal = null) {
    const tab = (tabelaTipos && Object.keys(tabelaTipos).length) ? tabelaTipos : TABELA_TIPOS;
    const diag = (diagonal && Object.keys(diagonal).length) ? diagonal : DIAGONAL_TIPOS;
    const a = String(atq || '').toUpperCase();
    if (!a || !def1) return 1;
    const linha = tab[a] || {};
    const contra = (def) => {
      const d = String(def || '').toUpperCase();
      if (!d) return 1;
      if (d === a) return diag[a] ?? 1;
      return linha[d] ?? 1;
    };
    let v = contra(def1);
    if (def2 && def2 !== def1) v *= contra(def2);
    return v;
  }

  function tiposAtaquePokemon(pk) {
    const defTipos = normalizarTiposLista(pk);
    const golpes = Array.isArray(pk?.ataqueTipos) ? pk.ataqueTipos
      : (Array.isArray(pk?.attacks) ? pk.attacks.map((a) => (typeof a === 'string' ? a : a?.type)) : []);
    const limpos = golpes.map((t) => String(t || '').trim().toUpperCase()).filter(Boolean);
    const conj = new Set([...limpos, ...defTipos]);
    if (!conj.size) conj.add('NORMAL');
    return [...conj];
  }

  /**
   * Escolhe o Pokémon vivo da equipe com melhor vantagem ofensiva + resistência contra os inimigos do mapa.
   */
  function escolherMelhorPokemonPorVantagem(equipe = [], inimigos = [], contexto = {}) {
    const vivos = (Array.isArray(equipe) ? equipe : []).filter((p) => {
      if (!p || p.id == null) return false;
      if (p.hp != null && Number(p.hp) <= 0) return false;
      return true;
    });
    if (!vivos.length) return { trocar: false, motivo: 'sem_vivo' };

    const alvos = (Array.isArray(inimigos) ? inimigos : [])
      .filter((m) => m && !(Number(m.xr) > 0) && (m.hp == null || Number(m.hp) > 0))
      .map((m) => ({
        chefe: Boolean(m.chefe || m.boss || m.isBoss),
        tipos: normalizarTiposLista(m)
      }))
      .filter((m) => m.tipos.length > 0);
    if (!alvos.length) return { trocar: false, motivo: 'sem_inimigos' };

    const tabelaTipos = contexto.tabelaTipos || null;
    const diagonal = contexto.diagonal || null;
    const ativoId = contexto.ativoId != null ? Number(contexto.ativoId) : null;
    const histerese = Number.isFinite(Number(contexto.histerese)) ? Number(contexto.histerese) : 0.18;
    const maxNivel = Math.max(1, ...vivos.map((p) => Number(p.nivel ?? p.level) || 1));

    const avaliados = vivos.map((p) => {
      const defTipos = normalizarTiposLista(p);
      const atqTipos = tiposAtaquePokemon(p);
      let soma = 0;
      let pesoTot = 0;
      let melhorMult = 0;

      for (const m of alvos) {
        let bestOff = 0.25;
        for (const atq of atqTipos) {
          const mult = efetividadeTipos(atq, m.tipos[0], m.tipos[1], tabelaTipos, diagonal);
          const comStab = defTipos.includes(atq) ? mult * 1.15 : mult;
          if (comStab > bestOff) bestOff = comStab;
          if (mult > melhorMult) melhorMult = mult;
        }

        let worstDef = 1;
        if (defTipos.length) {
          worstDef = 0.25;
          for (const mt of m.tipos) {
            const multDef = efetividadeTipos(mt, defTipos[0], defTipos[1], tabelaTipos, diagonal);
            if (multDef > worstDef) worstDef = multDef;
          }
        }

        const peso = m.chefe ? 1.6 : 1;
        const penDef = Math.max(0.45, Math.sqrt(Math.max(0.25, worstDef)));
        soma += (bestOff / penDef) * peso;
        pesoTot += peso;
      }

      const nv = Math.max(1, Number(p.nivel ?? p.level) || 1);
      const fatorNivel = 0.75 + 0.25 * (nv / maxNivel);
      const score = (soma / Math.max(1, pesoTot)) * fatorNivel;
      return {
        id: Number(p.id),
        nome: p.nome || p.name || `#${p.id}`,
        score,
        melhorMult
      };
    }).sort((a, b) => b.score - a.score);

    const melhor = avaliados[0];
    const atual = ativoId != null ? avaliados.find((x) => x.id === ativoId) : null;

    if (!atual) {
      return { trocar: true, motivo: 'ativo_caido', alvo: melhor, avaliados };
    }
    if (melhor.id === atual.id) {
      return { trocar: false, motivo: 'ja_melhor', alvo: melhor, avaliados };
    }
    if (melhor.score >= atual.score * (1 + histerese)) {
      return { trocar: true, motivo: 'melhor_vantagem', alvo: melhor, atual, avaliados };
    }
    return { trocar: false, motivo: 'diferenca_pequena', alvo: melhor, atual, avaliados };
  }

  const REQUISITO_PODER_ANDAR = {
    10: 2100,
    20: 4500,
    30: 8500,
    40: 14500,
    50: 23000,
    60: 35000,
    100: 110000
  };

  const TIPOS_PADRAO_REGIAO_TORRE = {
    kanto: [['NORMAL'], ['FIRE'], ['WATER'], ['GRASS'], ['ELECTRIC'], ['POISON'], ['ROCK', 'GROUND'], ['PSYCHIC']],
    outland: [['BUG', 'STEEL'], ['DRAGON'], ['DARK'], ['GHOST'], ['FIRE', 'FLYING'], ['ICE', 'WATER'], ['FIGHTING', 'ROCK']],
    johto: [['DARK'], ['STEEL'], ['WATER', 'GROUND'], ['FLYING'], ['ICE'], ['ELECTRIC'], ['GRASS']],
    hoenn: [['WATER'], ['GROUND'], ['ROCK', 'STEEL'], ['DRAGON'], ['PSYCHIC'], ['FIGHTING'], ['FIRE']],
    sinnoh: [['GROUND', 'DRAGON'], ['STEEL', 'PSYCHIC'], ['GHOST'], ['ICE'], ['FIGHTING'], ['WATER']],
    unova: [['DRAGON'], ['DARK', 'FIGHTING'], ['BUG'], ['FIRE'], ['ELECTRIC'], ['STEEL']],
    kalos: [['FAIRY'], ['DARK'], ['DRAGON'], ['FIRE'], ['WATER'], ['GRASS']],
    alola: [['FAIRY'], ['GHOST'], ['WATER'], ['FIRE'], ['ELECTRIC'], ['DRAGON']],
    galar: [['STEEL'], ['DARK'], ['FAIRY'], ['DRAGON'], ['GHOST'], ['ELECTRIC']],
    paldea: [['DARK'], ['FAIRY'], ['DRAGON'], ['FIGHTING'], ['STEEL'], ['GHOST']]
  };

  function extrairPoolTiposRotacao(regiao, torreInfo, hunts = []) {
    const regNorm = String(regiao || torreInfo?.regiao || torreInfo?.region || torreInfo?.tema || '').trim().toLowerCase();
    if (Array.isArray(torreInfo?.tipos) && torreInfo.tipos.length) {
      return torreInfo.tipos.map((t) => (Array.isArray(t) ? t : [t]));
    }
    if (Array.isArray(hunts) && hunts.length) {
      const daRegiao = hunts.filter((h) => h && h.slug !== 'centro_pokemon' && (!regNorm || regNorm === 'todas' || (h.regiao || h.area) === regNorm));
      const pool = [];
      for (const h of daRegiao) {
        for (const esp of (h.especies || [])) {
          const tipos = normalizarTiposLista(esp);
          if (tipos.length) pool.push(tipos);
        }
      }
      if (pool.length >= 4) return pool.slice(0, 30);
    }
    if (TIPOS_PADRAO_REGIAO_TORRE[regNorm]) return TIPOS_PADRAO_REGIAO_TORRE[regNorm];
    return [...TIPOS_PADRAO_REGIAO_TORRE.kanto, ...TIPOS_PADRAO_REGIAO_TORRE.outland];
  }

  /**
   * Estima a chance (0..100%) de completar cada andar da Torre Eterna com a equipe e rotação atuais.
   */
  function estimarProbabilidadeAndaresTorre(equipe = [], torreInfo = null, contexto = {}) {
    const listaEquipe = (Array.isArray(equipe) ? equipe : [])
      .filter((p) => p && p.id != null)
      .sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
    const timeAtivo = listaEquipe.some((p) => p.slot != null)
      ? listaEquipe.filter((p) => p.slot != null).slice(0, 5)
      : listaEquipe.slice(0, 5);

    const regiaoDetectada = String(
      contexto.regiao || torreInfo?.regiao || torreInfo?.region || torreInfo?.tema || 'todas'
    ).trim().toLowerCase() || 'todas';

    if (!timeAtivo.length) {
      return {
        regiao: regiaoDetectada,
        andares: TORRE_ALVOS.map((andar) => ({ andar, chance: 0, rotulo: 'Sem equipe', classe: 'baixo' })),
        andarSeguro: null,
        proximoArriscado: null,
        resumo: 'Conecte a conta para calcular a probabilidade por andar.'
      };
    }

    const poolInimigos = extrairPoolTiposRotacao(regiaoDetectada, torreInfo, contexto.hunts || []);
    const tabelaTipos = contexto.tabelaTipos || null;
    const diagonal = contexto.diagonal || null;
    const diaSazonal = contexto.diaSazonal ? String(contexto.diaSazonal).toUpperCase() : '';

    // Cobertura média do time contra os tipos da rotação
    let somaMatchup = 0;
    for (const tiposInimigo of poolInimigos) {
      let melhorTime = 0.35;
      for (const pk of timeAtivo) {
        const defTipos = normalizarTiposLista(pk);
        const atqTipos = tiposAtaquePokemon(pk);
        let bestOff = 0.35;
        for (const atq of atqTipos) {
          let mult = efetividadeTipos(atq, tiposInimigo[0], tiposInimigo[1], tabelaTipos, diagonal);
          if (defTipos.includes(atq)) mult *= 1.15;
          if (diaSazonal && atq === diaSazonal) mult *= 1.35;
          if (mult > bestOff) bestOff = mult;
        }
        let worstDef = 1;
        if (defTipos.length) {
          worstDef = 0.25;
          for (const mt of tiposInimigo) {
            let md = efetividadeTipos(mt, defTipos[0], defTipos[1], tabelaTipos, diagonal);
            if (diaSazonal && mt === diaSazonal) md *= 1.25;
            if (md > worstDef) worstDef = md;
          }
        }
        const mScore = bestOff / Math.max(0.55, Math.sqrt(Math.max(0.25, worstDef)));
        if (mScore > melhorTime) melhorTime = mScore;
      }
      somaMatchup += Math.min(3.5, melhorTime);
    }
    const mediaCobertura = somaMatchup / Math.max(1, poolInimigos.length);

    // Poder efetivo da equipe (nível + qualidade/potência/shiny + tamanho da equipe + cobertura da rotação)
    const poderesIndividuais = timeAtivo.map((pk) => {
      const nv = Math.max(1, Number(pk.nivel ?? pk.level) || 1);
      const q = Math.min(1.8, Math.max(0.8, Number(pk.quality ?? pk.qualidade) || 1));
      const pot = Math.min(5, Math.max(1, Math.round(Number(pk.potencia) || 1)));
      const bonusPot = 1 + ([0, 0.05, 0.1, 0.25, 1][pot - 1] ?? 0);
      const shinyMult = pk.shiny ? 1.28 : 1;
      return nv * (0.75 + (q - 0.8) * 0.45) * bonusPot * shinyMult;
    }).sort((a, b) => b - a);

    const topoPoder = poderesIndividuais[0] || 1;
    const mediaTop3 = poderesIndividuais.slice(0, 3).reduce((s, v) => s + v, 0) / Math.max(1, Math.min(3, poderesIndividuais.length));
    const fatorEquipe = 0.50 + Math.min(5, timeAtivo.length) * 0.10; // 5 pokémons = 1.00, 1 pokémon = 0.60
    const fatorCobertura = Math.max(0.55, Math.min(1.25, 0.62 + mediaCobertura * 0.30));
    let poderEfetivo = (topoPoder * 0.55 + mediaTop3 * 0.45) * fatorEquipe * fatorCobertura;

    // Calibração empírica: se já tentou hoje e parou antes do alvo (ex: morreu no 15), limita o otimismo acima daquele andar
    const andarHoje = Number(torreInfo?.hoje?.andarMax ?? torreInfo?.hoje?.andar ?? 0);
    const encerrouHoje = Boolean(torreInfo?.usadaHoje && andarHoje > 0 && !torreInfo?.ativa);
    if (encerrouHoje) {
      const tetoReal = (REQUISITO_PODER_ANDAR[Math.ceil(andarHoje / 10) * 10] || andarHoje * 220) * 0.85;
      if (poderEfetivo > tetoReal) {
        poderEfetivo = poderEfetivo * 0.35 + tetoReal * 0.65;
      }
    }

    const andares = TORRE_ALVOS.map((andar) => {
      const req = REQUISITO_PODER_ANDAR[andar] || andar * 450;
      const ratio = poderEfetivo / req;
      // Curva logística conservadora: ratio 1.0 ≈ 55%, 1.20 ≈ 82%, >=1.45 ≈ 96-99%
      let chance;
      if (ratio >= 1.55) chance = 99;
      else if (ratio <= 0.25) chance = 1;
      else {
        const sig = 1 / (1 + Math.exp(-(ratio - 0.96) * 5.8));
        chance = Math.max(1, Math.min(99, Math.round(sig * 100)));
      }
      if (encerrouHoje && andar > andarHoje && chance > 65) {
        chance = Math.max(15, Math.min(60, Math.round(chance * 0.55)));
      }
      const rotulo = chance >= 90 ? 'Seguro' : (chance >= 70 ? 'Provável' : (chance >= 40 ? 'Arriscado' : 'Difícil'));
      const classe = chance >= 85 ? 'alto' : (chance >= 45 ? 'medio' : 'baixo');
      return { andar, chance, rotulo, classe, ratio: Math.round(ratio * 100) / 100 };
    });

    const seguros = andares.filter((a) => a.chance >= 85);
    const andarSeguro = seguros.length ? seguros[seguros.length - 1].andar : null;
    const proximoArriscado = andares.find((a) => a.chance < 85 && a.chance >= 20) || null;

    const nomeReg = regiaoDetectada === 'todas'
      ? 'Rotação Geral'
      : `Rotação ${regiaoDetectada.charAt(0).toUpperCase()}${regiaoDetectada.slice(1)}`;

    let resumo = `${nomeReg} · `;
    if (andarSeguro) {
      resumo += `Sobe até o ${andarSeguro} garantido`;
      if (proximoArriscado) resumo += ` · ${proximoArriscado.chance}% no ${proximoArriscado.andar}`;
    } else if (andares[0]) {
      resumo += `${andares[0].chance}% de chance no Andar ${andares[0].andar}`;
    }

    return {
      regiao: regiaoDetectada,
      cobertura: Math.round(mediaCobertura * 100) / 100,
      andares,
      andarSeguro,
      proximoArriscado,
      resumo
    };
  }

  const api = {
    TORRE_ALVOS,
    chaveDiaBRT,
    custoTokensTorre,
    podeEntrarNaTorre,
    decidirEscolhaTorre,
    escolherMelhorPokemonPrey,
    decidirAcaoPrey,
    efetividadeTipos,
    escolherMelhorPokemonPorVantagem,
    estimarProbabilidadeAndaresTorre
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.RotinasAuto = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
