// ------------------------------------------------------------------ 🎯 NEXO Captura: Hunts, Lançamento de Bolas, Top Catch e Celular
// Módulo de caça inteligente, farm de Top Catch semanal e sincronização com celular.

const hunts = { dados: [null, null, null, null], regiao: '', aberta: null };
const pokemonEscolhido = [null, null, null, null];

const REGIOES_HUNT = [
  ['kanto', 'Kanto', 1], ['outland', 'Outland', 150], ['johto', 'Johto', 200], ['hoenn', 'Hoenn', 500],
  ['sinnoh', 'Sinnoh', 1000], ['unova', 'Unova', 5000], ['kalos', 'Kalos', 10000], ['alola', 'Alola', 25000],
  ['galar', 'Galar', 40000], ['paldea', 'Paldea', 75000]
];
const NOME_REGIAO = Object.fromEntries(REGIOES_HUNT.map(([id, nome]) => [id, nome]));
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
  if (contaIdx == null && !hunts.dados[i]) $('#hunts-tabela')?.replaceChildren(el('p', { class: 'vazio' }, 'Calculando…'));
  const pkId = pokemonEscolhido[i];
  c.webview.send('central', { tipo: 'analisarHunts', pokemonId: pkId });
}

async function receberHunts(i, dados) {
  if (typeof window.carregarEspecies === 'function') await window.carregarEspecies();
  if (dados.erro) {
    if (Number($('#hunts-conta')?.value) === i) $('#hunts-tabela')?.replaceChildren(el('p', { class: 'vazio' }, `Não deu para calcular: ${dados.erro}`));
    return;
  }
  hunts.dados[i] = dados;
  celularSujo.hunts.add(i);
  if (Number($('#hunts-conta')?.value) === i) desenharHunts();
  if (config?.topCatch?.contas?.[i]?.ativo) {
    executarCicloTopCatch(i);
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

  let classe = 'card-sazonal';
  let mensagem = '';
  if (pkEhTipo) {
    classe += ' ativo-bonus';
    mensagem = `🌟 SUPER BÔNUS: ${pk.nome} é do Tipo do Dia! Causa 2× dano e toma apenas 25% do dano!`;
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

function desenharTop3Cards(topXp, topOuro, contaIdx, ctxSim = {}, gruposXp = {}) {
  const containerXp = $('#hunts-top-xp');
  const containerOuro = $('#hunts-top-ouro');
  if (!containerXp || !containerOuro) return;

  const renderCard = (h, tipoKPI) => {
    const pctRisco = Math.round(h.hitPctMax * 100);
    const seloRisco = h.umHit
      ? el('span', { class: 'badge-risco-perigo', title: 'Pode morrer em 1 golpe!' }, '⚠ 1-Hit')
      : pctRisco >= 50
        ? el('span', { class: 'badge-risco-medio', title: `Pior golpe tira ${pctRisco}% do HP` }, `▲ ${pctRisco}% HP`)
        : el('span', { class: 'badge-risco-seguro', title: `Pior golpe tira ${pctRisco}% do HP` }, `✓ ${pctRisco}% HP`);

    const seloTtk = el('span', { class: 'badge-ttk' }, `Mata em ${h.ttk}s`);

    let seloVant = null;
    if (h.tem4x) {
      seloVant = el('span', { class: 'badge-4x', title: h.vantagemRotulo || 'Fraqueza Dupla (4× Dano)' },
        h.pct4x >= 0.75 ? '💥 4× Dano' : `💥 4× (${Math.round(h.pct4x * 100)}%)`);
    } else if (h.pctSuperEfetivo >= 0.75) {
      seloVant = el('span', { class: 'badge-super-efetivo', title: h.vantagemRotulo || 'Super Efetivo (2× Dano)' }, '⚡ 2× Dano');
    }

    const seloSazonal = h.beneficioSazonal
      ? el('span', { class: 'badge-sazonal-beneficio', title: 'Seu Pokémon é do Tipo do Dia! Dano 2× e recebe 0.25× dano' }, '🌟 Tipo do Dia')
      : h.perigoSazonal
        ? el('span', { class: 'badge-sazonal-perigo', title: 'Monstro selvagem do Tipo do Dia! Dano 2× e recebe 0.25× dano' }, '⚠ Perigo Sazonal')
        : null;

    const seloImune = h.maxPctGolpesImunes >= 0.3
      ? el('span', { class: 'badge-risco-perigo', title: `${Math.round(h.maxPctGolpesImunes * 100)}% dos golpes do seu pokémon não fazem efeito neste monstro (imunidade elemental)` }, '⚠ Imune')
      : null;

    const xpBruto = h.xpPokemonBrutoH || Math.round(h.xpPokemonH / Math.max(1, (h.multXpPk || ctxSim?.multXpPk || 1)));
    const bonusPct = h.bonusXpPkPct ?? Math.round((Math.max(1, (h.multXpPk || ctxSim?.multXpPk || 1)) - 1) * 100);

    let blocoValores = null;
    if (tipoKPI === 'xp') {
      blocoValores = el('div', { class: 'card-top3-valores' },
        el('div', { class: 'top3-decomposicao-xp' },
          el('div', { class: 'decomposicao-item base' },
            el('span', { class: 'decomposicao-rotulo' }, 'XP Bruto (Base)'),
            el('b', { class: 'decomposicao-valor bruto' }, `${curto(xpBruto)}/h`)
          ),
          el('div', { class: 'decomposicao-operador' }, '+'),
          el('div', { class: 'decomposicao-item bonus' },
            el('span', { class: 'decomposicao-rotulo' }, 'Bônus Conta'),
            el('b', { class: 'decomposicao-valor bonus' }, `+${fmtPctBonus(bonusPct)}%`)
          ),
          el('div', { class: 'decomposicao-operador' }, '='),
          el('div', { class: 'decomposicao-item total' },
            el('span', { class: 'decomposicao-rotulo' }, 'XP Total Líquido'),
            el('b', { class: 'decomposicao-valor total' }, `+${curto(h.xpPokemonH)}/h`)
          )
        ),
        el('div', { class: 'top3-sub-metricas' },
          el('span', { class: 'sub-metrica' }, `${curtoMoeda(h.ouroLiquidoH)} líq/h`),
          el('span', { class: 'sub-metrica-div' }, '·'),
          el('span', { class: 'sub-metrica' }, `${fmt(h.kph)} abates/h`)
        )
      );
    } else {
      const ouroPorAbate = (h.kph > 0 && h.ouroBrutoH > 0) ? Math.round(h.ouroBrutoH / h.kph) : 0;
      blocoValores = el('div', { class: 'card-top3-valores' },
        el('div', { class: 'top3-kpi-ouro-wrap' },
          el('span', { class: 'top3-kpi ouro' }, `${h.ouroLiquidoH >= 0 ? '+' : ''}${curtoMoeda(h.ouroLiquidoH)} Líquido/h`),
          el('small', { class: 'destaque-sub' }, `~${fmt(ouroPorAbate)}/abate · Bruto: ${curtoMoeda(h.ouroBrutoH)} · Poções: -${curtoMoeda(h.custoPocoesH)}/h`)
        ),
        el('div', { class: 'top3-sub-metricas' },
          el('span', { class: 'sub-metrica' }, `${fmt(h.kph)} abates/h`),
          el('span', { class: 'sub-metrica-div' }, '·'),
          el('span', { class: 'sub-metrica' }, `+${curto(h.xpPokemonH)} XP/h`)
        )
      );
    }

    const btnIr = el('button', {
      class: 'btn-ir-hunt btn-ir-top3',
      title: `Viaja e posiciona a conta na hunt ${h.nome}`,
      onclick: (e) => {
        e.stopPropagation();
        if (confirm(`Deseja ir para a hunt ${h.nome} (Nv ${h.nivel})?`)) {
          viajarParaHuntComCura(contaIdx, h.slug);
        }
      }
    }, '🚀 Caçar Aqui');

    const alvoTexto = h.alvoNome ? `🎯 Alvo: ${h.alvoNome}` : '';

    return el('div', {
      class: `card-top3 clicavel ${h.slug === (hunts.aberta || '') ? 'aberta' : ''}`,
      title: 'Clique para ver a ficha completa de drops e monstros',
      onclick: () => { hunts.aberta = hunts.aberta === h.slug ? null : h.slug; desenharHunts(); }
    },
      spriteDaHunt(h, 'card-top3-sprite'),
      el('div', { class: 'card-top3-corpo' },
        el('div', { class: 'card-top3-nome' },
          el('span', {}, h.nome),
          h.liberada ? null : el('small', { class: 'vant imune' }, h.bloqueadaPorNivelPk ? 'nível alto' : 'bloqueada')
        ),
        el('div', { class: 'card-top3-meta' },
          el('span', {}, `${rotuloRegiao(h)} · Nv ${fmt(h.nivel)}`),
          alvoTexto ? el('span', { class: 'meta-alvo' }, alvoTexto) : null
        ),
        el('div', { class: 'top3-selos', style: 'margin-top: 4px;' }, seloTtk, seloRisco, seloVant, seloSazonal, seloImune)
      ),
      blocoValores,
      el('div', { class: 'card-top3-acao' }, btnIr)
    );
  };

  const {
    topXp4x = [], topXp2x = [], topXpGeral = [],
    topOuro4x = [], topOuro2x = [], topOuroGeral = []
  } = gruposXp || {};
  const temGrupos = topXp4x.length > 0 || topXp2x.length > 0 || topXpGeral.length > 0;

  const montarGrupos = (container, listaGeral, lista4x, lista2x, fallbackLista, tipoKPI, textos) => {
    const blocos = [];
    const addGrupo = (titulo, sub, lista, classeGrupo) => {
      blocos.push(
        el('div', { class: `hunts-xp-grupo ${classeGrupo || ''}` },
          el('div', { class: 'hunts-xp-grupo-topo' },
            el('strong', {}, titulo),
            sub ? el('small', {}, sub) : null
          ),
          lista.length
            ? el('div', { class: 'hunts-xp-grupo-lista' }, ...lista.map((h) => renderCard(h, tipoKPI)))
            : el('p', { class: 'vazio', style: 'margin: 4px 0;' }, 'Nenhuma rota segura encontrada neste tier.')
        )
      );
    };
    addGrupo(textos.geralTitulo, textos.geralSub, listaGeral.length ? listaGeral : fallbackLista, 'geral');
    addGrupo(textos.t4xTitulo, textos.t4xSub, lista4x, 'tier4x');
    addGrupo(textos.t2xTitulo, textos.t2xSub, lista2x, 'tier2x');
    container.replaceChildren(...blocos);
  };

  if (temGrupos) {
    montarGrupos(containerXp, topXpGeral, topXp4x, topXp2x, topXp, 'xp', {
      geralTitulo: '🏆 Top 3 Geral para XP (Maior XP/h entre as 6)',
      geralSub: 'Combina as melhores 4× e 2× ordenadas por maior XP/h real',
      t4xTitulo: '💥 Top 3 Rotas 4× (Fraqueza Dupla)',
      t4xSub: 'Abate mais rápido · dano amplificado 5,5×',
      t2xTitulo: '⚡ Top 3 Rotas 2× (Super Efetivo)',
      t2xSub: 'Ótima opção acima do Nv 1000 quando há mais XP bruto'
    });
  } else if (topXp.length) {
    containerXp.replaceChildren(...topXp.map((h) => renderCard(h, 'xp')));
  } else {
    containerXp.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt segura encontrada.'));
  }

  const temGruposOuro = topOuro4x.length > 0 || topOuro2x.length > 0 || topOuroGeral.length > 0;
  if (temGruposOuro) {
    montarGrupos(containerOuro, topOuroGeral, topOuro4x, topOuro2x, topOuro, 'ouro', {
      geralTitulo: '💰 Top 3 Geral para Ouro (Maior Lucro Líquido/h)',
      geralSub: 'Ordenado pelo maior lucro líquido real (ouro por abate × abates/h − poções)',
      t4xTitulo: '💥 Top 3 Rotas 4× para Ouro',
      t4xSub: 'Abate mais rápido · dano amplificado 5,5×',
      t2xTitulo: '⚡ Top 3 Rotas 2× para Ouro',
      t2xSub: 'Hunts mais altas onde o ouro por abate compensa o 2×'
    });
  } else if (topOuro.length) {
    containerOuro.replaceChildren(...topOuro.map((h) => renderCard(h, 'ouro')));
  } else {
    containerOuro.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt rentável encontrada.'));
  }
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

function desenharTabelaTodasHunts(simuladas, d, pk, contaIdx) {
  if ($('#hunts-todas-conteudo')?.hidden) return;
  const ordem = $('#hunts-ordem')?.value || 'xpPokemonH';
  const regiao = hunts.regiao;
  const nivelMin = Number($('#hunts-nivel-min')?.value) || 0;
  const nivelMax = Number($('#hunts-nivel-max')?.value) || 0;
  const busca = $('#hunts-busca')?.value.trim().toLowerCase() || '';
  const soLiberadas = $('#hunts-liberadas')?.checked !== false;
  const so4x = Boolean($('#hunts-so-4x')?.checked);
  const semRisco = $('#hunts-sem-risco')?.checked !== false;
  const evitarSazonal = $('#hunts-evitar-sazonal')?.checked !== false;

  const linhas = simuladas
    .filter((h) => (!soLiberadas || h.liberada) &&
      (!so4x || h.tem4x) &&
      (!regiao || regiaoDaHunt(h) === regiao) &&
      (!nivelMin || h.nivel >= nivelMin) &&
      (!nivelMax || h.nivel <= nivelMax) &&
      (!semRisco || (!h.umHit && (h.hitPctMax || 0) < 0.65)) &&
      (!evitarSazonal || !h.perigoSazonal) &&
      (!busca || h.nome.toLowerCase().includes(busca)))
    .sort((a, b) => {
      if (ordem === 'ttk') return (a.ttk ?? 999) - (b.ttk ?? 999);
      if (ordem === 'vantagem') {
        return (b.tem4x ? 1 : 0) - (a.tem4x ? 1 : 0) ||
          (b.pct4x ?? 0) - (a.pct4x ?? 0) ||
          (b.vantagem ?? 0) - (a.vantagem ?? 0) ||
          (b.scoreXp ?? 0) - (a.scoreXp ?? 0) ||
          (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0);
      }
      if (ordem === 'xpPokemonH') {
        return (b.scoreXp ?? b.xpPokemonH) - (a.scoreXp ?? a.xpPokemonH) || (b.xpPokemonH ?? 0) - (a.xpPokemonH ?? 0);
      }
      return (b[ordem] ?? -1) - (a[ordem] ?? -1);
    });

  const infoEl = $('#hunts-info');
  if (infoEl) {
    infoEl.textContent = [
      `Treinador Nv ${fmt(d.nivelTreinador)}`,
      pk ? `avaliando ${pk.nome} Nv ${fmt(pk.nivel)} (${(pk.tipos || []).join('/')})` : null,
      `${fmt(linhas.length)} hunts encontradas`
    ].filter(Boolean).join(' · ');
  }

  desenharRegioesHunt(simuladas);

  const tabela = $('#hunts-tabela');
  if (!tabela) return;

  if (!linhas.length) {
    tabela.replaceChildren(el('p', { class: 'vazio' }, 'Nenhuma hunt com esses filtros.'));
    return;
  }

  tabela.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {},
      el('th', {}, '#'), el('th', {}, 'Hunt'), el('th', {}, 'Região'), el('th', {}, 'Nv'),
      el('th', {}, 'Vantagem'),
      el('th', {}, 'XP pokémon/h'), el('th', {}, 'Ouro Líquido/h'), el('th', {}, 'Mata em (TTK)'),
      el('th', {}, 'Abates/h'), el('th', {}, 'Risco'), el('th', {}, 'Ação'))),
    el('tbody', {}, ...linhas.slice(0, 150).flatMap((h, n) => {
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
        ? el('span', { class: 'badge-risco-perigo', style: 'margin-left: 4px;', title: `${Math.round(h.maxPctGolpesImunes * 100)}% dos golpes do seu pokémon não fazem efeito neste monstro (imunidade elemental)` }, '⚠ Imune')
        : null;

      const btnIr = el('button', {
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
          tcBadge = el('span', { class: 'tc-badge-tabela concluida', title: 'Todos os pokémons desta hunt foram capturados no Top Catch esta semana' }, '🏆 100%');
        } else {
          tcBadge = el('span', { class: 'tc-badge-tabela', title: `Top Catch: faltam ${faltam.map((x) => x.nome).join(', ')}` }, `🏆 ${pegos}/${h.especies.length}`);
        }
      }

      return [
        el('tr', {
          class: (h.slug === (d.atualSlug || '') ? 'atual ' : '') + 'clicavel' + (hunts.aberta === h.slug ? ' aberta' : ''),
          title: 'Clique para ver drops e detalhes',
          onclick: () => { hunts.aberta = hunts.aberta === h.slug ? null : h.slug; desenharHunts(); }
        },
          el('td', {}, String(n + 1)),
          el('td', { class: 'item' }, spriteDaHunt(h, 'ico-hunt'), h.nome, tcBadge, h.slug === (d.atualSlug || '') ? el('small', {}, ' · atual') : null),
          el('td', {}, rotuloRegiao(h)),
          el('td', {}, fmt(h.nivel), h.bloqueadaPorNivelPk ? el('small', { class: 'vant fraca', title: `Requer Pokémon Nv ${fmt(h.nivel)} (seu está Nv ${fmt(pk.nivel)})` }, ' · Nv Alto') : null),
          el('td', {}, badgeVant, badgeImune),
          el('td', { class: 'calc' }, curto(h.xpPokemonH)),
          el('td', { class: (h.ouroLiquidoH || 0) > 0 ? 'calc' : 'vant fraca' }, curto(h.ouroLiquidoH)),
          el('td', {}, `${h.ttk}s`),
          el('td', {}, fmt(h.kph)),
          el('td', {}, seloRisco),
          el('td', {}, btnIr)
        ),
        hunts.aberta === h.slug ? el('tr', { class: 'ficha-linha' }, el('td', { colspan: '11' }, fichaHunt(h, d))) : null
      ].filter(Boolean);
    }))));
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
    ? el('span', { class: 'tag-stats-modo reais', title: 'Calculando com os atributos reais do seu pokémon (incluindo treino, refino e IVs)' }, '✨ Atributos Reais do seu Pokémon')
    : el('span', { class: 'tag-stats-modo base', title: 'Calculando com os stats base da espécie' }, '📊 Stats Base da Espécie');

  bar.replaceChildren(
    el('div', { class: 'stats-bar-info' },
      el('span', { class: 'stats-bar-nome' }, `${pk.nome} (Nv ${fmt(pk.nivel)})`),
      tagModo
    ),
    el('div', { class: 'stats-bar-itens' },
      el('span', { class: 'stat-chip' }, `⚔️ Atk ${fmt(pkStats.atk)}`),
      el('span', { class: 'stat-chip' }, `🔮 Sp.Atk ${fmt(pkStats.spAtk)}`),
      el('span', { class: 'stat-chip' }, `🛡️ Def ${fmt(pkStats.def)}`),
      el('span', { class: 'stat-chip' }, `🛡️ Sp.Def ${fmt(pkStats.spDef)}`),
      el('span', { class: 'stat-chip' }, `⚡ Spd ${fmt(pkStats.speed)}`),
      el('span', { class: 'stat-chip hp' }, `❤️ HP Combate ${fmt(pkStats.hpCombate)}`)
    )
  );
}

