// ------------------------------------------------------------------ 🎯 NEXO Captura: Hunts, Lançamento de Bolas, Top Catch e Farm de Drops
// Módulo de caça inteligente, farm de Top Catch semanal e Farm de Drops na Outland.

const hunts = { dados: [null, null, null, null], erros: [null, null, null, null], pedidoEm: [0, 0, 0, 0], regiao: '', aberta: null, modo: 'xp', limite: 50, aoeTocado: false };
const pokemonEscolhido = [null, null, null, null];
const shinyPickerListeners = new Map();

const REGIOES_HUNT = [
  ['kanto', 'Kanto', 1, '#4ade80'], ['outland', 'Outland', 150, '#f43f5e'],
  ['johto', 'Johto', 200, '#fbbf24'], ['hoenn', 'Hoenn', 500, '#38bdf8'],
  ['sinnoh', 'Sinnoh', 1000, '#a78bfa'], ['unova', 'Unova', 5000, '#2dd4bf'],
  ['kalos', 'Kalos', 10000, '#fb7185'], ['alola', 'Alola', 25000, '#facc15'],
  ['galar', 'Galar', 40000, '#c084fc'], ['paldea', 'Paldea', 75000, '#f97316']
];
const NOME_REGIAO = Object.fromEntries(REGIOES_HUNT.map(([id, nome]) => [id, nome]));
const COR_REGIAO = Object.fromEntries(REGIOES_HUNT.map(([id, , , cor]) => [id, cor]));
const regiaoDaHunt = (h) => h.regiao || (h.area === 'outland' ? 'outland' : h.area === 'kanto' ? 'kanto' : '');
const rotuloRegiao = (h) => NOME_REGIAO[regiaoDaHunt(h)] || h.regiao || h.area || '—';

const pctDrop = (p) => (p >= 1 ? `${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : `${p.toLocaleString('pt-BR', { maximumSignificantDigits: 2 })}%`);
const chanceRara = (c) => `${(c * 100).toLocaleString('pt-BR', { maximumSignificantDigits: 2 })}% · 1 em ${fmt(Math.round(1 / c))}`;
const tempoEstimadoDrop = (kph, chanceEfetiva) => {
  if (!kph || !chanceEfetiva || chanceEfetiva <= 0) return '—';
  const dropsH = kph * chanceEfetiva;
  if (dropsH >= 60) return `~${fmt(Math.round(dropsH / 60))} por minuto`;
  if (dropsH >= 1) {
    const min = Math.max(1, Math.round(60 / dropsH));
    return min === 1 ? '~1 por min' : `~1 a cada ${min} min`;
  }
  const horas = 1 / dropsH;
  if (horas < 24) return `~1 a cada ${horas.toFixed(1).replace('.', ',')} h`;
  const dias = horas / 24;
  return `~1 a cada ${dias.toFixed(1).replace('.', ',')} dias`;
};

function pedirHunts(contaIdx = null) {
  const i = contaIdx != null ? contaIdx : (Number($('#hunts-conta')?.value) || 0);
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) {
    if (contaIdx == null) $('#hunts-tabela')?.replaceChildren(el('p', { class: 'vazio' }, 'Essa conta não está conectada ao jogo.'));
    return;
  }
  hunts.pedidoEm[i] = Date.now();
  if (contaIdx == null && !hunts.dados[i]) $('#hunts-tabela')?.replaceChildren(el('p', { class: 'vazio' }, 'Calculando…'));
  const pkId = pokemonEscolhido[i];
  c.webview.send('central', { tipo: 'analisarHunts', pokemonId: pkId });
}

async function receberHunts(i, dados) {
  if (typeof window.carregarEspecies === 'function') await window.carregarEspecies();
  if (dados.erro) {
    hunts.erros[i] = dados.erro;
    if (Number($('#hunts-conta')?.value) === i) $('#hunts-tabela')?.replaceChildren(el('p', { class: 'vazio' }, `Não deu para calcular: ${dados.erro}`));
    shinyPickerListeners.get(i)?.();
    return;
  }
  hunts.erros[i] = null;
  hunts.dados[i] = dados;
  if (Number($('#hunts-conta')?.value) === i) desenharHunts();
  shinyPickerListeners.get(i)?.();
  if ($('#vista-captura')?.classList.contains('ativa') && capturaContaSelecionada === i) {
    desenharCaptura();
  }
  if (config?.topCatch?.contas?.[i]?.ativo) {
    executarCicloTopCatch(i);
  }
  if (config?.captura?.contas?.[i]?.ativo && config?.captura?.contas?.[i]?.modo === 'farmDrops') {
    executarCicloFarmDrops(i);
  }
  if (typeof window.pedirDashboard === 'function') {
    window.pedirDashboard();
  }
}

let dexPorNome = null;
function dexDaEspecie(e) {
  const id = Number(e.pokeId);
  if (id > 0 && id <= 1025) return id;
  if (id > 13000 && id <= 14025) return id - 13000;
  if (!dexPorNome && especies && Array.isArray(especies.lista)) {
    dexPorNome = new Map();
    for (const x of especies.lista) dexPorNome.set(x.nome.toLowerCase(), x.id);
  }
  const nome = String(e.nome || '').toLowerCase();
  if (dexPorNome && dexPorNome.has(nome)) return dexPorNome.get(nome);
  const semPrefixo = nome.split(' ').slice(1).join(' ');
  return (dexPorNome && dexPorNome.get(semPrefixo)) || null;
}

const principalDaHunt = (h) => [...(h.especies || [])].sort((a, b) => b.pontos - a.pontos)[0] || null;
function spriteDaHunt(h, classe) {
  const p = principalDaHunt(h);
  const dex = p ? dexDaEspecie(p) : null;
  return dex ? spriteDaEspecie(dex, classe) : el('span', { class: classe + ' sem-sprite-hunt' }, '·');
}

function preencherPokemons(i, d) {
  const sel = $('#hunts-pokemon');
  if (!sel) return null;
  const lista = d.pokemons || [];
  if (!lista.length) { sel.replaceChildren(el('option', { value: '' }, 'sem pokémons')); return null; }
  const salvo = pokemonEscolhido[i];
  const escolhido = lista.find((p) => p.id === salvo) || lista[0];
  pokemonEscolhido[i] = escolhido.id;
  sel.replaceChildren(...lista.map((p) => {
    const temStats = Boolean(p.stats && (p.stats.atk || p.stats.attack));
    const selo = temStats ? ' · [Stats Reais]' : '';
    return el('option', { value: String(p.id), selected: p.id === escolhido.id },
      `${p.nome} Nv ${fmt(p.nivel)}${p.shiny ? ' ✨' : ''} (${(p.tipos || []).join('/')})${selo}`);
  }));
  return escolhido;
}

async function executarAcaoJogo(i, acao, params = {}, timeoutMs = 8000) {
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) return { ok: false, motivo: 'Conta desconectada' };
  const pedido = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      acoesJogoEmCurso.delete(pedido);
      resolve({ ok: false, motivo: 'A conta não respondeu a tempo.' });
    }, timeoutMs);
    acoesJogoEmCurso.set(pedido, (r) => {
      clearTimeout(timer);
      resolve({ ok: r.ok === true, motivo: r.motivo || null });
    });
    c.webview.send('central', { tipo: 'acaoJogo', acao, params, pedido });
  });
}

async function viajarParaHuntComCura(i, slug) {
  const c = contas[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) return { ok: false, motivo: 'Conta desconectada' };
  if (c.viajandoHunt) return { ok: false, motivo: 'Mudança de hunt já em andamento.' };
  c.viajandoHunt = true;
  const h = hunts.dados[i]?.hunts?.find((x) => x.slug === slug);
  const nomeHunt = h?.nome || slug;
  adicionarLog(i, { nivel: 'info', msg: `[Hunts] Mudando para a hunt ${nomeHunt}...` });
  try {
    const r = await executarAcaoJogo(i, 'hunt', { slug }, 8000);
    if (r && r.ok) {
      adicionarLog(i, { nivel: 'sucesso', msg: `[Hunts] Mudou para a hunt ${nomeHunt}!` });
      setTimeout(() => pedirHunts(i), 1000);
    } else {
      adicionarLog(i, { nivel: 'aviso', msg: `[Hunts] Não foi possível mudar para ${nomeHunt}: ${r?.motivo || 'erro'}` });
    }
    return r;
  } catch (err) {
    adicionarLog(i, { nivel: 'erro', msg: `[Hunts] Erro ao mudar para ${nomeHunt}: ${err.message}` });
    return { ok: false, motivo: err.message };
  } finally {
    c.viajandoHunt = false;
  }
}

function fmtPctBonus(pct) {
  return Number(pct || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function aoLevelUp(i, dados) {
  const d = hunts.dados[i];
  if (d && d.pokemons) {
    const pk = d.pokemons.find((p) => Number(p.id) === Number(dados.id));
    if (pk) {
      const nivelAnt = Number(pk.nivel) || 0;
      const nivelNovo = Number(dados.nivel) || nivelAnt;
      if (nivelNovo > nivelAnt && nivelAnt > 0 && pk.stats) {
        const fator = nivelNovo / nivelAnt;
        for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) {
          if (Number(pk.stats[k]) > 0) pk.stats[k] = Math.round(pk.stats[k] * fator);
        }
        if (Number(pk.hpCombate) > 0) pk.hpCombate = Math.round(pk.hpCombate * fator);
        if (Number(pk.maxHp) > 0) pk.maxHp = Math.round(pk.maxHp * fator);
      }
      pk.nivel = nivelNovo;
      const selPk = $('#hunts-pokemon');
      if (selPk && Number($('#hunts-conta')?.value) === i) {
        const opt = Array.from(selPk.options || []).find((o) => Number(o.value) === Number(pk.id));
        if (opt) opt.textContent = `${pk.ativo ? '★ ' : ''}${pk.nome} (Nv ${pk.nivel}${pk.shiny ? ' ✨' : ''})`;
      }
    }
  }
  if (typeof document !== 'undefined' && document.querySelector('#vista-hunts.ativa') && Number($('#hunts-conta')?.value) === i) {
    desenharHunts();
    pedirHunts(i);
  } else if (config?.topCatch?.contas?.[i]?.ativo) {
    pedirHunts(i);
  }
  const cfg = config?.trilhaAuto?.[i];
  if (!cfg || !cfg.ativa || !cfg.etapas || !cfg.etapas.length) return;
  if (!cfg.pokemonId || Number(cfg.pokemonId) !== Number(dados.id)) return;

  const nivelNovo = Number(dados.nivel);
  const etapa = cfg.etapas.find((e) => nivelNovo >= e.nivelInicio && nivelNovo < e.nivelFim) || cfg.etapas[cfg.etapas.length - 1];
  if (!etapa) return;

  const c = contas[i];
  const huntAtual = c?.estado?.hunt || c?.estado?.huntSlug || '';
  if (etapa.huntSlug && etapa.huntSlug !== huntAtual) {
    adicionarLog(i, {
      nivel: 'info',
      msg: `🤖 [Trilha Automática] ${cfg.pokemonNome || 'Pokémon'} subiu para o Nv ${nivelNovo}! Avançando para a hunt ${etapa.huntNome}...`
    });
    viajarParaHuntComCura(i, etapa.huntSlug);
  }
}

function desenharCardSazonal(diaSazonal, pk) {
  const card = $('#hunts-card-sazonal');
  if (!card) return;
  if (!diaSazonal || !diaSazonal.tipo) {
    card.replaceChildren(
      el('div', { class: 'sazonal-info' },
        el('span', { class: 'sazonal-tag' }, '⏳ Tipo do Dia'),
        el('span', { class: 'sazonal-msg' }, 'Identificando tipagem sazonal do servidor...')
      )
    );
    card.className = 'card-sazonal';
    return;
  }

  const tipo = String(diaSazonal.tipo).toUpperCase();
  const pkTipos = (pk && pk.tipos) ? pk.tipos.map((t) => String(t).toUpperCase()) : [];
  const pkEhTipo = pkTipos.includes(tipo);

  const ICONES_TIPO = {
    FIRE: '🔥', WATER: '💧', GRASS: '🌿', ELECTRIC: '⚡', ICE: '❄️', FIGHTING: '🥊',
    POISON: '☠️', GROUND: '⛰️', FLYING: '🦅', PSYCHIC: '🔮', BUG: '🐛', ROCK: '🪨',
    GHOST: '👻', DRAGON: '🐉', DARK: '🌑', STEEL: '⚙️', FAIRY: '✨', NORMAL: '⭐'
  };
  const icoTipo = ICONES_TIPO[tipo] || '⚡';

  const shieldAtivo = Boolean($('#hunts-escudo')?.checked);
  let classe = 'card-sazonal';
  let mensagem = '';
  if (pkEhTipo) {
    classe += ' ativo-bonus';
    mensagem = `🌟 SUPER BÔNUS: ${pk.nome} é do Tipo do Dia! Causa 2× dano e toma apenas 25% do dano!`;
  } else if (shieldAtivo) {
    classe += ' ativo-bonus';
    mensagem = `🛡️ Shield do Novato ativo: monstros ${tipo} batem e aguentam como num dia comum.`;
  } else {
    classe += ' alerta-perigo';
    mensagem = `⚠️ Proteção Anti-Prejuízo: Evite hunts de monstros ${tipo}. Eles batem 2× e aguentam 4× dano!`;
  }

  const agora = new Date();
  const agoraMs = agora.getTime();
  const virada = new Date(agora);
  virada.setUTCHours(21, 0, 0, 0);
  if (virada.getTime() <= agoraMs) virada.setUTCDate(virada.getUTCDate() + 1);
  const diffMin = Math.max(0, Math.round((virada.getTime() - agoraMs) / 60000));
  const horasRest = Math.floor(diffMin / 60);
  const minRest = diffMin % 60;
  const textoVirada = `Muda às 18:00 (${horasRest}h ${minRest}m)`;

  card.className = classe;
  card.replaceChildren(
    el('div', { class: 'sazonal-info' },
      el('span', { class: 'sazonal-tag' }, `${icoTipo} ${tipo}`),
      el('span', { class: 'sazonal-msg' }, mensagem)
    ),
    el('span', { class: 'sazonal-timer' }, textoVirada)
  );
}

function valorMetricaModo(h, modo) {
  if (!h) return 0;
  if (modo === 'ouro') return Number(h.ouroLiquidoH) || 0;
  if (modo === 'shiny') return Number(h.shinyH) || 0;
  if (modo === 'fragmento') return Number(h.fragOvoH) || 0;
  return Number(h.xpPokemonH) || 0;
}

function textoMetricaModo(h, modo) {
  if (!h) return '—';
  const v = valorMetricaModo(h, modo);
  if (modo === 'ouro') return `${v >= 0 ? '' : '-'}${curtoMoeda(Math.abs(v))}/h`;
  if (modo === 'shiny') {
    const horas = h.horasPorShinyVisto || h.horasPorShiny;
    if (horas && horas >= 1) return `~1/${String(horas).replace('.', ',')}h (${fmt(h.capturasH)} cap/h)`;
    if (v <= 0) return '0 /h';
    return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}/h`;
  }
  if (modo === 'fragmento') {
    if (v <= 0) return '—';
    if (h.horasPorFragOvo && h.horasPorFragOvo >= 1) return `~1/${String(h.horasPorFragOvo).replace('.', ',')}h`;
    return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}/h`;
  }
  return `${curto(v)}/h`;
}

function textoBadgeRegiaoModo(h, modo) {
  if (!h) return '—';
  const v = valorMetricaModo(h, modo);
  if (modo === 'ouro') return curtoMoeda(v);
  if (modo === 'shiny') return (h.horasPorShinyVisto || h.horasPorShiny) ? `${String(h.horasPorShinyVisto || h.horasPorShiny).replace('.', ',')}h` : '—';
  if (modo === 'fragmento') return h.horasPorFragOvo ? `${String(h.horasPorFragOvo).replace('.', ',')}h` : '—';
  return curto(v);
}

function ordenarListaHunts(lista, ordem, modo) {
  return lista.slice().sort((a, b) => {
    if (ordem === 'ttk') return (a.ttk ?? 999) - (b.ttk ?? 999);
    if (ordem === 'nivel') return (b.nivel ?? 0) - (a.nivel ?? 0);
    if (ordem === 'vantagem') {
      return (b.tem4x ? 1 : 0) - (a.tem4x ? 1 : 0) ||
        (b.pct4x ?? 0) - (a.pct4x ?? 0) ||
        (b.vantagem ?? 0) - (a.vantagem ?? 0) ||
        (b.scoreXp ?? 0) - (a.scoreXp ?? 0);
    }
    if (modo === 'ouro') {
      return (b.ouroLiquidoH ?? -Infinity) - (a.ouroLiquidoH ?? -Infinity) || (b.kph ?? 0) - (a.kph ?? 0);
    }
    if (modo === 'shiny' || modo === 'fragmento') {
      const metricaA = modo === 'shiny' ? (a.shinyH ?? 0) : (a.fragOvoH ?? 0);
      const metricaB = modo === 'shiny' ? (b.shinyH ?? 0) : (b.fragOvoH ?? 0);
      if (Math.abs(metricaB - metricaA) > 1e-6) return metricaB - metricaA;
      const vantRank = (h) => (h.tem4x ? 4 + (h.pct4x || 0) : h.pctSuperEfetivo >= 0.75 ? 2 + (h.pctSuperEfetivo || 0) : (h.vantagem ?? 1));
      return Number(a.perigoSazonal) - Number(b.perigoSazonal) ||
        vantRank(b) - vantRank(a) ||
        (a.hitPctMax ?? 0) - (b.hitPctMax ?? 0) ||
        (b.capturasH ?? 0) - (a.capturasH ?? 0) ||
        (b.scoreXp ?? 0) - (a.scoreXp ?? 0);
    }
    return (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0) || (b.scoreXp ?? 0) - (a.scoreXp ?? 0);
  });
}

function desenharMelhorHuntHero(melhor, modo, contaIdx, d, ctxSim) {
  const box = $('#hunts-melhor-card');
  if (!box) return;
  if (!melhor) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.hidden = false;

  const pctRisco = Math.round((melhor.hitPctMax || 0) * 100);
  const seloRisco = melhor.umHit
    ? el('span', { class: 'badge-risco-perigo' }, '⚠ 1-Hit')
    : pctRisco >= 50
      ? el('span', { class: 'badge-risco-medio' }, `▲ ${pctRisco}% HP`)
      : el('span', { class: 'badge-risco-seguro' }, `✓ ${pctRisco}% HP`);

  let seloVant = null;
  if (melhor.tem4x) {
    seloVant = el('span', { class: 'badge-4x', title: melhor.vantagemRotulo || 'Fraqueza Dupla 4×' },
      melhor.pct4x >= 0.75 ? '💥 4× Dano' : `💥 4× (${Math.round((melhor.pct4x || 0) * 100)}%)`);
  } else if (melhor.pctSuperEfetivo >= 0.75) {
    seloVant = el('span', { class: 'badge-super-efetivo' }, '⚡ 2× Dano');
  }

  const seloSaz = melhor.beneficioSazonal
    ? el('span', { class: 'badge-sazonal-beneficio' }, '🌟 Tipo do Dia')
    : melhor.perigoSazonal
      ? el('span', { class: 'badge-sazonal-perigo' }, '⚠ Perigo Sazonal')
      : null;

  const ehAtual = melhor.slug === (d.atualSlug || ctxSim?.huntAtualSlug || '');
  const prefixAprox = melhor.usouAoe ? '≈' : '';

  const linhasInfo = [
    `${curto(melhor.xpPokemonH)} XP/h Poké`,
    `${curto(melhor.xpTreinadorH)} XP/h Treinador`,
    `${curtoMoeda(melhor.ouroLiquidoH)} líq/h`,
    `${prefixAprox}${fmt(melhor.kph)} abates/h`,
    `Mata em ${melhor.ttk}s`
  ];
  if (modo === 'shiny' && (melhor.horasPorShinyVisto || melhor.horasPorShiny)) {
    const hVisto = melhor.horasPorShinyVisto || melhor.horasPorShiny;
    linhasInfo.unshift(`✨ 1 Shiny visto a cada ~${String(hVisto).replace('.', ',')}h (${fmt(melhor.capturasH)} cap/h)`);
  } else if (modo === 'fragmento' && melhor.horasPorFragOvo) {
    linhasInfo.unshift(`🥚 1 Frag. Ovo a cada ~${String(melhor.horasPorFragOvo).replace('.', ',')}h`);
  }

  const acaoEl = ehAtual
    ? el('span', { class: 'badge-atual' }, '📍 Caçando Aqui')
    : el('button', {
        type: 'button',
        class: 'btn-ir-hunt btn-ir-top3',
        onclick: () => {
          if (confirm(`Deseja ir para a hunt ${melhor.nome} (Nv ${fmt(melhor.nivel)})?`)) {
            viajarParaHuntComCura(contaIdx, melhor.slug);
          }
        }
      }, '🚀 Caçar Aqui');

  box.replaceChildren(
    el('div', { class: 'hunts-melhor-esq' },
      spriteDaHunt(melhor, 'hunts-melhor-sprite'),
      el('div', { class: 'hunts-melhor-info' },
        el('div', { class: 'hunts-melhor-titulo' },
          el('span', { class: 'hunts-coroa' }, '👑 #1'),
          el('strong', {}, melhor.nome),
          el('span', { class: 'hunts-melhor-meta' }, `${rotuloRegiao(melhor)} · Nv ${fmt(melhor.nivel)}${melhor.alvoNome ? ` · Alvo: ${melhor.alvoNome}` : ''}`),
          seloVant, seloRisco, seloSaz
        ),
        el('div', { class: 'hunts-melhor-linha' }, linhasInfo.join(' · '))
      )
    ),
    el('div', { class: 'hunts-melhor-acao' }, acaoEl)
  );
}

function desenharTabelaTodasHunts(simuladas, d, pk, contaIdx, ctxSim = {}) {
  const modo = hunts.modo || 'xp';
  const ordem = $('#hunts-ordem')?.value || 'modo';
  const regiao = hunts.regiao;
  const nivelMin = Number($('#hunts-nivel-min')?.value) || 0;
  const nivelMax = Number($('#hunts-nivel-max')?.value) || 0;
  const busca = $('#hunts-busca')?.value.trim().toLowerCase() || '';
  const soLiberadas = $('#hunts-liberadas')?.checked !== false;
  const so4x = Boolean($('#hunts-so-4x')?.checked);
  const semRisco = $('#hunts-sem-risco')?.checked !== false;
  const shieldNovato = Boolean($('#hunts-escudo')?.checked);
  const evitarSazonal = !shieldNovato && $('#hunts-evitar-sazonal')?.checked !== false;

  const baseFiltrada = simuladas.filter((h) =>
    (!soLiberadas || h.liberada) &&
    (!so4x || h.tem4x) &&
    (!nivelMin || h.nivel >= nivelMin) &&
    (!nivelMax || h.nivel <= nivelMax) &&
    (!semRisco || (!h.umHit && (h.hitPctMax || 0) < 0.65)) &&
    (!evitarSazonal || !h.perigoSazonal) &&
    (modo !== 'fragmento' || (h.fragOvoH || 0) > 0) &&
    (!busca || h.nome.toLowerCase().includes(busca) || (h.alvoNome || '').toLowerCase().includes(busca) ||
      (h.especies || []).some((e) => String(e.nome || '').toLowerCase().includes(busca)))
  );

  desenharRegioesHunt(baseFiltrada, modo, ordem);

  const linhasSemRegiao = regiao
    ? baseFiltrada.filter((h) => regiaoDaHunt(h) === regiao)
    : baseFiltrada;

  const linhas = ordenarListaHunts(linhasSemRegiao, ordem, modo);
  const melhorHero = ordenarListaHunts(linhasSemRegiao, 'modo', modo)[0] || null;
  desenharMelhorHuntHero(melhorHero, modo, contaIdx, d, ctxSim);

  const infoEl = $('#hunts-info');
  if (infoEl) {
    infoEl.textContent = [
      `Treinador Nv ${fmt(d.nivelTreinador)}`,
      pk ? `${pk.nome} Nv ${fmt(pk.nivel)}` : null,
      `${fmt(linhas.length)} hunts`
    ].filter(Boolean).join(' · ');
  }

  const rodapeEl = $('#hunts-rodape-nota');
  if (rodapeEl) {
    const modoRótulo = { xp: 'XP/h', ouro: 'Ouro Líquido/h', shiny: 'Shiny/h (1 bola/abate · base 1/24.000)', fragmento: 'Fragmento de Ovo Shiny/h (Unova+)' }[modo] || 'XP/h';
    rodapeEl.textContent = `Modo: ${modoRótulo}${ctxSim.usarAoe ? ' · 💥 com estimativa AoE (≈)' : ''}${ctxSim.shieldNovato ? ' · 🛡️ Shield do Novato ativo' : ''} · Clique em qualquer linha para abrir drops e fraquezas`;
  }

  const tabela = $('#hunts-tabela');
  const pagEl = $('#hunts-paginacao');
  if (!tabela) return;

  if (!linhas.length) {
    if (pagEl) { pagEl.hidden = true; pagEl.replaceChildren(); }
    const msg = modo === 'fragmento' && (Number(d.nivelTreinador) || 0) < 5000
      ? `Fragmentos de Ovo Shiny caem a partir de Unova (Treinador Nv 5.000). Seu treinador está no Nv ${fmt(d.nivelTreinador)}.`
      : 'Nenhuma hunt encontrada com esses filtros.';
    tabela.replaceChildren(el('p', { class: 'vazio' }, msg));
    return;
  }

  const maxMetrica = Math.max(...linhas.map((h) => Math.max(0, valorMetricaModo(h, modo))), 0.00001);
  const limiteAtual = Math.max(50, Number(hunts.limite) || 50);
  const visiveis = linhas.slice(0, limiteAtual);

  if (pagEl) {
    const restantes = linhas.length - visiveis.length;
    if (restantes > 0) {
      pagEl.hidden = false;
      pagEl.replaceChildren(
        el('button', {
          type: 'button',
          class: 'botao-secundario',
          onclick: () => { hunts.limite = limiteAtual + 100; desenharHunts(); }
        }, `Mostrar mais (+${Math.min(100, restantes)} de ${fmt(restantes)} restantes)`)
      );
    } else {
      pagEl.hidden = true;
      pagEl.replaceChildren();
    }
  }

  const thMetrica = modo === 'ouro' ? 'Ouro Líq./h' : modo === 'shiny' ? 'Shiny / Tempo' : modo === 'fragmento' ? 'Frag. Ovo' : 'XP Poké/h';
  const thSecundaria = modo === 'ouro' ? 'XP Poké/h' : 'Ouro Líq./h';

  tabela.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {},
      el('th', {}, '#'), el('th', {}, 'Hunt'), el('th', {}, 'Vantagem'),
      el('th', {}, thMetrica), el('th', {}, thSecundaria),
      el('th', {}, 'Abates/h'), el('th', {}, 'Mata em'), el('th', {}, 'Risco'), el('th', {}, 'Ação'))),
    el('tbody', {}, ...visiveis.flatMap((h, n) => {
      const pctRisco = Math.round((h.hitPctMax || 0) * 100);
      const seloRisco = h.umHit
        ? el('span', { class: 'badge-risco-perigo' }, '⚠ 1-Hit')
        : pctRisco >= 50
          ? el('span', { class: 'badge-risco-medio' }, `▲ ${pctRisco}%`)
          : el('span', { class: 'badge-risco-seguro' }, `✓ ${pctRisco}%`);

      let badgeVant = el('span', { class: 'vant neutra', title: h.vantagemRotulo || '1× Neutro' }, '1×');
      if (h.tem4x) {
        badgeVant = el('span', { class: 'vant quatro-x', title: h.vantagemRotulo || '4× Fraqueza Dupla' },
          h.pct4x >= 0.75 ? '💥 4×' : `💥 4× (${Math.round((h.pct4x || 0) * 100)}%)`);
      } else if (h.pctSuperEfetivo >= 0.75) {
        badgeVant = el('span', { class: 'vant forte', title: h.vantagemRotulo || '2× Super Efetivo' }, '⚡ 2×');
      } else if (h.pctSuperEfetivo > 0) {
        badgeVant = el('span', { class: 'vant boa', title: h.vantagemRotulo || '2× Parcial' }, `⚡ 2× (${Math.round((h.pctSuperEfetivo || 0) * 100)}%)`);
      } else if (h.vantagem > 1.2) {
        badgeVant = el('span', { class: 'vant boa', title: h.vantagemRotulo }, `▲ ${h.vantagem}×`);
      } else if (h.vantagem < 0.8) {
        badgeVant = el('span', { class: 'vant fraca', title: h.vantagemRotulo }, `▼ ${h.vantagem}×`);
      }

      const badgeImune = h.maxPctGolpesImunes >= 0.3
        ? el('span', { class: 'badge-risco-perigo', style: 'margin-left: 4px;', title: `${Math.round(h.maxPctGolpesImunes * 100)}% dos golpes do seu pokémon não fazem efeito` }, '⚠ Imune')
        : null;

      const ehAtual = h.slug === (d.atualSlug || ctxSim?.huntAtualSlug || '');
      const btnIr = ehAtual
        ? el('span', { class: 'badge-atual' }, '📍 Atual')
        : el('button', {
            type: 'button',
            class: 'btn-ir-hunt',
            onclick: (e) => {
              e.stopPropagation();
              viajarParaHuntComCura(contaIdx, h.slug);
            }
          }, 'Ir');

      const tc = config?.topCatch?.contas?.[contaIdx];
      const capturados = tc?.capturados || {};
      let tcBadge = null;
      if (Array.isArray(h.especies) && h.especies.length > 0) {
        const faltam = h.especies.filter((x) => !capturados[x.pokeId]);
        const pegos = h.especies.length - faltam.length;
        if (faltam.length === 0) {
          tcBadge = el('span', { class: 'tc-badge-tabela concluida', title: 'Top Catch 100% esta semana' }, '🏆 100%');
        } else {
          tcBadge = el('span', { class: 'tc-badge-tabela', title: `Faltam: ${faltam.map((x) => x.nome).join(', ')}` }, `🏆 ${pegos}/${h.especies.length}`);
        }
      }

      const valBar = Math.max(0, valorMetricaModo(h, modo));
      const pctBar = Math.min(100, Math.max(4, Math.round((valBar / maxMetrica) * 100)));
      const regId = regiaoDaHunt(h);
      const corPonto = COR_REGIAO[regId] || '#94a3b8';

      return [
        el('tr', {
          class: (n === 0 ? 'hunts-linha-top ' : '') + (ehAtual ? 'atual ' : '') + 'clicavel' + (hunts.aberta === h.slug ? ' aberta' : ''),
          title: 'Clique para abrir drops e fraquezas',
          onclick: () => { hunts.aberta = hunts.aberta === h.slug ? null : h.slug; desenharHunts(); }
        },
          el('td', { class: 'rank' }, n === 0 ? el('span', { class: 'hunts-rank-top' }, '👑 1') : String(n + 1)),
          el('td', { class: 'item' },
            spriteDaHunt(h, 'ico-hunt'),
            el('div', { class: 'hunts-celula-nome' },
              el('div', { class: 'hunts-celula-titulo' },
                el('strong', {}, h.nome),
                tcBadge,
                ehAtual ? el('span', { class: 'hunts-tag-atual' }, 'atual') : null
              ),
              el('small', { class: 'hunts-celula-sub' },
                el('i', { class: 'hunts-reg-ponto', style: `background:${corPonto}` }),
                `${rotuloRegiao(h)} · Nv ${fmt(h.nivel)}`,
                h.bloqueadaPorNivelPk ? el('span', { class: 'vant fraca' }, ' · Nv Alto') : null
              )
            )
          ),
          el('td', {}, badgeVant, badgeImune),
          el('td', { class: 'hunts-celula-metrica' },
            el('div', { class: `hunts-barra-kpi modo-${modo}`, style: `--p:${pctBar}%` },
              el('span', {}, textoMetricaModo(h, modo))
            )
          ),
          el('td', { class: modo === 'ouro' ? 'calc' : ((h.ouroLiquidoH || 0) >= 0 ? 'calc' : 'vant fraca') },
            modo === 'ouro' ? `${curto(h.xpPokemonH)}/h` : curtoMoeda(h.ouroLiquidoH)
          ),
          el('td', {}, `${h.usouAoe ? '≈' : ''}${fmt(h.kph)}`),
          el('td', {}, `${h.ttk}s`),
          el('td', {}, seloRisco),
          el('td', {}, btnIr)
        ),
        hunts.aberta === h.slug ? el('tr', { class: 'ficha-linha' }, el('td', { colspan: '9' }, fichaHunt(h, d))) : null
      ].filter(Boolean);
    }))));
}

function desenharTopOutland(outlandRecs, contaIdx, ctxSim, d) {
  const container = $('#hunts-top-outland');
  const subEl = $('#hunts-outland-sub');
  if (!container) return;

  const rotulo = d?.outland?.rotulo || 'Outland 1';
  const mult = Number(d?.outland?.mult) || 1;
  if (subEl) {
    subEl.textContent = `${rotulo}${mult > 1 ? ` (×${String(mult).replace('.', ',')})` : ''} · Mais abates/h = maior chance por hora de Token, Bike, Chave, Shiny e Osso`;
  }

  const lista = outlandRecs?.topOutlandGeral || [];
  if (!lista.length) {
    const msg = (d?.nivelTreinador > 0 && d.nivelTreinador < 150)
      ? `A Outland abre no nível 150 de treinador (seu treinador está no Nv ${fmt(d.nivelTreinador)}).`
      : 'Nenhuma hunt segura da Outland encontrada para este Pokémon.';
    container.replaceChildren(el('p', { class: 'vazio' }, msg));
    return;
  }

  const fmtPctDrop = (pct) => `${Number(pct || 0).toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 5 })}%`;
  const linhaDrop = (icone, nome, info) => {
    if (!info) return null;
    const rateTxt = info.porHora >= 1
      ? `~${info.porHora.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}/h`
      : (info.horasPorDrop ? `~1 / ${String(info.horasPorDrop).replace('.', ',')}h` : '—');
    const umEmTxt = info.umEm ? `1/${fmt(info.umEm)}` : '—';
    return el('div', { class: 'outland-drop-linha' },
      el('span', {}, `${icone} ${nome}`),
      el('b', { title: `${fmtPctDrop(info.pct)} por abate (${umEmTxt})` }, `${fmtPctDrop(info.pct)} (${umEmTxt}) · ${rateTxt}`)
    );
  };

  const cards = lista.map((h, idx) => {
    const ehAtual = h.slug === ctxSim.huntAtualSlug;
    const seloTtk = el('span', { class: 'badge-ttk', title: `Tempo médio para abater: ${h.ttk}s` }, `Mata em ${h.ttk}s`);
    const seloRisco = h.umHit
      ? el('span', { class: 'badge-risco-perigo', title: `Dano recebido por abate: ~${Math.round(h.hitPctMax * 100)}% do HP` }, '⚠ Risco')
      : el('span', { class: 'badge-risco-seguro', title: 'Rota segura para farm contínuo' }, '🛡 Segura');
    let seloVant = null;
    if (h.tem4x) seloVant = el('span', { class: 'badge-4x', title: h.vantagemRotulo || 'Fraqueza Dupla 4×' }, '💥 4× Dano');
    else if (h.pctSuperEfetivo > 0) seloVant = el('span', { class: 'badge-super-efetivo', title: h.vantagemRotulo || 'Super Efetivo 2×' }, '⚡ 2× Dano');
    const seloSazonal = h.beneficioSazonal
      ? el('span', { class: 'badge-sazonal-beneficio', title: 'Seu Pokémon é do Tipo do Dia!' }, '🌟 Tipo do Dia')
      : null;

    const dr = h.dropsOutland || {};
    const btnIr = ehAtual
      ? el('span', { class: 'badge-atual' }, '📍 Caçando Aqui')
      : el('button', { class: 'btn-ir-hunt', onclick: () => viajarParaHuntComCura(contaIdx, h.slug) }, 'Ir Caçar');

    return el('div', { class: `card-top3 ${ehAtual ? 'hunt-atual-ativa' : ''} ${h.tem4x ? 'card-4x' : ''}` },
      el('div', { class: 'card-top3-cabecalho' },
        el('div', { class: 'card-top3-rank' }, `#${idx + 1}`),
        spriteDaHunt(h, 'top3-sprite'),
        el('div', { class: 'card-top3-titulo' },
          el('strong', {}, h.nome),
          el('small', {}, `Outland · Nv ${fmt(h.nivel)}${h.alvoNome ? ` · ${h.alvoNome}` : ''}`)
        )
      ),
      el('div', { class: 'top3-selos' }, seloTtk, seloRisco, seloVant, seloSazonal),
      el('div', { class: 'card-top3-valores' },
        el('div', { class: 'top3-kpi-ouro-wrap' },
          el('span', { class: 'top3-kpi', style: 'color: #2dd4bf;' }, `${fmt(h.kph)} abates/h`),
          el('small', { class: 'destaque-sub' }, `${curtoMoeda(h.ouroLiquidoH)} líq/h · +${curto(h.xpPokemonH)} XP/h`)
        ),
        el('div', { class: 'outland-drops-lista' },
          linhaDrop('🎟️', 'Boss Token', dr.token),
          linhaDrop('🚲', 'Frag. Bike', dr.bike),
          linhaDrop('🔑', 'Frag. Chave', dr.chave),
          linhaDrop('✨', 'Frag. Shiny', dr.shiny),
          linhaDrop('🦴', 'Osso Sacrif.', dr.osso)
        )
      ),
      el('div', { class: 'card-top3-acao' }, btnIr)
    );
  });

  container.replaceChildren(...cards);
}

