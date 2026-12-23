// Automações avançadas do PokéIdle Central:
// Passe Diário, Prey por Região, Auto-Boss, Safari/Místico, Fila de Objetivos, Fila PvP, Raid/Showdown,
// Treinador Automático (Casas & Evoluções) e Consultor de Mercado.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AutomacoesExtras = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const REGIOES_BOSS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];
  const HORAS_6_MS = 6 * 3600_000;
  const REGIOES_PREY = [
    ['todas', 'Todas as regiões liberadas'],
    ['atual', 'Só da hunt atual'],
    ['kanto', 'Kanto'],
    ['outland', 'Outland'],
    ['johto', 'Johto'],
    ['hoenn', 'Hoenn'],
    ['sinnoh', 'Sinnoh'],
    ['unova', 'Unova'],
    ['kalos', 'Kalos'],
    ['alola', 'Alola'],
    ['galar', 'Galar'],
    ['paldea', 'Paldea']
  ];

  // -------------------- 1. Prey por Região --------------------
  function inferirRegiaoHunt(h) {
    if (!h) return 'kanto';
    const raw = String(h.regiao || h.area || '').toLowerCase();
    if (REGIOES_PREY.some(([k]) => k === raw)) return raw;
    const slug = String(h.slug || '').toLowerCase();
    for (const [k] of REGIOES_PREY) {
      if (k !== 'todas' && k !== 'atual' && slug.startsWith(k)) return k;
    }
    return 'kanto';
  }

  function escolherPreyPorRegiao(listaOpcoes = [], contexto = {}) {
    if (!Array.isArray(listaOpcoes) || !listaOpcoes.length) return null;
    const ids = listaOpcoes
      .map((x) => Number(typeof x === 'object' ? (x.pk ?? x.pokeId ?? x.id) : x))
      .filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return null;

    const regiaoPref = String(contexto.regiaoPreferida || 'todas').toLowerCase();
    const outraPk = Number(contexto.outraCartelaPk || 0) || null;
    const huntAtualIds = new Set((contexto.huntAtualEspecies || []).map(Number));
    const hunts = Array.isArray(contexto.hunts) ? contexto.hunts : [];
    const liberadas = hunts.filter((h) => h && h.liberada && h.slug !== 'centro_pokemon');

    const semDuplicata = (candidatos) => candidatos.find((id) => !outraPk || id !== outraPk) ?? candidatos[0] ?? null;

    if (regiaoPref === 'atual') {
      const naAtual = ids.filter((id) => huntAtualIds.has(id));
      if (naAtual.length) return semDuplicata(naAtual);
    }

    if (regiaoPref !== 'todas' && regiaoPref !== 'atual') {
      const naRegiao = [];
      for (const h of liberadas) {
        if (inferirRegiaoHunt(h) !== regiaoPref) continue;
        for (const sp of h.especies || []) {
          const id = Number(sp?.pokeId);
          if (ids.includes(id) && !naRegiao.includes(id)) naRegiao.push(id);
        }
      }
      if (naRegiao.length) return semDuplicata(naRegiao);
    }

    // Prioridade padrão: espécie da hunt atual -> hunt liberada 4x -> qualquer hunt liberada -> fallback sem repetir
    const naAtual = ids.filter((id) => huntAtualIds.has(id));
    if (naAtual.length) return semDuplicata(naAtual);

    const em4x = [];
    const emLiberada = [];
    for (const h of liberadas) {
      for (const sp of h.especies || []) {
        const id = Number(sp?.pokeId);
        if (!ids.includes(id)) continue;
        if (h.tem4x && !em4x.includes(id)) em4x.push(id);
        if (!emLiberada.includes(id)) emLiberada.push(id);
      }
    }
    if (em4x.length) return semDuplicata(em4x);
    if (emLiberada.length) return semDuplicata(emLiberada);
    return semDuplicata(ids);
  }

  // -------------------- 2. Passe Diário --------------------
  function avaliarPasseDiario(passe, nivelTreinador = 0, agoraMs = Date.now()) {
    if (Number(nivelTreinador) < 10) return { podeResgatar: false, motivo: 'requer_nv_10' };
    if (!passe || typeof passe !== 'object') return { podeResgatar: false, motivo: 'sem_dados' };
    if (passe.resgatadoHoje || passe.resgatado || passe.claimed) return { podeResgatar: false, motivo: 'ja_resgatado' };
    const prox = Number(passe.proximoEm || passe.liberaEm || passe.nextAt || 0);
    if (prox > agoraMs) return { podeResgatar: false, motivo: 'em_recarga' };
    if (passe.disponivel === false || passe.podeResgatar === false) return { podeResgatar: false, motivo: 'indisponivel' };
    return { podeResgatar: true, motivo: 'disponivel' };
  }

  // -------------------- 3. Auto-Boss, Místico & Safari --------------------
  function escolherMelhorBoss(bossesRaw, nivelTreinador = 0, premioPref = 'mega') {
    const lv = Number(nivelTreinador) || 0;
    const lista = Array.isArray(bossesRaw)
      ? bossesRaw
      : (bossesRaw && typeof bossesRaw === 'object'
          ? Object.entries(bossesRaw).map(([k, v]) => (v && typeof v === 'object' ? { key: k, ...v } : { key: k }))
          : []);

    const candidatos = [];
    for (let idx = 0; idx < REGIOES_BOSS.length; idx++) {
      const reg = REGIOES_BOSS[idx];
      const req = 300 + 350 * (idx ** 3);
      if (lv > 0 && lv < req) continue;
      const achados = lista.filter((b) => {
        const k = String(b.key || b.id || '').toLowerCase();
        const r = String(b.regiao || b.region || '').toLowerCase();
        return r === reg || k === reg || k.startsWith(`${reg}_`);
      });
      if (achados.length) {
        for (const b of achados) {
          candidatos.push({ key: b.key || b.id || reg, nome: b.nome || reg.toUpperCase(), nivelMin: req, premio: String(b.premio || b.prize || '').toLowerCase() });
        }
      } else {
        candidatos.push({ key: reg, nome: reg.toUpperCase(), nivelMin: req, premio: '' });
      }
    }
    if (!candidatos.length) return null;

    const matchPremio = (b) => {
      if (premioPref === 'any') return 1;
      if (premioPref === 'mega') return /mega/.test(b.premio) ? 2 : 0;
      if (premioPref === 'tm') return /\btm\b|disk/.test(b.premio) ? 2 : 0;
      if (premioPref === 'tickets') return /ticket|token/.test(b.premio) ? 2 : 0;
      return 1;
    };
    candidatos.sort((a, b) => (matchPremio(b) - matchPremio(a)) || (b.nivelMin - a.nivelMin));
    return candidatos[0];
  }

  function avaliarEventosTemporarios(extras = {}, captura = {}, cfg = {}, agoraMs = Date.now()) {
    const ocupado = Boolean(
      extras.noCentro
      || extras.casa?.dentro
      || extras.boss?.arena
      || Number(extras.safari?.ate || extras.safari?.fim || 0) > agoraMs
      || Number(extras.mistico?.prazo || 0) > agoraMs
    );

    const bolas = captura.bolas || {};
    if (Number(extras.mistico?.prazo || 0) > agoraMs) {
      const bolaMistica = [5, 4, 3, 2, 1].find((id) => Number(bolas[id] || 0) > 0);
      if (bolaMistica) return { tipo: 'misticoBola', ballId: bolaMistica };
      return null;
    }
    if (ocupado) return null;

    const ticketsMistico = Number(extras.itensEspeciais?.ticketMistico || 0);
    const temBolas = [5, 4, 3, 2, 1].some((id) => Number(bolas[id] || 0) > 0);
    if (cfg.autoMistico && ticketsMistico >= 1 && temBolas) {
      return { tipo: 'misticoEntrar' };
    }

    const ticketsSafari = Number(extras.itensEspeciais?.ticketSafari || 0);
    const reserva = Math.max(0, Number(cfg.safariReserva || 0));
    const lote = Math.min(24, Math.floor((ticketsSafari - reserva) / 6) * 6);
    if (cfg.autoSafari && lote >= 6) {
      return { tipo: 'safariEntrar', tickets: lote };
    }
    return null;
  }

  // -------------------- 4. Fila de Objetivos (/hunt) --------------------
  function avaliarFilaObjetivos(cfgObj = {}, estado = {}, dadosHunts = {}, agoraMs = Date.now()) {
    const modo = cfgObj.modo || 'off';
    if (modo === 'off') return { ativo: false, acao: 'nenhuma' };

    const hunts = Array.isArray(dadosHunts?.hunts) ? dadosHunts.hunts : [];
    const liberadas = hunts.filter((h) => h && h.liberada && h.slug && h.slug !== 'centro_pokemon');
    if (!liberadas.length) return { ativo: true, acao: 'aguardando_hunts' };

    const huntAtual = estado?.huntSlug || estado?.tel?.huntSlug || '';

    if (modo === 'fila') {
      const fila = Array.isArray(cfgObj.fila) ? cfgObj.fila.filter((x) => x && x.slug) : [];
      if (!fila.length) return { ativo: true, acao: 'fila_vazia' };

      let idx = Math.max(0, Math.min(fila.length - 1, Number(cfgObj.idxAtual) || 0));
      let item = fila[idx];
      const nvAtivo = Number(estado?.tel?.ativo?.nivel || 0);
      const abatesAtuais = Number(estado?.tel?.abates || 0);
      const abatesBase = Number(cfgObj.abatesBase || 0);
      const inicioEm = Number(cfgObj.inicioEm || agoraMs);

      const atingiuMeta = Boolean(
        (item.metaTipo === 'nivel' && Number(item.metaValor) > 0 && nvAtivo >= Number(item.metaValor))
        || (item.metaTipo === 'abates' && Number(item.metaValor) > 0 && (abatesAtuais - abatesBase) >= Number(item.metaValor))
        || (item.metaTipo === 'tempo' && Number(item.metaValor) > 0 && (agoraMs - inicioEm) >= Number(item.metaValor) * 60_000)
      );

      if (atingiuMeta) {
        if (idx + 1 < fila.length) {
          idx += 1;
          item = fila[idx];
          return { ativo: true, acao: 'avancar', novoIdx: idx, slug: item.slug, nome: item.nome || item.slug };
        }
        return { ativo: true, acao: 'concluida', slug: null };
      }

      const hLib = liberadas.find((h) => h.slug === item.slug);
      if (!hLib) return { ativo: true, acao: 'hunt_bloqueada', slug: item.slug };
      if (huntAtual !== item.slug) {
        return { ativo: true, acao: 'mudar', novoIdx: idx, slug: item.slug, nome: item.nome || hLib.nome || item.slug };
      }
      return { ativo: true, acao: 'manter', novoIdx: idx, slug: item.slug, nome: item.nome || hLib.nome || item.slug };
    }

    if (modo === 'pokedex' || modo === 'bestiario') {
      const foco = cfgObj.foco || 'xp';
      const ordenadas = [...liberadas].sort((a, b) => {
        if (foco === 'fast') return (Number(a.nivel) || 0) - (Number(b.nivel) || 0);
        return (Number(b.nivel) || 0) - (Number(a.nivel) || 0);
      });
      const escolhida = ordenadas[0];
      if (!escolhida) return { ativo: true, acao: 'aguardando_hunts' };
      if (huntAtual !== escolhida.slug) {
        return { ativo: true, acao: 'mudar', slug: escolhida.slug, nome: escolhida.nome || escolhida.slug };
      }
      return { ativo: true, acao: 'manter', slug: escolhida.slug, nome: escolhida.nome || escolhida.slug };
    }

    return { ativo: false, acao: 'nenhuma' };
  }

  // -------------------- 5. Fila PvP, Time & Raid/Showdown --------------------
  function selecionarMelhoresTime(pokemons = [], qtd = 5, fixosIds = []) {
    const lista = Array.isArray(pokemons) ? pokemons.filter((p) => p && p.id != null && !p.anunciado) : [];
    if (!lista.length) return [];
    const fixSet = new Set((Array.isArray(fixosIds) ? fixosIds : []).map(String));
    const score = (p) => {
      const fixoBonus = fixSet.has(String(p.id)) ? 1e9 : 0;
      const poder = Number(p.poder || p.pvpPower || 0);
      const nota = Number(p.nota || 0);
      const lv = Number(p.nivel || p.level || 1);
      const shiny = p.shiny ? 200 : 0;
      const pot = Number(p.potencia || 1) * 40;
      return fixoBonus + (poder > 0 ? poder * 10 : nota * 500 + lv) + shiny + pot;
    };
    return [...lista].sort((a, b) => score(b) - score(a)).slice(0, qtd);
  }

  function avaliarPvpERaid(extras = {}, cfg = {}, agoraMs = Date.now(), nivelTreinador = 0) {
    const acoes = [];
    const pvp = extras.pvp || {};
    const naFila = Boolean(pvp.na || pvp.naFila);

    if (cfg.pvpAutoFila && !naFila && !(Number(pvp.waitUntil || 0) > agoraMs)) {
      acoes.push({ tipo: 'pvpEntrar' });
    } else if (!cfg.pvpAutoFila && naFila && cfg.forcarSaidaPvp) {
      acoes.push({ tipo: 'pvpSair' });
    }

    const brtNow = new Date(agoraMs - 3 * 3600_000);
    const raid = extras.raid || {};
    const raidEd = raid.edicao || {};
    const raidAberta = raidEd.inscricoesDe != null && raidEd.inscricoesAte != null
      ? (agoraMs >= Number(raidEd.inscricoesDe) && agoraMs < Number(raidEd.inscricoesAte))
      : (brtNow.getUTCDay() === 1 && brtNow.getUTCHours() < 16);
    const temTokenBoss = Number(extras.itensEspeciais?.tokensBoss || 0) >= 1;
    if (cfg.raidAutoInscrever && raidAberta && temTokenBoss && !raid.eu?.inscrito && !raid.inscrito) {
      acoes.push({ tipo: 'raidInscrever' });
    }

    const sd = extras.showdown || {};
    const sdEd = sd.campeonato || {};
    const sdAberta = sdEd.inscricoesDe != null && sdEd.inscricoesAte != null
      ? (agoraMs >= Number(sdEd.inscricoesDe) && agoraMs < Number(sdEd.inscricoesAte))
      : (brtNow.getUTCDay() === 3 && brtNow.getUTCHours() < 20);
    const sdId = Number(sdEd.id || sd.abertoId || 0);
    if (cfg.showdownAutoInscrever && sdAberta && sdId > 0 && Number(nivelTreinador) >= 100 && !sd.eu?.inscrito && !sd.inscrito) {
      acoes.push({ tipo: 'showdownInscrever', id: sdId });
    }

    return acoes;
  }

  // -------------------- 6. Treinador Automático (Casas + Auto-Evolução) --------------------
  function avaliarTreinadorAuto(extras = {}, pokemons = [], cfg = {}) {
    const acoes = [];
    if (cfg.treinadorAtivarCasas) {
      const casas = Array.isArray(extras.casa?.lista) ? extras.casa.lista : [];
      const ativas = casas.filter((c) => c && !c.anunciada && c.emUso !== false);
      const livres = Math.max(0, 5 - ativas.length);
      if (livres > 0) {
        const ordemRar = { lendaria: 5, legendary: 5, mitica: 4, mythic: 4, epica: 3.5, epic: 3.5, rara: 3, rare: 3, incomum: 2, uncommon: 2, comum: 1, common: 1 };
        const inativas = casas
          .filter((c) => c && !c.anunciada && c.emUso === false && c.id != null)
          .sort((a, b) => (ordemRar[String(b.rar || b.raridade || '').toLowerCase()] || 0) - (ordemRar[String(a.rar || a.raridade || '').toLowerCase()] || 0));
        for (const c of inativas.slice(0, livres)) {
          acoes.push({ tipo: 'casaUsar', casaId: c.id, usar: true });
        }
      }
    }

    if (cfg.treinadorAutoEvoluir && Array.isArray(pokemons)) {
      const alvoEvo = pokemons.find((p) => (
        p
        && p.id != null
        && !p.ativo
        && !p.shiny
        && !p.anunciado
        && Number(p.evolvesToId || 0) > 0
        && Number(p.evolvesToId) < 3000
        && Number(p.nivel || 1) >= Math.max(1, Number(p.evolveLevel || 1))
        && !p.precisaPedra
      ));
      if (alvoEvo) {
        acoes.push({ tipo: 'pokemonEvoluir', pokemonId: alvoEvo.id, alvoId: alvoEvo.evolvesToId, nome: alvoEvo.nome });
      }
    }
    return acoes;
  }

  // -------------------- 7. Consultor de Mercado & Auto-Estender --------------------
  function listarAnunciosParaEstender(meusAnuncios = [], agoraMs = Date.now()) {
    if (!Array.isArray(meusAnuncios)) return [];
    const out = [];
    for (const a of meusAnuncios) {
      if (!a || a.id == null || a.vendido || a.encerrado || a.ativo === false) continue;
      const exp = Number(a.expiraEm ?? a.terminaEm ?? a.fimEm ?? 0);
      let restaMs = exp > 0 ? exp - agoraMs : Number(a.restaMs ?? a.restanteMs ?? (Number(a.horasRestantes || 0) * 3600_000));
      if (restaMs > 0 && restaMs < HORAS_6_MS) {
        out.push({ id: a.id, dias: 1, restaMs });
      }
    }
    return out;
  }

  function analisarCarteiraMercado(pokemons = [], calcMod = null) {
    const lista = Array.isArray(pokemons) ? pokemons : [];
    const recomendacoes = [];
    for (const p of lista) {
      if (!p || p.id == null || p.starter) continue;
      const nota = Number(p.nota || 0);
      const shiny = Boolean(p.shiny);
      const emUso = Boolean(p.ativo || p.slot != null || p.naColecao);
      let est = null;
      if (calcMod && typeof calcMod.estimarValorMercado === 'function') {
        try {
          est = calcMod.estimarValorMercado({
            speciesId: p.speciesId || p.pokeId,
            nome: p.nome,
            nota,
            qualidade: p.qualidade,
            potencia: p.potencia,
            shiny,
            ivs: p.ivs
          });
        } catch { /* fallback abaixo */ }
      }

      let acao = 'avaliar';
      let motivo = 'Analisar na loja';
      if (shiny || nota >= 3.5 || Number(p.potencia) >= 4) {
        acao = emUso ? 'proteger' : 'anunciar';
        motivo = emUso
          ? 'Ativo/Coleção valioso — manter protegido'
          : `Alto valor (Nota ${nota ? nota.toFixed(1) : '—'}${shiny ? ' · Shiny' : ''}) — bom para vender ou guardar`;
      } else if (nota > 0 && nota < 3.0 && !shiny && !emUso) {
        acao = 'sacrificar';
        motivo = `Nota baixa (${nota.toFixed(1)}) — melhor converter em Oferenda/Sacrifício`;
      } else if (!emUso) {
        acao = 'anunciar';
        motivo = 'Excedente no Depósito';
      } else {
        acao = 'proteger';
        motivo = 'Em uso na equipe';
      }

      recomendacoes.push({
        id: p.id,
        nome: p.nome || `Pokémon #${p.speciesId || p.id}`,
        nivel: Number(p.nivel || 1),
        nota: nota || null,
        shiny,
        acao,
        motivo,
        precoSugeridoCoins: est?.minCoins || null,
        precoSugeridoGemas: est?.minGemas || null
      });
    }
    const prioridade = { anunciar: 0, sacrificar: 1, proteger: 2, avaliar: 3 };
    return recomendacoes.sort((a, b) => (prioridade[a.acao] - prioridade[b.acao]) || ((b.precoSugeridoCoins || 0) - (a.precoSugeridoCoins || 0)));
  }

  return {
    REGIOES_BOSS,
    REGIOES_PREY,
    escolherPreyPorRegiao,
    avaliarPasseDiario,
    escolherMelhorBoss,
    avaliarEventosTemporarios,
    avaliarFilaObjetivos,
    selecionarMelhoresTime,
    avaliarPvpERaid,
    avaliarTreinadorAuto,
    listarAnunciosParaEstender,
    analisarCarteiraMercado
  };
});