function desenharHunts() {
  if (!$('#vista-hunts')?.classList.contains('ativa')) return;
  const i = Number($('#hunts-conta')?.value) || 0;
  const d = hunts.dados[i];
  if (!d) return;
  const pk = preencherPokemons(i, d);
  if (!pk) return;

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
    huntAtualSlug: (d.hunts.find((h) => h.atual) || {}).slug || ''
  };

  const simuladas = window.PokemonHuntCalc ? window.PokemonHuntCalc.simularTodasHunts(pk, d.hunts, ctxSim) : d.hunts;
  const pkStats = window.PokemonHuntCalc ? window.PokemonHuntCalc.calcularStatsNivel(pk) : null;

  desenharStatsPokemon(pk, pkStats);
  desenharCardSazonal(ctxSim.diaSazonal, pk);

  if (window.PokemonHuntCalc) {
    const { topXp, topOuro, topXp4x, topXp2x, topXpGeral, topOuro4x, topOuro2x, topOuroGeral } = window.PokemonHuntCalc.obterRecomendacoesTop(simuladas);
    desenharTop3Cards(topXp, topOuro, i, ctxSim, { topXp4x, topXp2x, topXpGeral, topOuro4x, topOuro2x, topOuroGeral });
    const outlandRecs = typeof window.PokemonHuntCalc.obterRecomendacoesOutland === 'function'
      ? window.PokemonHuntCalc.obterRecomendacoesOutland(simuladas, {
          outlandMult: d.outland?.mult || 1,
          farmEventoPct: ctxSim.farmEventoPct
        })
      : { topOutlandGeral: [] };
    desenharTopOutland(outlandRecs, i, ctxSim, d);
    desenharCardHuntAtual(d, pk, i, ctxSim, topXpGeral?.length ? topXpGeral : topXp, topOuro);
  }

  if (!$('#hunts-painel-xp')?.hidden) {
    desenharTrilha(simuladas, d, pk, i, ctxSim);
  }
  desenharTabelaTodasHunts(simuladas, d, pk, i);
}