function desenharCardHuntAtual(d, pk, contaIdx, ctxSim, topXp = [], topOuro = []) {
  const container = $('#hunts-card-atual');
  if (!container) return;

  const conta = contas[contaIdx];
  const estadoConta = conta?.estado || {};
  const slugAtual = d.atualSlug || estadoConta.huntSlug || (d.hunts.find((h) => h.atual) || {}).slug || '';

  if (!slugAtual) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';

  if (slugAtual === 'centro_pokemon' || estadoConta.noCentro) {
    container.className = 'card-hunt-atual centro';
    container.replaceChildren(
      el('div', { class: 'hunt-atual-topo' },
        el('div', { class: 'hunt-atual-info-esq' },
          el('span', { style: 'font-size: 32px; line-height: 1;' }, '🏥'),
          el('div', {},
            el('div', { class: 'hunt-atual-etiqueta', style: 'color: #2ea043;' }, '📍 STATUS ATUAL'),
            el('div', { class: 'hunt-atual-nome' }, 'Centro Pokémon · Recuperando Vida / Descansando'),
            el('small', { class: 'nota' }, 'A conta está no Centro Pokémon e não está enfrentando monstros no momento.')
          )
        ),
        el('div', { class: 'hunt-atual-metricas' },
          topXp.length ? el('button', {
            class: 'btn-ir-hunt',
            onclick: () => viajarParaHuntComCura(contaIdx, topXp[0].slug)
          }, `Ir Caçar na Top XP (${topXp[0].nome})`) : null,
          topOuro.length ? el('button', {
            class: 'btn-ir-hunt',
            onclick: () => viajarParaHuntComCura(contaIdx, topOuro[0].slug)
          }, `Ir Caçar na Top Ouro (${topOuro[0].nome})`) : null
        )
      )
    );
    return;
  }

  const hRaw = d.hunts.find((h) => h.slug === slugAtual);
  if (!hRaw) {
    container.style.display = 'none';
    return;
  }

  const hSim = window.PokemonHuntCalc ? window.PokemonHuntCalc.simularHunt(pk, hRaw, ctxSim) : hRaw;

  const pctRisco = Math.round((hSim.hitPctMax || 0) * 100);
  const seloRisco = hSim.umHit
    ? el('span', { class: 'badge-risco-perigo' }, '⚠ 1-Hit Kill! Perigo!')
    : hSim.perigoSazonal
      ? el('span', { class: 'badge-risco-perigo' }, '⚠ Monstro Tipo do Dia (dano 2x!)')
      : pctRisco >= 50
        ? el('span', { class: 'badge-risco-medio' }, `▲ ${pctRisco}% HP pior golpe`)
        : el('span', { class: 'badge-risco-seguro' }, `✓ Seguro (${pctRisco}% pior golpe)`);

  const seloTtk = el('span', { class: 'badge-ttk' }, `Mata em ${hSim.ttk || 1}s`);

  let seloVant = null;
  if (hSim.tem4x) {
    seloVant = el('span', { class: 'badge-4x', title: hSim.vantagemRotulo || 'Fraqueza Dupla (4× Dano)' },
      hSim.pct4x >= 0.75 ? '💥 4× Dano' : `💥 4× (${Math.round((hSim.pct4x || 0) * 100)}%)`);
  } else if (hSim.pctSuperEfetivo >= 0.75) {
    seloVant = el('span', { class: 'badge-super-efetivo', title: hSim.vantagemRotulo || 'Super Efetivo (2× Dano)' }, '⚡ 2× Dano');
  }

  const seloSazonal = hSim.beneficioSazonal
    ? el('span', { class: 'badge-sazonal-beneficio', title: 'Seu Pokémon é do Tipo do Dia! Dano 2× e recebe 0.25× dano' }, '🌟 Tipo do Dia')
    : hSim.perigoSazonal
      ? el('span', { class: 'badge-sazonal-perigo', title: 'Monstro Tipo do Dia (Perigo!)' }, '⚠ Perigo Sazonal')
      : null;

  const melhorXp = topXp[0];
  let compXpEl = null;
  if (melhorXp) {
    if (melhorXp.slug === hSim.slug) {
      compXpEl = el('span', { class: 'vant forte' }, '⭐ Você já está na MELHOR hunt para XP!');
    } else {
      const diffXp = (melhorXp.xpPokemonH || 0) - (hSim.xpPokemonH || 0);
      const pctDiff = (hSim.xpPokemonH || 0) > 0 ? Math.round((diffXp / hSim.xpPokemonH) * 100) : 100;
      if (diffXp > 0 || melhorXp.tem4x) {
        const tag4x = melhorXp.tem4x && !hSim.tem4x ? el('span', { class: 'badge-4x', style: 'margin-right: 4px;' }, '💥 4× Fraqueza Dupla!') : null;
        compXpEl = el('div', { class: 'comparacao-item' },
          tag4x,
          el('span', { class: 'comp-ganho' }, `+${pctDiff}% XP (+${curto(diffXp)}/h) mudando para `),
          el('b', {}, melhorXp.nome),
          el('button', {
            class: 'btn-ir-hunt pequeno',
            onclick: () => viajarParaHuntComCura(contaIdx, melhorXp.slug)
          }, 'Mudar para Top XP')
        );
      } else {
        compXpEl = el('span', { class: 'vant boa' }, '✓ XP ideal nesta faixa');
      }
    }
  }

  const melhorOuro = topOuro[0];
  let compOuroEl = null;
  if (melhorOuro) {
    if (melhorOuro.slug === hSim.slug) {
      compOuroEl = el('span', { class: 'vant forte' }, '💰 Você já está na MELHOR hunt para Lucro de Ouro!');
    } else {
      const diffOuro = (melhorOuro.ouroLiquidoH || 0) - (hSim.ouroLiquidoH || 0);
      if (diffOuro > 0) {
        compOuroEl = el('div', { class: 'comparacao-item' },
          el('span', { class: 'comp-ganho' }, `+${curtoMoeda(diffOuro)} Ouro líq/h mudando para `),
          el('b', {}, melhorOuro.nome),
          el('button', {
            class: 'btn-ir-hunt pequeno',
            onclick: () => viajarParaHuntComCura(contaIdx, melhorOuro.slug)
          }, 'Mudar para Top Ouro')
        );
      } else {
        compOuroEl = el('span', { class: 'vant boa' }, '✓ Lucro ideal nesta faixa');
      }
    }
  }

  const alertaPrejuizo = (hSim.ouroLiquidoH || 0) < 0
    ? el('div', { class: 'alerta-prejuizo' }, `🚨 ATENÇÃO: Esta hunt dá PREJUÍZO (${curtoMoeda(hSim.ouroLiquidoH)} Ouro/h)! O gasto com poções é maior que o ouro ganho. Mude de hunt para não falir!`)
    : null;

  const xpBrutoAtual = hSim.xpPokemonBrutoH || Math.round((hSim.xpPokemonH || 0) / Math.max(1, (ctxSim.multXpPk || 1)));
  const bonusPctAtual = hSim.bonusXpPkPct ?? Math.round((Math.max(1, (ctxSim.multXpPk || 1)) - 1) * 100);

  container.className = `card-hunt-atual ${(hSim.ouroLiquidoH || 0) < 0 || hSim.umHit ? 'alerta' : ''}`;
  container.replaceChildren(
    el('div', { class: 'hunt-atual-topo' },
      el('div', { class: 'hunt-atual-info-esq' },
        spriteDaHunt(hRaw, 'hunt-atual-sprite'),
        el('div', {},
          el('div', { class: 'hunt-atual-etiqueta' }, '📍 SUA HUNT ATUAL (CAÇANDO AGORA)'),
          el('div', { class: 'hunt-atual-nome' }, `${hSim.nome} · ${rotuloRegiao(hSim)} · Nv ${fmt(hSim.nivel)}${hSim.alvoNome ? ` (Alvo: ${hSim.alvoNome})` : ''}`),
          el('div', { class: 'top3-selos' }, seloTtk, seloRisco, seloVant, seloSazonal)
        )
      ),
      el('div', { class: 'hunt-atual-metricas' },
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'XP Bruto (Base)'),
          el('span', { class: 'nota' }, `${curto(xpBrutoAtual)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Bônus Conta'),
          el('span', { class: 'vant boa' }, `+${fmtPctBonus(bonusPctAtual)}%`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'XP Total Líquido'),
          el('b', { class: 'top3-kpi xp' }, `${curto(hSim.xpPokemonH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Lucro Líquido'),
          el('b', { class: (hSim.ouroLiquidoH || 0) > 0 ? 'top3-kpi ouro' : 'vant fraca' }, `${curtoMoeda(hSim.ouroLiquidoH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Gasto Poções'),
          el('span', { class: 'nota' }, `${curtoMoeda(hSim.custoPocoesH)}/h`)
        ),
        el('div', { class: 'metrica-caixa' },
          el('small', {}, 'Abates'),
          el('span', { class: 'nota' }, `${fmt(hSim.kph)}/h`)
        )
      )
    ),
    alertaPrejuizo,
    el('div', { class: 'hunt-atual-comparativo' },
      el('b', { class: 'comp-titulo' }, '⚖ Vale a pena mudar?'),
      compXpEl,
      compOuroEl
    )
  );
}

function desenharTrilha(todasSimuladas, d, pk, contaIdx, ctxSim) {
  const caixa = $('#hunts-caminho');
  const infoEl = $('#trilha-pokemon-info');
  const inputMeta = $('#trilha-meta-input');
  const checkAuto = $('#trilha-auto-check');
  if (!caixa || !pk || !window.PokemonHuntCalc) return;

  const cfg = (config?.trilhaAuto && config.trilhaAuto[contaIdx]) || {};
  if (checkAuto) checkAuto.checked = Boolean(cfg.ativa && cfg.pokemonId === pk.id);

  const nivelAtual = Number(pk.nivel) || 1;
  const metaAtual = Number(inputMeta?.value) || cfg.metaNivel || Math.min(1000, nivelAtual + 150);
  if (inputMeta && !inputMeta.value) inputMeta.value = String(metaAtual);

  if (infoEl) {
    infoEl.textContent = `${pk.nome} Nv ${fmt(nivelAtual)} ➔ Meta: Nv ${fmt(metaAtual)} · ${cfg.ativa ? '🤖 Auto-Avanço Ligado' : 'Auto-Avanço desligado'}`;
  }

  const trilha = window.PokemonHuntCalc.gerarTrilhaDeUp(pk, d.hunts, metaAtual, ctxSim);

  if (trilha.jaAlcancou) {
    caixa.replaceChildren(el('p', { class: 'vazio' }, `O Pokémon ${pk.nome} já atingiu ou superou a meta de Nv ${fmt(metaAtual)}! Escolha uma meta maior para gerar a trilha.`));
    return;
  }

  if (!trilha.etapas.length) {
    caixa.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt encontrada para a meta informada.'));
    return;
  }

  config.trilhaAuto = config.trilhaAuto || {};
  config.trilhaAuto[contaIdx] = {
    ativa: Boolean(checkAuto?.checked),
    pokemonId: pk.id,
    pokemonNome: pk.nome,
    metaNivel: metaAtual,
    etapas: trilha.etapas
  };

  const cartaoEtapa = (e) => {
    const ativaAgora = nivelAtual >= e.nivelInicio && nivelAtual < e.nivelFim;
    const hReal = (d.hunts || []).find((x) => x.slug === e.huntSlug) || { slug: e.huntSlug, nome: e.huntNome, especies: [] };
    const xpBruto = e.xpPokemonBrutoH || Math.round(e.xpPokemonH / Math.max(1, (ctxSim.multXpPk || 1)));
    const bonusPct = e.bonusXpPct ?? Math.round((Math.max(1, (ctxSim.multXpPk || 1)) - 1) * 100);

    return el('div', { class: `passo ${ativaAgora ? 'agora' : ''}` },
      el('div', { class: 'passo-cabecalho-linha' },
        el('small', { class: 'titulo-passo' }, `Etapa ${e.etapa}: Nv ${e.nivelInicio} ➔ ${e.nivelFim}`),
        e.tempoEstimado ? el('span', { class: 'passo-tempo-tag' }, `⏱ ${e.tempoEstimado}`) : null
      ),
      el('div', { class: 'passo-hunt' },
        spriteDaHunt(hReal, 'ico-passo'),
        el('div', {},
          el('b', {}, e.huntNome),
          el('small', {}, `${rotuloRegiao({ regiao: e.regiao })} · Nv ${fmt(e.huntNivel)}${e.alvoNome ? ` (Alvo: ${e.alvoNome})` : ''}`)
        )
      ),
      el('div', { class: 'passo-decomposicao-xp' },
        el('div', { class: 'passo-decom-col' },
          el('span', { class: 'rotulo' }, 'Bruto'),
          el('b', {}, `${curto(xpBruto)}/h`)
        ),
        el('span', { class: 'op' }, '+'),
        el('div', { class: 'passo-decom-col' },
          el('span', { class: 'rotulo' }, 'Bônus'),
          el('b', { class: 'bonus' }, `+${fmtPctBonus(bonusPct)}%`)
        ),
        el('span', { class: 'op' }, '='),
        el('div', { class: 'passo-decom-col total' },
          el('span', { class: 'rotulo' }, 'Total /h'),
          el('b', { class: 'total' }, `+${curto(e.xpPokemonH)}/h`)
        )
      ),
      el('div', { class: 'passo-num' },
        el('small', { class: 'badge-ttk' }, `Mata em ${e.ttk}s`),
        e.tem4x ? el('small', { class: 'badge-4x' }, '💥 4× Fraqueza') : null
      ),
      el('button', {
        class: 'btn-ir-hunt',
        style: 'margin-top: 6px; width: 100%;',
        onclick: () => {
          if (confirm(`Ir agora para a hunt da Etapa ${e.etapa}: ${e.huntNome}?`)) {
            viajarParaHuntComCura(contaIdx, e.huntSlug);
          }
        }
      }, ativaAgora ? '📍 Você está aqui' : '🚀 Ir para esta Etapa')
    );
  };

  caixa.replaceChildren(
    el('div', { class: 'passos' }, ...trilha.etapas.map(cartaoEtapa))
  );
}

function desenharStatsPokemon(pk, pkStats) {
  const bar = $('#hunts-pokemon-stats-bar');
  if (!bar) return;
  if (!pk || !pkStats) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'flex';
  const tagModo = pkStats.usouStatsReais
    ? el('span', { class: 'tag-stats-modo reais', title: 'Calculando com os atributos reais do seu pokémon (incluindo treino, refino e IVs)' }, '✨ Atributos Reais')
    : el('span', { class: 'tag-stats-modo base', title: 'Calculando com os stats base da espécie' }, '📊 Stats Base');
  const tagAoe = pk.tmAoe
    ? el('span', { class: 'badge-4x', title: 'Este Pokémon possui disco AoE equipado' }, '💥 AoE')
    : null;

  bar.replaceChildren(
    el('div', { class: 'stats-bar-info' },
      el('span', { class: 'stats-bar-nome' }, `${pk.nome} (Nv ${fmt(pk.nivel)})`),
      tagModo,
      tagAoe
    ),
    el('div', { class: 'stats-bar-itens' },
      el('span', { class: 'stat-chip' }, `⚔️ Atk ${fmt(pkStats.atk)}`),
      el('span', { class: 'stat-chip' }, `🔮 Sp.Atk ${fmt(pkStats.spAtk)}`),
      el('span', { class: 'stat-chip' }, `🛡️ Def ${fmt(pkStats.def)}`),
      el('span', { class: 'stat-chip' }, `🛡️ Sp.Def ${fmt(pkStats.spDef)}`),
      el('span', { class: 'stat-chip' }, `⚡ Spd ${fmt(pkStats.speed)}`),
      el('span', { class: 'stat-chip hp' }, `❤️ HP ${fmt(pkStats.hpCombate)}`)
    )
  );
}

function desenharHunts() {
  if (!$('#vista-hunts')?.classList.contains('ativa')) return;
  atualizarAbasContasHunts();
  const i = Number($('#hunts-conta')?.value) || 0;
  const d = hunts.dados[i];
  if (!d) return;
  const pk = preencherPokemons(i, d);
  if (!pk) return;

  const chkAoe = $('#hunts-aoe');
  if (chkAoe && !hunts.aoeTocado) {
    chkAoe.checked = Boolean(pk.tmAoe);
  }
  const wrapBola = $('#hunts-wrap-bola');
  if (wrapBola) wrapBola.hidden = (hunts.modo || 'xp') !== 'shiny';

  const buffsLive = contas[i]?.estado?.tel?.buffs;
  const multXpPkLive = (buffsLive && Number(buffsLive.xpPk) > 0)
    ? Number(buffsLive.xpPk)
    : (Number(d.multXpPk) || Number(d.tiposBoost?.find((b) => b.chave === 'pokexp')?.mult) || 1);
  const multXpTrLive = (buffsLive && Number(buffsLive.xpTr) > 0)
    ? Number(buffsLive.xpTr)
    : (Number(d.multXpTr) || Number(d.tiposBoost?.find((b) => b.chave === 'xp')?.mult) || 1);

  const ctxSim = {
    nivelTreinador: d.nivelTreinador || 0,
    diaSazonal: d.diaSazonal || (typeof window !== 'undefined' ? window.diaSazonalAtual : null) || null,
    tabelaTipos: d.tabelaTipos || {},
    diagonal: d.diagonal || {},
    multXpPk: multXpPkLive,
    multXpTr: multXpTrLive,
    farmEventoPct: Number(d.bonusLootPct) || Number(d.farmEventoPct) || 0,
    huntAtualSlug: (d.hunts.find((h) => h.atual) || {}).slug || '',
    ballId: Number($('#hunts-bola')?.value) || 4,
    usarAoe: Boolean(chkAoe?.checked),
    shieldNovato: Boolean($('#hunts-escudo')?.checked)
  };

  const chkEvitarSaz = $('#hunts-evitar-sazonal');
  if (chkEvitarSaz) {
    chkEvitarSaz.disabled = ctxSim.shieldNovato;
  }

  const simuladas = window.PokemonHuntCalc ? window.PokemonHuntCalc.simularTodasHunts(pk, d.hunts, ctxSim) : d.hunts;
  const pkStats = window.PokemonHuntCalc ? window.PokemonHuntCalc.calcularStatsNivel(pk) : null;

  desenharStatsPokemon(pk, pkStats);
  desenharCardSazonal(ctxSim.diaSazonal, pk);

  if (window.PokemonHuntCalc) {
    const { topXp, topOuro, topXpGeral } = window.PokemonHuntCalc.obterRecomendacoesTop(simuladas);
    const outlandRecs = typeof window.PokemonHuntCalc.obterRecomendacoesOutland === 'function'
      ? window.PokemonHuntCalc.obterRecomendacoesOutland(simuladas, {
          outlandMult: d.outland?.mult || 1,
          farmEventoPct: ctxSim.farmEventoPct
        })
      : { topOutlandGeral: [] };
    desenharTopOutland(outlandRecs, i, ctxSim, d);
    desenharCardHuntAtual(d, pk, i, ctxSim, topXpGeral?.length ? topXpGeral : topXp, topOuro);
  }

  if (!$('#hunts-painel-trilha')?.hidden) {
    desenharTrilha(simuladas, d, pk, i, ctxSim);
  }
  if (!$('#hunts-painel-sessao')?.hidden) {
    desenharSessaoAoVivoHunts(i);
  }
  if (!$('#hunts-painel-ranking')?.hidden) {
    desenharTabelaTodasHunts(simuladas, d, pk, i, ctxSim);
  }
}

function desenharSessaoAoVivoHunts(i) {
  const box = $('#hunts-sessao-box');
  if (!box) return;
  const c = contas?.[i];
  const tel = c?.estado?.tel;
  const nomeC = tel?.nick || config?.contas?.[i]?.nome || `Conta ${i + 1}`;
  if (!tel) {
    box.replaceChildren(el('p', { class: 'vazio' }, `Aguardando telemetria da ${nomeC}. Conecte a conta no jogo para ver os dados da sessão.`));
    return;
  }

  const ms = Math.max(1000, Date.now() - (Number(tel.inicio) || Date.now()));
  const horas = ms / 3_600_000;
  const segTot = Math.floor(ms / 1000);
  const hh = String(Math.floor(segTot / 3600)).padStart(2, '0');
  const mm = String(Math.floor((segTot % 3600) / 60)).padStart(2, '0');
  const ss = String(segTot % 60).padStart(2, '0');

  const porHora = (v) => (horas > 0.002 ? Math.round((Number(v) || 0) / horas) : 0);
  const kpi = (ico, rotulo, val, sub) => el('div', { class: 'hunts-sessao-kpi' },
    el('div', { class: 'hunts-sessao-kpi-topo' }, el('span', {}, rotulo), el('span', {}, ico)),
    el('b', { class: 'hunts-sessao-kpi-val' }, val),
    el('small', { class: 'nota' }, sub));

  const drops = tel.drops || {};
  const itensDrops = [
    ['🎫 Boss Token', drops.boss || 0],
    ['🗝️ Frag. Chave', drops.chave || 0],
    ['✨ Shiny Stone Frag.', drops.shinyStone || 0],
    ['🚲 Frag. Bicicleta', drops.bike || 0],
    ['🥚 Ovo Shiny', drops.ovoShiny || 0],
    ['🎟️ Mystic Ticket', drops.mystic || 0]
  ];
  const gastos = tel.gastos || {};

  box.replaceChildren(
    el('div', { class: 'hunts-sessao-topo' },
      el('div', { style: 'display:flex; align-items:center; gap:10px; flex-wrap:wrap;' },
        el('span', { class: 'hunts-live-pill' }, '● AO VIVO'),
        el('b', { style: 'font-size:15px;' }, nomeC),
        el('span', { class: 'badge-contagem-regras' }, `⏱️ ${hh}:${mm}:${ss}`)),
      el('button', {
        type: 'button',
        class: 'discreto',
        onclick: () => {
          if (contas?.[i]?.pronta) contas[i].webview?.send('central', { tipo: 'resetSessao' });
        }
      }, '🔄 Zerar Sessão')),
    el('div', { class: 'hunts-sessao-kpis' },
      kpi('⚔️', 'Abates', fmt(tel.abates || 0), `${fmt(porHora(tel.abates || 0))} / hora`),
      kpi('🪙', 'Coins Farmados', fmt(tel.goldGanho || 0), `${fmt(porHora(tel.goldGanho || 0))} / hora`),
      kpi('⚡', 'XP Pokémon', fmt(tel.xpPokemon || 0), `${fmt(porHora(tel.xpPokemon || 0))} / hora`),
      kpi('🎓', 'XP Treinador', fmt(tel.xpTreinador || 0), `${fmt(porHora(tel.xpTreinador || 0))} / hora`),
      kpi('🎯', 'Capturas', fmt(tel.capturas || 0), `Bolas gastas: ${fmt(gastos.bolas || 0)}`),
      kpi('✨', 'Shinies', `${tel.shiniesCapturados || 0} / ${tel.shiniesVistos || 0}`, 'Capturados / Vistos')),
    el('div', { class: 'hunts-sessao-drops-wrap' },
      el('strong', { style: 'font-size:12.5px;' }, '📦 Drops Raros & Suprimentos na Sessão'),
      el('div', { class: 'hunts-sessao-drops-grid' },
        ...itensDrops.map(([nome, qtd]) => el('div', { class: 'hunts-sessao-drop-chip' },
          el('span', {}, nome),
          el('b', {}, fmt(qtd)))),
        el('div', { class: 'hunts-sessao-drop-chip' },
          el('span', {}, '🧪 Poções usadas'),
          el('b', {}, fmt(gastos.pocoes || 0))),
        el('div', { class: 'hunts-sessao-drop-chip' },
          el('span', {}, '💊 Revives usados'),
          el('b', {}, fmt(gastos.revives || 0))))));
}

function desenharRegioesHunt(todas, modo = 'xp') {
  const regioesEl = $('#hunts-regioes');
  if (!regioesEl) return;

  const porRegiao = new Map();
  let melhorGlobal = null;
  for (const h of todas) {
    const r = regiaoDaHunt(h);
    const val = valorMetricaModo(h, modo);
    if (!melhorGlobal || val > valorMetricaModo(melhorGlobal, modo)) melhorGlobal = h;
    const prev = porRegiao.get(r);
    if (!prev || val > prev.val) {
      porRegiao.set(r, { count: (prev?.count || 0) + 1, val, melhor: h });
    } else {
      prev.count++;
    }
  }

  const botoes = [
    el('button', {
      type: 'button',
      class: 'hunts-reg-chip' + (!hunts.regiao ? ' on' : ''),
      title: melhorGlobal ? `Melhor de todas: ${melhorGlobal.nome} (${textoBadgeRegiaoModo(melhorGlobal, modo)})` : 'Todas as regiões',
      onclick: () => { hunts.regiao = ''; hunts.limite = 50; desenharHunts(); }
    },
      el('span', {}, 'Todas'),
      melhorGlobal ? el('small', {}, textoBadgeRegiaoModo(melhorGlobal, modo)) : null
    )
  ];

  for (const [id, nome, nivel, cor] of REGIOES_HUNT) {
    const info = porRegiao.get(id);
    if (!info) continue;
    botoes.push(
      el('button', {
        type: 'button',
        class: 'hunts-reg-chip' + (hunts.regiao === id ? ' on' : ''),
        title: `${nome} (abre Nv ${fmt(nivel)}) · ${info.count} hunts · Melhor: ${info.melhor.nome} (${textoBadgeRegiaoModo(info.melhor, modo)})`,
        onclick: () => { hunts.regiao = id; hunts.limite = 50; desenharHunts(); }
      },
        el('i', { class: 'hunts-reg-ponto', style: `background:${cor}` }),
        el('span', {}, nome),
        el('small', {}, textoBadgeRegiaoModo(info.melhor, modo))
      )
    );
  }

  regioesEl.replaceChildren(...botoes);
}

function fichaHunt(h, d) {
  const tipos = (lista, classe) => lista.length
    ? el('div', { class: 'ficha-tipos ' + classe }, ...lista.map((x) => el('span', { class: 'tipo-chip' }, x.tipo, el('em', {}, ` ×${String(x.mult).replace('.', ',')}`))))
    : el('small', { class: 'nota' }, 'nenhum');
  const raros = h.raros || [];
  const kph = Number(h.kph || h.killsH) || 1000;

  return el('div', { class: 'ficha-hunt' },
    el('div', { class: 'ficha-col' },
      el('b', {}, `${h.nome} · ${rotuloRegiao(h)} · Nv ${fmt(h.nivel)}`),
      h.tiposPrincipal && h.tiposPrincipal.length ? el('small', { class: 'nota' }, `Pokémon principal: ${h.tiposPrincipal.join(' / ')}`) : null,
      el('div', { class: 'ficha-sec' }, 'Fraco a'), tipos(h.fracos || [], 'bom'),
      el('div', { class: 'ficha-sec' }, 'Resiste a'), tipos(h.resiste || [], 'ruim'),
      raros.length ? el('div', { class: 'ficha-sec' }, h.area === 'outland' && d.outland ? `Raros Outland · ${d.outland.rotulo}${d.outland.mult > 1 ? ` (×${d.outland.mult})` : ''}` : 'Raros') : null,
      raros.length ? el('ul', { class: 'ficha-drops' }, ...raros.map((r) => {
        const tempo = tempoEstimadoDrop(kph, r.chance);
        return el('li', {},
          el('span', {}, r.n),
          el('b', {}, `${chanceRara(r.chance)}${tempo !== '—' ? ` · est. ${tempo}` : ''}`)
        );
      })) : null
    ),
    el('div', { class: 'ficha-col ficha-drops-col' },
      el('div', { class: 'ficha-sec' }, `Drops de Itens (${fmt(kph)} abates/h)`),
      (h.drops || []).length ? el('div', { class: 'ficha-especies' }, ...(h.drops || []).map((e) => {
        const spawnTxt = e.pctSpawn ? ` · ${e.pctSpawn}% dos monstros` : '';
        return el('div', { class: 'ficha-especie' },
          el('div', { class: 'ficha-especie-nome' },
            (dexDaEspecie({ pokeId: e.pokeId, nome: e.nome }) ? spriteDaEspecie(dexDaEspecie({ pokeId: e.pokeId, nome: e.nome }), 'ico-hunt') : null),
            el('span', {}, e.nome || `#${e.pokeId}`),
            el('small', { class: 'nota' }, spawnTxt)
          ),
          el('ul', { class: 'ficha-drops' }, ...e.itens.map((x) => {
            const chanceReal = e.pctSpawn ? (e.pctSpawn / 100) * (x.pct / 100) : (x.pct / 100);
            const tempo = tempoEstimadoDrop(kph, chanceReal);
            return el('li', {},
              el('span', {}, x.n),
              el('b', {}, x.pct > 0 ? `${pctDrop(x.pct)}${tempo !== '—' ? ` (est. ${tempo})` : ''}` : 'nunca cai')
            );
          }))
        );
      })) : el('small', { class: 'nota' }, 'Sem drops nesta hunt.')
    )
  );
}

function atualizarAbasContasHunts() {
  const nav = $('#hunts-abas-contas');
  const sel = $('#hunts-conta');
  if (!nav || !sel) return;
  const atual = Number(sel.value) || 0;
  const listaContas = config?.contas || [];
  nav.replaceChildren(...listaContas.map((c, idx) => {
    const nick = (contas?.[idx]?.estado?.tel?.nick) || c.nome || `Conta ${idx + 1}`;
    const online = Boolean(contas?.[idx]?.estado?.conectado);
    return el('button', {
      type: 'button',
      class: `cfg-subaba-btn${idx === atual ? ' ativa' : ''}`,
      onclick: () => {
        sel.value = String(idx);
        atualizarAbasContasHunts();
        if (hunts.dados[idx]) desenharHunts();
        pedirHunts();
      }
    }, `${online ? '🟢' : '⚪'} ${nick}`);
  }));
}

function montarHunts() {
  if (!config) config = window.config || {};
  const sel = $('#hunts-conta');
  if (!sel) return;
  sel.replaceChildren(...(config?.contas || []).map((c, i) => el('option', { value: String(i) }, c.nome || `Conta ${i + 1}`)));
  atualizarAbasContasHunts();
  sel.addEventListener('change', () => {
    hunts.aoeTocado = false;
    hunts.limite = 50;
    atualizarAbasContasHunts();
    if (hunts.dados[Number(sel.value)]) desenharHunts();
    pedirHunts();
  });
  $('#hunts-pokemon')?.addEventListener('change', (e) => {
    pokemonEscolhido[Number(sel.value) || 0] = Number(e.target.value) || e.target.value;
    hunts.aoeTocado = false;
    hunts.limite = 50;
    desenharHunts();
    pedirHunts();
  });
  $('#hunts-atualizar')?.addEventListener('click', () => {
    atualizarAbasContasHunts();
    pedirHunts();
  });
  $('#hunts-aoe')?.addEventListener('change', () => {
    hunts.aoeTocado = true;
    desenharHunts();
  });
  $('#hunts-escudo')?.addEventListener('change', desenharHunts);
  $('#hunts-bola')?.addEventListener('change', desenharHunts);

  document.querySelectorAll('.hunts-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      hunts.modo = btn.dataset.huntsModo || 'xp';
      hunts.limite = 50;
      document.querySelectorAll('.hunts-seg-btn').forEach((b) => b.classList.toggle('ativa', b === btn));
      desenharHunts();
    });
  });

  for (const id of ['#hunts-ordem', '#hunts-liberadas', '#hunts-so-4x', '#hunts-sem-risco', '#hunts-evitar-sazonal', '#hunts-nivel-min', '#hunts-nivel-max']) {
    const elId = $(id);
    if (elId) elId.addEventListener('change', () => { hunts.limite = 50; desenharHunts(); });
  }
  $('#hunts-busca')?.addEventListener('input', () => { hunts.limite = 50; desenharHunts(); });
  $('#trilha-gerar-btn')?.addEventListener('click', desenharHunts);
  $('#trilha-meta-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      desenharHunts();
    }
  });
  $('#trilha-auto-check')?.addEventListener('change', (e) => {
    const i = Number(sel.value) || 0;
    config.trilhaAuto = config.trilhaAuto || {};
    config.trilhaAuto[i] = config.trilhaAuto[i] || {};
    config.trilhaAuto[i].ativa = e.target.checked;
    salvar({ trilhaAuto: config.trilhaAuto });
    desenharHunts();
  });
  document.querySelectorAll('#hunts-subabas-nav .cfg-subaba-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const alvo = btn.dataset.huntsAba || 'ranking';
      document.querySelectorAll('#hunts-subabas-nav .cfg-subaba-btn').forEach((b) => {
        b.classList.toggle('ativa', b === btn);
      });
      for (const id of ['ranking', 'trilha', 'outland', 'sessao']) {
        const painel = $(`#hunts-painel-${id}`);
        if (painel) painel.hidden = id !== alvo;
      }
      desenharHunts();
    });
  });
  document.querySelector('.abas button[data-vista="hunts"]')?.addEventListener('click', () => {
    atualizarAbasContasHunts();
    const i = Number($('#hunts-conta')?.value) || 0;
    if (hunts.dados[i]) setTimeout(desenharHunts, 0);
    pedirHunts();
  });
}

// ------------------------------------------------------------------ Captura & Top Catch
const { NOMES_BOLA, POCOES_LOJA, REVIVES_LOJA } = window.Regras || {
  NOMES_BOLA: { 1: 'Poké Ball', 2: 'Great Ball', 3: 'Super Ball', 4: 'Ultra Ball', 5: 'Beast Ball' },
  POCOES_LOJA: [[200, 'Small Potion', 50], [201, 'Great Potion', 150], [202, 'Ultra Potion', 400], [203, 'Hyper Potion', 800], [204, 'Ultimate Potion', 1500], [70070, 'Golden Potion', 2500]],
  REVIVES_LOJA: [[205, 'Revive', 1500], [206, 'Max Revive', 3000]]
};

const REPOSICAO_PADRAO = () => ({
  bola: { ativo: false, id: 1, abaixoDe: 50, qtd: 1000, limite: 0 },
  pocao: { ativo: false, id: 200, abaixoDe: 50, qtd: 1000, limite: 0 },
  revive: { ativo: false, id: 205, abaixoDe: 20, qtd: 50, limite: 0 }
});

const REGIOES_PADRAO_TOP_CATCH = ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];

const PADRAO_TOP_CATCH = () => ({
  ativo: false,
  semanaId: '',
  capturados: {},
  regioes: [...REGIOES_PADRAO_TOP_CATCH],
  tempoMaximoHuntMin: 0,
  avancarAoCapturar: 'huntCompleta',
  huntInicioEm: null,
  huntsPularTemp: [],
  historicoSemanas: [],
  shinyAlvoAtivo: false,
  shinyAlvoPokeId: 0,
  shinyAlvoNome: '',
  shinyAlvoHuntSlug: '',
  shinyAlvoHuntNome: ''
});

const PADRAO_FARM_DROPS = () => ({
  ativo: false,
  preferencia: 'auto',
  huntSlugAlvo: '',
  huntNomeAlvo: '',
  subirTierAuto: true,
  lancarBolas: false,
  busca: ''
});

function garantirFarmDropsConta(i) {
  if (!config) return PADRAO_FARM_DROPS();
  config.farmDrops = config.farmDrops || { contas: [0, 1, 2, 3].map(() => PADRAO_FARM_DROPS()) };
  if (!Array.isArray(config.farmDrops.contas)) config.farmDrops.contas = [0, 1, 2, 3].map(() => PADRAO_FARM_DROPS());
  config.farmDrops.contas[i] = { ...PADRAO_FARM_DROPS(), ...(config.farmDrops.contas[i] || {}) };
  return config.farmDrops.contas[i];
}