function desenharRegioesHunt(todas) {
  const conta = {};
  for (const h of todas) { const r = regiaoDaHunt(h); conta[r] = (conta[r] || 0) + 1; }
  const regioesEl = $('#hunts-regioes');
  if (!regioesEl) return;
  regioesEl.replaceChildren(
    el('button', { class: 'cat' + (!hunts.regiao ? ' on' : ''), onclick: () => { hunts.regiao = ''; desenharHunts(); } }, 'Todas'),
    ...REGIOES_HUNT.filter(([id]) => conta[id]).map(([id, nome, nivel]) =>
      el('button', { class: 'cat' + (hunts.regiao === id ? ' on' : ''), title: `Abre no Nv ${fmt(nivel)}`, onclick: () => { hunts.regiao = id; desenharHunts(); } },
        nome, el('small', {}, ` ${conta[id]}`))));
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

function montarHunts() {
  if (!config) config = window.config || {};
  const sel = $('#hunts-conta');
  if (!sel) return;
  sel.replaceChildren(...(config?.contas || []).map((c, i) => el('option', { value: String(i) }, c.nome || `Conta ${i + 1}`)));
  sel.addEventListener('change', () => { if (hunts.dados[Number(sel.value)]) desenharHunts(); pedirHunts(); });
  $('#hunts-pokemon')?.addEventListener('change', (e) => {
    pokemonEscolhido[Number(sel.value) || 0] = Number(e.target.value) || e.target.value;
    desenharHunts();
    pedirHunts();
  });
  $('#hunts-atualizar')?.addEventListener('click', () => pedirHunts());
  for (const id of ['#hunts-ordem', '#hunts-liberadas', '#hunts-so-4x', '#hunts-sem-risco', '#hunts-evitar-sazonal', '#hunts-nivel-min', '#hunts-nivel-max']) {
    const elId = $(id);
    if (elId) elId.addEventListener('change', desenharHunts);
  }
  $('#hunts-busca')?.addEventListener('input', desenharHunts);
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
  $('#hunts-toggle-todas')?.addEventListener('click', () => {
    const conteudo = $('#hunts-todas-conteudo');
    const seta = $('#hunts-toggle-todas .seta-toggle');
    if (!conteudo) return;
    const aberto = !conteudo.hidden;
    conteudo.hidden = aberto;
    if (seta) seta.textContent = aberto ? '▼' : '▲';
    if (!aberto) desenharHunts();
  });
  document.querySelectorAll('#hunts-subabas-nav .mercado-subaba-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const alvo = btn.dataset.huntsAba || 'xp';
      document.querySelectorAll('#hunts-subabas-nav .mercado-subaba-btn').forEach((b) => {
        b.classList.toggle('ativa', b === btn);
      });
      for (const id of ['xp', 'ouro', 'outland']) {
        const painel = $(`#hunts-painel-${id}`);
        if (painel) painel.hidden = id !== alvo;
      }
      if (alvo === 'xp') desenharHunts();
    });
  });
  document.querySelector('.abas button[data-vista="hunts"]')?.addEventListener('click', () => {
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
  const c = contas[i];
  if (c && c.pronta && cfg) {
    c.webview.send('central', {
      tipo: 'captura',
      ativo: cfg.ativo,
      modo: cfg.modo,
      ballId: cfg.ballId,
      reposicao: cfg.reposicao || REPOSICAO_PADRAO()
    });
  }
}

async function mudarCaptura(i, parcial) {
  config.captura.contas[i] = { ...config.captura.contas[i], ...parcial };
  if ('ativo' in parcial && config.captura.contas[i].modo === 'topCatch') {
    config.topCatch = config.topCatch || { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
    config.topCatch.contas[i] = config.topCatch.contas[i] || PADRAO_TOP_CATCH();
    config.topCatch.contas[i].ativo = Boolean(parcial.ativo);
    if (parcial.ativo) {
      config.topCatch.contas[i].huntInicioEm = Date.now();
      config.topCatch.contas[i].huntsPularTemp = [];
      setTimeout(() => executarCicloTopCatch(i), 150);
    }
    await salvar({ topCatch: config.topCatch });
  }
  await salvar({ captura: config.captura });
  enviarCaptura(i);
  desenharCaptura();
}

function textoCaptura(cfg, e, cap, i = 0) {
  const on = Boolean(e.conectado);
  if (cfg.ativo && !on) return { classe: '', txt: ['Pausado: a conta está desconectada.'] };
  if (!on) return { classe: '', txt: ['Conta desconectada'] };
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
      linha('revive', 'Revive', '💊'))
  );
}