function obterSemanaBRT(timestamp = Date.now()) {
  const msOffset = -3 * 3600 * 1000;
  const brtDate = new Date(timestamp + msOffset);
  const day = brtDate.getUTCDay();
  const ano = brtDate.getUTCFullYear();
  const mes = brtDate.getUTCMonth();
  const dia = brtDate.getUTCDate();

  const domingoUTC = Date.UTC(ano, mes, dia - day, 3, 0, 0);
  const sabadoFimUTC = domingoUTC + (7 * 86400 * 1000) - 1;
  const dStr = new Date(domingoUTC).toISOString().slice(0, 10);
  return {
    semanaId: `semana_${dStr}`,
    rotulo: `Semana de ${dStr.split('-').reverse().join('/')}`,
    inicioMs: domingoUTC,
    fimMs: sabadoFimUTC,
    diasRestantes: Math.max(0, Math.ceil((sabadoFimUTC - timestamp) / 86400000))
  };
}

function verificarSemanaTopCatch(i) {
  if (!config?.topCatch || !config.topCatch.contas) return;
  const tc = config.topCatch.contas[i];
  if (!tc) return;
  const semana = obterSemanaBRT();
  if (tc.semanaId && tc.semanaId !== semana.semanaId) {
    const anteriores = Object.keys(tc.capturados || {}).length;
    if (anteriores > 0) {
      tc.historicoSemanas = tc.historicoSemanas || [];
      tc.historicoSemanas.unshift({
        semanaId: tc.semanaId,
        total: anteriores,
        capturados: tc.capturados,
        em: Date.now()
      });
      if (tc.historicoSemanas.length > 8) tc.historicoSemanas = tc.historicoSemanas.slice(0, 8);
      adicionarLog(i, {
        nivel: 'info',
        msg: `🔄 [Top Catch] Virada de semana BRT! A semana anterior fechou com ${anteriores} espécies.`
      });
    }
    tc.capturados = {};
    tc.huntsPularTemp = [];
    tc.huntInicioEm = Date.now();
  }
  tc.semanaId = semana.semanaId;
}

function enviarCaptura(i) {
  const cfg = config?.captura?.contas?.[i];
  const fd = garantirFarmDropsConta(i);
  const c = contas[i];
  if (c && c.pronta && cfg) {
    c.webview.send('central', {
      tipo: 'captura',
      ativo: cfg.ativo,
      modo: cfg.modo,
      lancarBolas: Boolean(fd.lancarBolas),
      ballId: cfg.ballId,
      reservaCoins: Math.max(0, Number(cfg.reservaCoins) || 0),
      reposicao: cfg.reposicao || REPOSICAO_PADRAO()
    });
  }
}

function salvarConfigCapturaSegura(parcial) {
  try {
    const p = salvar(parcial);
    if (p && typeof p.catch === 'function') {
      p.catch((err) => console.error('[captura] Erro ao salvar config:', err));
    }
    return p;
  } catch (err) {
    console.error('[captura] Erro ao salvar config:', err);
    return Promise.resolve();
  }
}

async function mudarCaptura(i, parcial) {
  const prev = config.captura.contas[i] || {};
  const prox = { ...prev, ...parcial };
  if ('modo' in parcial && (parcial.modo === 'capturar' || parcial.modo === 'sempre')) {
    prox.continuarAposCapturar = parcial.modo === 'sempre';
  }
  config.captura.contas[i] = prox;
  const cfg = config.captura.contas[i];
  const extras = { captura: config.captura };

  if ('ativo' in parcial || 'modo' in parcial) {
    config.topCatch = config.topCatch || { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
    config.topCatch.contas[i] = config.topCatch.contas[i] || PADRAO_TOP_CATCH();
    const tcAtivo = Boolean(cfg.ativo && cfg.modo === 'topCatch');
    config.topCatch.contas[i].ativo = tcAtivo;
    if (tcAtivo) {
      config.topCatch.contas[i].huntInicioEm = Date.now();
      config.topCatch.contas[i].huntsPularTemp = [];
      setTimeout(() => executarCicloTopCatch(i), 150);
    }

    const fd = garantirFarmDropsConta(i);
    const fdAtivo = Boolean(cfg.ativo && cfg.modo === 'farmDrops');
    fd.ativo = fdAtivo;
    if (fdAtivo) {
      setTimeout(() => executarCicloFarmDrops(i), 150);
    }

    extras.topCatch = config.topCatch;
    extras.farmDrops = config.farmDrops;
  }

  enviarCaptura(i);
  desenharCaptura(true);
  await salvarConfigCapturaSegura(extras);
}

function textoCaptura(cfg, e, cap, i = 0) {
  const on = Boolean(e.conectado);
  if (cfg.ativo && !on) return { classe: '', txt: ['Pausado: a conta está desconectada.'] };
  if (!on) return { classe: '', txt: ['Conta desconectada'] };
  if (cfg.ativo && cfg.modo === 'farmDrops') {
    const fd = garantirFarmDropsConta(i);
    if (fd.lancarBolas && cap.pausa === 'sem_bola') {
      return { classe: 'alerta', txt: [`Pausado: acabou a ${NOMES_BOLA[cfg.ballId] || 'bola'}.`] };
    }
    const d = hunts.dados[i];
    const dec = typeof window.FarmDrops?.escolherAlvoFarmDrops === 'function'
      ? window.FarmDrops.escolherAlvoFarmDrops(d, fd, { nivel: e?.tel?.nivel, outlandTier: e?.tel?.outlandTier, huntSlug: e?.huntSlug || e?.tel?.huntSlug })
      : null;
    const rotTier = dec?.tierAlvo?.rotulo ? `${dec.tierAlvo.rotulo} (×${dec.tierAlvo.mult})` : 'Outland';
    const alvoTxt = dec?.hunt?.nome || (fd.preferencia === 'escolhido' ? (fd.huntNomeAlvo || fd.huntSlugAlvo || 'Alvo') : 'Auto 4×/2×');
    const bolasTxt = fd.lancarBolas ? `lançando ${NOMES_BOLA[cfg.ballId] || 'bola'}` : 'sem lançar bolas';
    return { classe: 'lancando', txt: [`Farm de Drops ativo · ${rotTier} · ${alvoTxt} · ${bolasTxt}`] };
  }
  if (cfg.ativo && cap.pausa === 'sem_bola') return { classe: 'alerta', txt: [`Pausado: acabou a ${NOMES_BOLA[cfg.ballId] || 'bola'}.`] };
  if (cfg.ativo) {
    if (cfg.modo === 'topCatch') {
      const tc = config?.topCatch?.contas?.[i] || {};
      const totalSem = Object.keys(tc.capturados || {}).length;
      return { classe: 'lancando', txt: [`Farm Top Catch ativo · ${totalSem} espécies capturadas esta semana`] };
    }
    return { classe: 'lancando', txt: ['Lançando bolas automaticamente…'] };
  }
  return { classe: '', txt: ['Captura desligada'] };
}

function linhasReposicao(i, cfg, cap, on) {
  const rep = cfg.reposicao || REPOSICAO_PADRAO();
  const st = cap.reposicao || {};
  const mudar = (tipo, parcial) => {
    const novaRep = { ...rep, [tipo]: { ...rep[tipo], ...parcial } };
    const dados = { reposicao: novaRep };
    if (tipo === 'bola' && parcial.id != null) {
      dados.ballId = Number(parcial.id);
      if (config?.topCatch?.contas?.[i]) config.topCatch.contas[i].ballId = Number(parcial.id);
    }
    mudarCaptura(i, dados);
  };
  const numero = (tipo, campo, min, titulo) => el('input', {
    type: 'number', min: String(min), value: String(rep[tipo][campo]), title: titulo, class: 'rep-num',
    onchange: (ev) => mudar(tipo, { [campo]: Math.max(min, Number(ev.target.value) || 0) })
  });
  const lojaBolas = (cap.lojaBolas && cap.lojaBolas.length) ? cap.lojaBolas : Object.entries(NOMES_BOLA).map(([id, nome]) => ({ id: Number(id), nome, preco: null }));
  const opcoes = {
    bola: lojaBolas.map((b) => [b.id, b.nome, b.preco]),
    pocao: POCOES_LOJA,
    revive: REVIVES_LOJA
  };
  const estoque = { bola: cap.bolas || {}, pocao: cap.pocoes || {}, revive: cap.revives || {} };
  const linha = (tipo, rotulo, icone = '📦') => {
    const r = rep[tipo] || (REPOSICAO_PADRAO()[tipo]);
    const s = st[tipo] || {};
    const tem = estoque[tipo][r.id];
    const prod = (opcoes[tipo] || []).find(([id]) => id === Number(r.id));
    const custo = prod && prod[2] ? prod[2] * r.qtd : null;
    let info = '';
    if (s.aviso) info = s.aviso;
    else if (s.pendente) info = 'Comprando…';
    else if (s.ultima) info = `Comprou ${fmt(s.ultima.qtd)} às ${new Date(s.ultima.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    else if (r.ativo) info = `Compra quando ficar abaixo de ${fmt(r.abaixoDe)}${custo ? ` · ${fmt(custo)} Coins por compra` : ''}`;
    return el('div', { class: 'rep-linha' + (r.ativo ? ' on' : '') },
      el('button', { class: 'chave mini' + (r.ativo ? ' on' : ''), role: 'switch', 'aria-checked': String(r.ativo), title: r.ativo ? 'Desligar reposição' : 'Ligar reposição', onclick: () => mudar(tipo, { ativo: !r.ativo }) }),
      el('span', { class: 'rep-ico' }, icone),
      el('b', { class: 'rep-rotulo' }, rotulo),
      el('select', { class: 'rep-item', title: 'O que comprar', onchange: (ev) => mudar(tipo, { id: Number(ev.target.value) }) },
        ...(opcoes[tipo] || []).map(([id, nome, preco]) => el('option', { value: String(id), selected: id === Number(r.id) },
          `${nome}${preco ? ` · ${fmt(preco)} C` : ''}`))),
      el('span', { class: 'rep-tem' }, on && tem != null ? `tem ${fmt(tem)}` : ''),
      el('label', {}, 'abaixo de', numero(tipo, 'abaixoDe', 1, 'Compra quando o estoque ficar abaixo deste número')),
      el('label', {}, 'comprar', numero(tipo, 'qtd', 1, 'Quantidade de cada compra')),
      el('label', {}, 'máx.', numero(tipo, 'limite', 0, 'Quantas compras nesta sessão (0 = ilimitado)'), el('small', {}, 'vezes')),
      info ? el('small', { class: 'rep-info' + (s.aviso ? ' aviso' : '') }, info) : null);
  };

  const reservaVal = Math.max(0, Number(cfg.reservaCoins) || 0);

  return el('div', { class: 'reposicao-suprimentos-card' },
    el('div', { class: 'rep-card-topo' },
      el('div', { class: 'rep-card-tit-wrap' },
        el('span', { class: 'rep-card-ico' }, '🛍️'),
        el('strong', { class: 'rep-card-titulo' }, 'Reposição Automática de Suprimentos'),
        el('span', { class: 'badge-suprimentos-geral' }, 'Geral da Conta')
      ),
      el('small', { class: 'rep-card-desc' }, 'Mantém suas Pokébolas, Poções e Revives sempre abastecidos com Coins na loja do jogo.')
    ),
    el('div', { class: 'rep-linhas-grid' },
      linha('bola', 'Pokébola', '⚾'),
      linha('pocao', 'Poção', '🧪'),
      linha('revive', 'Revive', '💊')),
    el('div', { class: 'rep-reserva-rodape' },
      el('span', {}, '🛡️ Nunca deixar os Coins abaixo de:'),
      el('input', {
        type: 'number',
        min: '0',
        class: 'rep-num rep-reserva-input',
        placeholder: '0 (sem reserva)',
        value: reservaVal ? String(reservaVal) : '',
        title: 'Protege seus Coins reservados para o Sniper: a reposição não compra se o saldo cair abaixo desse valor',
        onchange: (ev) => mudarCaptura(i, { reservaCoins: Math.max(0, Number(ev.target.value) || 0) })
      }),
      reservaVal > 0 ? el('small', { class: 'nota' }, `= ${fmt(reservaVal)} Coins protegidos`) : el('small', { class: 'nota' }, '0 = sem proteção de saldo'))
  );
}

let capturaContaSelecionada = 0;
let capturaUltimoDesenhoEm = 0;
let capturaInteragindoAte = 0;

const PADRAO_ROTINAS_AUTO = () => ({
  preyAuto: false,
  preyRegiao: 'todas',
  torreAutoEscolher: false,
  torreAutoEntrar: false,
  torreAutoTrocar: true,
  torreAlvo: 20,
  torreRegiao: '',
  torreEscolhaComum: 'dano',
  torreEscolhaChefe: 'cura',
  torreEscolhaChefePokemonId: 0,
  passeAuto: true,
  bossAutoAtivo: false,
  bossPremio: 'mega',
  safariAutoAtivo: false,
  safariReserva: 6,
  misticoAutoAtivo: false,
  pvpAutoFila: false,
  pvpAutoTime: false,
  raidAutoInscrever: false,
  raidAutoTime: false,
  showdownAutoInscrever: false,
  treinadorAtivarCasas: false,
  treinadorAutoEvoluir: false,
  autoEstenderAnuncios: false,
  objetivos: { modo: 'off', foco: 'xp', fila: [], idxAtual: 0, abatesBase: 0, inicioEm: 0 }
});

function garantirRotinasConta(i) {
  if (!config) return PADRAO_ROTINAS_AUTO();
  config.rotinasAuto = config.rotinasAuto || { contas: [0, 1, 2, 3].map(() => PADRAO_ROTINAS_AUTO()) };
  if (!Array.isArray(config.rotinasAuto.contas)) config.rotinasAuto.contas = [0, 1, 2, 3].map(() => PADRAO_ROTINAS_AUTO());
  const base = PADRAO_ROTINAS_AUTO();
  const prev = config.rotinasAuto.contas[i] || {};
  config.rotinasAuto.contas[i] = {
    ...base,
    ...prev,
    objetivos: { ...base.objetivos, ...(prev.objetivos || {}) }
  };
  return config.rotinasAuto.contas[i];
}

function enviarRotinas(i) {
  const c = contas[i];
  if (!c || !c.pronta) return;
  const rt = garantirRotinasConta(i);
  c.webview.send('central', {
    tipo: 'rotinas',
    torreAutoTrocar: rt.torreAutoTrocar !== false
  });
}

async function mudarRotinasAuto(i, parcial, redesenhar = true) {
  const rt = garantirRotinasConta(i);
  Object.assign(rt, parcial);
  if ('torreAutoTrocar' in parcial) enviarRotinas(i);
  setTimeout(() => executarCicloRotinas(i), 120);
  if (redesenhar) desenharCaptura(true);
  await salvarConfigCapturaSegura({ rotinasAuto: config.rotinasAuto });
}

function desenharCaptura(forcar = true) {
  const grade = $('#captura-grade');
  if (!grade) return;
  if (!config) config = window.config || {};
  if (!config.captura || !Array.isArray(config.captura.contas)) {
    config.captura = { contas: [0, 1, 2, 3].map(() => ({ ativo: false, modo: 'capturar', ballId: 1, reposicao: REPOSICAO_PADRAO() })) };
  }
  const ligadas = config.captura.contas.filter((c) => c && c.ativo).length;
  const selo = $('#selo-captura');
  if (selo) {
    selo.textContent = String(ligadas);
    selo.hidden = !ligadas;
  }
  if (!$('#vista-captura')?.classList.contains('ativa')) return;

  const agora = Date.now();
  if (!forcar) {
    if (window.janelaOculta || (typeof document !== 'undefined' && document.hidden)) return;
    if (agora < capturaInteragindoAte) return;
    if (agora - capturaUltimoDesenhoEm < 900) return;
    const foco = document.activeElement;
    if (foco && grade.contains(foco) && /^(INPUT|SELECT|TEXTAREA)$/.test(foco.tagName)) return;
  } else if (typeof document !== 'undefined' && !document.hidden) {
    window.janelaOculta = false;
  }
  capturaUltimoDesenhoEm = agora;

  const listaContas = (Array.isArray(contas) && contas.length) ? contas : [0, 1, 2, 3].map(() => ({ estado: {} }));
  if (capturaContaSelecionada >= listaContas.length) capturaContaSelecionada = 0;

  const navAbas = $('#captura-abas-contas');
  if (navAbas) {
    const botoesExistentes = navAbas.children.length === listaContas.length
      && Array.from(navAbas.children).every((b) => b.tagName === 'BUTTON');
    if (botoesExistentes) {
      listaContas.forEach((c, idx) => {
        const btn = navAbas.children[idx];
        const cfgIdx = config.captura.contas[idx] || {};
        const tcIdx = config?.topCatch?.contas?.[idx] || {};
        const nomeIdx = c?.estado?.tel?.nick || config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
        const badge = cfgIdx.ativo
          ? (cfgIdx.modo === 'topCatch' && tcIdx.ativo ? '🏆' : (cfgIdx.modo === 'farmDrops' ? '💎' : '🟢'))
          : '⚪';
        btn.classList.toggle('ativa', idx === capturaContaSelecionada);
        const novoRotulo = `${badge} ${nomeIdx}`;
        if (btn.textContent !== novoRotulo) btn.textContent = novoRotulo;
      });
    } else {
      navAbas.replaceChildren(...listaContas.map((c, idx) => {
        const cfgIdx = config.captura.contas[idx] || {};
        const tcIdx = config?.topCatch?.contas?.[idx] || {};
        const nomeIdx = c?.estado?.tel?.nick || config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
        const ativa = idx === capturaContaSelecionada;
        const badge = cfgIdx.ativo
          ? (cfgIdx.modo === 'topCatch' && tcIdx.ativo ? '🏆' : (cfgIdx.modo === 'farmDrops' ? '💎' : '🟢'))
          : '⚪';
        return el('button', {
          type: 'button',
          class: `cfg-subaba-btn${ativa ? ' ativa' : ''}`,
          onclick: () => {
            capturaContaSelecionada = idx;
            desenharCaptura(true);
          }
        }, `${badge} ${nomeIdx}`);
      }));
    }
  }

  const iconesBola = typeof ICONE_BOLA !== 'undefined' ? ICONE_BOLA : {};
  const i = capturaContaSelecionada;
  const c = listaContas[i];

  const renderConta = () => {
    try {
      const cfg = config.captura.contas[i] || { ativo: false, modo: 'capturar', ballId: 1, reposicao: REPOSICAO_PADRAO() };
      const tc = config?.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
      const fd = garantirFarmDropsConta(i);
      const rt = garantirRotinasConta(i);
      const e = c?.estado || {};
      const t = e.tel || {};
      const cap = e.captura || {};
      const on = Boolean(e.conectado);
      const nome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
      const bolas = cap.bolas || {};
      const ids = Object.keys(NOMES_BOLA).map(Number).filter((id) => (bolas[id] || 0) > 0 || id === cfg.ballId || id === cfg.reposicao?.bola?.id);
      const status = textoCaptura(cfg, e, cap, i);
      const d = hunts.dados[i];
      if (on && c?.pronta && (!d || !Array.isArray(d.hunts) || !d.hunts.length) && Date.now() - (hunts.pedidoEm[i] || 0) > 10_000) {
        pedirHunts(i);
      }
      const rotinasAtivas = Boolean(rt.preyAuto || rt.torreAutoEscolher || rt.torreAutoEntrar);
      const modoNormalPadrao = cfg.continuarAposCapturar ? 'sempre' : 'capturar';
      const tcAtivo = Boolean(cfg.ativo && cfg.modo === 'topCatch' && tc.ativo);
      const fdAtivo = Boolean(cfg.ativo && cfg.modo === 'farmDrops' && fd.ativo);
      const classeModoCard = cfg.modo === 'topCatch'
        ? ' modo-top-catch'
        : (cfg.modo === 'farmDrops' ? ' modo-farm-drops' : '');

      const criarSwitch = (ligado, titulo, aoTrocar) => el('button', {
        type: 'button',
        class: 'chave' + (ligado ? ' on' : ''),
        role: 'switch',
        'aria-checked': String(Boolean(ligado)),
        title: titulo,
        onclick: aoTrocar
      });

      const linhasCapturaSwitch = el('div', { class: 'cap-switches-bloco' },
        el('div', { class: 'cap-switch-row' },
          el('div', { class: 'cap-switch-txt' },
            el('strong', {}, '⚾ Lançar Bolas Automático'),
            el('small', {}, cfg.ativo ? 'Ativo nesta conta' : 'Desligado nesta conta')),
          criarSwitch(cfg.ativo, cfg.ativo ? 'Desligar captura nesta conta' : 'Ligar captura nesta conta', () => mudarCaptura(i, { ativo: !cfg.ativo }))),
        el('div', { class: 'cap-switch-row' },
          el('div', { class: 'cap-switch-txt' },
            el('strong', {}, '🔁 Jogar pra sempre'),
            el('small', {}, (cfg.modo === 'sempre' || (cfg.modo !== 'capturar' && cfg.continuarAposCapturar))
              ? 'Continua lançando sem parar após capturar'
              : 'Para automaticamente na 1ª captura')),
          criarSwitch(
            cfg.modo === 'sempre' || (cfg.modo !== 'capturar' && Boolean(cfg.continuarAposCapturar)),
            'Alternar entre Jogar pra sempre e Parar ao capturar',
            () => {
              const estavaSempre = cfg.modo === 'sempre' || (cfg.modo !== 'capturar' && Boolean(cfg.continuarAposCapturar));
              const proximo = estavaSempre ? 'capturar' : 'sempre';
              mudarCaptura(i, { modo: proximo, continuarAposCapturar: proximo === 'sempre' });
            }
          )));

      return el('div', { class: 'cap cap-aba-unica' + (on ? '' : ' off') + classeModoCard },
        el('div', { class: 'cap-topo' },
          el('div', { class: 'avatar' }, (t.nick || nome).charAt(0).toUpperCase()),
          el('b', {}, t.nick || nome),
          el('span', { class: 'status ' + (on ? 'on' : 'off') }, on ? 'Online' : 'Offline'),
          el('span', { class: 'selo-nv' }, nome),
          el('label', { class: 'direita' }, cfg.ativo ? 'Ligado' : 'Desligado',
            criarSwitch(cfg.ativo, cfg.ativo ? 'Desligar nesta conta' : 'Ligar nesta conta', () => mudarCaptura(i, { ativo: !cfg.ativo })))),
        cap.vip ? el('div', { class: 'aviso-vip' }, el('b', {}, 'Esta conta tem VIP. '), 'Lançamento automático do jogo em vigor.') : null,
        el('div', { class: 'cap-corpo-grid-3 cap-tela-unica-grid' },
          el('div', { class: 'cap-col-esquerda' },
            el('div', { class: 'cap-secao-modos' },
              el('div', { class: 'rotulo' }, 'Controles de Captura'),
              linhasCapturaSwitch),
            el('div', { class: 'cap-secao-bolas' + (fdAtivo && !fd.lancarBolas ? ' apagada' : '') },
              el('div', { class: 'rotulo' }, fdAtivo && !fd.lancarBolas ? 'Bola para Lançamento (inativo — apenas drops)' : 'Bola para Lançamento nos Caídos'),
              el('div', { class: 'bolas' }, ...(ids.length ? ids : [1]).map((id) => {
                const q = bolas[id] || 0;
                return el('button', {
                  type: 'button',
                  class: 'bola' + (id === cfg.ballId ? ' on' : '') + (q ? '' : ' vazia'), title: `${NOMES_BOLA[id]}: você tem ${fmt(q)}`,
                  onclick: () => {
                    const parcial = { ballId: id };
                    if (cfg.reposicao && cfg.reposicao.bola) {
                      parcial.reposicao = { ...cfg.reposicao, bola: { ...cfg.reposicao.bola, id } };
                    }
                    if (config?.topCatch?.contas?.[i]) {
                      config.topCatch.contas[i].ballId = id;
                    }
                    mudarCaptura(i, parcial);
                  }
                },
                  el('img', { src: iconesBola[id] || '', alt: '' }), NOMES_BOLA[id], el('small', {}, on ? fmt(q) : '—'));
              }))),
            linhasReposicao(i, cfg, cap, on)
          ),
          el('div', { class: 'cap-col-centro' },
            el('div', { class: 'cap-switch-card-topo' + (tcAtivo ? ' on tc' : '') },
              el('div', { class: 'cap-switch-txt' },
                el('strong', {}, '🏆 Farm Top Catch'),
                el('small', {}, tcAtivo ? 'Ativo: caçando 1 de cada espécie por rota' : (modoNormalPadrao === 'sempre' ? 'Desligado (fallback: jogar pra sempre)' : 'Desligado'))),
              criarSwitch(tcAtivo, tcAtivo ? 'Desligar Farm Top Catch' : 'Ativar Farm Top Catch', () => alternarModoTopCatch(i))),
            renderizarCardTopCatch(i, cfg, tc, on, d),
            renderizarConfigTopCatch(i, tc)
          ),
          el('div', { class: 'cap-col-direita' },
            el('div', { class: 'cap-switch-card-topo' + (fdAtivo ? ' on fd' : '') },
              el('div', { class: 'cap-switch-txt' },
                el('strong', {}, '💎 Farm de Drops (Outland)'),
                el('small', {}, fdAtivo ? 'Ativo: subindo Outland automaticamente' : 'Desligado')),
              criarSwitch(fdAtivo, fdAtivo ? 'Desligar Farm de Drops' : 'Ativar Farm de Drops', () => alternarModoFarmDrops(i))),
            renderizarResumoFarmDrops(i, cfg, fd, on, d),
            renderizarConfigFarmDrops(i, fd, d, on)
          )
        ),
        el('div', { class: 'cap-rotinas-secao' },
          el('div', { class: 'cap-rotinas-cabeca' },
            el('strong', {}, `🗡️ Prey, Torre, Eventos & Fila /hunt${e.torre ? ` (Andar ${e.torre.andar})` : (rotinasAtivas ? ' · Auto' : '')}`),
            el('small', { class: 'nota' }, 'Ative ou desative cada rotina independente usando os switches abaixo.')),
          renderizarPainelRotinas(i, rt, e, on, d)),
        el('div', { class: 'cap-rodape ' + status.classe }, el('span', { class: 'ponto' }), ...status.txt));
    } catch (err) {
      console.error('[captura] Erro ao renderizar conta', i, err);
      return el('div', { class: 'cap off' },
        el('div', { class: 'cap-topo' }, el('b', {}, `Conta ${i + 1}`)),
        el('p', { class: 'vazio' }, `Erro ao carregar cartão de captura: ${err?.message || err}`));
    }
  };

  grade.replaceChildren(renderConta());
}

async function alternarModoTopCatch(i) {
  const cap = config.captura.contas[i];
  const tcAtual = config?.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
  const estavaAtivo = Boolean(cap.ativo && cap.modo === 'topCatch' && tcAtual.ativo);
  const novoModo = estavaAtivo ? (cap.continuarAposCapturar ? 'sempre' : 'capturar') : 'topCatch';
  const novoAtivo = estavaAtivo ? cap.ativo : true;
  if (novoModo === 'topCatch') {
    verificarSemanaTopCatch(i);
    pedirHunts(i);
  }
  await mudarCaptura(i, { ativo: novoAtivo, modo: novoModo });
}

function pularHuntTopCatch(i) {
  const c = contas[i];
  const tc = config?.topCatch?.contas?.[i];
  if (!tc) return;
  const slug = c?.estado?.huntSlug || c?.estado?.hunt;
  if (slug) {
    tc.huntsPularTemp = tc.huntsPularTemp || [];
    if (!tc.huntsPularTemp.includes(slug)) tc.huntsPularTemp.push(slug);
    adicionarLog(i, { nivel: 'aviso', msg: `⏭️ [Top Catch] Hunt ${slug} pulada pelo treinador.` });
  }
  tc.huntInicioEm = Date.now();
  salvar({ topCatch: config.topCatch });
  executarCicloTopCatch(i);
  desenharCaptura();
}

async function zerarSemanaTopCatch(i) {
  const tc = config?.topCatch?.contas?.[i];
  if (!tc) return;
  const ok = confirm(`Deseja realmente zerar o placar da semana do Top Catch para a Conta ${i + 1}?`);
  if (!ok) return;
  tc.capturados = {};
  tc.huntsPularTemp = [];
  tc.tempoMaximoHuntMin = 0;
  tc.huntInicioEm = Date.now();
  await salvar({ topCatch: config.topCatch });
  adicionarLog(i, { nivel: 'aviso', msg: '🗑️ [Top Catch] Placar semanal do Top Catch zerado manualmente.' });
  desenharCaptura();
}

function aoCapturarPokemonTopCatch(i, dados) {
  let tc = config?.topCatch?.contas?.[i];
  if (!tc) return false;

  verificarSemanaTopCatch(i);
  tc = config.topCatch.contas[i];

  let pokeId = Number(dados.pokeId);
  let nome = dados.nome || '';
  if (!pokeId && nome && !especies.pronto && typeof window.carregarEspecies === 'function') {
    window.carregarEspecies().then(() => {
      if (especies.pronto) aoCapturarPokemonTopCatch(i, dados);
    });
    return false;
  }
  if (!pokeId && nome && especies.pronto && Array.isArray(especies.lista)) {
    const nomeLimpo = nome.trim().toLowerCase();
    const achado = especies.lista.find((x) => x.nome.trim().toLowerCase() === nomeLimpo)
      || especies.lista.find((x) => nomeLimpo.endsWith(' ' + x.nome.trim().toLowerCase()));
    if (achado) pokeId = achado.id;
  }
  if (!nome && pokeId && especies.pronto && Array.isArray(especies.lista)) {
    const achado = especies.lista.find((x) => x.id === pokeId);
    if (achado) nome = achado.nome;
  }
  if (!nome) nome = `Pokémon #${pokeId || '?'}`;

  if (!pokeId) {
    adicionarLog(i, {
      nivel: 'aviso',
      msg: `⚠️ [Top Catch] Captura de "${nome}" recebida sem ID da espécie (hunt: ${dados.huntNome || dados.huntSlug || 'desconhecida'}).`
    });
    return false;
  }

  tc.capturados = tc.capturados || {};
  const jaTinha = Boolean(pokeId && tc.capturados[pokeId]);
  const ehNova = Boolean(pokeId && !jaTinha);

  if (ehNova) {
    tc.capturados[pokeId] = {
      pokeId,
      nome,
      em: Date.now(),
      huntSlug: dados.huntSlug || '',
      huntNome: dados.huntNome || '',
      shiny: Boolean(dados.shiny)
    };
    salvar({ topCatch: config.topCatch });

    const total = Object.keys(tc.capturados).length;
    adicionarLog(i, {
      nivel: 'sucesso',
      msg: `🎯 [Top Catch] ${nome} capturado! (+1 ponto no placar semanal, total: ${total} espécies)`
    });
    if (typeof window.notificarTelegramEvento === 'function') {
      window.notificarTelegramEvento(i, 'topCatchMarco', { total, ultimoNome: nome });
    }

    desenharCaptura();
    if ($('#vista-dashboard')?.classList.contains('ativa')) desenharDashboard();
    if ($('#vista-hunts')?.classList.contains('ativa')) desenharHunts();
    if ($('#vista-topcatch')?.classList.contains('ativa') && typeof window.desenharTopCatch === 'function') {
      window.desenharTopCatch();
    }

    const cap = config?.captura?.contas?.[i];
    if (tc.ativo && cap && cap.ativo && cap.modo === 'topCatch') {
      if (tc.avancarAoCapturar === 'cadaCaptura') {
        executarCicloTopCatch(i);
      } else {
        const c = contas[i];
        const on = Boolean(c?.estado?.conectado);
        const d = hunts.dados[i];
        if (on && c?.pronta && (!d || !Array.isArray(d.hunts) || !d.hunts.length) && Date.now() - (hunts.pedidoEm[i] || 0) > 10_000) {
          pedirHunts(i);
        }
        const slugAtual = dados.huntSlug || c?.estado?.huntSlug || c?.estado?.hunt || '';
        const huntAtual = d?.hunts?.find((h) => h.slug === slugAtual || h.nome === slugAtual || (dados.huntNome && h.nome === dados.huntNome));
        if (!huntAtual || !Array.isArray(huntAtual.especies)) {
          executarCicloTopCatch(i);
        } else {
          const restantes = huntAtual.especies.filter((e) => !tc.capturados[e.pokeId]);
          if (restantes.length === 0) {
            executarCicloTopCatch(i);
          }
        }
      }
    }
  }
  return ehNova;
}

function avaliarEfetividadeHuntTopCatch(h, d) {
  const pk = (d?.pokemons || []).find((p) => p.ativo) || (d?.pokemons || [])[0] || null;
  let sim = null;
  if (pk && window.PokemonHuntCalc?.simularHunt) {
    const ctxSim = {
      nivelTreinador: d?.nivelTreinador || 0,
      diaSazonal: d?.diaSazonal || (typeof window !== 'undefined' ? window.diaSazonalAtual : null) || null,
      tabelaTipos: d?.tabelaTipos || {},
      diagonal: d?.diagonal || {}
    };
    sim = window.PokemonHuntCalc.simularHunt(pk, h, ctxSim);
  }
  const pct4x = Number(sim?.pct4x ?? h?.pct4x ?? 0);
  const pctSuperEfetivo = Number(sim?.pctSuperEfetivo ?? h?.pctSuperEfetivo ?? 0);
  const efetividadeMax = Number(sim?.efetividadeMax ?? h?.efetividadeMax ?? 0);
  const vantagem = Number(sim?.vantagem ?? h?.vantagem ?? 1);
  const tem4x = Boolean(sim?.tem4x || h?.tem4x || pct4x > 0 || efetividadeMax >= 4);
  const tem2x = Boolean(!tem4x && (pctSuperEfetivo > 0 || efetividadeMax >= 2 || vantagem >= 2));
  const tierEfetividade = tem4x ? 0 : (tem2x ? 1 : 2);
  return { tierEfetividade, tem4x, tem2x, pct4x, pctSuperEfetivo, vantagem };
}

function obterBuffShinyAtivo(i) {
  const itens = contas[i]?.estado?.tel?.buffs?.itens;
  if (!Array.isArray(itens)) return null;
  const agora = Date.now();
  return itens.find((b) => b && b.id === 'shiny' && (!b.ate || Number(b.ate) > agora)) || null;
}

function listarAlvosShinyConta(i) {
  const d = hunts.dados[i];
  if (!d || !Array.isArray(d.hunts)) return [];
  const saida = [];
  for (const h of d.hunts) {
    if (!h || !h.slug || h.slug === 'centro_pokemon' || !h.liberada) continue;
    for (const esp of (h.especies || [])) {
      if (!esp || !esp.pokeId) continue;
      saida.push({
        key: `${esp.pokeId}:${h.slug}`,
        pokeId: Number(esp.pokeId),
        nome: esp.nome || `#${esp.pokeId}`,
        huntSlug: h.slug,
        huntNome: h.nome || h.slug,
        nivel: Number(h.nivel) || 1
      });
    }
  }
  return saida.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.nivel - b.nivel);
}

function garantirCapturaTopCatch(i, tc) {
  const cap = config?.captura?.contas?.[i];
  const c = contas[i];
  if (!cap || !tc || !tc.ativo || !c || !c.pronta) return;
  const estCap = c.estado?.captura;
  const agora = Date.now();
  const precisaReenviar = !estCap || !estCap.ativo || estCap.modo !== 'topCatch';
  if (precisaReenviar && agora - (c._ultimoSyncTc || 0) > 8000) {
    c._ultimoSyncTc = agora;
    enviarCaptura(i);
  }
}

function executarCicloTopCatch(i) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado || c.viajandoHunt) return;
  const cap = config?.captura?.contas?.[i];
  const tc = config?.topCatch?.contas?.[i];
  if (!cap || !cap.ativo || cap.modo !== 'topCatch' || !tc || !tc.ativo) return;

  verificarSemanaTopCatch(i);

  const d = hunts.dados[i];
  if (!d || !Array.isArray(d.hunts) || !d.hunts.length) {
    pedirHunts(i);
    return;
  }

  const buffShiny = tc.shinyAlvoAtivo && tc.shinyAlvoHuntSlug ? obterBuffShinyAtivo(i) : null;
  if (buffShiny) {
    const huntAlvoObj = d.hunts.find((h) => h.slug === tc.shinyAlvoHuntSlug && h.liberada);
    if (huntAlvoObj) {
      if (!tc._emCacaShiny) {
        tc._emCacaShiny = true;
        adicionarLog(i, {
          nivel: 'sucesso',
          msg: `✨ [Top Catch] Buff Shiny ativo! Pausando Top Catch e indo caçar ${tc.shinyAlvoNome || 'alvo'} em ${huntAlvoObj.nome || huntAlvoObj.slug} até o buff acabar.`
        });
      }
      const huntAtualSlug = c.estado.huntSlug || c.estado.hunt;
      if (huntAtualSlug !== huntAlvoObj.slug) {
        viajarParaHuntComCura(i, huntAlvoObj.slug).then(() => {
          garantirCapturaTopCatch(i, tc);
          desenharCaptura();
        });
      } else {
        garantirCapturaTopCatch(i, tc);
      }
      return;
    }
  }
  const saindoDaCacaShiny = !buffShiny && Boolean(tc._emCacaShiny);
  if (saindoDaCacaShiny) {
    tc._emCacaShiny = false;
    adicionarLog(i, {
      nivel: 'info',
      msg: '🏁 [Top Catch] Buff Shiny encerrado! Retomando o farm do Top Catch.'
    });
  }

  const regioesPermitidas = Array.isArray(tc.regioes) && tc.regioes.length ? tc.regioes : REGIOES_PADRAO_TOP_CATCH;
  const ordemRegiao = (id) => {
    const idx = REGIOES_HUNT.findIndex(([rId]) => rId === id);
    return idx < 0 ? 99 : idx;
  };

  const huntsCandidatas = d.hunts
    .filter((h) => {
      if (!h || !h.slug || h.slug === 'centro_pokemon') return false;
      if (!h.liberada) return false;
      const reg = h.regiao || regiaoDaHunt(h);
      if (!regioesPermitidas.includes(reg)) return false;
      return Array.isArray(h.especies) && h.especies.length > 0;
    })
    .map((h) => ({ ...h, _ef: avaliarEfetividadeHuntTopCatch(h, d) }))
    .sort((a, b) => {
      // 1º Nível (menor primeiro; só muda de nível depois de concluir)
      const diffNv = (Number(a.nivel) || 0) - (Number(b.nivel) || 0);
      if (diffNv !== 0) return diffNv;
      // 2º 4x, 3º 2x, depois demais
      if (a._ef.tierEfetividade !== b._ef.tierEfetividade) {
        return a._ef.tierEfetividade - b._ef.tierEfetividade;
      }
      if (b._ef.pct4x !== a._ef.pct4x) return b._ef.pct4x - a._ef.pct4x;
      if (b._ef.pctSuperEfetivo !== a._ef.pctSuperEfetivo) return b._ef.pctSuperEfetivo - a._ef.pctSuperEfetivo;
      if (b._ef.vantagem !== a._ef.vantagem) return b._ef.vantagem - a._ef.vantagem;
      const regA = a.regiao || regiaoDaHunt(a);
      const regB = b.regiao || regiaoDaHunt(b);
      return ordemRegiao(regA) - ordemRegiao(regB);
    });

  if (!huntsCandidatas.length) return;

  const capturados = tc.capturados || {};
  const huntsComStatus = huntsCandidatas.map((h) => {
    const faltam = (h.especies || []).filter((e) => !capturados[e.pokeId]);
    return {
      hunt: h,
      slug: h.slug,
      nome: h.nome || h.slug,
      regiao: h.regiao || regiaoDaHunt(h),
      nivel: h.nivel,
      especies: h.especies || [],
      faltam,
      completa: faltam.length === 0
    };
  });

  const huntAtualSlug = c.estado.huntSlug || c.estado.hunt;
  const infoAtual = huntsComStatus.find((x) => x.slug === huntAtualSlug || x.nome === huntAtualSlug);

  const agora = Date.now();
  const tempoMaxMs = (Number(tc.tempoMaximoHuntMin) || 0) * 60_000;
  const pularTemp = Array.isArray(tc.huntsPularTemp) ? tc.huntsPularTemp : [];
  let estourouTempo = false;

  if (infoAtual && !infoAtual.completa && tempoMaxMs > 0 && tc.huntInicioEm) {
    if (agora - tc.huntInicioEm >= tempoMaxMs) {
      estourouTempo = true;
      if (!pularTemp.includes(infoAtual.slug)) {
        pularTemp.push(infoAtual.slug);
        tc.huntsPularTemp = pularTemp;
        salvar({ topCatch: config.topCatch });
      }
    }
  }

  if (!saindoDaCacaShiny && infoAtual && !infoAtual.completa && !estourouTempo) {
    garantirCapturaTopCatch(i, tc);
    return;
  }

  let proxima = huntsComStatus.find((x) => !x.completa && !pularTemp.includes(x.slug));

  if (!proxima && pularTemp.length > 0) {
    tc.huntsPularTemp = [];
    salvar({ topCatch: config.topCatch });
    proxima = huntsComStatus.find((x) => !x.completa);
  }

  if (!proxima) {
    tc.ativo = false;
    tc.huntInicioEm = null;
    salvar({ topCatch: config.topCatch });
    mudarCaptura(i, { ativo: false });
    return;
  }

  if (huntAtualSlug === proxima.slug) {
    if (tc.huntInicioEm == null) {
      tc.huntInicioEm = agora;
      salvar({ topCatch: config.topCatch });
    }
    garantirCapturaTopCatch(i, tc);
    return;
  }

  tc.huntInicioEm = agora;
  salvar({ topCatch: config.topCatch });
  viajarParaHuntComCura(i, proxima.slug).then((r) => {
    if (r && !r.ok) {
      if (saindoDaCacaShiny) tc._emCacaShiny = true;
      if (/bloqueada|não existe/i.test(String(r.motivo || ''))) {
        const pular = Array.isArray(tc.huntsPularTemp) ? tc.huntsPularTemp : [];
        if (!pular.includes(proxima.slug)) {
          pular.push(proxima.slug);
          tc.huntsPularTemp = pular;
          salvar({ topCatch: config.topCatch });
        }
      }
      setTimeout(() => executarCicloTopCatch(i), 2000);
      return;
    }
    garantirCapturaTopCatch(i, tc);
    desenharCaptura();
  });
}