function desenharCaptura() {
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
  const foco = document.activeElement;
  if (foco && grade.contains(foco) && foco.classList.contains('rep-num')) return;

  const listaContas = (Array.isArray(contas) && contas.length) ? contas : [0, 1, 2, 3].map(() => ({ estado: {} }));
  const iconesBola = typeof ICONE_BOLA !== 'undefined' ? ICONE_BOLA : {};

  grade.replaceChildren(...listaContas.map((c, i) => {
    try {
      const cfg = config.captura.contas[i] || { ativo: false, modo: 'capturar', ballId: 1, reposicao: REPOSICAO_PADRAO() };
      const tc = config?.topCatch?.contas?.[i] || PADRAO_TOP_CATCH();
      const e = c?.estado || {};
      const t = e.tel || {};
      const cap = e.captura || {};
      const on = Boolean(e.conectado);
      const nome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
      const bolas = cap.bolas || {};
      const ids = Object.keys(NOMES_BOLA).map(Number).filter((id) => (bolas[id] || 0) > 0 || id === cfg.ballId || id === cfg.reposicao?.bola?.id);
      const status = textoCaptura(cfg, e, cap, i);
      const d = hunts.dados[i];

      return el('div', { class: 'cap' + (on ? '' : ' off') + (cfg.modo === 'topCatch' ? ' modo-top-catch' : '') },
        el('div', { class: 'cap-topo' },
          el('div', { class: 'avatar' }, (t.nick || nome).charAt(0).toUpperCase()),
          el('b', {}, t.nick || nome),
          el('span', { class: 'status ' + (on ? 'on' : 'off') }, on ? 'Online' : 'Offline'),
          el('span', { class: 'selo-nv' }, nome),
          el('label', { class: 'direita' }, cfg.ativo ? 'Ligado' : 'Desligado',
            el('button', {
              class: 'chave' + (cfg.ativo ? ' on' : ''), role: 'switch', 'aria-checked': String(cfg.ativo), title: cfg.ativo ? 'Desligar nesta conta' : 'Ligar nesta conta',
              onclick: () => mudarCaptura(i, { ativo: !cfg.ativo })
            }))),
        cap.vip ? el('div', { class: 'aviso-vip' }, el('b', {}, 'Esta conta tem VIP. '), 'Lançamento automático do jogo em vigor.') : null,
        el('div', { class: 'cap-secao-modos' },
          el('div', { class: 'rotulo' }, 'Modo de Captura'),
          el('div', { class: 'modos' },
            el('button', { class: cfg.modo === 'capturar' ? 'on' : '', title: 'Desliga sozinho na primeira captura', onclick: () => mudarCaptura(i, { modo: 'capturar' }) }, 'Jogar até capturar'),
            el('button', { class: cfg.modo === 'sempre' ? 'on' : '', title: 'Continua lançando até você desligar', onclick: () => mudarCaptura(i, { modo: 'sempre' }) }, 'Jogar pra sempre'),
            el('button', { class: 'btn-modo-tc' + (cfg.modo === 'topCatch' ? ' on' : ''), title: 'Farm automático do Top Catch: caça 1 de cada espécie rota por rota', onclick: () => alternarModoTopCatch(i) }, '🏆 Farm Top Catch'))),
        el('div', { class: 'cap-secao-bolas' },
          el('div', { class: 'rotulo' }, 'Bola para Lançamento nos Caídos'),
          el('div', { class: 'bolas' }, ...(ids.length ? ids : [1]).map((id) => {
            const q = bolas[id] || 0;
            return el('button', {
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
        cfg.modo === 'topCatch' ? renderizarCardTopCatch(i, cfg, tc, on, d) : null,
        linhasReposicao(i, cfg, cap, on),
        el('div', { class: 'cap-rodape ' + status.classe }, el('span', { class: 'ponto' }), ...status.txt));
    } catch (err) {
      console.error('[captura] Erro ao renderizar conta', i, err);
      return el('div', { class: 'cap off' },
        el('div', { class: 'cap-topo' }, el('b', {}, `Conta ${i + 1}`)),
        el('p', { class: 'vazio' }, `Erro ao carregar cartão de captura: ${err?.message || err}`));
    }
  }));
}

async function alternarModoTopCatch(i) {
  const cap = config.captura.contas[i];
  const eraTc = cap.modo === 'topCatch';
  const novoModo = eraTc ? 'capturar' : 'topCatch';
  config.topCatch = config.topCatch || { contas: [0, 1, 2, 3].map(() => PADRAO_TOP_CATCH()) };
  config.topCatch.contas[i] = config.topCatch.contas[i] || PADRAO_TOP_CATCH();
  config.topCatch.contas[i].ativo = cap.ativo && novoModo === 'topCatch';
  if (novoModo === 'topCatch') {
    verificarSemanaTopCatch(i);
    pedirHunts(i);
    if (cap.ativo) {
      config.topCatch.contas[i].huntInicioEm = Date.now();
      config.topCatch.contas[i].huntsPularTemp = [];
      setTimeout(() => executarCicloTopCatch(i), 200);
    }
  }
  await salvar({ topCatch: config.topCatch });
  await mudarCaptura(i, { modo: novoModo });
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
        const d = hunts.dados[i];
        const slugAtual = dados.huntSlug || contas[i]?.estado?.huntSlug || contas[i]?.estado?.hunt || '';
        const huntAtual = d?.hunts?.find((h) => h.slug === slugAtual || (dados.huntNome && h.nome === dados.huntNome));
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
  } else if (tc._emCacaShiny) {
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
  const infoAtual = huntsComStatus.find((x) => x.slug === huntAtualSlug);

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

  if (infoAtual && !infoAtual.completa && !estourouTempo) {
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

if (typeof window !== 'undefined' && !window.__tcWatchdog) {
  window.__tcWatchdog = setInterval(() => {
    for (let i = 0; i < 4; i++) {
      const cap = config?.captura?.contas?.[i];
      const tc = config?.topCatch?.contas?.[i];
      if (tc?.ativo && cap?.ativo && cap?.modo === 'topCatch') {
        executarCicloTopCatch(i);
      }
    }
  }, 10_000);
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

    el('div', { class: 'tc-hunt-info' },
      el('span', { class: 'tc-hunt-nome' }, huntObj ? `📍 ${huntObj.nome || huntAtualSlug}` : `📍 ${huntAtualSlug || 'Sem hunt'}`),
      tempoHuntStr ? el('span', { class: 'tc-hunt-tempo' }, tempoHuntStr) : null,
      faltantesHuntTexto ? el('div', { class: 'tc-hunt-faltantes' }, faltantesHuntTexto) : null),

    pilulasRegioes.length ? el('div', { class: 'tc-regioes-linha' }, ...pilulasRegioes) : null,
    renderizarConfigTopCatch(i, tc)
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

  const grade = $('#captura-grade');
  const detAntes = grade?.querySelector(`.cap:nth-child(${i + 1}) .tc-detalhes-config`);
  const aberto = detAntes ? detAntes.open : Boolean(tcConfigAberto[i]);
  tcConfigAberto[i] = aberto;

  const det = el('details', {
    class: 'tc-detalhes-config',
    open: aberto,
    ontoggle: (e) => { tcConfigAberto[i] = e.target.open; }
  },
    el('summary', { class: 'tc-summary-config' }, '⚙️ Opções do Top Catch'),
    el('div', { class: 'tc-config-corpo' },
      el('div', { class: 'tc-config-grupo' },
        el('b', {}, 'Regiões para Farmar:'),
        el('div', { class: 'tc-grid-regioes' },
          ...REGIOES_OPCOES.map(([id, nome]) => chkRegiao(id, nome)))),

      el('div', { class: 'tc-config-grupo linha' },
        el('label', {}, 'Tempo máx. por rota: ',
          el('select', {
            value: String(tempoAtual),
            onchange: (e) => mudarTc({ tempoMaximoHuntMin: Number(e.target.value) })
          },
            el('option', { value: '5', selected: tempoAtual === 5 }, '5 minutos'),
            el('option', { value: '10', selected: tempoAtual === 10 }, '10 minutos'),
            el('option', { value: '15', selected: tempoAtual === 15 }, '15 minutos'),
            el('option', { value: '30', selected: tempoAtual === 30 }, '30 minutos'),
            el('option', { value: '0', selected: tempoAtual === 0 }, 'Sem limite')))),

      el('div', { class: 'tc-config-grupo linha' },
        el('label', {}, 'Avançar rota: ',
          el('select', {
            value: modoAvanco,
            onchange: (e) => mudarTc({ avancarAoCapturar: e.target.value })
          },
            el('option', { value: 'huntCompleta', selected: modoAvanco === 'huntCompleta' }, 'Quando pegar todos da rota'),
            el('option', { value: 'cadaCaptura', selected: modoAvanco === 'cadaCaptura' }, 'A cada 1 captura nova')))),

      el('div', { class: 'tc-config-grupo' },
        el('label', { class: 'tc-label-regiao', style: 'margin-bottom: 4px;' },
          el('input', {
            type: 'checkbox',
            checked: Boolean(tc.shinyAlvoAtivo),
            onchange: (e) => mudarTc({ shinyAlvoAtivo: e.target.checked })
          }),
          '✨ Pausar Top Catch no Buff Shiny e caçar:'),
        (() => {
          const alvos = listarAlvosShinyConta(i);
          const rotuloAlvo = (a) => `${a.nome} — ${a.huntNome} (Nv ${a.nivel})`;
          const datalistId = `tc-alvos-shiny-${i}`;
          const valorInicial = tc.shinyAlvoNome
            ? (tc.shinyAlvoHuntNome ? `${tc.shinyAlvoNome} — ${tc.shinyAlvoHuntNome}` : tc.shinyAlvoNome)
            : '';
          const statusEl = el('small', {
            style: 'display:block; margin-top:4px; font-size:11px; color: var(--texto-suave);'
          }, tc.shinyAlvoHuntSlug
            ? `🎯 Alvo: ${tc.shinyAlvoNome} (${tc.shinyAlvoHuntNome})`
            : (alvos.length ? 'Digite o nome do Pokémon (ex: Slakoth)' : 'Conecte a conta para carregar os mapas'));

          const buscarAlvo = (texto) => {
            const q = String(texto || '').trim().toLowerCase();
            if (!q) return null;
            return alvos.find((a) => rotuloAlvo(a).toLowerCase() === q)
              || alvos.find((a) => `${a.nome} — ${a.huntNome}`.toLowerCase() === q)
              || alvos.find((a) => a.nome.toLowerCase() === q)
              || alvos.find((a) => a.nome.toLowerCase().startsWith(q))
              || alvos.find((a) => a.nome.toLowerCase().includes(q));
          };

          const aplicarTexto = (texto, redesenhar = false) => {
            const q = String(texto || '').trim();
            if (!q) {
              statusEl.textContent = alvos.length ? 'Digite o nome do Pokémon (ex: Slakoth)' : 'Conecte a conta para carregar os mapas';
              config.topCatch.contas[i] = {
                ...config.topCatch.contas[i],
                shinyAlvoPokeId: 0, shinyAlvoNome: '', shinyAlvoHuntSlug: '', shinyAlvoHuntNome: ''
              };
              salvar({ topCatch: config.topCatch });
              if (redesenhar) desenharCaptura();
              return;
            }
            const sel = buscarAlvo(q);
            if (!sel) {
              statusEl.textContent = `⚠️ "${q}" não encontrado nas hunts liberadas`;
              return;
            }
            statusEl.textContent = `🎯 Alvo: ${sel.nome} (${sel.huntNome} · Nv ${sel.nivel})`;
            config.topCatch.contas[i] = {
              ...config.topCatch.contas[i],
              shinyAlvoPokeId: sel.pokeId,
              shinyAlvoNome: sel.nome,
              shinyAlvoHuntSlug: sel.huntSlug,
              shinyAlvoHuntNome: sel.huntNome
            };
            salvar({ topCatch: config.topCatch });
            if (redesenhar) desenharCaptura();
          };

          return el('div', {},
            el('input', {
              type: 'text',
              list: datalistId,
              value: valorInicial,
              placeholder: alvos.length ? 'Digite o nome do Pokémon (ex: Slakoth)...' : 'Conecte a conta para carregar...',
              style: 'width: 100%; box-sizing: border-box;',
              oninput: (e) => aplicarTexto(e.target.value, false),
              onchange: (e) => aplicarTexto(e.target.value, true)
            }),
            el('datalist', { id: datalistId },
              ...alvos.map((a) => el('option', { value: rotuloAlvo(a) }))),
            statusEl
          );
        })()),

      el('div', { class: 'tc-config-grupo rodape-config' },
        el('button', {
          class: 'tc-btn-zerar',
          title: 'Zerar o placar da semana nesta conta',
          onclick: () => zerarSemanaTopCatch(i)
        }, '🗑️ Zerar Semana'))));

  if (aberto) det.open = true;
  return det;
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
    const algmAtivo = config?.captura?.contas?.some((cap, idx) => cap?.ativo && cap?.modo === 'topCatch' && config.topCatch?.contas?.[idx]?.ativo);
    if (!algmAtivo) return;
    for (let i = 0; i < 4; i++) {
      const tc = config?.topCatch?.contas?.[i];
      const cap = config?.captura?.contas?.[i];
      if (tc && tc.ativo && cap && cap.ativo && cap.modo === 'topCatch') {
        executarCicloTopCatch(i);
      }
    }
  }, 4000);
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
  }

  document.querySelector('.abas button[data-vista="captura"]')?.addEventListener('click', () => setTimeout(desenharCaptura, 0));
  desenharCaptura();
  iniciarLoopTopCatch();
}

// ------------------------------------------------------------------ Painel Celular
let celularLigado = false;

function marcarTudoCelular() {
  contas.forEach((_, i) => { celularSujo.hunts.add(i); celularSujo.registro.add(i); });
  celularSujo.mercado = true;
}

function desenharCelular(r = {}) {
  const estavaLigado = celularLigado;
  celularLigado = Boolean(r.ligado);
  if (celularLigado && !estavaLigado) marcarTudoCelular();
  const chave = $('#celular-chave');
  if (chave) {
    chave.classList.toggle('on', celularLigado);
    chave.setAttribute('aria-checked', String(celularLigado));
    chave.title = celularLigado ? 'Desliga o painel no celular' : 'Liga o painel no celular';
  }
  const end = $('#celular-endereco');
  if (end) end.textContent = celularLigado && r.url ? r.url : 'Desligado';
}

async function mudarCelular(ligar) {
  const chave = $('#celular-chave');
  if (chave) chave.disabled = true;
  let r;
  try {
    r = await window.central.ligarPainelCelular(ligar);
  } catch {
    r = { ok: false, ligado: false, motivo: 'Falha ao mudar painel celular.' };
  }
  if (chave) chave.disabled = false;
  desenharCelular(r);
}

function montarPainelCelular() {
  $('#celular-chave')?.addEventListener('click', () => mudarCelular(!celularLigado));
}

window.hunts = hunts;
window.REGIOES_HUNT = REGIOES_HUNT;
window.NOME_REGIAO = NOME_REGIAO;
window.obterSemanaBRT = obterSemanaBRT;
window.REGIOES_PADRAO_TOP_CATCH = REGIOES_PADRAO_TOP_CATCH;
window.pedirHunts = pedirHunts;
window.receberHunts = receberHunts;
window.desenharHunts = desenharHunts;
window.montarHunts = montarHunts;
window.aoLevelUp = aoLevelUp;
window.viajarParaHuntComCura = viajarParaHuntComCura;
window.desenharCaptura = desenharCaptura;
window.enviarCaptura = enviarCaptura;
window.mudarCaptura = mudarCaptura;
window.aoCapturarPokemonTopCatch = aoCapturarPokemonTopCatch;
window.avaliarEfetividadeHuntTopCatch = avaliarEfetividadeHuntTopCatch;
window.montarCaptura = montarCaptura;
window.montarPainelCelular = montarPainelCelular;
window.desenharCelular = desenharCelular;
window.marcarTudoCelular = marcarTudoCelular;
window.abrirModalTopCatch = abrirModalTopCatch;