function renderizarCardTopCatch(i, cfg, tc, on, d) {
  const capturados = tc.capturados || {};
  const totalCapturados = Object.keys(capturados).length;
  const semana = obterSemanaBRT();
  const c = contas[i];
  const huntAtualSlug = c?.estado?.huntSlug || c?.estado?.hunt;
  const huntObj = d?.hunts?.find((h) => h.slug === huntAtualSlug);

  let faltantesHuntTexto = '';
  if (huntObj && Array.isArray(huntObj.especies)) {
    const faltam = huntObj.especies.filter((e) => !capturados[e.pokeId]);
    if (faltam.length === 0) {
      faltantesHuntTexto = '✅ Todos os desta rota capturados!';
    } else {
      faltantesHuntTexto = `Faltam ${faltam.length}: ${faltam.map((x) => x.nome).join(', ')}`;
    }
  }

  const regioesPermitidas = Array.isArray(tc.regioes) && tc.regioes.length ? tc.regioes : REGIOES_PADRAO_TOP_CATCH;
  const pilulasRegioes = [];
  if (d?.hunts) {
    for (const regId of regioesPermitidas) {
      const huntsDaRegiao = d.hunts.filter((h) => (h.regiao || regiaoDaHunt(h)) === regId && h.liberada && h.slug !== 'centro_pokemon');
      if (!huntsDaRegiao.length) continue;
      const todasEspecies = new Set();
      for (const h of huntsDaRegiao) for (const e of (h.especies || [])) if (e && e.pokeId) todasEspecies.add(e.pokeId);
      const totalRegiao = todasEspecies.size;
      let pegosRegiao = 0;
      for (const id of todasEspecies) if (capturados[id]) pegosRegiao++;
      const concluido = pegosRegiao >= totalRegiao && totalRegiao > 0;
      pilulasRegioes.push(
        el('span', { class: 'tc-pilula-regiao' + (concluido ? ' concluida' : '') },
          `${NOME_REGIAO[regId] || regId}: ${pegosRegiao}/${totalRegiao}`)
      );
    }
  }

  let tempoHuntStr = '';
  if (tc.huntInicioEm && cfg.ativo) {
    const decorridoMs = Date.now() - tc.huntInicioEm;
    const min = Math.floor(decorridoMs / 60000);
    const seg = Math.floor((decorridoMs % 60000) / 1000);
    tempoHuntStr = `⏱️ ${min}:${seg < 10 ? '0' : ''}${seg}`;
    if (tc.tempoMaximoHuntMin > 0) tempoHuntStr += ` / ${tc.tempoMaximoHuntMin}m`;
  }

  const infoTc = typeof window.obterDadosTopCatchConta === 'function' ? window.obterDadosTopCatchConta(i) : null;
  const faltamChips = (infoTc?.faltamHuntAtual || []).map((esp) =>
    el('div', { class: 'tc-chip-pk', title: `#${esp.pokeId} ${esp.nome}` },
      typeof window.spriteDaEspecie === 'function' ? window.spriteDaEspecie(esp.pokeId, 'tc-chip-pk-img') : null,
      el('span', {}, esp.nome || `#${esp.pokeId}`))
  );

  const barrasRegioesEl = infoTc?.resumoRegioes?.length
    ? el('div', { class: 'tc-lista-regioes-prog', style: 'margin-top: 8px;' },
        ...infoTc.resumoRegioes.map((reg) =>
          el('div', { class: 'tc-regiao-prog-item' },
            el('div', { class: 'tc-regiao-prog-topo' },
              el('span', { class: 'tc-regiao-nome' }, reg.nome),
              el('span', { class: `tc-regiao-contagem${reg.concluida ? ' completa' : ''}` }, `${reg.pegos}/${reg.total} (${reg.pct}%)`)
            ),
            el('div', { class: 'tc-barra-fina' },
              el('div', { class: `tc-barra-fina-fill${reg.concluida ? ' completa' : ''}`, style: `width: ${reg.pct}%` })
            )
          )
        )
      )
    : null;

  const ultimasCaps = Object.values(capturados)
    .sort((a, b) => (Number(b.em) || 0) - (Number(a.em) || 0))
    .slice(0, 5);
  const ultimasCapsEl = ultimasCaps.length
    ? el('div', { class: 'tc-ultimas-cap-box' },
        el('div', { class: 'tc-ultimas-cap-tit' }, '🕒 Últimas Capturas'),
        ...ultimasCaps.map((cap) => {
          const hora = cap.em ? new Date(cap.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
          const origem = cap.huntNome || cap.huntSlug || 'manual';
          return el('div', { class: 'tc-regiao-prog-topo', style: 'font-size: 11px;' },
            el('span', { class: 'tc-regiao-nome' }, `${cap.shiny ? '✨ ' : ''}${cap.nome || `#${cap.pokeId}`}`),
            el('span', { class: 'tc-regiao-contagem' }, `${origem}${hora ? ` · ${hora}` : ''}`)
          );
        })
      )
    : null;

  return el('div', { class: 'tc-painel-conta' },
    el('div', { class: 'tc-topo-bloco' },
      el('div', { class: 'tc-placar-box' },
        el('span', { class: 'tc-icone-trofeu' }, '🏆'),
        el('div', {},
          el('div', { class: 'tc-placar-numero' }, `${totalCapturados} espécies`),
          el('small', { class: 'tc-placar-dias' }, `${semana.diasRestantes}d até a virada (dom 00:00 BRT)`))),
      el('div', { class: 'tc-acoes-topo' },
        el('button', { class: 'tc-btn-acao', title: 'Pula para a próxima rota', onclick: () => pularHuntTopCatch(i) }, '⏭️ Pular Rota'),
        el('button', { class: 'tc-btn-acao destaque', title: 'Ver lista completa da Pokédex', onclick: () => abrirModalTopCatch(i) }, '📋 Pokédex da Semana'))),

    infoTc ? el('div', { class: 'tc-kpis-mini-grid', style: 'margin: 6px 0;' },
      el('div', { class: 'tc-kpi-item ok' },
        el('span', { class: 'tc-kpi-val' }, String(infoTc.mapasConcluidos.length)),
        el('span', { class: 'tc-kpi-rot' }, 'Mapas 100%')),
      el('div', { class: 'tc-kpi-item alerta' },
        el('span', { class: 'tc-kpi-val' }, String(infoTc.mapasPendentes.length)),
        el('span', { class: 'tc-kpi-rot' }, 'Com Faltantes'))
    ) : null,

    el('div', { class: 'tc-hunt-info' },
      el('span', { class: 'tc-hunt-nome' }, huntObj ? `📍 ${huntObj.nome || huntAtualSlug}` : `📍 ${huntAtualSlug || 'Sem hunt'}`),
      tempoHuntStr ? el('span', { class: 'tc-hunt-tempo' }, tempoHuntStr) : null,
      faltantesHuntTexto ? el('div', { class: 'tc-hunt-faltantes' }, faltantesHuntTexto) : null,
      faltamChips.length ? el('div', { class: 'tc-chips-grid-status', style: 'margin-top: 6px;' }, ...faltamChips) : null),

    barrasRegioesEl || (pilulasRegioes.length ? el('div', { class: 'tc-regioes-linha' }, ...pilulasRegioes) : null),
    ultimasCapsEl
  );
}

const tcConfigAberto = [false, false, false, false];

function renderizarConfigTopCatch(i, tc) {
  const tempoAtual = Number(tc.tempoMaximoHuntMin ?? 0);
  const modoAvanco = String(tc.avancarAoCapturar || 'huntCompleta');

  const REGIOES_OPCOES = [
    ['kanto', 'Kanto'], ['outland', 'Outland'], ['johto', 'Johto'], ['hoenn', 'Hoenn'],
    ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'], ['alola', 'Alola'],
    ['galar', 'Galar'], ['paldea', 'Paldea']
  ];

  const mudarTc = async (parcial) => {
    config.topCatch.contas[i] = { ...config.topCatch.contas[i], ...parcial };
    tcConfigAberto[i] = true;
    await salvar({ topCatch: config.topCatch });
    desenharCaptura();
  };

  const chkRegiao = (id, rotulo) => {
    const list = Array.isArray(tc.regioes) && tc.regioes.length ? [...tc.regioes] : [...REGIOES_PADRAO_TOP_CATCH];
    const tem = list.includes(id);
    return el('label', { class: 'tc-label-regiao' },
      el('input', {
        type: 'checkbox',
        checked: tem,
        onchange: (e) => {
          let nova = e.target.checked ? [...list, id] : list.filter((x) => x !== id);
          if (!nova.length) nova = ['kanto'];
          mudarTc({ regioes: nova });
        }
      }),
      rotulo);
  };

  return el('div', { class: 'tc-config-painel-aberto' },
    el('div', { class: 'tc-config-titulo' }, '⚙️ Opções do Top Catch'),
    el('div', { class: 'tc-config-corpo' },
      el('div', { class: 'tc-config-grupo' },
        el('b', {}, 'Regiões para Farmar:'),
        el('div', { class: 'tc-grid-regioes' },
          ...REGIOES_OPCOES.map(([id, nome]) => chkRegiao(id, nome)))),

      el('div', { class: 'tc-config-dupla' },
        el('div', { class: 'tc-config-grupo' },
          el('label', {}, 'Tempo máx. por rota',
            el('select', {
              value: String(tempoAtual),
              onchange: (e) => mudarTc({ tempoMaximoHuntMin: Number(e.target.value) })
            },
              el('option', { value: '5', selected: tempoAtual === 5 }, '5 minutos'),
              el('option', { value: '10', selected: tempoAtual === 10 }, '10 minutos'),
              el('option', { value: '15', selected: tempoAtual === 15 }, '15 minutos'),
              el('option', { value: '30', selected: tempoAtual === 30 }, '30 minutos'),
              el('option', { value: '0', selected: tempoAtual === 0 }, 'Sem limite')))),
        el('div', { class: 'tc-config-grupo' },
          el('label', {}, 'Avançar rota',
            el('select', {
              value: modoAvanco,
              onchange: (e) => mudarTc({ avancarAoCapturar: e.target.value })
            },
              el('option', { value: 'huntCompleta', selected: modoAvanco === 'huntCompleta' }, 'Quando pegar todos da rota'),
              el('option', { value: 'cadaCaptura', selected: modoAvanco === 'cadaCaptura' }, 'A cada 1 captura nova'))))),

      el('div', { class: 'tc-config-grupo' },
        el('label', { class: 'tc-label-regiao', style: 'margin-bottom: 4px;' },
          el('input', {
            type: 'checkbox',
            checked: Boolean(tc.shinyAlvoAtivo),
            onchange: (e) => mudarTc({ shinyAlvoAtivo: e.target.checked })
          }),
          '✨ Pausar Top Catch no Buff Shiny e caçar:'),
        (() => {
          const temAlvo = Boolean(tc.shinyAlvoHuntSlug && tc.shinyAlvoNome);
          const spriteAlvo = temAlvo && tc.shinyAlvoPokeId && typeof window.spriteDaEspecie === 'function'
            ? window.spriteDaEspecie(tc.shinyAlvoPokeId, 'ico-hunt')
            : null;
          return el('div', { class: 'tc-shiny-alvo-box' },
            el('div', { class: 'tc-shiny-alvo-atual' },
              spriteAlvo,
              el('span', {}, temAlvo
                ? `${tc.shinyAlvoNome} — ${tc.shinyAlvoHuntNome || tc.shinyAlvoHuntSlug}`
                : 'Nenhum Pokémon selecionado')
            ),
            el('div', { style: 'display:flex; gap:6px; flex-wrap:wrap;' },
              el('button', {
                type: 'button',
                class: 'tc-btn-acao destaque',
                onclick: () => abrirSeletorAlvoShiny(i)
              }, temAlvo ? '✏️ Trocar Pokémon...' : '🔍 Escolher Pokémon...'),
              temAlvo ? el('button', {
                type: 'button',
                class: 'tc-btn-acao',
                onclick: () => mudarTc({ shinyAlvoPokeId: 0, shinyAlvoNome: '', shinyAlvoHuntSlug: '', shinyAlvoHuntNome: '' })
              }, '✕ Limpar') : null
            )
          );
        })()),

      el('div', { class: 'tc-config-grupo rodape-config' },
        el('button', {
          class: 'tc-btn-zerar',
          title: 'Zerar o placar da semana nesta conta',
          onclick: () => zerarSemanaTopCatch(i)
        }, '🗑️ Zerar Semana'))));
}

async function abrirSeletorAlvoShiny(i) {
  if (typeof window.carregarEspecies === 'function') await window.carregarEspecies();
  let alvos = listarAlvosShinyConta(i);
  const nomeConta = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
  let busca = '';

  const c = contas[i];
  const contaConectada = Boolean(c?.pronta && c?.estado?.conectado);
  let carregando = !alvos.length && contaConectada;

  const fechar = () => {
    shinyPickerListeners.delete(i);
    fundo.remove();
  };
  const fundo = el('div', { class: 'tc-modal-fundo', onclick: (ev) => { if (ev.target === fundo) fechar(); } });
  const modal = el('div', { class: 'tc-modal tc-modal-shiny-alvo', role: 'dialog', 'aria-label': 'Escolher Pokémon Alvo Shiny' });
  const listaEl = el('div', { class: 'tc-shiny-picker-lista' });
  const inputBusca = el('input', {
    type: 'text',
    placeholder: alvos.length ? 'Buscar Pokémon ou mapa (ex: Slakoth)...' : (carregando ? 'Carregando mapas liberados...' : 'Nenhum mapa carregado ainda...'),
    autocomplete: 'off',
    oninput: (e) => { busca = e.target.value.trim().toLowerCase(); desenharLista(); }
  });

  function desenharLista() {
    alvos = listarAlvosShinyConta(i);
    if (alvos.length) {
      carregando = false;
      inputBusca.placeholder = 'Buscar Pokémon ou mapa (ex: Slakoth)...';
    } else if (carregando) {
      listaEl.replaceChildren(el('p', { class: 'vazio' }, '⏳ Carregando os mapas liberados desta conta...'));
      return;
    } else {
      const msgErro = hunts.erros[i]
        ? `Erro ao carregar mapas: ${hunts.erros[i]}`
        : (contaConectada
            ? 'Nenhum mapa liberado retornado pelo jogo ainda. Tente novamente em instantes.'
            : 'Conecte a conta ao jogo para carregar os mapas liberados.');
      listaEl.replaceChildren(el('p', { class: 'vazio' }, msgErro));
      return;
    }
    const filtrados = (busca
      ? alvos.filter((a) => a.nome.toLowerCase().includes(busca) || a.huntNome.toLowerCase().includes(busca))
      : alvos).slice(0, 90);
    if (!filtrados.length) {
      listaEl.replaceChildren(el('p', { class: 'vazio' }, `Nenhum Pokémon ou mapa encontrado para "${busca}".`));
      return;
    }
    listaEl.replaceChildren(...filtrados.map((a) => el('button', {
      type: 'button',
      class: 'tc-shiny-picker-item',
      onclick: async () => {
        config.topCatch.contas[i] = {
          ...config.topCatch.contas[i],
          shinyAlvoPokeId: a.pokeId,
          shinyAlvoNome: a.nome,
          shinyAlvoHuntSlug: a.huntSlug,
          shinyAlvoHuntNome: a.huntNome
        };
        tcConfigAberto[i] = true;
        await salvar({ topCatch: config.topCatch });
        fechar();
        desenharCaptura();
      }
    },
      typeof window.spriteDaEspecie === 'function' ? window.spriteDaEspecie(a.pokeId, 'ico-hunt') : null,
      el('div', { class: 'tc-shiny-picker-info' },
        el('b', {}, a.nome),
        el('small', {}, `${a.huntNome} · Nv ${a.nivel}`)))));
  }

  modal.append(
    el('div', { class: 'tc-modal-topo' },
      el('h3', {}, `✨ Alvo Shiny (${nomeConta})`),
      el('button', { type: 'button', onclick: fechar }, '✕')),
    inputBusca,
    listaEl
  );
  fundo.append(modal);
  document.body.append(fundo);

  if (carregando) {
    shinyPickerListeners.set(i, () => {
      carregando = false;
      desenharLista();
    });
    pedirHunts(i);
    setTimeout(() => {
      if (carregando && !listarAlvosShinyConta(i).length) {
        carregando = false;
        desenharLista();
      }
    }, 6000);
  }

  desenharLista();
  inputBusca.focus();
}

async function abrirModalTopCatch(i) {
  if (typeof window.carregarEspecies === 'function') await window.carregarEspecies();
  verificarSemanaTopCatch(i);
  const tc = config?.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
  const d = hunts.dados[i];
  const nomeConta = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
  const semana = obterSemanaBRT();

  const mapaEspeciesHunts = new Map();
  if (d?.hunts) {
    for (const h of d.hunts) {
      if (!h.liberada || h.slug === 'centro_pokemon') continue;
      const reg = h.regiao || regiaoDaHunt(h);
      for (const esp of (h.especies || [])) {
        if (!esp.pokeId) continue;
        const regInfo = mapaEspeciesHunts.get(esp.pokeId) || { hunts: [], regiao: reg, nome: esp.nome };
        if (!regInfo.hunts.includes(h.nome || h.slug)) regInfo.hunts.push(h.nome || h.slug);
        mapaEspeciesHunts.set(esp.pokeId, regInfo);
      }
    }
  }

  const listaTodas = [...(especies.lista || [])];
  const idsConhecidos = new Set(listaTodas.map((p) => p.id));
  for (const [pId, info] of mapaEspeciesHunts.entries()) {
    if (!idsConhecidos.has(pId)) {
      idsConhecidos.add(pId);
      listaTodas.push({ id: pId, nome: info.nome || `Pokémon #${pId}`, regiao: info.regiao });
    }
  }

  let abaAtual = 'todas';
  let filtroStatus = 'todos';
  let textoBusca = '';

  const fechar = () => fundo.remove();
  const fundo = el('div', { class: 'tc-modal-fundo', onclick: (ev) => { if (ev.target === fundo) fechar(); } });
  const modal = el('div', { class: 'tc-modal', role: 'dialog', 'aria-label': 'Pokédex Top Catch' });
  fundo.append(modal);

  function desenharCorpoModal() {
    const totalCaps = Object.keys(tc.capturados || {}).length;
    const totalLiberados = mapaEspeciesHunts.size;
    const pct = totalLiberados > 0 ? Math.min(100, Math.round((totalCaps / totalLiberados) * 100)) : 0;

    const abasRegioes = [
      ['todas', 'Todas'], ['kanto', 'Kanto'], ['outland', 'Outland'], ['johto', 'Johto'],
      ['hoenn', 'Hoenn'], ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'],
      ['alola', 'Alola'], ['galar', 'Galar'], ['paldea', 'Paldea']
    ];

    modal.replaceChildren(
      el('div', { class: 'tc-modal-cabecalho' },
        el('div', {},
          el('h2', {}, `🏆 Pokédex Top Catch — ${nomeConta}`),
          el('p', { class: 'tc-modal-sub' },
            `Semana atual: ${semana.rotulo} · `,
            el('b', {}, `${totalCaps} espécies capturadas`))),
        el('button', { class: 'tc-modal-fechar', onclick: fechar, title: 'Fechar' }, '✕')),

      el('div', { class: 'tc-modal-barra-progresso-wrap' },
        el('div', { class: 'tc-modal-progresso-info' },
          el('span', {}, `Progresso nos mapas liberados: ${totalCaps} / ${totalLiberados} (${pct}%)`),
          el('span', {}, `${semana.diasRestantes} dias restantes`)),
        el('div', { class: 'tc-barra-trilha' },
          el('div', { class: 'tc-barra-preenchida', style: `width: ${pct}%;` }))),

      el('div', { class: 'tc-modal-controles' },
        el('input', {
          type: 'search',
          class: 'tc-modal-busca',
          placeholder: 'Buscar por nome ou número...',
          value: textoBusca,
          oninput: (e) => { textoBusca = e.target.value; desenharGrade(); }
        }),
        el('div', { class: 'tc-filtros-status' },
          el('button', { class: filtroStatus === 'todos' ? 'ativa' : '', onclick: () => { filtroStatus = 'todos'; desenharCorpoModal(); } }, 'Todos'),
          el('button', { class: filtroStatus === 'faltam' ? 'ativa' : '', onclick: () => { filtroStatus = 'faltam'; desenharCorpoModal(); } }, 'Só Faltantes'),
          el('button', { class: filtroStatus === 'capturados' ? 'ativa' : '', onclick: () => { filtroStatus = 'capturados'; desenharCorpoModal(); } }, 'Só Capturados'))),

      el('div', { class: 'tc-modal-abas' },
        ...abasRegioes.map(([id, rotulo]) =>
          el('button', { class: abaAtual === id ? 'ativa' : '', onclick: () => { abaAtual = id; desenharCorpoModal(); } }, rotulo))),

      el('div', { id: 'tc-modal-grade', class: 'tc-modal-grade' }),

      el('div', { class: 'tc-modal-rodape' },
        el('span', { id: 'tc-modal-contador' }, `Mostrando ${listaTodas.length} pokémons`),
        el('button', { class: 'btn-fechar-modal', onclick: fechar }, 'Fechar'))
    );

    desenharGrade();
  }

  function desenharGrade() {
    const grade = modal.querySelector('#tc-modal-grade');
    if (!grade) return;

    const filtrada = listaTodas.filter((pk) => {
      const capInfo = tc.capturados?.[pk.id];
      const ehCap = Boolean(capInfo);
      const huntInfo = mapaEspeciesHunts.get(pk.id);
      const regiao = huntInfo?.regiao || geracaoDe(pk.id);

      if (abaAtual !== 'todas' && regiao !== abaAtual) return false;
      if (filtroStatus === 'faltam' && ehCap) return false;
      if (filtroStatus === 'capturados' && !ehCap) return false;
      if (textoBusca) {
        const busca = textoBusca.toLowerCase().trim();
        const bateNome = pk.nome.toLowerCase().includes(busca);
        const bateNum = String(pk.id) === busca.replace('#', '');
        if (!bateNome && !bateNum) return false;
      }
      return true;
    });

    const cont = modal.querySelector('#tc-modal-contador');
    if (cont) cont.textContent = `Mostrando ${filtrada.length} pokémons`;

    if (!filtrada.length) {
      grade.replaceChildren(el('p', { class: 'vazio' }, 'Nenhum pokémon encontrado.'));
      return;
    }

    grade.replaceChildren(...filtrada.slice(0, 300).map((pk) => {
      const capInfo = tc.capturados?.[pk.id];
      const ehCap = Boolean(capInfo);
      const huntInfo = mapaEspeciesHunts.get(pk.id);

      const chk = el('input', {
        type: 'checkbox',
        checked: ehCap,
        title: ehCap ? 'Desmarcar' : 'Marcar como capturado',
        onchange: async (ev) => {
          tc.capturados = tc.capturados || {};
          if (ev.target.checked) {
            tc.capturados[pk.id] = { pokeId: pk.id, nome: pk.nome, em: Date.now(), manual: true };
          } else {
            delete tc.capturados[pk.id];
          }
          await salvar({ topCatch: config.topCatch });
          desenharCaptura();
          desenharCorpoModal();
        }
      });

      let statusBadge = null;
      if (ehCap) {
        const dataStr = capInfo.em ? new Date(capInfo.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
        statusBadge = el('span', { class: 'tc-pk-tag capturado' }, `✅ Capturado${dataStr ? ` (${dataStr})` : ''}`);
      } else if (huntInfo && huntInfo.hunts.length) {
        statusBadge = el('span', { class: 'tc-pk-tag pendente' }, `⏳ ${huntInfo.hunts[0]}`);
      } else {
        statusBadge = el('span', { class: 'tc-pk-tag bloqueado' }, '🔒 Não disponível');
      }

      return el('div', { class: 'tc-pk-card' + (ehCap ? ' capturado' : '') },
        el('div', { class: 'tc-pk-topo' },
          el('span', { class: 'tc-pk-dex' }, `#${pk.id}`),
          chk),
        spriteDaEspecie(pk.id, 'tc-pk-sprite'),
        el('b', { class: 'tc-pk-nome' }, pk.nome),
        statusBadge);
    }));
  }

  document.body.append(fundo);
  desenharCorpoModal();
}

let timerTopCatch = null;
function iniciarLoopTopCatch() {
  if (timerTopCatch) clearInterval(timerTopCatch);
  timerTopCatch = setInterval(() => {
    for (let i = 0; i < 4; i++) {
      const cap = config?.captura?.contas?.[i];
      if (cap && cap.ativo) {
        if (cap.modo === 'topCatch' && config?.topCatch?.contas?.[i]?.ativo) {
          try {
            executarCicloTopCatch(i);
          } catch (err) {
            console.error('[Top Catch] Erro no ciclo da conta', i, err);
          }
        } else if (cap.modo === 'farmDrops') {
          try {
            executarCicloFarmDrops(i);
          } catch (err) {
            console.error('[Farm Drops] Erro no ciclo da conta', i, err);
          }
        }
      }
      try {
        executarCicloRotinas(i);
      } catch (err) {
        console.error('[Rotinas] Erro no ciclo da conta', i, err);
      }
    }
  }, 4000);
}

// ==================================================================
// ROTINAS DIÁRIAS: AUTO-PREY E TORRE ETERNA
// ==================================================================
async function executarCicloRotinas(i, { forcarPrey = false } = {}) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado || !window.RotinasAuto) return;
  const rt = garantirRotinasConta(i);
  const e = c.estado;
  const d = hunts.dados[i];
  const agora = Date.now();

  // 1) Auto-Prey diário + Prey por Região
  if ((rt.preyAuto || forcarPrey) && e.prey && (!c._ultimoPreyEm || agora - c._ultimoPreyEm > 6000)) {
    const huntSlugAtual = e.huntSlug || e.tel?.huntSlug || '';
    const huntAtual = d?.hunts?.find((h) => h.slug === huntSlugAtual);
    let acao = window.RotinasAuto.decidirAcaoPrey(e.prey, {
      huntAtualEspecies: (huntAtual?.especies || []).map((x) => x.pokeId),
      hunts: d?.hunts || []
    });
    if (acao && acao.tipo === 'escolher' && window.AutomacoesExtras && Array.isArray(e.prey.cartelas?.[acao.cartela]?.lista)) {
      const outra = e.prey.cartelas?.[1 - acao.cartela];
      const pkPorRegiao = window.AutomacoesExtras.escolherPreyPorRegiao(e.prey.cartelas[acao.cartela].lista, {
        regiaoPreferida: rt.preyRegiao || 'todas',
        outraCartelaPk: outra?.pk,
        huntAtualEspecies: (huntAtual?.especies || []).map((x) => x.pokeId),
        hunts: d?.hunts || []
      });
      if (pkPorRegiao) acao = { ...acao, pk: pkPorRegiao };
    }
    if (acao) {
      c._ultimoPreyEm = agora;
      if (acao.tipo === 'roletarGratis') {
        const r = await executarAcaoJogo(i, 'preyRoletar', { cartela: acao.cartela, dia: acao.dia }, 8000);
        if (r?.ok) {
          adicionarLog(i, { nivel: 'sucesso', msg: `🎲 [Prey] Roletou cartela ${acao.cartela + 1} grátis do dia.` });
        }
      } else if (acao.tipo === 'escolher') {
        const r = await executarAcaoJogo(i, 'preyEscolher', { cartela: acao.cartela, dia: acao.dia, pk: acao.pk }, 8000);
        if (r?.ok) {
          const nomePk = (typeof especies !== 'undefined' && especies.lista?.find((x) => Number(x.id) === acao.pk)?.nome) || `#${acao.pk}`;
          adicionarLog(i, { nivel: 'sucesso', msg: `🎯 [Prey] Escolheu ${nomePk} na cartela ${acao.cartela + 1} (${rt.preyRegiao || 'todas'}).` });
        }
      }
    }
  }

  // 2) Torre Eterna: consulta info periódica + escolha automática por andar + entrada diária
  if ((rt.torreAutoEntrar || rt.torreAutoEscolher) && !e.torre && (!c._ultimaTorreInfoEm || agora - c._ultimaTorreInfoEm > 60_000)) {
    c._ultimaTorreInfoEm = agora;
    executarAcaoJogo(i, 'torreInfo', {}, 5000);
  }

  if (rt.torreAutoEscolher && e.torre?.escolha) {
    const esc = window.RotinasAuto.decidirEscolhaTorre(
      e.torre,
      {
        escolhaComum: rt.torreEscolhaComum,
        escolhaChefe: rt.torreEscolhaChefe,
        escolhaChefePokemonId: rt.torreEscolhaChefePokemonId
      },
      d?.pokemons || []
    );
    if (esc && c._ultimaTorreEscolhaChave !== esc.chave) {
      c._ultimaTorreEscolhaChave = esc.chave;
      const rEsc = await executarAcaoJogo(i, 'torreEscolher', { opcao: esc.opcao, pokemonId: esc.pokemonId }, 8000);
      if (rEsc?.ok) {
        const alvoTxt = esc.pokemonNome ? ` em ${esc.pokemonNome}` : '';
        adicionarLog(i, { nivel: 'info', msg: `🗼 [Torre] Andar ${esc.andar}: escolheu "${esc.opcao}"${alvoTxt}.` });
      }
    }
  }

  if (rt.torreAutoEntrar && !e.torre && e.torreInfo && (!c._ultimaTorreEntradaEm || agora - c._ultimaTorreEntradaEm > 30_000)) {
    const tokens = Number(e.tel?.torreTokens ?? e.torreInfo?.tokens) || 0;
    const pode = window.RotinasAuto.podeEntrarNaTorre(e.torre, e.torreInfo, tokens, rt.torreAlvo);
    if (pode.ok) {
      c._ultimaTorreEntradaEm = agora;
      const rEntrar = await executarAcaoJogo(i, 'torreEntrar', { alvo: pode.alvo }, 8000);
      if (rEntrar?.ok) {
        adicionarLog(i, { nivel: 'sucesso', msg: `🗼 [Torre] Entrada automática iniciada (alvo: andar ${pode.alvo} · ${pode.custo} tokens).` });
      }
    }
  }

  const ext = e.extras || {};
  const autoEx = window.AutomacoesExtras;
  if (!autoEx) return;

  // 3) Passe Diário automático
  if (rt.passeAuto && ext.passe && (!c._ultimoPasseEm || agora - c._ultimoPasseEm > 45_000)) {
    const pSt = autoEx.avaliarPasseDiario(ext.passe, e.tel?.nivel, agora);
    if (pSt.podeResgatar) {
      c._ultimoPasseEm = agora;
      const rP = await executarAcaoJogo(i, 'passeResgatar', {}, 8000);
      if (rP?.ok) adicionarLog(i, { nivel: 'sucesso', msg: '🎫 [Passe Diário] Recompensa diária resgatada!' });
    }
  }

  // 4) Auto-Boss (melhor boss desbloqueado pelo prêmio escolhido)
  if (rt.bossAutoAtivo && (!c._ultimoBossEm || agora - c._ultimoBossEm > 45_000)) {
    const melhorBoss = autoEx.escolherMelhorBoss(ext.bosses, e.tel?.nivel, rt.bossPremio || 'mega');
    const ativoKey = ext.boss?.auto ? (ext.boss?.key || ext.boss?.autoKey) : null;
    if (melhorBoss && melhorBoss.key && ativoKey !== melhorBoss.key) {
      c._ultimoBossEm = agora;
      const rB = await executarAcaoJogo(i, 'bossAuto', { ativo: true, key: melhorBoss.key }, 8000);
      if (rB?.ok) adicionarLog(i, { nivel: 'sucesso', msg: `👹 [Boss] Auto-Boss configurado para ${melhorBoss.nome}.` });
    }
  }

  // 5) Safari & Místico inteligentes
  if ((rt.safariAutoAtivo || rt.misticoAutoAtivo) && !e.torre && (!c._ultimoEventoTempoEm || agora - c._ultimoEventoTempoEm > 15_000)) {
    const acaoEv = autoEx.avaliarEventosTemporarios(ext, e.captura, {
      autoSafari: Boolean(rt.safariAutoAtivo),
      safariReserva: Number(rt.safariReserva || 6),
      autoMistico: Boolean(rt.misticoAutoAtivo)
    }, agora);
    if (acaoEv) {
      c._ultimoEventoTempoEm = agora;
      const rEv = await executarAcaoJogo(i, acaoEv.tipo, acaoEv, 8000);
      if (rEv?.ok) {
        adicionarLog(i, {
          nivel: 'sucesso',
          msg: acaoEv.tipo === 'safariEntrar'
            ? `🌿 [Safari] Entrou automaticamente com ${acaoEv.tickets} tickets.`
            : (acaoEv.tipo === 'misticoEntrar' ? '🌠 [Místico] Entrou automaticamente no evento Místico!' : `⚾ [Místico] Lançou bola #${acaoEv.ballId}.`)
        });
      }
    }
  }

  // 6) Fila PvP, Raid & Showdown + Escalação
  if ((rt.pvpAutoFila || rt.raidAutoInscrever || rt.showdownAutoInscrever) && (!c._ultimoPvpRaidEm || agora - c._ultimoPvpRaidEm > 20_000)) {
    const acs = autoEx.avaliarPvpERaid(ext, rt, agora, e.tel?.nivel || 0);
    if (acs.length) c._ultimoPvpRaidEm = agora;
    for (const a of acs) {
      await executarAcaoJogo(i, a.tipo, a, 8000);
    }
    if (rt.pvpAutoTime && d?.pokemons?.length && !ext.pvp?.na && (!c._ultimoPvpTimeEm || agora - c._ultimoPvpTimeEm > 120_000)) {
      c._ultimoPvpTimeEm = agora;
      const melhores = autoEx.selecionarMelhoresTime(d.pokemons, 5).map((p) => p.id);
      if (melhores.length) await executarAcaoJogo(i, 'pvpTimeSalvar', { pokemonIds: melhores }, 8000);
    }
    if (rt.raidAutoTime && d?.pokemons?.length && ext.raid?.eu?.inscrito && !ext.raid?.eu?.equipeIds?.length && (!c._ultimoRaidTimeEm || agora - c._ultimoRaidTimeEm > 120_000)) {
      c._ultimoRaidTimeEm = agora;
      const melhores = autoEx.selecionarMelhoresTime(d.pokemons, 5).map((p) => p.id);
      if (melhores.length) await executarAcaoJogo(i, 'raidEquipe', { pokemonIds: melhores }, 8000);
    }
  }

  // 7) Treinador (Casas livres + Auto-Evolução) & Extender Anúncios < 6h
  if ((rt.treinadorAtivarCasas || rt.treinadorAutoEvoluir) && (!c._ultimoTreinadorEm || agora - c._ultimoTreinadorEm > 30_000)) {
    c._ultimoTreinadorEm = agora;
    const acsTr = autoEx.avaliarTreinadorAuto(ext, d?.pokemons || [], rt);
    for (const a of acsTr) await executarAcaoJogo(i, a.tipo, a, 8000);
  }

  if (rt.autoEstenderAnuncios && ext.meusAnuncios && (!c._ultimoExtenderEm || agora - c._ultimoExtenderEm > 60_000)) {
    const paraEstender = autoEx.listarAnunciosParaEstender(ext.meusAnuncios, agora);
    if (paraEstender.length) {
      c._ultimoExtenderEm = agora;
      for (const item of paraEstender) await executarAcaoJogo(i, 'marketEstender', { id: item.id, dias: 1 }, 8000);
    }
  }

  // 8) Modos de Objetivos / Fila /hunt (só atua se Top Catch e Farm Drops não estiverem assumindo a conta)
  const capConta = config?.captura?.contas?.[i];
  const ocupadoPorOutroFarm = Boolean(capConta?.ativo && (capConta.modo === 'topCatch' || capConta.modo === 'farmDrops'));
  if (!ocupadoPorOutroFarm && rt.objetivos?.modo && rt.objetivos.modo !== 'off' && !e.torre && (!c._ultimoObjEm || agora - c._ultimoObjEm > 12_000)) {
    c._ultimoObjEm = agora;
    const dec = autoEx.avaliarFilaObjetivos(rt.objetivos, e, d, agora);
    if (dec.acao === 'avancar') {
      rt.objetivos.idxAtual = dec.novoIdx;
      rt.objetivos.abatesBase = Number(e.tel?.abates || 0);
      rt.objetivos.inicioEm = agora;
      await salvar({ rotinasAuto: config.rotinasAuto });
      const rH = await viajarParaHuntComCura(i, dec.slug);
      if (rH?.ok) adicionarLog(i, { nivel: 'sucesso', msg: `🎯 [Objetivo] Avançou na fila para ${dec.nome}.` });
    } else if (dec.acao === 'mudar' && dec.slug) {
      if (!rt.objetivos.inicioEm) {
        rt.objetivos.inicioEm = agora;
        rt.objetivos.abatesBase = Number(e.tel?.abates || 0);
        await salvar({ rotinasAuto: config.rotinasAuto });
      }
      const rH = await viajarParaHuntComCura(i, dec.slug);
      if (rH?.ok) adicionarLog(i, { nivel: 'info', msg: `🎯 [Objetivo] Movendo para ${dec.nome}.` });
    } else if (dec.acao === 'concluida') {
      rt.objetivos.modo = 'off';
      await salvar({ rotinasAuto: config.rotinasAuto });
      adicionarLog(i, { nivel: 'sucesso', msg: '🏁 [Objetivo] Fila de hunts concluída!' });
    }
  }
}

function nomeEspecieRotina(id) {
  const n = Number(id);
  if (!n) return '—';
  const ach = typeof especies !== 'undefined' && Array.isArray(especies.lista)
    ? especies.lista.find((x) => Number(x.id) === n)
    : null;
  return ach ? ach.nome : `#${n}`;
}

function renderizarPainelRotinas(i, rt, e, on, d) {
  const prey = e.prey;
  const torre = e.torre;
  const torreInfo = e.torreInfo;
  const tokens = Number(e.tel?.torreTokens ?? torreInfo?.tokens) || 0;
  const alvosTorre = window.RotinasAuto?.TORRE_ALVOS || [10, 20, 30, 40, 50, 60, 100];
  const custoAlvo = window.RotinasAuto?.custoTokensTorre(rt.torreAlvo) ?? 2;

  const cartelasEl = [];
  const liberadas = Math.max(1, Number(prey?.liberadas) || 1);
  for (let idx = 0; idx < liberadas; idx++) {
    const cPrey = prey?.cartelas?.[idx];
    const texto = !cPrey || !cPrey.bonus
      ? 'Aguardando roletada grátis de hoje'
      : cPrey.pk != null
        ? `Ativo: ${nomeEspecieRotina(cPrey.pk)} (${cPrey.bonus.toUpperCase()} · ${'★'.repeat(Number(cPrey.est) || 1)})`
        : `Roletado (${cPrey.bonus.toUpperCase()} ${'★'.repeat(Number(cPrey.est) || 1)}): escolha pendente entre ${(cPrey.lista || []).length} opções`;
    cartelasEl.push(
      el('div', { class: 'rotina-status-linha' },
        el('b', {}, `Cartela ${idx + 1}:`),
        el('span', {}, texto))
    );
  }

  let estadoTorreTxt = on ? 'Carregando status da Torre…' : 'Conecte a conta para consultar a Torre Eterna.';
  if (torre) {
    estadoTorreTxt = `Em combate: Andar ${torre.andar} / ${torre.alvo}${torre.escolha ? ` (escolhendo: ${torre.escolha.tipo})` : ''}`;
  } else if (torreInfo) {
    if (torreInfo.usadaHoje) estadoTorreTxt = `Entrada de hoje já realizada (melhor andar: ${torreInfo.hoje?.andarMax || torreInfo.hoje?.andar || '—'}).`;
    else if (torreInfo.ligada === false) estadoTorreTxt = 'Torre fechada no momento no servidor.';
    else estadoTorreTxt = `Livre hoje · Alvo ${rt.torreAlvo} custa ${custoAlvo} token(s).`;
  }

  const regioesPrey = window.AutomacoesExtras?.REGIOES_PREY || [['todas', 'Todas as regiões'], ['atual', 'Só hunt atual']];
  const ext = e.extras || {};
  const obj = rt.objetivos || { modo: 'off', foco: 'xp', fila: [], idxAtual: 0 };
  const filaObj = Array.isArray(obj.fila) ? obj.fila : [];
  const pvpInf = ext.pvp || {};
  const statusPasse = window.AutomacoesExtras?.avaliarPasseDiario?.(ext.passe, e.tel?.nivel, Date.now());
  const rotuloPasse = !on ? 'Offline' : (statusPasse?.podeResgatar ? '🟢 Disponível para resgate!' : (statusPasse?.motivo === 'ja_resgatado' ? '✅ Já resgatado hoje' : '⏳ Aguardando liberação'));

  const equipeTime = (d?.pokemons || [])
    .filter((p) => p && p.id != null && p.slot != null)
    .sort((a, b) => a.slot - b.slot);
  const previsaoTorre = window.RotinasAuto?.estimarProbabilidadeAndaresTorre?.(
    equipeTime.length ? equipeTime : (d?.pokemons || []),
    torreInfo,
    {
      regiao: rt.torreRegiao || torreInfo?.regiao || torreInfo?.region || '',
      hunts: d?.hunts || [],
      tabelaTipos: d?.tabelaTipos || null,
      diaSazonal: d?.diaSazonal || window.diaSazonalAtual?.tipo || null
    }
  );
  const regiaoTorreAtual = rt.torreRegiao || torreInfo?.regiao || torreInfo?.region || '';

  return el('div', { class: 'rotinas-auto-box rotinas-grid-amplo' },
    el('div', { class: 'rotina-card' },
      el('div', { class: 'rotina-topo' },
        el('div', {},
          el('h4', {}, '🎲 Auto-Prey Diário & Região'),
          el('small', { class: 'nota' }, `Faz a roletada grátis do dia${prey?.dia ? ` (${prey.dia})` : ''} priorizando a região escolhida.`)),
        el('label', { class: 'rotina-chk' },
          el('input', {
            type: 'checkbox',
            checked: Boolean(rt.preyAuto),
            onchange: (ev) => mudarRotinasAuto(i, { preyAuto: ev.target.checked })
          }),
          el('span', {}, 'Automático'))),
      el('div', { class: 'rotina-grid' },
        el('label', { style: 'grid-column: 1 / -1;' }, 'Região Preferida do Prey',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { preyRegiao: ev.target.value })
          }, ...regioesPrey.map(([id, rot]) => el('option', { value: id, selected: (rt.preyRegiao || 'todas') === id }, rot))))),
      el('div', { class: 'rotina-status-bloco' }, ...cartelasEl),
      el('div', { class: 'rotina-acoes' },
        el('button', {
          type: 'button',
          class: 'tc-btn-acao destaque',
          disabled: !on,
          onclick: () => executarCicloRotinas(i, { forcarPrey: true })
        }, '🎲 Rodar Prey Agora'))),

    el('div', { class: 'rotina-card' },
      el('div', { class: 'rotina-topo' },
        el('div', {},
          el('h4', {}, '🗼 Torre Eterna'),
          el('small', { class: 'nota' }, `Tokens disponíveis: ${fmt(tokens)} · Escolhe bônus nos andares e permite entrar automático 1×/dia.`)),
        el('span', { class: 'rotina-tokens-badge' }, `🎟️ ${fmt(tokens)} tokens`)),
      el('div', { class: 'rotina-status-bloco' },
        el('div', { class: 'rotina-status-linha' },
          el('b', {}, 'Status:'),
          el('span', {}, estadoTorreTxt)),
        previsaoTorre ? el('div', { class: 'torre-previsao-box' },
          el('div', { class: 'torre-previsao-topo' },
            el('span', { class: 'torre-previsao-resumo' }, `🧭 ${previsaoTorre.resumo}`),
            el('select', {
              class: 'torre-rotacao-select',
              title: 'Simular ou fixar região da rotação da Torre',
              onchange: (ev) => mudarRotinasAuto(i, { torreRegiao: ev.target.value })
            },
            el('option', { value: '', selected: !regiaoTorreAtual }, 'Rotação (Auto)'),
            ...REGIOES_HUNT.map(([id, nome]) => el('option', { value: id, selected: regiaoTorreAtual === id }, nome)))),
          el('div', { class: 'torre-prob-pills' }, ...previsaoTorre.andares.map((a) =>
            el('button', {
              type: 'button',
              class: `torre-prob-pill ${a.classe}${Number(rt.torreAlvo) === a.andar ? ' selecionada' : ''}`,
              title: `Andar ${a.andar}: ${a.chance}% (${a.rotulo}) · Clique para definir como alvo`,
              onclick: () => mudarRotinasAuto(i, { torreAlvo: a.andar })
            },
            el('span', {}, `A${a.andar}`),
            el('b', {}, `${a.chance}%`))))) : null),
      el('div', { class: 'rotina-grid' },
        el('label', {}, 'Alvo da Torre',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { torreAlvo: Number(ev.target.value) || 20 })
          }, ...alvosTorre.map((a) => {
            const custo = window.RotinasAuto?.custoTokensTorre(a) ?? Math.floor(a / 10);
            return el('option', { value: String(a), selected: Number(rt.torreAlvo) === a }, `Andar ${a} (${custo} tokens)`);
          }))),
        el('label', {}, 'Escolha Andar Comum',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { torreEscolhaComum: ev.target.value })
          },
          el('option', { value: 'dano', selected: rt.torreEscolhaComum !== 'defesa' }, '⚔️ +10% Dano'),
          el('option', { value: 'defesa', selected: rt.torreEscolhaComum === 'defesa' }, '🛡️ +10% Defesa'))),
        el('label', {}, 'Escolha Chefe (10, 20…)',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { torreEscolhaChefe: ev.target.value })
          },
          el('option', { value: 'cura', selected: rt.torreEscolhaChefe === 'cura' || !rt.torreEscolhaChefe }, '💚 Cura 15% HP'),
          el('option', { value: 'reviver', selected: rt.torreEscolhaChefe === 'reviver' }, '💊 Reviver (ou Cura)'),
          el('option', { value: 'aoe', selected: rt.torreEscolhaChefe === 'aoe' }, '💥 AoE 3×3'))),
        (rt.torreEscolhaChefe === 'reviver' || rt.torreEscolhaChefe === 'aoe') ? el('label', { style: 'grid-column: 1 / -1;' }, 'Pokémon Alvo da Recompensa do Chefe',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { torreEscolhaChefePokemonId: Number(ev.target.value) || 0 })
          },
          el('option', { value: '0', selected: !(Number(rt.torreEscolhaChefePokemonId) > 0) },
            rt.torreEscolhaChefe === 'reviver' ? 'Automático (1º caído da equipe)' : 'Automático (Pokémon ativo em campo)'),
          ...equipeTime.map((pk) => el('option', {
            value: String(pk.id),
            selected: Number(rt.torreEscolhaChefePokemonId) === Number(pk.id)
          }, `Slot ${Number(pk.slot) + 1}: ${pk.nome} (Nv ${fmt(pk.nivel)})${pk.ativo ? ' ★' : ''}`)))) : null),
      el('div', { class: 'rotina-toggles' },
        el('label', { class: 'rotina-chk' },
          el('input', {
            type: 'checkbox',
            checked: rt.torreAutoTrocar !== false,
            onchange: (ev) => mudarRotinasAuto(i, { torreAutoTrocar: ev.target.checked })
          }),
          el('span', {}, '🔄 Trocar Pokémon automaticamente por vantagem de tipo contra o mapa')),
        el('label', { class: 'rotina-chk' },
          el('input', {
            type: 'checkbox',
            checked: Boolean(rt.torreAutoEscolher),
            onchange: (ev) => mudarRotinasAuto(i, { torreAutoEscolher: ev.target.checked })
          }),
          el('span', {}, '🤖 Responder escolhas da Torre automaticamente')),
        el('label', { class: 'rotina-chk' },
          el('input', {
            type: 'checkbox',
            checked: Boolean(rt.torreAutoEntrar),
            onchange: (ev) => mudarRotinasAuto(i, { torreAutoEntrar: ev.target.checked })
          }),
          el('span', {}, '🚪 Entrar automaticamente 1×/dia quando tiver tokens'))),
      el('div', { class: 'rotina-acoes' },
        el('button', {
          type: 'button',
          class: 'tc-btn-acao',
          disabled: !on,
          onclick: async () => {
            await executarAcaoJogo(i, 'torreInfo', {}, 5000);
            setTimeout(desenharCaptura, 400);
          }
        }, '🔄 Atualizar Torre'),
        el('button', {
          type: 'button',
          class: 'tc-btn-acao destaque',
          disabled: !on || Boolean(torre),
          onclick: async () => {
            const r = await executarAcaoJogo(i, 'torreEntrar', { alvo: rt.torreAlvo || 20 }, 8000);
            if (r?.ok) {
              adicionarLog(i, { nivel: 'sucesso', msg: `🗼 [Torre] Entrou na Torre Eterna (alvo ${rt.torreAlvo || 20}).` });
              setTimeout(() => executarAcaoJogo(i, 'torreInfo', {}, 5000), 600);
            } else {
              adicionarLog(i, { nivel: 'aviso', msg: `🗼 [Torre] Não foi possível entrar: ${r?.motivo || 'verifique tokens/horário'}` });
            }
          }
        }, `🗼 Entrar na Torre (Alvo ${rt.torreAlvo || 20})`))),

    el('div', { class: 'rotina-card' },
      el('div', { class: 'rotina-topo' },
        el('div', {},
          el('h4', {}, '🎫 Passe Diário, Bosses & Safari'),
          el('small', { class: 'nota' }, `Tickets: Safari ${fmt(ext.itensEspeciais?.ticketSafari || 0)} · Místico ${fmt(ext.itensEspeciais?.ticketMistico || 0)}`))),
      el('div', { class: 'rotina-status-bloco' },
        el('div', { class: 'rotina-status-linha' }, el('b', {}, 'Passe Diário:'), el('span', {}, rotuloPasse))),
      el('div', { class: 'rotina-grid' },
        el('label', {}, 'Prêmio Boss',
          el('select', { onchange: (ev) => mudarRotinasAuto(i, { bossPremio: ev.target.value }) },
            el('option', { value: 'mega', selected: (rt.bossPremio || 'mega') === 'mega' }, 'Mega Stone'),
            el('option', { value: 'tm', selected: rt.bossPremio === 'tm' }, 'TM Disk'),
            el('option', { value: 'tickets', selected: rt.bossPremio === 'tickets' }, 'Tickets'),
            el('option', { value: 'any', selected: rt.bossPremio === 'any' }, 'Mais forte'))),
        el('label', {}, 'Reserva Safari',
          el('input', {
            type: 'number', min: '0', value: String(rt.safariReserva ?? 6),
            onchange: (ev) => mudarRotinasAuto(i, { safariReserva: Math.max(0, Number(ev.target.value) || 0) })
          }))),
      el('div', { class: 'rotina-toggles' },
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: rt.passeAuto !== false, onchange: (ev) => mudarRotinasAuto(i, { passeAuto: ev.target.checked }) }),
          el('span', {}, '🎫 Resgatar Passe Diário automático')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.bossAutoAtivo), onchange: (ev) => mudarRotinasAuto(i, { bossAutoAtivo: ev.target.checked }) }),
          el('span', {}, '👹 Auto-Boss (ativa o melhor liberado)')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.safariAutoAtivo), onchange: (ev) => mudarRotinasAuto(i, { safariAutoAtivo: ev.target.checked }) }),
          el('span', {}, '🌿 Entrar no Safari automaticamente (lotes ×6)')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.misticoAutoAtivo), onchange: (ev) => mudarRotinasAuto(i, { misticoAutoAtivo: ev.target.checked }) }),
          el('span', {}, '🌠 Entrar no Evento Místico e lançar bola')))),

    el('div', { class: 'rotina-card' },
      el('div', { class: 'rotina-topo' },
        el('div', {},
          el('h4', {}, '⚔️ Fila PvP, Raid & Showdown'),
          el('small', { class: 'nota' }, `PvP: ${pvpInf.na ? '🟢 Na fila' : 'Fora da fila'}${pvpInf.wins != null ? ` · ${pvpInf.wins}V / ${pvpInf.losses || 0}D` : ''}`))),
      el('div', { class: 'rotina-toggles' },
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.pvpAutoFila), onchange: (ev) => mudarRotinasAuto(i, { pvpAutoFila: ev.target.checked }) }),
          el('span', {}, '🥊 Manter na Fila PvP automática')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.pvpAutoTime), onchange: (ev) => mudarRotinasAuto(i, { pvpAutoTime: ev.target.checked }) }),
          el('span', {}, '🧩 Escalar melhores 5 no PvP automaticamente')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.raidAutoInscrever), onchange: (ev) => mudarRotinasAuto(i, { raidAutoInscrever: ev.target.checked }) }),
          el('span', {}, '🐉 Auto-inscrever + escalar Raid semanal')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.showdownAutoInscrever), onchange: (ev) => mudarRotinasAuto(i, { showdownAutoInscrever: ev.target.checked }) }),
          el('span', {}, '🏆 Auto-inscrever no Showdown (Nv ≥ 100)'))),
      el('div', { class: 'rotina-toggles', style: 'margin-top:4px; border-top: 1px solid var(--borda); padding-top:6px;' },
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.treinadorAtivarCasas), onchange: (ev) => mudarRotinasAuto(i, { treinadorAtivarCasas: ev.target.checked }) }),
          el('span', {}, '🏠 Treinador: ativar melhores Casas livres (até 5)')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.treinadorAutoEvoluir), onchange: (ev) => mudarRotinasAuto(i, { treinadorAutoEvoluir: ev.target.checked }) }),
          el('span', {}, '🧬 Treinador: auto-evoluir não-shiny sem pedra')),
        el('label', { class: 'rotina-chk' },
          el('input', { type: 'checkbox', checked: Boolean(rt.autoEstenderAnuncios), onchange: (ev) => mudarRotinasAuto(i, { autoEstenderAnuncios: ev.target.checked }) }),
          el('span', {}, '⏳ Mercado: estender anúncios próprios (< 6h)')))),

    el('div', { class: 'rotina-card', style: 'grid-column: 1 / -1;' },
      el('div', { class: 'rotina-topo' },
        el('div', {},
          el('h4', {}, '🧭 Modos de Objetivos & Fila /hunt'),
          el('small', { class: 'nota' }, 'Define uma fila sequencial de hunts ou objetivo automático (Pokédex / Bestiário) enquanto Top Catch e Farm Drops estiverem desligados.')),
        el('button', {
          type: 'button',
          class: 'tc-btn-acao',
          disabled: !on || !(e.huntSlug || e.tel?.huntSlug),
          onclick: () => {
            const slugAt = e.huntSlug || e.tel?.huntSlug;
            if (!slugAt) return;
            const nomeAt = d?.hunts?.find((h) => h.slug === slugAt)?.nome || slugAt;
            const novaFila = [...filaObj, { slug: slugAt, nome: nomeAt, metaTipo: 'tempo', metaValor: 30 }];
            mudarRotinasAuto(i, { objetivos: { ...obj, modo: 'fila', fila: novaFila } });
          }
        }, '➕ Adicionar Hunt Atual à Fila')),
      el('div', { class: 'rotina-grid' },
        el('label', {}, 'Modo de Objetivo',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { objetivos: { ...obj, modo: ev.target.value, idxAtual: 0, inicioEm: Date.now(), abatesBase: Number(e.tel?.abates || 0) } })
          },
          el('option', { value: 'off', selected: (obj.modo || 'off') === 'off' }, 'Desligado'),
          el('option', { value: 'fila', selected: obj.modo === 'fila' }, '📋 Fila Personalizada (/hunt)'),
          el('option', { value: 'pokedex', selected: obj.modo === 'pokedex' }, '📖 Completar Pokédex'),
          el('option', { value: 'bestiario', selected: obj.modo === 'bestiario' }, '📘 Avançar Bestiário'))),
        el('label', {}, 'Critério',
          el('select', {
            onchange: (ev) => mudarRotinasAuto(i, { objetivos: { ...obj, foco: ev.target.value } })
          },
          el('option', { value: 'xp', selected: (obj.foco || 'xp') === 'xp' }, 'Maior nível / XP'),
          el('option', { value: 'fast', selected: obj.foco === 'fast' }, 'Mais rápido (menor nível)'))),
        el('div', { style: 'display:flex; align-items:flex-end;' },
          el('button', {
            type: 'button',
            class: 'tc-btn-acao',
            disabled: !filaObj.length,
            onclick: () => mudarRotinasAuto(i, { objetivos: { ...obj, fila: [], idxAtual: 0 } })
          }, '🗑️ Limpar Fila'))),
      filaObj.length ? el('div', { class: 'rotina-objetivos-list' }, ...filaObj.map((it, idxIt) => el('div', { class: `rotina-obj-item${idxIt === (obj.idxAtual || 0) ? ' ativa' : ''}` },
        el('span', {}, `${idxIt + 1}. ${it.nome || it.slug}`),
        el('select', {
          onchange: (ev) => {
            const copia = filaObj.map((x, k) => (k === idxIt ? { ...x, metaTipo: ev.target.value } : x));
            mudarRotinasAuto(i, { objetivos: { ...obj, fila: copia } });
          }
        },
        el('option', { value: 'tempo', selected: it.metaTipo === 'tempo' }, 'Minutos'),
        el('option', { value: 'nivel', selected: it.metaTipo === 'nivel' }, 'Até Nv Poké'),
        el('option', { value: 'abates', selected: it.metaTipo === 'abates' }, 'Abates')),
        el('input', {
          type: 'number', min: '1', value: String(it.metaValor || 30), style: 'width:70px;',
          onchange: (ev) => {
            const copia = filaObj.map((x, k) => (k === idxIt ? { ...x, metaValor: Math.max(1, Number(ev.target.value) || 1) } : x));
            mudarRotinasAuto(i, { objetivos: { ...obj, fila: copia } });
          }
        }),
        el('button', {
          type: 'button', class: 'discreto', title: 'Remover da fila',
          onclick: () => {
            const copia = filaObj.filter((_, k) => k !== idxIt);
            mudarRotinasAuto(i, { objetivos: { ...obj, fila: copia, idxAtual: 0 } });
          }
        }, '✕')))) : el('small', { class: 'nota' }, 'Nenhuma hunt na fila ainda. Entre numa hunt no jogo e clique em "➕ Adicionar Hunt Atual à Fila".')));
}

// ==================================================================
// FARM DE DROPS NA OUTLAND (AUTO TIER + 4x/2x OU ALVO ESPECÍFICO)
// ==================================================================
async function alternarModoFarmDrops(i) {
  const cap = config.captura.contas[i];
  const fd = garantirFarmDropsConta(i);
  const estavaAtivo = Boolean(cap.ativo && cap.modo === 'farmDrops' && fd.ativo);
  const novoModo = estavaAtivo ? (cap.continuarAposCapturar ? 'sempre' : 'capturar') : 'farmDrops';
  const novoAtivo = estavaAtivo ? cap.ativo : true;
  if (novoModo === 'farmDrops') {
    pedirHunts(i);
  }
  await mudarCaptura(i, { ativo: novoAtivo, modo: novoModo });
}

async function mudarFarmDrops(i, parcial, redesenhar = true) {
  const fd = garantirFarmDropsConta(i);
  Object.assign(fd, parcial);
  if ('lancarBolas' in parcial) {
    enviarCaptura(i);
  }
  if (config?.captura?.contas?.[i]?.ativo && config?.captura?.contas?.[i]?.modo === 'farmDrops') {
    setTimeout(() => executarCicloFarmDrops(i), 120);
  }
  if (redesenhar) desenharCaptura(true);
  await salvarConfigCapturaSegura({ farmDrops: config.farmDrops });
}

function aoAtualizarStatusFarmDrops(i, dados, prevNivelTr) {
  const cap = config?.captura?.contas?.[i];
  if (!cap || !cap.ativo || cap.modo !== 'farmDrops') return;
  const novoNivel = Number(dados?.tel?.nivel) || 0;
  const d = hunts.dados[i];
  if (novoNivel > prevNivelTr && prevNivelTr > 0 && d?.outlandTiers && window.FarmDrops) {
    const antes = window.FarmDrops.maiorTierOutlandDisponivel(d.outlandTiers, prevNivelTr);
    const depois = window.FarmDrops.maiorTierOutlandDisponivel(d.outlandTiers, novoNivel);
    if (depois.desbloqueado && (!antes.desbloqueado || depois.atual.tier !== antes.atual.tier)) {
      adicionarLog(i, {
        nivel: 'sucesso',
        msg: `🎉 [Farm Drops] Nível ${fmt(novoNivel)} alcançado! ${depois.atual.rotulo} (×${depois.atual.mult} drops) desbloqueada!`
      });
      pedirHunts(i);
      executarCicloFarmDrops(i);
      return;
    }
  }
  const ativoUi = document.activeElement?.dataset?.fdBusca === '1';
  if (!ativoUi && $('#vista-captura')?.classList.contains('ativa') && capturaContaSelecionada === i) {
    desenharCaptura();
  }
}

async function executarCicloFarmDrops(i) {
  const c = contas[i];
  if (!c || !c.pronta || !c.estado || !c.estado.conectado || c.viajandoHunt || c.viajandoOutland) return;
  const cap = config?.captura?.contas?.[i];
  if (!cap || !cap.ativo || cap.modo !== 'farmDrops') return;
  const fd = garantirFarmDropsConta(i);
  fd.ativo = true;

  const d = hunts.dados[i];
  if (!d || !Array.isArray(d.hunts) || !d.hunts.length) {
    if (Date.now() - (hunts.pedidoEm[i] || 0) > 10_000) pedirHunts(i);
    return;
  }
  if (!window.FarmDrops) return;

  const estadoAtual = {
    nivel: Number(c.estado?.tel?.nivel ?? d.nivelTreinador) || 0,
    outlandTier: Number(c.estado?.tel?.outlandTier || d.outlandTier || d.outland?.tier) || 0,
    huntSlug: c.estado?.huntSlug || c.estado?.tel?.huntSlug || ''
  };
  const decisao = window.FarmDrops.escolherAlvoFarmDrops(d, fd, estadoAtual);

  if (!decisao.ok) {
    const agora = Date.now();
    if (!c._ultimoAvisoFd || agora - c._ultimoAvisoFd > 30_000) {
      c._ultimoAvisoFd = agora;
      adicionarLog(i, { nivel: 'aviso', msg: `⚠️ [Farm Drops] ${decisao.mensagem}` });
    }
    return;
  }

  const agora = Date.now();
  if (decisao.precisaMudarTier && (!c._ultimoTierFdEm || agora - c._ultimoTierFdEm > 6000)) {
    c.viajandoOutland = true;
    c._ultimoTierFdEm = agora;
    try {
      const rTier = await executarAcaoJogo(i, 'outlandTier', { tier: decisao.tierAlvo.tier }, 8000);
      if (rTier && rTier.ok) {
        if (c.estado?.tel) c.estado.tel.outlandTier = decisao.tierAlvo.tier;
        d.outlandTier = decisao.tierAlvo.tier;
        d.outland = { tier: decisao.tierAlvo.tier, rotulo: decisao.tierAlvo.rotulo, mult: decisao.tierAlvo.mult };
        adicionarLog(i, {
          nivel: 'sucesso',
          msg: `⬆️ [Farm Drops] Conta no Nv ${fmt(estadoAtual.nivel)} → mudou para ${decisao.tierAlvo.rotulo} (×${decisao.tierAlvo.mult} chance de drops)!`
        });
        if (c._ultimoTierNotificadoTg !== decisao.tierAlvo.tier) {
          c._ultimoTierNotificadoTg = decisao.tierAlvo.tier;
          window.notificarTelegramEvento?.(i, 'outlandTierUp', {
            rotulo: decisao.tierAlvo.rotulo,
            mult: decisao.tierAlvo.mult,
            nivel: estadoAtual.nivel
          });
        }
        setTimeout(() => pedirHunts(i), 500);
      } else {
        adicionarLog(i, {
          nivel: 'aviso',
          msg: `⚠️ [Farm Drops] Não conseguiu trocar para ${decisao.tierAlvo.rotulo}: ${rTier?.motivo || 'erro'}`
        });
      }
    } finally {
      c.viajandoOutland = false;
    }
  }

  if (decisao.precisaMudarHunt && decisao.hunt) {
    const rHunt = await viajarParaHuntComCura(i, decisao.hunt.slug);
    if (rHunt && rHunt.ok) {
      adicionarLog(i, {
        nivel: 'sucesso',
        msg: `💎 [Farm Drops] Farmando ${decisao.hunt.nome} (${decisao.hunt.ef.rotuloVantagem}) em ${decisao.tierAlvo.rotulo}.`
      });
    }
  }
}

function renderizarConfigFarmDrops(i, fd, d, on) {
  const listaOutland = window.FarmDrops && d ? window.FarmDrops.listarHuntsOutland(d, null, contas[i]?.estado?.tel?.nivel) : [];
  const buscaNorm = String(fd.busca || '').trim().toLowerCase();

  const criarLista = (termo) => {
    const q = String(termo || '').trim().toLowerCase();
    const filtradas = listaOutland.filter((h) => {
      if (!q) return true;
      const nomeHunt = String(h.nome || h.slug || '').toLowerCase();
      const nomesEspecies = (h.especies || []).map((e) => String(e.nome || '').toLowerCase()).join(' ');
      return nomeHunt.includes(q) || nomesEspecies.includes(q);
    });
    if (!d) {
      return [el('div', { class: 'vazio', style: 'padding: 12px;' }, on ? 'Carregando hunts da Outland…' : 'Conecte a conta para carregar os Pokémon da Outland.')];
    }
    if (!filtradas.length) {
      return [el('div', { class: 'vazio', style: 'padding: 12px;' }, q ? 'Nenhum Pokémon da Outland encontrado na busca.' : 'Nenhuma hunt da Outland disponível.')];
    }
    return filtradas.map((h) => {
      const ativoAlvo = fd.huntSlugAlvo === h.slug;
      const ef = h.ef;
      const clsEf = ef.tem4x ? 'vant-4x' : (ef.tem2x ? 'vant-2x' : 'vant-1x');
      return el('button', {
        type: 'button',
        class: `fd-alvo-item${ativoAlvo ? ' on' : ''}${!h.liberada ? ' travada' : ''}`,
        disabled: !h.liberada,
        title: h.liberada ? `${h.nome} · ${ef.rotuloVantagem} · ~${fmt(Math.round(ef.kph || 0))}/h` : `Libera no Nv ${fmt(h.nivel)}`,
        onclick: () => mudarFarmDrops(i, { preferencia: 'escolhido', huntSlugAlvo: h.slug, huntNomeAlvo: h.nome || h.slug })
      },
      spriteDaHunt(h, 'fd-alvo-sprite'),
      el('div', { class: 'fd-alvo-info' },
        el('div', { class: 'fd-alvo-nome' }, h.nome || h.slug),
        el('small', { class: 'fd-alvo-meta' }, h.liberada
          ? `Nv ${fmt(h.nivel)} · ~${fmt(Math.round(ef.kph || 0))} abates/h${ef.umHit ? ' · ⚠️ 1-hit' : ''}`
          : `🔒 Libera no Nv ${fmt(h.nivel)}`)),
      el('span', { class: `fd-badge-vant ${clsEf}` }, ef.rotuloVantagem));
    });
  };

  const listaWrap = el('div', { class: 'fd-lista-alvos' }, ...criarLista(buscaNorm));

  return el('div', { class: 'tc-config-painel-aberto fd-config-painel' },
    el('div', { class: 'tc-config-titulo' }, '⚙️ Estratégia Farm de Drops'),

    el('div', { class: 'fd-modo-alvo-grid' },
      el('button', {
        type: 'button',
        class: `fd-estrategia-btn${fd.preferencia !== 'escolhido' ? ' on' : ''}`,
        onclick: () => mudarFarmDrops(i, { preferencia: 'auto' })
      },
      el('strong', {}, '⚡ Automático (4× → 2×)'),
      el('small', {}, 'Prioriza Pokémon que apanha 4×; se não houver, vai em 2× com mais abates/h.')),
      el('button', {
        type: 'button',
        class: `fd-estrategia-btn${fd.preferencia === 'escolhido' ? ' on' : ''}`,
        onclick: () => mudarFarmDrops(i, { preferencia: 'escolhido' })
      },
      el('strong', {}, '🎯 Escolher Pokémon'),
      el('small', {}, fd.huntSlugAlvo ? `Alvo: ${fd.huntNomeAlvo || fd.huntSlugAlvo}` : 'Escolha abaixo um Pokémon fixo da Outland.'))),

    el('div', { class: 'fd-opcoes-toggles' },
      el('label', { class: 'tc-switch-label fd-toggle-row', title: 'Sobe automaticamente para Outland 6 → 7 → 8... assim que o treinador atingir o nível necessário' },
        el('div', { class: 'fd-toggle-txt' },
          el('strong', {}, '⬆️ Subir Outland ao upar de nível'),
          el('small', {}, 'Ex: ao chegar no Nv 1.800 ou 2.000, troca para a maior Outland liberada')),
        el('input', {
          type: 'checkbox',
          checked: fd.subirTierAuto !== false,
          onchange: (ev) => mudarFarmDrops(i, { subirTierAuto: ev.target.checked })
        })),
      el('label', { class: 'tc-switch-label fd-toggle-row', title: 'Se ligado, também lança a Pokébola selecionada à esquerda enquanto farma drops' },
        el('div', { class: 'fd-toggle-txt' },
          el('strong', {}, '⚾ Lançar Pokébolas durante o farm'),
          el('small', {}, fd.lancarBolas ? `Ativo (${NOMES_BOLA[config.captura.contas[i]?.ballId] || 'bola'})` : 'Desligado (foca 100% em abates e drops sem gastar bolas)')),
        el('input', {
          type: 'checkbox',
          checked: Boolean(fd.lancarBolas),
          onchange: (ev) => mudarFarmDrops(i, { lancarBolas: ev.target.checked })
        }))),

    el('div', { class: 'fd-seletor-bloco' + (fd.preferencia === 'escolhido' ? ' aberto' : '') },
      el('div', { class: 'fd-seletor-topo' },
        el('span', { class: 'rotulo' }, fd.preferencia === 'escolhido' ? 'Escolha o Pokémon da Outland' : 'Rotas da Outland (clique para fixar um alvo)'),
        el('input', {
          type: 'search',
          class: 'fd-busca-input',
          value: fd.busca || '',
          placeholder: '🔍 Filtrar pokémon na Outland…',
          'data-fd-busca': '1',
          oninput: (ev) => {
            const val = ev.target.value;
            fd.busca = val;
            salvar({ farmDrops: config.farmDrops });
            listaWrap.replaceChildren(...criarLista(val));
          }
        })),
      listaWrap));
}

function renderizarResumoFarmDrops(i, cfg, fd, on, d) {
  const c = contas[i];
  const tel = c?.estado?.tel || {};
  const nivelTr = Number(tel.nivel ?? d?.nivelTreinador) || 0;
  const outlandTierEstado = Number(tel.outlandTier || d?.outlandTier || d?.outland?.tier) || 0;
  const huntAtualSlug = c?.estado?.huntSlug || tel.huntSlug || '';

  const dec = window.FarmDrops
    ? window.FarmDrops.escolherAlvoFarmDrops(d || { hunts: [], nivelTreinador: nivelTr }, fd, {
        nivel: nivelTr,
        outlandTier: outlandTierEstado,
        huntSlug: huntAtualSlug
      })
    : null;

  const infoTier = dec?.infoTier || window.FarmDrops?.maiorTierOutlandDisponivel(d?.outlandTiers, nivelTr);
  const tierAlvo = dec?.tierAlvo || infoTier?.atual;
  const tierAtual = dec?.tierAtual;
  const proximo = infoTier?.proximo;
  const huntAlvo = dec?.hunt;
  const dropsSessao = tel.drops || {};

  const pct = infoTier?.progressoPct ?? 0;
  const textoProx = !infoTier?.desbloqueado
    ? `Libera ${tierAlvo?.rotulo || 'Outland 1'} no Nv ${fmt(infoTier?.proximo?.nivel || 150)} (faltam ${fmt(infoTier?.niveisRestantes || 0)} níveis)`
    : proximo
      ? `Próxima: ${proximo.rotulo} (×${proximo.mult} drops) no Nv ${fmt(proximo.nivel)} · faltam ${fmt(infoTier.niveisRestantes)} nv`
      : '🏆 Degrau máximo da Outland alcançado!';

  const diffTier = Boolean(dec?.precisaMudarTier && tierAtual && tierAlvo && tierAtual.tier !== tierAlvo.tier);
  const chances = dec?.chancesDrops;

  return el('div', { class: 'tc-painel-conta fd-painel-resumo' },
    el('div', { class: 'fd-tier-hero' },
      el('div', { class: 'fd-tier-topo' },
        el('div', {},
          el('div', { class: 'fd-tier-rotulo' }, 'Outland Máxima do Treinador'),
          el('div', { class: 'fd-tier-titulo' }, infoTier?.desbloqueado
            ? `💎 ${tierAlvo?.rotulo || 'Outland'} · ×${tierAlvo?.mult || 1} drops`
            : `🔒 Nv ${fmt(nivelTr)} / ${fmt(infoTier?.proximo?.nivel || 150)}`),
          nivelTr > 0 ? el('small', { class: 'fd-tier-sub' }, `Treinador Nv ${fmt(nivelTr)}${tierAtual ? ` · No jogo: ${tierAtual.rotulo}` : ''}`) : null),
        on ? el('button', {
          type: 'button',
          class: 'tc-btn-acao destaque',
          title: 'Forçar verificação de degrau e rota agora',
          onclick: () => {
            pedirHunts(i);
            executarCicloFarmDrops(i);
          }
        }, '🔄 Sincronizar') : null),
      diffTier ? el('div', { class: 'fd-alerta-upgrade' },
        `⬆️ Já liberou ${tierAlvo.rotulo}! ${cfg.ativo ? 'Trocando automaticamente…' : 'Ligue a conta para subir automaticamente.'}`) : null,
      el('div', { class: 'fd-prog-wrap' },
        el('div', { class: 'tc-barra-fina' },
          el('div', { class: 'tc-barra-fina-fill' + (!proximo ? ' completa' : ''), style: `width: ${pct}%` })),
        el('small', { class: 'fd-prog-txt' }, textoProx))),

    huntAlvo ? el('div', { class: 'fd-alvo-atual-card' },
      el('div', { class: 'fd-alvo-atual-topo' },
        spriteDaHunt(huntAlvo, 'fd-alvo-sprite-lg'),
        el('div', { class: 'fd-alvo-atual-dados' },
          el('div', { class: 'fd-alvo-atual-tag' }, fd.preferencia === 'escolhido' ? '🎯 Alvo Escolhido' : '⚡ Melhor Alvo Auto'),
          el('strong', {}, huntAlvo.nome || huntAlvo.slug),
          el('small', {}, `${huntAlvo.ef.rotuloVantagem} · ~${fmt(Math.round(huntAlvo.ef.kph || 0))} abates/h · ${huntAlvo.ef.segura ? '✅ Segura' : (huntAlvo.ef.umHit ? '⚠️ Risco 1-hit' : '⚠️ Sazonal')}`)),
        el('span', { class: `fd-badge-vant ${huntAlvo.ef.tem4x ? 'vant-4x' : (huntAlvo.ef.tem2x ? 'vant-2x' : 'vant-1x')}` }, huntAlvo.ef.rotuloVantagem)),
      chances ? el('div', { class: 'fd-chances-grid' },
        ...[chances.token, chances.chave, chances.shiny, chances.bike, chances.osso].map((cDrop) =>
          el('div', { class: 'fd-chance-pill', title: cDrop.umEm ? `1 a cada ${fmt(cDrop.umEm)} abates` : '' },
            el('span', { class: 'fd-chance-nome' }, cDrop.nome),
            el('b', {}, cDrop.horasPorDrop ? `~1 / ${cDrop.horasPorDrop}h` : (cDrop.umEm ? `1/${fmt(cDrop.umEm)}` : '—'))))) : null)
      : el('div', { class: 'tc-hunt-info' },
          el('span', { class: 'tc-hunt-nome' }, dec?.mensagem || (on ? 'Aguardando cálculo das hunts da Outland…' : 'Conecte a conta para calcular a melhor rota 4×/2×.'))),

    el('div', { class: 'fd-drops-sessao' },
      el('div', { class: 'fd-drops-sessao-tit' }, '📦 Drops Raros nesta Sessão'),
      el('div', { class: 'fd-drops-sessao-grid' },
        ...[
          ['Boss Tokens', dropsSessao.boss || 0],
          ['Frag. Chave', dropsSessao.chave || 0],
          ['Frag. Shiny Stone', dropsSessao.shinyStone || 0],
          ['Frag. Bicicleta', dropsSessao.bike || 0],
          ['Ovo Shiny', dropsSessao.ovoShiny || 0]
        ].map(([rot, val]) =>
          el('div', { class: 'fd-drop-sessao-item' },
            el('span', {}, rot),
            el('strong', { class: val > 0 ? 'ativo' : '' }, fmt(val)))))));
}

function montarCaptura() {
  if (!config) config = window.config || {};
  if (!config.captura || !Array.isArray(config.captura.contas) || config.captura.contas.length !== 4) {
    config.captura = { contas: [0, 1, 2, 3].map(() => ({ ativo: false, modo: 'capturar', ballId: 1 })) };
  }
  for (const c of config.captura.contas) {
    if (!c.reposicao) c.reposicao = REPOSICAO_PADRAO();
    else {
      if (!c.reposicao.bola) c.reposicao.bola = REPOSICAO_PADRAO().bola;
      if (!c.reposicao.pocao) c.reposicao.pocao = REPOSICAO_PADRAO().pocao;
      if (!c.reposicao.revive) c.reposicao.revive = REPOSICAO_PADRAO().revive;
    }
  }

  if (!config.topCatch || !Array.isArray(config.topCatch.contas) || config.topCatch.contas.length !== 4) {
    config.topCatch = { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
  }
  for (let i = 0; i < 4; i++) {
    if (!config.topCatch.contas[i]) config.topCatch.contas[i] = PADRAO_TOP_CATCH();
    else config.topCatch.contas[i] = { ...PADRAO_TOP_CATCH(), ...config.topCatch.contas[i] };
    verificarSemanaTopCatch(i);
    garantirFarmDropsConta(i);
    garantirRotinasConta(i);
    enviarRotinas(i);
  }

  const vistaCap = $('#vista-captura');
  if (vistaCap && !vistaCap.dataset.guardEventos) {
    vistaCap.dataset.guardEventos = '1';
    vistaCap.addEventListener('pointerdown', () => {
      capturaInteragindoAte = Date.now() + 450;
    }, true);
  }
  document.querySelector('.abas button[data-vista="captura"]')?.addEventListener('click', () => setTimeout(() => desenharCaptura(true), 0));
  desenharCaptura(true);
  iniciarLoopTopCatch();
}

window.hunts = hunts;
window.REGIOES_HUNT = REGIOES_HUNT;
window.NOME_REGIAO = NOME_REGIAO;
window.obterSemanaBRT = obterSemanaBRT;
window.REGIOES_PADRAO_TOP_CATCH = REGIOES_PADRAO_TOP_CATCH;
window.pedirHunts = pedirHunts;
window.receberHunts = receberHunts;
window.desenharHunts = desenharHunts;
window.desenharSessaoAoVivoHunts = desenharSessaoAoVivoHunts;
window.montarHunts = montarHunts;
window.aoLevelUp = aoLevelUp;
window.viajarParaHuntComCura = viajarParaHuntComCura;
window.desenharCaptura = desenharCaptura;
window.enviarCaptura = enviarCaptura;
window.enviarRotinas = enviarRotinas;
window.mudarCaptura = mudarCaptura;
window.aoCapturarPokemonTopCatch = aoCapturarPokemonTopCatch;
window.avaliarEfetividadeHuntTopCatch = avaliarEfetividadeHuntTopCatch;
window.montarCaptura = montarCaptura;
window.abrirModalTopCatch = abrirModalTopCatch;
window.aoAtualizarStatusFarmDrops = aoAtualizarStatusFarmDrops;
window.executarCicloFarmDrops = executarCicloFarmDrops;
window.executarCicloRotinas = executarCicloRotinas;
