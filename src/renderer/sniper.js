// ------------------------------------------------------------------ 🎯 NEXO Sniper: Catálogo, Regras, Sugestões e Sorteios
// Gerenciamento do robô de mercado, catálogo de itens/espécies e aprovação manual.

const FAIXAS_REGRA = [
  ['Nível', 'nivelMin', 'nivelMax'], ['Potência', 'potenciaMin', 'potenciaMax'], ['IV', 'ivMin', 'ivMax'],
  ['Qualidade', 'qualidadeMin', 'qualidadeMax'], ['Nota', 'notaMin', 'notaMax']
];

function lerFiltrosPokemon(f) {
  const r = {
    especieId: Number(f.get('especieId')) || 0,
    soShiny: f.get('soShiny') === 'on',
    soP4: f.get('soP4') === 'on',
    soP5: f.get('soP5') === 'on',
    soMega: f.get('soMega') === 'on',
    soLendario: f.get('soLendario') === 'on',
    soTmElemental: f.get('soTmElemental') === 'on',
    soTmAoe: f.get('soTmAoe') === 'on',
    semOutland: f.get('semOutland') === 'on',
    funcaoDesejada: f.get('funcaoDesejada') || '',
    notaProjetadaMin: numeroOuVazio(f.get('notaProjetadaMin')),
    ivChaveMin: numeroOuVazio(f.get('ivChaveMin')),
    ivAtkMin: numeroOuVazio(f.get('ivAtkMin')),
    ivSpeMin: numeroOuVazio(f.get('ivSpeMin')),
    ivSpAtkMin: numeroOuVazio(f.get('ivSpAtkMin')),
    ivHpMin: numeroOuVazio(f.get('ivHpMin')),
    ivDefMin: numeroOuVazio(f.get('ivDefMin')),
    ivSpDefMin: numeroOuVazio(f.get('ivSpDefMin'))
  };
  for (const [, a, b] of FAIXAS_REGRA) { r[a] = numeroOuVazio(f.get(a)); r[b] = numeroOuVazio(f.get(b)); }
  return r;
}

const temFiltroPokemon = (r) => r.soShiny || r.soP4 || r.soP5 || r.soMega || r.soLendario || r.soTmElemental || r.soTmAoe ||
  Boolean(r.funcaoDesejada) || Boolean(r.notaProjetadaMin) || Boolean(r.ivChaveMin) ||
  Boolean(r.ivAtkMin) || Boolean(r.ivSpeMin) || Boolean(r.ivSpAtkMin) || Boolean(r.ivHpMin) || Boolean(r.ivDefMin) || Boolean(r.ivSpDefMin) ||
  FAIXAS_REGRA.some(([, a, b]) => r[a] !== '' && r[a] != null && r[a] !== 0 || r[b] !== '' && r[b] != null && r[b] !== 0);

function itemCasouComRegras(nome, itemId, contaIdx = null) {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const nNome = norm(nome);
  const idNum = Number(itemId) || 0;

  const contasParaChecar = (contaIdx !== null && config?.sniper?.contas?.[contaIdx])
    ? [config.sniper.contas[contaIdx]]
    : (config?.sniper?.contas || []);

  for (const c of contasParaChecar) {
    for (const r of (c?.regras || [])) {
      if (!r.ativa || r.tipo !== 'item') continue;
      if (r.todosItens || norm(r.alvo) === 'todos' || norm(r.alvo) === 'todos os itens') return true;
      if (Array.isArray(r.itemIds) && r.itemIds.length > 0 && idNum > 0) {
        if (r.itemIds.includes(idNum)) return true;
      }
      if (r.itemId && idNum > 0 && Number(r.itemId) === idNum) return true;
      if (r.alvo && typeof r.alvo === 'string') {
        const nomesAlvo = r.alvo.split(',').map((s) => norm(s)).filter(Boolean);
        if (nomesAlvo.includes(nNome)) return true;
        for (const na of nomesAlvo) {
          if (na && (nNome.includes(na) || na.includes(nNome))) return true;
          if (/boss.*frag|frag.*boss/i.test(na) && /boss.*frag|frag.*boss/i.test(nNome)) return true;
          if (/fragment|fragmento/i.test(na) && /fragment|fragmento/i.test(nNome)) return true;
        }
      }
    }
  }
  return false;
}

// ------------------------------------------------------------------ Catálogo de Itens RMT
catalogo.base = [];
catalogo.nossos = [];
catalogo.lista = [];
catalogo.aba = 'todos';
catalogo.ao = null;
catalogo.selecionados = new Map();
catalogo.todos = false;

const FORA_DO_RMT = /potion|revive|escape rope|exp\.? share|name tag|chocadeira|absorb bulb|beast ball|mystery egg|skin|pacote|ficha pvp/i;

function grupoDoItem(it) {
  const n = it.name.toLowerCase();
  if (/mega/.test(n) && /stone/.test(n)) return 'mega';
  if (/boss.*frag|frag.*boss|fragment|fragmento|piece|pedaço/.test(n)) return 'fragmentos';
  if (/boss.*token|token.*boss|ticket|token/.test(n)) return 'tickets';
  if (/tm disk|tm piece|disk piece/.test(n) || it.category === 'tm') return 'tm';
  if (/shiny stone/.test(n)) return 'shiny';
  if (it.category === 'stone' || /stone$/.test(n)) return 'pedras';
  if (/ovo|egg/.test(n)) return 'ovos';
  if (/casa|house|bicicleta|bike|caixa|box/.test(n)) return 'pecas';
  return 'outros';
}

const GRUPOS = [
  ['todos', 'Todos'], ['pedras', 'Pedras'], ['shiny', 'Shiny Stones'], ['mega', 'Mega Stones'], ['tm', 'TM'],
  ['fragmentos', 'Fragmentos'], ['tickets', 'Tickets'], ['ovos', 'Ovos'], ['pecas', 'Casas e bikes'], ['outros', 'Outros']
];

const ITENS_GARANTIDOS_RMT = [
  { id: 91001, name: 'Fragmento de Boss Token', icon: 'boss_token_fragment.png', category: 'fragment' },
  { id: 91002, name: 'Boss Token Fragment', icon: 'boss_token_fragment.png', category: 'fragment' },
  { id: 91003, name: 'Bronze Boss Token', icon: 'bronze_boss_token.png', category: 'ticket' },
  { id: 91004, name: 'Silver Boss Token', icon: 'silver_boss_token.png', category: 'ticket' },
  { id: 91005, name: 'Gold Boss Token', icon: 'gold_boss_token.png', category: 'ticket' },
  { id: 91006, name: 'Platinum Boss Token', icon: 'platinum_boss_token.png', category: 'ticket' },
  { id: 91007, name: 'Diamond Boss Token', icon: 'diamond_boss_token.png', category: 'ticket' }
];

async function carregarCatalogo() {
  if (catalogo.pronto) return;
  try {
    if (window.central?.catalogo) {
      const { base, nossos } = (await window.central.catalogo()) || {};
      catalogo.base = base || [];
      if (!catalogo.nossos.length) catalogo.nossos = nossos || [];
    }
  } catch (err) {
    console.warn('[sniper] Erro ao carregar catálogo da central:', err);
  }
  const vistos = new Set();
  const lista = [];
  const juntar = (it, origem) => {
    if (!it || !it.id || !it.name || vistos.has(it.id)) return;
    if (FORA_DO_RMT.test(it.name)) return;
    if (origem === 'base' && grupoDoItem(it) === 'outros' && !['stone', 'tm'].includes(it.category)) return;
    vistos.add(it.id);
    lista.push({ id: it.id, name: it.name, icone: (window.iconeDoItem || iconeDoItem)(it.icon), grupo: grupoDoItem(it) });
  };
  for (const it of catalogo.nossos || []) juntar(it, 'nossos');
  for (const it of catalogo.base || []) juntar(it, 'base');
  for (const it of ITENS_GARANTIDOS_RMT) juntar(it, 'garantidos');
  lista.sort((a, b) => a.name.localeCompare(b.name));
  catalogo.lista = lista;
  catalogo.pronto = true;
}

function desenharCatalogo() {
  const busca = $('#catalogo-busca')?.value.trim().toLowerCase() || '';
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));

  const btnTodos = $('#catalogo-selecionar-todos');
  if (btnTodos) {
    btnTodos.classList.toggle('ativa', catalogo.todos);
    btnTodos.textContent = catalogo.todos ? '⭐ Todos os Itens (Ativo)' : '⭐ Todos os Itens';
  }

  const qtdSel = catalogo.todos ? 'Todos' : catalogo.selecionados.size;
  const qtdSpan = $('#catalogo-qtd-sel');
  if (qtdSpan) qtdSpan.textContent = String(qtdSel);

  const qtdVisiveisSpan = $('#catalogo-qtd-visiveis');
  if (qtdVisiveisSpan) qtdVisiveisSpan.textContent = String(itens.length);

  const rotuloFiltroSpan = $('#catalogo-rotulo-filtro');
  if (rotuloFiltroSpan) {
    const grupoAba = GRUPOS.find(([id]) => id === catalogo.aba);
    const nomeGrupo = grupoAba ? grupoAba[1] : 'Todos';
    rotuloFiltroSpan.textContent = busca ? `${nomeGrupo} (busca: "${busca}")` : nomeGrupo;
  }

  const barraSel = $('#catalogo-barra-sel');
  const badgeSel = $('#catalogo-contagem-badge');
  const chipsSel = $('#catalogo-chips-sel');
  if (barraSel && chipsSel) {
    if (catalogo.todos) {
      barraSel.hidden = false;
      if (badgeSel) badgeSel.textContent = 'Todos os Itens do RMT';
      chipsSel.replaceChildren(el('span', { class: 'chip-item-escolhido chip-todos' }, '⭐ Todos os Itens do RMT'));
    } else if (catalogo.selecionados.size > 0) {
      barraSel.hidden = false;
      if (badgeSel) badgeSel.textContent = String(catalogo.selecionados.size);
      chipsSel.replaceChildren(...Array.from(catalogo.selecionados.values()).map((it) =>
        el('span', { class: 'chip-item-escolhido' },
          it.icone ? el('img', { src: it.icone, alt: '' }) : null,
          it.name,
          el('button', {
            type: 'button',
            class: 'btn-remover-chip',
            title: 'Desmarcar',
            onclick: (e) => {
              e.stopPropagation();
              catalogo.selecionados.delete(it.id);
              desenharCatalogo();
            }
          }, '×')
        )
      ));
    } else {
      barraSel.hidden = true;
    }
  }

  $('#catalogo-abas')?.replaceChildren(...GRUPOS.map(([id, rotulo]) => {
    const n = id === 'todos' ? catalogo.lista.length : catalogo.lista.filter((it) => it.grupo === id).length;
    if (!n) return '';
    return el('button', { class: catalogo.aba === id ? 'ativa' : '', onclick: () => { catalogo.aba = id; desenharCatalogo(); } }, `${rotulo} (${n})`);
  }));

  $('#catalogo-grade')?.replaceChildren(...itens.map((it) => {
    const marcado = catalogo.todos || catalogo.selecionados.has(it.id);
    return el('button', {
      class: 'item-rmt' + (marcado ? ' selecionado' : ''),
      title: `${it.name} (id ${it.id})`,
      onclick: () => {
        if (catalogo.todos) {
          catalogo.todos = false;
          catalogo.selecionados.clear();
          for (const item of catalogo.lista) if (item.id !== it.id) catalogo.selecionados.set(item.id, item);
        } else if (catalogo.selecionados.has(it.id)) {
          catalogo.selecionados.delete(it.id);
        } else {
          catalogo.selecionados.set(it.id, it);
        }
        desenharCatalogo();
      }
    },
      it.icone ? el('img', { src: it.icone, alt: '', loading: 'lazy' }) : el('span', { class: 'sem-icone' }, '?'),
      el('span', {}, it.name)
    );
  }));
}

async function abrirCatalogo(estadoInicial, aoEscolher) {
  catalogo.ao = aoEscolher;
  await carregarCatalogo();
  catalogo.selecionados = new Map();
  catalogo.todos = false;

  if (estadoInicial) {
    if (estadoInicial.todos) {
      catalogo.todos = true;
    } else if (Array.isArray(estadoInicial.itens)) {
      for (const it of estadoInicial.itens) {
        if (it && it.id) {
          const itemCompleto = catalogo.lista.find((x) => x.id === Number(it.id)) || it;
          catalogo.selecionados.set(Number(it.id), itemCompleto);
        }
      }
    }
  }

  const catModal = $('#catalogo');
  if (catModal) catModal.hidden = false;
  const busca = $('#catalogo-busca');
  if (busca) busca.value = '';
  desenharCatalogo();
  busca?.focus();
}

function fecharCatalogo() {
  const catModal = $('#catalogo');
  if (catModal) catModal.hidden = true;
}

function confirmarSelecaoCatalogo() {
  fecharCatalogo();
  if (catalogo.ao) {
    catalogo.ao({
      todos: catalogo.todos,
      itens: Array.from(catalogo.selecionados.values())
    });
  }
}

$('#catalogo-busca')?.addEventListener('input', desenharCatalogo);
$('#catalogo-fechar')?.addEventListener('click', fecharCatalogo);
$('#catalogo-confirmar')?.addEventListener('click', confirmarSelecaoCatalogo);
$('#catalogo-selecionar-todos')?.addEventListener('click', () => {
  catalogo.todos = !catalogo.todos;
  if (catalogo.todos) catalogo.selecionados.clear();
  desenharCatalogo();
});
$('#catalogo-limpar-sel')?.addEventListener('click', () => {
  catalogo.todos = false;
  catalogo.selecionados.clear();
  desenharCatalogo();
});
$('#catalogo-marcar-visiveis')?.addEventListener('click', () => {
  const busca = $('#catalogo-busca')?.value.trim().toLowerCase() || '';
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));
  for (const it of itens) catalogo.selecionados.set(it.id, it);
  desenharCatalogo();
});
$('#catalogo-desmarcar-visiveis')?.addEventListener('click', () => {
  const busca = $('#catalogo-busca')?.value.trim().toLowerCase() || '';
  const itens = catalogo.lista.filter((it) =>
    (catalogo.aba === 'todos' || it.grupo === catalogo.aba) && (!busca || it.name.toLowerCase().includes(busca)));
  if (catalogo.todos) {
    catalogo.todos = false;
    catalogo.selecionados.clear();
    const excluir = new Set(itens.map((x) => x.id));
    for (const it of catalogo.lista) {
      if (!excluir.has(it.id)) catalogo.selecionados.set(it.id, it);
    }
  } else {
    for (const it of itens) catalogo.selecionados.delete(it.id);
  }
  desenharCatalogo();
});

// ------------------------------------------------------------------ Espécies e Sprites
const LENDARIOS = new Set([
  144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386,
  480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647,
  648, 649, 716, 717, 718, 719, 720, 721, 772, 773, 785, 786, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 797, 798, 799,
  800, 801, 802, 803, 804, 805, 806, 807, 808, 809, 888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905, 1001, 1002, 1003,
  1004, 1005, 1006, 1007, 1008, 1009, 1010, 1014, 1015, 1016, 1017, 1024, 1025
]);

const GERACOES = [
  [1, 151, 'Kanto'], [152, 251, 'Johto'], [252, 386, 'Hoenn'], [387, 493, 'Sinnoh'],
  [494, 649, 'Unova'], [650, 721, 'Kalos'], [722, 809, 'Alola'], [810, 905, 'Galar'], [906, 1025, 'Paldea']
];

const geracaoDe = (id) => (GERACOES.find(([a, b]) => id >= a && id <= b) || [0, 0, ''])[2];

especies.aba = 'todos';
especies.ao = null;
especies.sprites = new Map();
especies.pedidos = new Set();
especies.timer = null;

async function carregarEspecies() {
  if (especies.pronto) return;
  try {
    if (window.central?.especies) {
      especies.lista = (await window.central.especies()) || [];
      especies.pronto = especies.lista.length > 0;
    }
  } catch (err) {
    console.warn('[sniper] Erro ao carregar espécies da central:', err);
  }
}

function obterGolpesFortes(speciesId, nivel = 100) {
  const idNum = Number(speciesId);
  const esp = (especies.lista || []).find((x) => x.id === idNum) || {};
  const attacks = esp.attacks || [];
  if (!attacks.length) return [];
  const tiposEsp = (esp.tipos || []).map((t) => String(t).toUpperCase());
  return attacks
    .filter((a) => (Number(a.learnLevel) || 1) <= (nivel || 100) && (Number(a.power) || 0) > 0)
    .map((a) => {
      const stab = tiposEsp.includes(String(a.type).toUpperCase());
      const poderEfetivo = Math.round((Number(a.power) || 0) * (stab ? 1.5 : 1));
      return { ...a, poderEfetivo, stab };
    })
    .sort((a, b) => b.poderEfetivo - a.poderEfetivo || (b.power - a.power))
    .slice(0, 2);
}

function pedirSprite(id) {
  especies.pedidos.add(id);
  if (especies.timer) return;
  especies.timer = setTimeout(async () => {
    const ids = [...especies.pedidos].slice(0, 60);
    ids.forEach((x) => especies.pedidos.delete(x));
    especies.timer = null;
    const r = await window.central.sprites(ids);
    for (const x of ids) {
      const url = r[x] || null;
      especies.sprites.set(x, url);
      if (url) document.querySelectorAll(`img[data-especie="${x}"]`).forEach((i) => { i.src = url; });
      else document.querySelectorAll(`img[data-especie="${x}"]`).forEach((i) => i.classList.add('sem-sprite-img'));
    }
    if (especies.pedidos.size) pedirSprite([...especies.pedidos][0]);
  }, 120);
}

const observadorSprites = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    const id = Number(e.target.dataset.especie);
    observadorSprites.unobserve(e.target);
    if (!especies.sprites.has(id)) pedirSprite(id);
  }
}, { root: null, rootMargin: '200px' });

function desenharEspecies() {
  const busca = $('#especies-busca')?.value.trim().toLowerCase() || '';
  const abas = [['todos', 'Todos'], ['lendarios', '👑 Lendários'], ...GERACOES.map(([, , g]) => [g, g])];
  const filtrar = (aba) => especies.lista.filter((e) =>
    (aba === 'todos' || (aba === 'lendarios' ? LENDARIOS.has(e.id) : geracaoDe(e.id) === aba)));
  $('#especies-abas')?.replaceChildren(...abas.map(([id, rotulo]) =>
    el('button', { class: especies.aba === id ? 'ativa' : '', onclick: () => { especies.aba = id; desenharEspecies(); } },
      `${rotulo} (${filtrar(id).length})`)));
  const lista = filtrar(especies.aba).filter((e) =>
    !busca || e.nome.toLowerCase().includes(busca) || String(e.id) === busca.replace('#', ''));
  $('#especies-grade')?.replaceChildren(...lista.map((e) => {
    const img = el('img', { alt: '', 'data-especie': String(e.id) });
    const pronto = especies.sprites.get(e.id);
    if (pronto) img.src = pronto;
    else if (pronto === null) img.classList.add('sem-sprite-img');
    else observadorSprites.observe(img);
    return el('button', {
      class: 'item-rmt especie' + (LENDARIOS.has(e.id) ? ' lendario' : ''), title: `#${e.id} ${e.nome}`,
      onclick: () => { fecharEspecies(); especies.ao && especies.ao(e); }
    },
      img, el('span', {}, el('small', {}, `#${e.id}`), e.nome));
  }));
}

async function abrirEspecies(aoEscolher) {
  especies.ao = aoEscolher;
  await carregarEspecies();
  const espModal = $('#especies');
  if (espModal) espModal.hidden = false;
  const busca = $('#especies-busca');
  if (busca) busca.value = '';
  desenharEspecies();
  busca?.focus();
}

function fecharEspecies() {
  const espModal = $('#especies');
  if (espModal) espModal.hidden = true;
}

$('#especies-busca')?.addEventListener('input', desenharEspecies);
$('#especies-fechar')?.addEventListener('click', fecharEspecies);
$('#especies-qualquer')?.addEventListener('click', () => { fecharEspecies(); especies.ao && especies.ao(null); });

// ------------------------------------------------------------------ Sugestões de Compra (Sniper & Radar)
const sugestoesPendentes = [];
const filtrosFuncaoSniper = new Set(['todas']);
let termoBuscaSniper = '';

function nomeContaSniper(idx) {
  return config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
}

function contasDaSugestao(s) {
  const lista = Array.isArray(s?.contas) && s.contas.length ? s.contas : [s?.conta ?? 0];
  return [...new Set(lista.map(Number).filter((n) => !Number.isNaN(n)))].sort((a, b) => a - b);
}

function criarBarraContasSugestao(s, aoTrocar) {
  const contasLista = contasDaSugestao(s);
  if (!contasLista.includes(s.conta)) s.conta = contasLista[0];

  const multi = contasLista.length > 1;
  if (!multi) s.ambos = false;

  const pills = contasLista.map((idx) => {
    const cor = CORES_CONTAS[idx % CORES_CONTAS.length];
    const ativa = !s.ambos && idx === s.conta;
    return el('button', {
      type: 'button',
      class: `sug-conta-pill${ativa ? ' ativa' : ''}`,
      style: ativa
        ? `background: ${cor}; border-color: ${cor}; color: #fff;`
        : `border-color: ${cor}; color: ${cor};`,
      title: multi ? `Selecionar ${nomeContaSniper(idx)} para comprar` : nomeContaSniper(idx),
      onclick: (e) => {
        e.stopPropagation();
        if (!s.ambos && s.conta === idx) return;
        s.ambos = false;
        s.conta = idx;
        if (typeof aoTrocar === 'function') aoTrocar(idx);
        else desenharSugestoes();
      }
    }, `${ativa && multi ? '✓ ' : ''}${nomeContaSniper(idx)}`);
  });

  if (multi) {
    const ambosAtivo = Boolean(s.ambos);
    pills.push(el('button', {
      type: 'button',
      class: `sug-conta-pill sug-conta-pill-ambos${ambosAtivo ? ' ativa' : ''}`,
      style: ambosAtivo
        ? 'background: #8B3DFF; border-color: #8B3DFF; color: #fff;'
        : 'border-color: #8B3DFF; color: #c084fc;',
      title: 'Enviar ordem de compra/sorteio para todas as contas deste card',
      onclick: (e) => {
        e.stopPropagation();
        if (s.ambos) return;
        s.ambos = true;
        if (typeof aoTrocar === 'function') aoTrocar('ambos');
        else desenharSugestoes();
      }
    }, `${ambosAtivo ? '✓ ' : ''}Ambos`));
  }

  return el('div', {
    class: `sug-contas-bar${multi ? ' multi' : ''}`,
    onclick: (e) => e.stopPropagation()
  },
    el('span', { class: 'sug-contas-rotulo' }, multi ? 'Comprar com:' : 'Conta:'),
    el('div', { class: 'sug-contas-pills' }, ...pills)
  );
}

function receberSugestao(i, s) {
  const existente = sugestoesPendentes.find((x) => x.id === s.id);
  if (existente) {
    if (!Array.isArray(existente.contas)) existente.contas = [existente.conta];
    if (existente.contas.includes(i)) return;
    existente.contas.push(i);
    existente.contas.sort((a, b) => a - b);
    celularSujo.mercado = true;
    desenharSugestoes();
    return;
  }
  sugestoesPendentes.unshift({
    ...s,
    conta: i,
    contas: [i],
    recebidaEm: Date.now(),
    offset: Date.now() - (s.agoraServidor || Date.now())
  });
  celularSujo.mercado = true;
  desenharSugestoes();

  if (s.regraId === 'radar') return;

  const ehPokemon = Boolean((s.speciesId && Number(s.speciesId) > 0) || s.funcao || s.notaFinal || s.tipoRegra === 'pokemon' || s.tipoRegra === 'flip');
  if (!ehPokemon && !itemCasouComRegras(s.nome, s.itemId, i)) return;

  window.Sons?.tocarSom('sniper');

  const contaNome = nomeContaSniper(i);
  const precoStr = `${Number(s.preco).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`;
  dispararNotificacao({
    titulo: `🎯 Oferta no Sniper (${contaNome})`,
    corpo: `${s.nome} por ${precoStr} — Clique para abrir e comprar!`,
    tag: `sugestao_${s.id}`,
    focar: 'sniper'
  });
}

function resolverSugestao(s, aprovar) {
  const contasLista = contasDaSugestao(s);
  if (aprovar) {
    if (s.ambos && contasLista.length > 1) {
      for (const idx of contasLista) {
        const c = contas[idx];
        if (c && c.pronta) c.webview.send('central', { tipo: 'aprovarSugestao', id: s.id });
      }
    } else {
      const c = contas[s.conta];
      if (c && c.pronta) c.webview.send('central', { tipo: 'aprovarSugestao', id: s.id });
      for (const idx of contasLista) {
        if (idx === s.conta) continue;
        const outra = contas[idx];
        if (outra && outra.pronta) outra.webview.send('central', { tipo: 'ignorarSugestao', id: s.id });
      }
    }
  } else {
    for (const idx of contasLista) {
      const c = contas[idx];
      if (c && c.pronta) c.webview.send('central', { tipo: 'ignorarSugestao', id: s.id });
    }
  }
  const k = sugestoesPendentes.indexOf(s);
  if (k >= 0) sugestoesPendentes.splice(k, 1);
  celularSujo.mercado = true;
  desenharSugestoes();
}

function abrirDetalhesPokemon(s) {
  const modal = $('#modal-detalhes-pokemon');
  if (!modal || !s) return;

  const contaIdx = s.conta != null ? s.conta : (s.contaIndex != null ? s.contaIndex : 0);
  s.conta = contaIdx;

  const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
  const notaAtual = avaliado ? avaliado.notaAtual : (Number(s.nota) || 0);
  const finalForma = avaliado?.melhorFormaFinal;
  const notaFinal = avaliado ? avaliado.notaFinal : (Number(s.notaFinal) || notaAtual);
  const funcao = s.funcao || avaliado?.funcao;

  const precoCoins = s.moeda === 'gold' ? Number(s.preco) : Number(s.preco) * (window.PokemonCalc?.COTACAO_COINS_POR_GEMA || 2_400_000);
  const estRevenda = window.PokemonCalc?.estimarValorMercado ? window.PokemonCalc.estimarValorMercado(avaliado || s, precoCoins) : null;

  const equipeConta = contas[s.conta]?.controle?.equipe || [];
  const decisaoDestino = window.PokemonCalc?.analisarDestinoPokemon ? window.PokemonCalc.analisarDestinoPokemon({
    pokemon: avaliado || s,
    equipe: equipeConta,
    margemPct: 15,
    taxaMercadoPct: window.PokemonCalc?.TAXA_MERCADO_PADRAO || 15,
    precoCompra: precoCoins,
    corteTime: 5
  }) : null;

  const golpes = obterGolpesFortes(s.speciesId, s.nivel || 100);

  // Preenche Topo
  const spriteWrap = $('#det-poke-sprite');
  if (spriteWrap) spriteWrap.replaceChildren(spriteDaEspecie(s.speciesId, 'det-poke-sprite-img', s.shiny));

  const nomeEl = $('#det-poke-nome');
  if (nomeEl) {
    nomeEl.replaceChildren(
      el('span', {}, `${s.nome} #${s.speciesId}`),
      s.shiny ? el('span', { class: 'det-shiny-tag', title: 'Shiny (×3 Stats)' }, '✨ Shiny') : null
    );
  }

  const subEl = $('#det-poke-subtitulos');
  if (subEl) {
    const contasLista = contasDaSugestao(s);
    const corConta = CORES_CONTAS[s.conta % CORES_CONTAS.length];
    const contaNome = nomeContaSniper(s.conta);
    subEl.replaceChildren(
      contasLista.length > 1
        ? criarBarraContasSugestao(s, () => {
            desenharSugestoes();
            abrirDetalhesPokemon(s);
          })
        : el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, contaNome),
      el('span', { class: 'det-tag-nivel' }, `Nv. ${s.nivel || 1}`),
      funcao ? el('span', { class: `calc-badge-funcao funcao-${funcao.id}` }, funcao.rotulo) : null,
      el('span', { class: 'calc-badge-q' }, `Qualidade: ${(Number(s.qualidade) || 1).toFixed(3)}`),
      el('span', { class: 'calc-badge-p' }, `Potência: P${s.potencia || 1}`)
    );
  }

  // Preenche Corpo
  const corpoEl = $('#det-poke-corpo');
  if (corpoEl) {
    // 1. Projeção de Notas
    const projecaoEl = el('div', { class: 'det-secao-bloco det-bloco-projecao' },
      el('div', { class: 'det-subtitulo-secao' }, '📊 Projeção de Nota Competitiva'),
      el('div', { class: 'sug-revisao-projecao' },
        el('div', { class: 'sug-revisao-proj-col' },
          el('small', {}, 'Nota Atual'),
          el('b', {}, notaAtual.toFixed(2))
        ),
        el('span', { style: 'color: var(--texto-suave); font-weight: 700;' }, '➔'),
        el('div', { class: 'sug-revisao-proj-col', style: 'text-align: right;' },
          el('small', {}, finalForma ? `Evolução Final (${finalForma.nome})` : 'Nota Final Projetada'),
          el('b', { class: `calc-nota-destaque ${notaFinal >= 3.5 ? '' : 'reprovada'}` }, notaFinal.toFixed(2))
        )
      )
    );

    // 2. IVs Detalhados com Barras
    const ivs = s.ivs || avaliado?.ivs;
    let ivsEl = null;
    if (ivs && typeof ivs === 'object') {
      const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
      const rotulos = { hp: 'HP (Vida)', atk: 'Ataque (ATK)', def: 'Defesa (DEF)', spAtk: 'Sp. Atk (SPA)', spDef: 'Sp. Def (SPD)', speed: 'Velocidade (SPE)' };
      ivsEl = el('div', { class: 'det-secao-bloco det-bloco-ivs' },
        el('div', { class: 'det-subtitulo-secao' }, '🎯 IVs Individuais (Meta 32)'),
        el('div', { class: 'det-ivs-grade' },
          ...keys.map((k) => {
            const val = Number(ivs[k]) || 1;
            const pct = Math.min(100, Math.round((val / 32) * 100));
            return el('div', { class: `det-iv-barra-item ${val >= 32 ? 'destaque-max32' : val >= 28 ? 'destaque-top' : ''}` },
              el('div', { class: 'det-iv-barra-topo' },
                el('span', {}, rotulos[k]),
                el('b', {}, `${val}/32`)
              ),
              el('div', { class: 'det-iv-track' },
                el('div', { class: 'det-iv-fill', style: `width: ${pct}%;` })
              )
            );
          })
        )
      );
    }

    // 2.5. Peso de cada stat na nota (soma de nascimento)
    const ROTULO_STAT_CURTO = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SP.ATK', spDef: 'SP.DEF', speed: 'SPD' };
    const fatias = window.PokemonCalc?.fatiasNascimentoPorStat
      ? window.PokemonCalc.fatiasNascimentoPorStat({ ...s, ivs: ivs || s.ivs })
      : [];
    let pesosEl = null;
    if (fatias.length > 0) {
      const top = fatias[0];
      const maxPct = Math.max(0.01, top.pct);
      pesosEl = el('div', { class: 'det-secao-bloco det-bloco-pesos' },
        el('div', { class: 'det-subtitulo-secao' }, '⚖️ Peso de cada stat na nota'),
        el('div', { class: 'det-pesos-chamada' },
          `${ROTULO_STAT_CURTO[top.key] || top.key} pesa mais nesta espécie (${Math.round(top.pct * 100)}% da soma de nascimento).`
        ),
        el('div', { class: 'det-pesos-grade' },
          ...fatias.map((f, idx) => {
            const pctStr = `${Math.round(f.pct * 100)}%`;
            const largBar = Math.min(100, Math.round((f.pct / maxPct) * 100));
            return el('div', { class: `det-peso-item${idx === 0 ? ' top' : ''}` },
              el('div', { class: 'det-peso-topo' },
                el('span', { class: 'det-peso-stat' }, ROTULO_STAT_CURTO[f.key] || f.key),
                el('b', { class: 'det-peso-pct' }, pctStr),
                el('small', { class: 'det-peso-val' }, String(f.valor))
              ),
              el('div', { class: 'det-iv-track' },
                el('div', { class: 'det-peso-fill', style: `width: ${largBar}%;` })
              )
            );
          })
        )
      );
    }

    // 3. Os 2 Golpes Mais Fortes (Hit Kill)
    let golpesEl = null;
    if (golpes && golpes.length > 0) {
      golpesEl = el('div', { class: 'det-secao-bloco det-bloco-golpes' },
        el('div', { class: 'det-subtitulo-secao' }, '💥 Os 2 Golpes Mais Fortes (Potencial de Hit Kill)'),
        el('div', { class: 'det-golpes-grade' },
          ...golpes.map((g, idx) => {
            const catIco = String(g.category).toUpperCase().includes('PHYS') ? '⚔️ Físico' : '🔮 Especial';
            const tipoCor = String(g.type).toLowerCase();
            return el('div', { class: 'det-card-golpe' },
              el('div', { class: 'det-card-golpe-topo' },
                el('strong', {}, `${idx === 0 ? '🥇' : '🥈'} ${g.name}`),
                el('span', { class: `badge-tipo-pokemon tipo-${tipoCor}` }, g.type)
              ),
              el('div', { class: 'det-card-golpe-info' },
                el('span', { class: 'det-golpe-cat' }, catIco),
                el('span', { class: 'det-golpe-poder' },
                  el('b', {}, `${g.power} Poder`),
                  g.stab ? el('span', { class: 'badge-stab' }, `⚡ ${g.poderEfetivo} c/ STAB (+50%)`) : null
                ),
                el('small', { class: 'det-golpe-meta' },
                  g.learnLevel > 1 ? `Aprende no Nv. ${g.learnLevel}` : 'Golpe Inicial'
                )
              )
            );
          })
        )
      );
    } else {
      golpesEl = el('div', { class: 'det-secao-bloco det-bloco-golpes' },
        el('div', { class: 'det-subtitulo-secao' }, '💥 Golpes da Espécie'),
        el('p', { class: 'texto-suave', style: 'font-size: 11.5px; margin: 4px 0;' },
          'Dados de golpes sendo sincronizados do Pokédex.'
        )
      );
    }

    // 3.5. Formas, Evoluções e Mega Evoluções
    let formasMegasEl = null;
    if (avaliado) {
      const formas = avaliado.formasFinais || [];
      const megasMap = new Map();
      for (const f of formas) {
        for (const m of (f.megas || [])) {
          if (m && m.id && !megasMap.has(m.id)) megasMap.set(m.id, m);
        }
      }
      const todasMegas = [...megasMap.values()];
      const temMultiFormas = formas.length > 1 || !avaliado.ehFormaFinal;
      const temMegas = todasMegas.length > 0;

      if (temMultiFormas || temMegas) {
        formasMegasEl = el('div', { class: 'det-secao-bloco det-bloco-formas-megas' },
          el('div', { class: 'det-subtitulo-secao' },
            `🧬 Formas, Evoluções & Mega Evoluções (${formas.length} ${formas.length === 1 ? 'forma final' : 'formas finais'}${temMegas ? ` · ${todasMegas.length} ${todasMegas.length === 1 ? 'Mega' : 'Megas'}` : ''})`
          ),
          formas.length > 0 ? el('div', { class: 'det-formas-grade' },
            ...formas.map((f) => el('div', { class: `det-forma-card ${f.speciesId === finalForma?.speciesId ? 'melhor' : ''}` },
              spriteDaEspecie(f.speciesId, 'det-forma-sprite', s.shiny),
              el('div', { class: 'det-forma-info' },
                el('div', { class: 'det-forma-topo' },
                  el('strong', {}, f.nome),
                  el('b', { class: `det-forma-nota ${f.notaFinal >= 3.5 ? 'boa' : ''}` }, `Nota ${f.notaFinal.toFixed(2)}`)
                ),
                el('div', { class: 'det-forma-meta' },
                  el('span', { class: 'det-forma-tipos' }, (f.tipos || []).join('/')),
                  f.funcao ? el('span', { class: `calc-badge-funcao funcao-${f.funcao.id}`, style: 'font-size: 9.5px; padding: 1px 5px;' }, f.funcao.rotulo) : null
                )
              )
            ))
          ) : null,
          temMegas ? el('div', { class: 'det-megas-lista' },
            ...todasMegas.map((m) => el('div', { class: `det-mega-card ${m.alertaPegadinha ? 'alerta' : ''}` },
              el('div', { class: 'det-mega-linha' },
                spriteDaEspecie(m.id, 'det-forma-sprite', s.shiny),
                el('div', { class: 'det-forma-info' },
                  el('div', { class: 'det-forma-topo' },
                    el('strong', {}, `🔮 ${m.nome}`),
                    el('b', { class: 'det-forma-nota mega' }, `Nota ${Number(m.notaMega || 0).toFixed(2)}`)
                  ),
                  el('div', { class: 'det-forma-meta' },
                    el('span', { class: 'det-mega-pedra' }, `Pedra: ${m.pedra}`),
                    el('span', { class: 'det-forma-tipos' }, (m.tipos || []).join('/')),
                    m.funcaoMega ? el('span', { class: `calc-badge-funcao funcao-${m.funcaoMega.id}`, style: 'font-size: 9.5px; padding: 1px 5px;' }, m.funcaoMega.rotulo) : null
                  )
                )
              ),
              m.alertaPegadinha ? el('div', { class: 'det-mega-alerta' }, m.alertaPegadinha) : null
            ))
          ) : null
        );
      } else {
        formasMegasEl = el('div', { class: 'det-secao-bloco det-bloco-formas-megas' },
          el('div', { class: 'det-subtitulo-secao' }, '🧬 Formas & Mega Evoluções'),
          el('p', { class: 'texto-suave', style: 'font-size: 11.5px; margin: 4px 0;' },
            'Forma única — este Pokémon não possui outras evoluções nem Mega Evolução.'
          )
        );
      }
    }

    // 4. Decisão Tática: GUARDAR ou VENDER?
    let decisaoEl = null;
    if (decisaoDestino) {
      const ehManter = decisaoDestino.acao === 'MANTER';
      decisaoEl = el('div', { class: `det-secao-bloco det-bloco-decisao ${ehManter ? 'manter' : 'vender'}` },
        el('div', { class: 'det-subtitulo-secao' }, '🧠 Análise Tática da Central: O que fazer?'),
        el('div', { class: `det-decisao-banner ${ehManter ? 'manter' : 'vender'}` },
          el('div', { class: 'det-decisao-titulo' },
            ehManter ? '🛡️ GUARDAR NO TIME (Recomendado para Farm)' : '💰 VENDER NO MERCADO (Flip de Lucro)'
          ),
          el('div', { class: 'det-decisao-motivo' }, decisaoDestino.motivo)
        )
      );
    }

    // 5. Estimativa de Revenda / Flip
    let estEl = null;
    if (estRevenda) {
      let lucroTexto = '';
      if (precoCoins > 0 && estRevenda.minCoins > precoCoins) {
        const pMin = Math.round(((estRevenda.minCoins - precoCoins) / precoCoins) * 100);
        const pMax = Math.round(((estRevenda.maxCoins - precoCoins) / precoCoins) * 100);
        lucroTexto = ` (+${pMin}% a +${pMax}% de lucro projetado já com taxa)`;
      }

      estEl = el('div', { class: 'det-secao-bloco det-bloco-revenda' },
        el('div', { class: 'det-subtitulo-secao' }, '💵 Quanto consigo se for vender no mercado?'),
        el('div', { class: 'sug-revisao-estimativa-box' },
          el('div', { class: 'sug-revisao-est-topo' },
            el('span', {}, 'Faixa Estimada de Revenda:'),
            lucroTexto ? el('span', { style: 'color: #4ade80; font-weight: 700;' }, lucroTexto) : null
          ),
          el('div', { class: 'sug-revisao-est-valores' },
            el('span', { class: 'sug-revisao-est-coins' }, estRevenda.textoCoins),
            el('span', { style: 'color: var(--texto-suave); font-size: 11px;' }, 'ou'),
            el('span', { class: 'sug-revisao-est-gemas' }, estRevenda.textoGemas)
          )
        )
      );
    }

    corpoEl.replaceChildren(
      projecaoEl,
      ivsEl || '',
      pesosEl || '',
      golpesEl || '',
      formasMegasEl || '',
      decisaoEl || '',
      estEl || ''
    );
  }

  // Preenche Rodapé
  const precoEl = $('#det-poke-preco');
  const botoesEl = $('#det-poke-botoes');
  if (precoEl && botoesEl) {
    const falta = s.compravelEm ? s.compravelEm - (Date.now() - (s.offset || 0)) : 0;
    const quando = falta > 0 ? `libera em ${Math.ceil(falta / 1000)} s (entra no sorteio)` : 'liberado para compra imediata';

    precoEl.replaceChildren(
      el('span', { class: 'det-preco-rotulo' }, 'Preço:'),
      el('b', { class: 'det-preco-valor' }, `${numBR(s.preco)} ${nomeMoeda(s.moeda)}`),
      el('small', { class: 'det-preco-tempo' }, `⏱️ ${quando}`)
    );

    botoesEl.replaceChildren(
      el('button', {
        type: 'button',
        class: 'btn-det-fechar',
        onclick: () => fecharDetalhesPokemon()
      }, 'Fechar (Esc)'),
      el('button', {
        type: 'button',
        class: 'btn-det-comprar destaque',
        onclick: () => {
          fecharDetalhesPokemon();
          resolverSugestao(s, true);
        }
      }, `${falta > 0 ? '🎲 Entrar no Sorteio' : '⚡ Comprar Agora'} (${s.ambos && contasDaSugestao(s).length > 1 ? 'Ambos' : nomeContaSniper(s.conta)})`)
    );
  }

  modal.hidden = false;
}

function fecharDetalhesPokemon() {
  const modal = $('#modal-detalhes-pokemon');
  if (modal) modal.hidden = true;
}

function categoriaDoItemOferta(s) {
  if (Number(s.speciesId) > 0) return 'pokemon';
  const nome = String(s.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/frag|fragment|pedaco/i.test(nome)) return 'fragmentos';
  if (/boss.*token|token|ticket/i.test(nome)) return 'tokens';
  if (/stone|pedra/i.test(nome)) return 'pedras';
  if (/\btm\b|disco|disk/i.test(nome)) return 'tm';
  return 'outros';
}

function ofertaBateFiltros(s, filtros) {
  if (filtros.has('todas') || filtros.size === 0) return true;
  for (const f of filtros) {
    if (f === 'fragmentos' && categoriaDoItemOferta(s) === 'fragmentos') return true;
    if (f === 'tokens' && categoriaDoItemOferta(s) === 'tokens') return true;
    if (f === 'pedras' && categoriaDoItemOferta(s) === 'pedras') return true;
    if (f === 'tm' && categoriaDoItemOferta(s) === 'tm') return true;
    if (f === 'item' && (!Number(s.speciesId) || s.itemId || s.tipoRegra === 'item')) return true;
    if (f === 'pokemon' && Number(s.speciesId) > 0) return true;
    if (['tank', 'dano_atk', 'dano_spatk', 'dano_misto'].includes(f)) {
      if (Number(s.speciesId)) {
        const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
        if ((s.funcao || avaliado?.funcao) === f) return true;
      }
    }
  }
  return false;
}

function desenharCardSugestao(s) {
  const it = catalogo.lista.find((x) => x.id === Number(s.itemId)) ||
    catalogo.lista.find((x) => x.name.toLowerCase() === String(s.nome).toLowerCase());
  const falta = s.compravelEm ? s.compravelEm - (Date.now() - (s.offset || 0)) : 0;
  const quando = falta > 0 ? `libera em ${Math.ceil(falta / 1000)} s (entra no sorteio)` : 'liberado: compra na hora';
  const contasLista = contasDaSugestao(s);
  if (!contasLista.includes(s.conta)) s.conta = contasLista[0];
  const contaNome = s.ambos && contasLista.length > 1 ? 'Ambos' : nomeContaSniper(s.conta);

  const ehPokemon = Boolean(Number(s.speciesId) > 0);

  if (ehPokemon) {
    const avaliado = window.PokemonCalc?.avaliarPokemon ? window.PokemonCalc.avaliarPokemon(s) : null;
    const notaAtual = avaliado ? avaliado.notaAtual : (Number(s.nota) || 0);
    const finalForma = avaliado?.melhorFormaFinal;
    const notaFinal = avaliado ? avaliado.notaFinal : (Number(s.notaFinal) || notaAtual);
    const funcao = s.funcao || avaliado?.funcao;
    const ROTULO_STAT_CURTO = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SP.ATK', spDef: 'SP.DEF', speed: 'SPD' };
    const fatiasCard = window.PokemonCalc?.fatiasNascimentoPorStat
      ? window.PokemonCalc.fatiasNascimentoPorStat({ ...s, ivs: s.ivs || avaliado?.ivs })
      : [];
    const resumoPesos = fatiasCard.length
      ? `⚖️ Peso: ${fatiasCard.slice(0, 3).map((f) => `${ROTULO_STAT_CURTO[f.key] || f.key} ${Math.round(f.pct * 100)}%`).join(' · ')}`
      : '';

    return el('div', {
      class: 'sugestao-revisao card-sugestao-compacto',
      'data-conta': String(s.conta),
      onclick: () => abrirDetalhesPokemon(s)
    },
      el('div', { class: 'sug-revisao-topo' },
        el('div', { class: 'sug-revisao-sprite-wrap' }, spriteDaEspecie(s.speciesId, 'sugestao-sprite', s.shiny)),
        el('div', { class: 'sug-revisao-ident' },
          el('div', { class: 'sug-revisao-nome-linha' },
            el('b', { class: 'sug-revisao-nome' }, `${s.nome} #${s.speciesId}`),
            s.shiny ? el('span', {}, '✨') : null,
            el('span', { class: 'sug-revisao-nivel' }, `Nv. ${s.nivel || 1}`)
          ),
          el('div', { class: 'sug-revisao-badges' },
            funcao ? el('span', { class: `calc-badge-funcao funcao-${funcao.id}`, style: 'font-size: 10px; padding: 1px 6px;' }, funcao.rotulo) : null,
            avaliado?.temMega ? el('span', { class: 'det-badge-mega-mini' }, '🔮 Mega') : null,
            (avaliado?.formasFinais?.length || 0) > 1 ? el('span', { class: 'det-badge-formas-mini' }, `🔀 ${avaliado.formasFinais.length} Formas`) : null
          )
        )
      ),
      criarBarraContasSugestao(s),
      el('div', { class: 'sug-revisao-projecao' },
        el('div', { class: 'sug-revisao-proj-col' }, el('small', {}, 'Nota Atual'), el('b', {}, notaAtual.toFixed(2))),
        el('span', { style: 'color: var(--texto-suave); font-weight: 700;' }, '➔'),
        el('div', { class: 'sug-revisao-proj-col', style: 'text-align: right;' },
          el('small', {}, finalForma ? `Evolução (${finalForma.nome})` : 'Nota Final'),
          el('b', { class: `calc-nota-destaque ${notaFinal >= 3.5 ? '' : 'reprovada'}` }, notaFinal.toFixed(2))
        )
      ),
      resumoPesos ? el('div', { class: 'sug-peso-resumo', title: 'Peso dos 3 principais stats na nota (soma de nascimento)' }, resumoPesos) : null,
      el('div', { class: 'sug-dica-clique' }, '🔍 Clique no card para ver detalhes completos'),
      el('div', { class: 'sug-revisao-rodape' },
        el('div', { class: 'sug-revisao-preco-box' },
          el('small', { class: 'sug-revisao-preco-label' }, quando),
          el('b', { class: 'sug-revisao-preco-val' }, `${Number(s.preco).toLocaleString('pt-BR')} ${s.moeda === 'orb' ? 'Gemas' : 'Coins'}`)
        ),
        el('div', { class: 'sug-revisao-botoes' },
          el('button', {
            type: 'button',
            class: 'sug-revisao-btn-comprar',
            onclick: (e) => { e.stopPropagation(); resolverSugestao(s, true); }
          }, `${falta > 0 ? '🎲 Entrar' : '🛒 Comprar'} (${contaNome})`),
          el('button', {
            type: 'button',
            class: 'sug-revisao-btn-ignorar',
            onclick: (e) => { e.stopPropagation(); resolverSugestao(s, false); }
          }, 'Ignorar')
        )
      )
    );
  }

  const precoUnitario = Number(s.preco) || 0;
  const qtd = Number(s.qtd) || 1;
  const precoTotal = precoUnitario * qtd;
  const moedaNome = s.moeda === 'orb' ? 'Gemas' : 'Coins';

  return el('div', { class: 'sugestao sugestao-item-card', 'data-conta': String(s.conta) },
    el('div', { class: 'sug-item-topo' },
      el('div', { class: 'sug-item-ico-wrap' }, it?.icone ? el('img', { src: it.icone, alt: '', class: 'sugestao-item-icone' }) : el('span', {}, '🎒')),
      el('div', { class: 'sug-item-titulos' },
        el('div', { class: 'sug-item-nome-linha' },
          el('b', { class: 'sug-item-nome' }, `${qtd > 1 ? qtd + '× ' : ''}${s.nome}`)
        ),
        el('div', { class: 'sug-item-sub' },
          el('span', { class: 'sug-origem-badge' }, s.regraId === 'radar' ? '📡 Radar' : '🎯 Sniper'),
          el('span', { class: 'sug-quando' }, quando)
        )
      )
    ),
    criarBarraContasSugestao(s),
    el('div', { class: 'sug-item-rodape' },
      el('div', { class: 'sug-item-preco-box' },
        el('b', { class: 'sug-item-preco-val' }, `${(qtd > 1 ? precoTotal : precoUnitario).toLocaleString('pt-BR')} ${moedaNome}`)
      ),
      el('div', { class: 'sug-item-botoes' },
        el('button', { class: 'comprar btn-comprar-item-sugestao', onclick: () => resolverSugestao(s, true) }, `${falta > 0 ? '🎲 Entrar' : '🛒 Comprar'} (${contaNome})`),
        el('button', { class: 'discreto btn-ignorar-item-sugestao', onclick: () => resolverSugestao(s, false) }, '✕')
      )
    )
  );
}

function desenharSugestoes() {
  for (let k = sugestoesPendentes.length - 1; k >= 0; k--) {
    if (Date.now() - sugestoesPendentes[k].recebidaEm > 30 * 60_000) sugestoesPendentes.splice(k, 1);
  }
  const listaTodas = sugestoesPendentes;
  let listaSniper = listaTodas.filter((x) => x.regraId !== 'radar');

  if (!filtrosFuncaoSniper.has('todas')) {
    listaSniper = listaSniper.filter((s) => ofertaBateFiltros(s, filtrosFuncaoSniper));
  }

  if (termoBuscaSniper) {
    const q = termoBuscaSniper.toLowerCase();
    listaSniper = listaSniper.filter((s) => {
      const nome = String(s.nome || '').toLowerCase();
      const bateConta = contasDaSugestao(s).some((idx) => nomeContaSniper(idx).toLowerCase().includes(q));
      return nome.includes(q) || bateConta;
    });
  }

  const contagemSniperEl = $('#contagem-sugestoes-sniper');
  if (contagemSniperEl) contagemSniperEl.textContent = listaSniper.length ? `(${listaSniper.length})` : '';

  const containerSniper = $('#sugestoes-sniper');
  if (containerSniper) {
    if (!listaSniper.length) {
      containerSniper.replaceChildren(el('div', { class: 'vazio-ofertas-card' },
        el('span', { class: 'ico-vazio' }, '🎯'),
        el('strong', {}, 'Nenhuma oferta manual aguardando aprovação'),
        el('p', {}, 'Quando uma regra com aprovação manual ou o Radar encontrar uma oferta, ela aparecerá aqui.')
      ));
    } else {
      containerSniper.replaceChildren(...listaSniper.map((s) => desenharCardSugestao(s)));
    }
  }

  const containerMercado = $('#sugestoes');
  if (containerMercado) {
    if (!listaTodas.length) {
      containerMercado.replaceChildren(el('div', { class: 'vazio-ofertas-card' },
        el('span', { class: 'ico-vazio' }, '🎯'),
        el('strong', {}, 'Nenhuma oferta para aprovar no momento')
      ));
    } else {
      containerMercado.replaceChildren(...listaTodas.map((s) => desenharCardSugestao(s)));
    }
  }
}

// ------------------------------------------------------------------ Regras do Sniper
let regraEmEdicao = null;
let editarRegra = () => { };
let abrirModalRegra = () => { };
let fecharModalRegra = () => { };
let tabLogAtual = 'tudo';

function descreverRegra(r) {
  const partes = [];
  if (r.tipo === 'pokemon') {
    if (r.soShiny) partes.push('shiny');
    if (r.soP5) partes.push('P5');
    else if (r.soP4) partes.push('P4+');
    if (r.soMega) partes.push('Mega');
    if (r.soLendario) partes.push('lendário');
    if (r.funcaoDesejada) partes.push(`função: ${r.funcaoDesejada}`);
    if (r.notaProjetadaMin) partes.push(`nota final ≥ ${r.notaProjetadaMin}`);
    if (r.ivChaveMin) partes.push(`IV chave ≥ ${r.ivChaveMin}`);
    for (const [rotulo, a, b] of FAIXAS_REGRA) {
      if (r[a] || r[b]) partes.push(`${rotulo} ${r[a] || '…'}–${r[b] || '…'}`);
    }
    if (r.semOutland !== false) partes.push('sem Outland');
  } else {
    if (r.todosItens) partes.push('todos os itens do RMT');
    else if (Array.isArray(r.itemIds) && r.itemIds.length > 1) partes.push(`${r.itemIds.length} itens selecionados`);
    else if (r.itemId) partes.push(`id ${r.itemId}`);
  }
  if (r.modo === 'media') {
    const moeda = { orb: 'Gemas', gold: 'Coins', ambas: 'Coins e Gemas' }[r.moedaMedia || 'orb'];
    partes.push(`≥ ${r.desconto}% abaixo da média em ${moeda}`);
  }
  partes.push(r.aprovar ? '✋ manual' : '⚡ automático');
  if (r.maxGold) partes.push(`≤ ${numBR(r.maxGold)} C`);
  if (r.maxGemas) partes.push(`≤ ${numBR(r.maxGemas)} G`);
  partes.push(`${r.compradas || 0} compradas`);
  return partes.join(' · ');
}

function alternarTabLog(tab) {
  tabLogAtual = tab;
  $('#btn-tab-log-tudo')?.classList.toggle('ativa', tab === 'tudo');
  $('#btn-tab-log-mercado')?.classList.toggle('ativa', tab === 'mercado');
  $('#btn-tab-log-sorteios')?.classList.toggle('ativa', tab === 'sorteios');

  const elLog = $('#log');
  const elSorteios = $('#sorteios');
  if (tab === 'sorteios') {
    if (elLog) elLog.hidden = true;
    if (elSorteios) elSorteios.hidden = false;
    desenharSorteios();
  } else {
    if (elLog) elLog.hidden = false;
    if (elSorteios) elSorteios.hidden = true;
  }
}

function desenharRegras() {
  const lista = $('#lista-regras');
  if (!lista) return;
  const badge = $('#contagem-regras-badge');
  const i = editando;
  const regras = config?.sniper?.contas?.[i]?.regras || [];

  if (badge) badge.textContent = `${regras.length} ${regras.length === 1 ? 'regra' : 'regras'}`;

  if (!regras.length) {
    return lista.replaceChildren(el('div', { class: 'vazio-card-regras' },
      el('span', { class: 'ico-vazio' }, '🎯'),
      el('strong', {}, 'Nenhuma regra nesta conta'),
      el('p', {}, 'Crie regras para comprar itens ou pokémons automaticamente no mercado.'),
      el('button', { type: 'button', class: 'btn-criar-primeira-regra', onclick: () => abrirModalRegra(null) }, '➕ Criar Primeira Regra')
    ));
  }

  const mudar = async (id, fn) => {
    const novas = fn(config.sniper.contas[i].regras.map((r) => ({ ...r })), id);
    await salvarConta(i, { regras: novas });
    enviarSniper();
    desenharRegras();
    desenharDockContas();
  };

  lista.replaceChildren(...regras.map((r) => {
    const ehItem = r.tipo === 'item';
    const icone = ehItem ? iconeDaRegra(r) : null;
    const sprite = (!ehItem && r.especieId) ? spriteDaEspecie(r.especieId, 'ico-regra') : null;

    let tituloAlvo = '';
    if (r.nomeRegra && r.nomeRegra.trim()) tituloAlvo = r.nomeRegra.trim();
    else if (ehItem) {
      if (r.todosItens) tituloAlvo = '⭐ Todos os Itens do RMT';
      else if (Array.isArray(r.itemIds) && r.itemIds.length > 1) tituloAlvo = `🎒 ${r.itemIds.length} Itens Selecionados`;
      else tituloAlvo = r.alvo || (r.itemId ? `Item #${r.itemId}` : 'qualquer item do RMT');
    } else {
      tituloAlvo = r.alvo || (r.especieId ? `Pokémon #${r.especieId}` : 'qualquer espécie');
    }

    return el('div', { class: 'regra' + (r.ativa ? '' : ' pausada') + (r.id === regraEmEdicao ? ' em-edicao' : '') },
      el('div', { class: 'regra-topo-linha' },
        icone ? el('img', { class: 'ico-regra', src: icone, alt: '' }) : null,
        sprite,
        el('div', { class: 'desc' },
          el('span', { class: 'alvo-titulo' }, `${ehItem ? '🎒' : '🐾'} ${tituloAlvo}`),
          el('small', {}, descreverRegra(r))
        ),
        el('span', { class: 'regra-status-badge' }, r.ativa ? 'Ativa' : 'Pausada')
      ),
      el('div', { class: 'regra-acoes-linha' },
        el('button', { type: 'button', class: 'btn-editar-regra', onclick: () => editarRegra(r) }, '✏️ Editar'),
        el('button', {
          type: 'button', class: 'btn-toggle-regra',
          onclick: () => mudar(r.id, (rs, id) => rs.map((x) => (x.id === id ? { ...x, ativa: !x.ativa } : x)))
        }, r.ativa ? '⏸️ Pausar' : '▶️ Ativar'),
        el('button', {
          type: 'button', class: 'btn-zerar-regra',
          onclick: () => mudar(r.id, (rs, id) => rs.map((x) => (x.id === id ? { ...x, compradas: 0 } : x)))
        }, '🔄 0'),
        el('button', {
          type: 'button', class: 'btn-remover-regra',
          onclick: () => {
            if (confirm(`Remover a regra de ${tituloAlvo}?`)) {
              mudar(r.id, (rs, id) => rs.filter((x) => x.id !== id));
            }
          }
        }, '🗑️')
      )
    );
  }));
}

function selecionarContaSniper(j) {
  if (regraEmEdicao) $('#cancelar-edicao')?.click();
  editando = j;
  atualizarSeletorConta();
  desenharRegras();
}

function atualizarSeletorConta() {
  const cfg = config || window.config || {};
  const contasCfg = cfg.contas || [];
  const sel = $('#sn-conta');
  if (sel) {
    sel.replaceChildren(...contasCfg.map((c, i) =>
      el('option', { value: String(i) }, `${c.nome || `Conta ${i + 1}`}${cfg?.sniper?.contas?.[i]?.ativo ? ' (ligado)' : ''}`)));
    sel.value = String(editando);
  }
  const snAtivo = $('#sn-ativo');
  if (snAtivo) snAtivo.checked = Boolean(cfg?.sniper?.contas?.[editando]?.ativo);
  const tit = $('#titulo-regras-conta');
  if (tit) tit.textContent = `Regras — ${contasCfg[editando]?.nome || `Conta ${editando + 1}`}`;
  if (typeof window.atualizarSeloSniper === 'function') window.atualizarSeloSniper();
  desenharDockContas();
}

function montarSniper() {
  atualizarSeletorConta();
  desenharDockContas();
  carregarCatalogo();
  carregarEspecies();

  const sn = config?.sniper || {};
  if ($('#sn-margem')) $('#sn-margem').value = sn.margemMs || 800;
  if ($('#sn-varredura')) $('#sn-varredura').value = sn.varreduraSeg || 20;
  if ($('#sn-mesmo')) $('#sn-mesmo').checked = sn.mesmoSorteio !== false;
  if ($('#sn-notificacoes')) $('#sn-notificacoes').checked = sn.notificacoes !== false;
  if ($('#sn-notificar-itens')) $('#sn-notificar-itens').checked = Boolean(sn.notificarItens);

  const aplicar = async (parcial) => {
    config.sniper = { ...config.sniper, ...parcial };
    await salvar({ sniper: config.sniper });
    enviarSniper();
  };

  $('#sn-margem')?.addEventListener('change', (e) => {
    const val = Math.min(2500, Math.max(0, Number(e.target.value) || 800));
    e.target.value = val;
    aplicar({ margemMs: val, delayAposLiberarMs: val });
  });

  $('#sn-varredura')?.addEventListener('change', (e) => {
    const val = Math.min(120, Math.max(5, Number(e.target.value) || 20));
    e.target.value = val;
    aplicar({ varreduraSeg: val, varreduraSegundos: val });
  });

  $('#sn-mesmo')?.addEventListener('change', (e) => {
    aplicar({ mesmoSorteio: e.target.checked });
  });

  $('#sn-notificacoes')?.addEventListener('change', (e) => {
    aplicar({ notificacoes: e.target.checked });
  });

  $('#sn-notificar-itens')?.addEventListener('change', (e) => {
    aplicar({ notificarItens: e.target.checked });
  });

  $('#sn-conta')?.addEventListener('change', (e) => selecionarContaSniper(Number(e.target.value)));
  $('#sn-ativo')?.addEventListener('change', async (e) => {
    await salvarConta(editando, { ativo: e.target.checked });
    enviarSniper();
    atualizarSeletorConta();
  });

  const form = $('#form-regra');
  if (!form) return;

  function atualizarItensEscolhidosNoForm(todos, itens = []) {
    const container = $('#item-escolhido');
    if (!form) return;

    const inputItemIds = form.itemIds;
    const inputTodosItens = form.todosItens;
    const inputItemId = form.itemId;
    const inputAlvo = form.alvo;

    if (todos) {
      if (inputTodosItens) inputTodosItens.value = 'true';
      if (inputItemIds) inputItemIds.value = '';
      if (inputItemId) inputItemId.value = '';
      if (inputAlvo) inputAlvo.value = 'Todos os Itens';
      if (container) {
        container.replaceChildren(
          el('span', { class: 'chip-item-escolhido chip-todos' },
            '⭐ Todos os Itens do RMT',
            el('button', {
              type: 'button',
              class: 'btn-remover-chip',
              title: 'Limpar seleção',
              onclick: (e) => {
                e.stopPropagation();
                atualizarItensEscolhidosNoForm(false, []);
              }
            }, '×')
          )
        );
      }
      return;
    }

    if (inputTodosItens) inputTodosItens.value = 'false';

    if (!Array.isArray(itens) || itens.length === 0) {
      if (inputItemIds) inputItemIds.value = '';
      if (container) {
        container.replaceChildren(el('span', { class: 'texto-vazio' }, 'nenhum item escolhido'));
      }
      return;
    }

    if (inputItemIds) {
      inputItemIds.value = itens.map((x) => x.id).join(',');
    }

    if (itens.length === 1) {
      if (inputItemId) inputItemId.value = itens[0].id;
      if (inputAlvo && (!inputAlvo.value || inputAlvo.value === 'Todos os Itens')) {
        inputAlvo.value = itens[0].name || '';
      }
    } else {
      if (inputItemId) inputItemId.value = '';
      if (inputAlvo && (!inputAlvo.value || inputAlvo.value === 'Todos os Itens')) {
        inputAlvo.value = itens.map((x) => x.name).join(', ');
      }
    }

    if (container) {
      container.replaceChildren(...itens.map((it) =>
        el('span', { class: 'chip-item-escolhido' },
          it.icone ? el('img', { src: it.icone, alt: '' }) : null,
          el('span', {}, it.name || `Item #${it.id}`),
          el('button', {
            type: 'button',
            class: 'btn-remover-chip',
            title: `Remover ${it.name}`,
            onclick: (e) => {
              e.stopPropagation();
              const novos = itens.filter((x) => x.id !== it.id);
              atualizarItensEscolhidosNoForm(false, novos);
            }
          }, '×')
        )
      ));
    }
  }

  function atualizarEspecieEscolhidaNoForm(esp) {
    const container = $('#especie-escolhida');
    if (!form) return;

    const inputEspecieId = form.especieId;
    const inputAlvo = form.alvo;

    if (!esp || !esp.id) {
      if (inputEspecieId) inputEspecieId.value = '';
      if (container) {
        container.replaceChildren(el('span', { class: 'texto-vazio' }, 'qualquer espécie'));
      }
      return;
    }

    if (inputEspecieId) inputEspecieId.value = String(esp.id);
    if (inputAlvo && (!inputAlvo.value || inputAlvo.value === 'qualquer espécie')) {
      inputAlvo.value = esp.nome || '';
    }

    if (container) {
      const img = el('img', { alt: '', 'data-especie': String(esp.id), style: 'width: 20px; height: 20px; vertical-align: middle; margin-right: 4px;' });
      const pronto = especies.sprites.get(esp.id);
      if (pronto) img.src = pronto;
      else if (pronto === null) img.classList.add('sem-sprite-img');
      else observadorSprites.observe(img);

      container.replaceChildren(
        el('span', { class: 'chip-item-escolhido' },
          img,
          el('span', {}, `#${esp.id} ${esp.nome}`),
          el('button', {
            type: 'button',
            class: 'btn-remover-chip',
            title: 'Remover espécie',
            onclick: (e) => {
              e.stopPropagation();
              atualizarEspecieEscolhidaNoForm(null);
            }
          }, '×')
        )
      );
    }
  }

  $('#abrir-catalogo')?.addEventListener('click', async () => {
    await carregarCatalogo();
    let itensIniciais = [];
    const todos = form.todosItens?.value === 'true';
    const itemIdsStr = form.itemIds?.value || '';
    const itemIdVal = Number(form.itemId?.value) || 0;

    if (itemIdsStr) {
      const ids = itemIdsStr.split(',').map((x) => Number(x.trim())).filter(Boolean);
      itensIniciais = ids.map((id) => catalogo.lista.find((x) => x.id === id) || { id, name: `Item #${id}` });
    } else if (itemIdVal > 0) {
      const it = catalogo.lista.find((x) => x.id === itemIdVal) || { id: itemIdVal, name: form.alvo?.value || `Item #${itemIdVal}` };
      itensIniciais = [it];
    } else if (form.alvo?.value && form.alvo.value !== 'Todos os Itens') {
      const nomes = form.alvo.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      for (const n of nomes) {
        const it = catalogo.lista.find((x) => x.name.toLowerCase() === n);
        if (it) itensIniciais.push(it);
      }
    }

    abrirCatalogo({ todos, itens: itensIniciais }, ({ todos: selTodos, itens: selItens }) => {
      atualizarItensEscolhidosNoForm(selTodos, selItens);
    });
  });

  $('#abrir-especies')?.addEventListener('click', async () => {
    await carregarEspecies();
    abrirEspecies((esp) => {
      atualizarEspecieEscolhidaNoForm(esp);
    });
  });

  form.itemId?.addEventListener('input', () => {
    const val = Number(form.itemId.value);
    if (val > 0) {
      const it = catalogo.lista.find((x) => x.id === val) || { id: val, name: `Item #${val}` };
      atualizarItensEscolhidosNoForm(false, [it]);
    } else if (!form.itemIds?.value) {
      atualizarItensEscolhidosNoForm(false, []);
    }
  });

  $('#sn-preset-competitivo')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      if (form.notaProjetadaMin) form.notaProjetadaMin.value = '3.3';
      if (form.ivChaveMin) form.ivChaveMin.value = '28';
    }
  });

  $('#btn-preset-farm-fisico')?.addEventListener('click', () => {
    if (form.potenciaMin) form.potenciaMin.value = '4';
    if (form.ivAtkMin) form.ivAtkMin.value = '32';
    if (form.ivSpeMin) form.ivSpeMin.value = '32';
    if (form.semOutland) form.semOutland.checked = true;
  });

  $('#btn-preset-farm-especial')?.addEventListener('click', () => {
    if (form.potenciaMin) form.potenciaMin.value = '4';
    if (form.ivSpAtkMin) form.ivSpAtkMin.value = '32';
    if (form.ivSpeMin) form.ivSpeMin.value = '32';
    if (form.semOutland) form.semOutland.checked = true;
  });

  $('#btn-preset-limpar-ivs')?.addEventListener('click', () => {
    ['ivChaveMin', 'ivAtkMin', 'ivSpeMin', 'ivSpAtkMin', 'ivHpMin', 'ivDefMin', 'ivSpDefMin'].forEach((k) => {
      if (form[k]) form[k].value = '';
    });
  });

  $('#limpar-filtros')?.addEventListener('click', () => {
    const tipoAtual = form.tipo?.value || 'item';
    form.reset();
    form.tipo.value = tipoAtual;
    atualizarItensEscolhidosNoForm(false, []);
    atualizarEspecieEscolhidaNoForm(null);
    sincronizarTipo();
  });

  const sincronizarTipo = () => {
    const tipo = form.tipo.value;
    form.classList.toggle('tipo-item', tipo === 'item');
    form.classList.toggle('tipo-pokemon', tipo === 'pokemon');

    document.querySelectorAll('#modal-regra-sniper .btn-tipo-card').forEach((btn) => {
      btn.classList.toggle('ativo', btn.dataset.tipo === tipo);
    });

    const rotuloAlvo = $('#rotulo-sn-alvo');
    if (rotuloAlvo) {
      rotuloAlvo.textContent = tipo === 'item'
        ? 'Nomes / Fragmentos de Itens para buscar (separados por vírgula):'
        : 'Nome do Pokémon para buscar:';
    }
  };

  form.tipo?.addEventListener('change', sincronizarTipo);
  form.querySelectorAll('input[name="modo"]').forEach((r) => r.addEventListener('change', sincronizarTipo));
  document.querySelectorAll('#modal-regra-sniper .btn-tipo-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      form.tipo.value = btn.dataset.tipo;
      sincronizarTipo();
    });
  });

  abrirModalRegra = (r = null) => {
    const modal = $('#modal-regra-sniper');
    if (!modal) return;
    const titulo = $('#titulo-modal-regra');
    const btnSalvar = $('#salvar-regra');
    const btnCancelar = $('#cancelar-edicao');

    if (!r) {
      regraEmEdicao = null;
      if (titulo) titulo.textContent = '➕ Nova Regra de Sniper';
      if (btnSalvar) btnSalvar.textContent = 'Adicionar regra';
      if (btnCancelar) btnCancelar.hidden = true;
      form.reset();
      atualizarItensEscolhidosNoForm(false, []);
      atualizarEspecieEscolhidaNoForm(null);
      sincronizarTipo();
    } else {
      regraEmEdicao = r.id;
      if (titulo) titulo.textContent = '✏️ Editar Regra de Sniper';
      if (btnSalvar) btnSalvar.textContent = 'Salvar alterações';
      if (btnCancelar) btnCancelar.hidden = false;
      form.reset();
      form.tipo.value = r.tipo || 'item';
      if (form.nomeRegra) form.nomeRegra.value = r.nomeRegra || '';
      if (form.alvo) form.alvo.value = r.alvo || '';
      if (form.itemId) form.itemId.value = r.itemId || '';
      if (form.especieId) form.especieId.value = r.especieId || '';
      if (form.modo) form.modo.value = r.modo || 'fixo';
      if (form.desconto) form.desconto.value = r.desconto || 30;
      if (form.moedaMedia) form.moedaMedia.value = r.moedaMedia || 'orb';
      if (form.minVendas) form.minVendas.value = r.minVendas || 5;
      if (form.aprovar) form.aprovar.checked = Boolean(r.aprovar);
      if (form.maxGold) form.maxGold.value = r.maxGold || '';
      if (form.maxGemas) form.maxGemas.value = r.maxGemas || '';
      if (form.maxQtd) form.maxQtd.value = r.maxQtd || '';

      if (form.funcaoDesejada) form.funcaoDesejada.value = r.funcaoDesejada || '';
      if (form.notaProjetadaMin) form.notaProjetadaMin.value = r.notaProjetadaMin || '';
      if (form.ivChaveMin) form.ivChaveMin.value = r.ivChaveMin || '';
      if (form.ivAtkMin) form.ivAtkMin.value = r.ivAtkMin || '';
      if (form.ivSpeMin) form.ivSpeMin.value = r.ivSpeMin || '';
      if (form.ivSpAtkMin) form.ivSpAtkMin.value = r.ivSpAtkMin || '';
      if (form.ivHpMin) form.ivHpMin.value = r.ivHpMin || '';
      if (form.ivDefMin) form.ivDefMin.value = r.ivDefMin || '';
      if (form.ivSpDefMin) form.ivSpDefMin.value = r.ivSpDefMin || '';

      const checkFields = ['soShiny', 'soP4', 'soP5', 'soMega', 'soLendario', 'soTmElemental', 'soTmAoe', 'semOutland'];
      for (const cf of checkFields) {
        if (form[cf]) form[cf].checked = Boolean(r[cf]);
      }
      const numFields = ['nivelMin', 'nivelMax', 'potenciaMin', 'potenciaMax', 'ivMin', 'ivMax', 'qualidadeMin', 'qualidadeMax', 'notaMin', 'notaMax', 'descontoFlip', 'limiteVagasLoja'];
      for (const nf of numFields) {
        if (form[nf]) form[nf].value = r[nf] || '';
      }
      if (form.pedirAprovacaoSeLotado) form.pedirAprovacaoSeLotado.checked = r.pedirAprovacaoSeLotado !== false;
      if (form.autoAnunciar) form.autoAnunciar.checked = r.autoAnunciar !== false;

      if (r.tipo === 'item') {
        if (r.todosItens) {
          atualizarItensEscolhidosNoForm(true, []);
        } else if (Array.isArray(r.itemIds) && r.itemIds.length > 0) {
          const itens = r.itemIds.map((id) => catalogo.lista.find((x) => x.id === id) || { id, name: `Item #${id}` });
          atualizarItensEscolhidosNoForm(false, itens);
        } else if (r.itemId) {
          const it = catalogo.lista.find((x) => x.id === r.itemId) || { id: r.itemId, name: r.alvo || `Item #${r.itemId}` };
          atualizarItensEscolhidosNoForm(false, [it]);
        } else {
          atualizarItensEscolhidosNoForm(false, []);
        }
        atualizarEspecieEscolhidaNoForm(null);
      } else {
        if (r.especieId) {
          const esp = (especies.lista || []).find((x) => x.id === r.especieId) || { id: r.especieId, nome: r.alvo || `Pokémon #${r.especieId}` };
          atualizarEspecieEscolhidaNoForm(esp);
        } else {
          atualizarEspecieEscolhidaNoForm(null);
        }
        atualizarItensEscolhidosNoForm(false, []);
      }

      sincronizarTipo();
    }
    modal.hidden = false;
  };

  fecharModalRegra = () => {
    const modal = $('#modal-regra-sniper');
    if (modal) modal.hidden = true;
    regraEmEdicao = null;
    form.reset();
    atualizarItensEscolhidosNoForm(false, []);
    atualizarEspecieEscolhidaNoForm(null);
  };

  $('#btn-abrir-nova-regra')?.addEventListener('click', () => abrirModalRegra(null));
  $('#fechar-modal-regra')?.addEventListener('click', fecharModalRegra);
  $('#cancelar-edicao')?.addEventListener('click', fecharModalRegra);
  $('#fechar-modal-detalhes')?.addEventListener('click', fecharDetalhesPokemon);

  editarRegra = (r) => abrirModalRegra(r);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const tipo = f.get('tipo');
    const anterior = regraEmEdicao && config.sniper.contas[editando].regras.find((x) => x.id === regraEmEdicao);
    const nomeRegra = String(f.get('nomeRegra') || '').trim();

    let regra = {
      id: anterior ? anterior.id : crypto.randomUUID(),
      ativa: anterior ? anterior.ativa : true,
      tipo,
      nomeRegra,
      alvo: String(f.get('alvo') || '').trim(),
      itemId: Number(f.get('itemId')) || 0,
      especieId: Number(f.get('especieId')) || 0,
      modo: f.get('modo') || 'fixo',
      aprovar: f.get('aprovar') === 'on',
      maxGold: Number(f.get('maxGold')) || 0,
      maxGemas: Number(f.get('maxGemas')) || 0,
      maxQtd: Number(f.get('maxQtd')) || 0,
      compradas: anterior ? anterior.compradas || 0 : 0
    };

    if (tipo === 'item') {
      if (f.get('todosItens') === 'true') {
        regra.todosItens = true;
      }
      const itemIdsRaw = String(f.get('itemIds') || '').trim();
      if (itemIdsRaw) {
        regra.itemIds = itemIdsRaw.split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x > 0);
      }
      if (!regra.itemIds || !regra.itemIds.length) {
        if (regra.alvo && typeof regra.alvo === 'string' && catalogo.lista?.length) {
          const nomesAlvo = regra.alvo.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          const ids = [];
          for (const n of nomesAlvo) {
            const it = catalogo.lista.find((x) => x.name.toLowerCase() === n);
            if (it && it.id && !ids.includes(it.id)) ids.push(it.id);
          }
          if (ids.length) regra.itemIds = ids;
        }
      }
      if (regra.modo === 'media') {
        regra.desconto = Number(f.get('desconto')) || 30;
        regra.moedaMedia = f.get('moedaMedia') || 'orb';
        regra.minVendas = Number(f.get('minVendas')) || 5;
      }
    } else if (tipo === 'pokemon') {
      const funcaoDesejada = f.get('funcaoDesejada');
      if (funcaoDesejada) regra.funcaoDesejada = funcaoDesejada;
      if (f.get('notaProjetadaMin')) regra.notaProjetadaMin = Number(f.get('notaProjetadaMin'));
      if (f.get('ivChaveMin')) regra.ivChaveMin = Number(f.get('ivChaveMin'));
      if (f.get('ivAtkMin')) regra.ivAtkMin = Number(f.get('ivAtkMin'));
      if (f.get('ivSpeMin')) regra.ivSpeMin = Number(f.get('ivSpeMin'));
      if (f.get('ivSpAtkMin')) regra.ivSpAtkMin = Number(f.get('ivSpAtkMin'));
      if (f.get('ivHpMin')) regra.ivHpMin = Number(f.get('ivHpMin'));
      if (f.get('ivDefMin')) regra.ivDefMin = Number(f.get('ivDefMin'));
      if (f.get('ivSpDefMin')) regra.ivSpDefMin = Number(f.get('ivSpDefMin'));

      const checkFields = ['soShiny', 'soP4', 'soP5', 'soMega', 'soLendario', 'soTmElemental', 'soTmAoe'];
      for (const cf of checkFields) {
        if (f.get(cf) === 'on') regra[cf] = true;
      }
      regra.semOutland = f.get('semOutland') === 'on';
      const numFields = ['nivelMin', 'nivelMax', 'potenciaMin', 'potenciaMax', 'ivMin', 'ivMax', 'qualidadeMin', 'qualidadeMax', 'notaMin', 'notaMax'];
      for (const nf of numFields) {
        const val = String(f.get(nf) ?? '').trim().replace(',', '.');
        if (val !== '' && Number.isFinite(Number(val))) regra[nf] = Number(val);
      }
    } else if (tipo === 'flip') {
      if (f.get('descontoFlip')) regra.descontoFlip = Number(f.get('descontoFlip'));
      if (f.get('limiteVagasLoja')) regra.limiteVagasLoja = Number(f.get('limiteVagasLoja'));
      regra.pedirAprovacaoSeLotado = f.get('pedirAprovacaoSeLotado') === 'on';
      regra.autoAnunciar = f.get('autoAnunciar') === 'on';
      regra.semOutland = f.get('semOutland') === 'on';
    }

    const regrasConta = config.sniper.contas[editando].regras || [];
    const novasRegras = anterior
      ? regrasConta.map((x) => (x.id === regra.id ? regra : x))
      : [...regrasConta, regra];

    await salvarConta(editando, { regras: novasRegras });
    enviarSniper();
    fecharModalRegra();
    desenharRegras();
    desenharDockContas();
  });

  desenharRegras();
}

// ------------------------------------------------------------------ Sorteios
function registrarSorteio(i, s) {
  const chave = `${i}:${s.id}:${s.em}`;
  if (s.resultado === 'aguardando') {
    sorteiosAbertos.set(chave, { ...s, conta: i, uid: chave });
    adicionarLog(i, { em: s.em, nivel: 'agendado', msg: `🎲 [Sorteio] Entrou no sorteio: ${s.nome}` });
    return desenharSorteios();
  }
  sorteiosAbertos.delete(chave);
  if (typeof window.guardarCompra === 'function') {
    window.guardarCompra({ ...s, uid: chave, conta: i, origem: s.origem || 'sniper', tipo: 'sorteio' });
  }

  const rotuloRes = ROTULO_RESULTADO[s.resultado] || s.resultado;
  const nivel = s.resultado === 'ganhou' ? 'comprado' : 'aviso';
  adicionarLog(i, { em: s.em, nivel, msg: `🎲 [Sorteio] ${s.nome} → ${rotuloRes}` });

  if (s.resultado === 'ganhou') {
    window.Sons?.tocarSom('sniper');
    dispararNotificacao({
      titulo: `🎉 Ganhou no Sorteio! (${config?.contas?.[i]?.nome || `Conta ${i + 1}`})`,
      corpo: `Ganhou ${s.nome} no Mercado!`,
      tag: `sorteio_${s.id || chave}`,
      focar: 'sniper'
    });
  }
}

function desenharSorteios() {
  const container = $('#sorteios');
  if (!container) return;
  const lista = [...sorteiosAbertos.values(), ...compras.filter((c) => c.tipo === 'sorteio' || c.origem === 'sorteio')]
    .sort((a, b) => b.em - a.em)
    .slice(0, 100);

  if (!lista.length) {
    container.replaceChildren(el('div', { class: 'vazio-sorteios-card' },
      el('span', { class: 'ico-vazio' }, '🎲'),
      el('strong', {}, 'Nenhum sorteio registrado ainda')
    ));
    return;
  }

  container.replaceChildren(...lista.map((s) => {
    const corConta = CORES_CONTAS[s.conta % CORES_CONTAS.length];
    const contaNome = config?.contas?.[s.conta]?.nome || `Conta ${s.conta + 1}`;
    return el('div', { class: `linha-sorteio ${s.resultado || ''}` },
      el('span', { class: 'hora' }, horaMinSec(s.em)),
      el('span', { class: 'conta-log-badge', style: `background: ${corConta}; color: #fff;` }, contaNome),
      Number(s.speciesId) > 0 ? spriteDaEspecie(s.speciesId, 'ico-regra', s.shiny) : null,
      el('span', { class: 'nome' }, s.nome),
      el('span', { class: 'preco-sorteio' }, `${numBR(s.preco)} ${s.moeda === 'orb' ? 'G' : 'C'}`),
      el('b', { class: 'resultado-sorteio-pill' }, s.resultado || 'aguardando')
    );
  }));
}

window.catalogo = catalogo;
window.especies = especies;
window.carregarCatalogo = carregarCatalogo;
window.carregarEspecies = carregarEspecies;
window.abrirCatalogo = abrirCatalogo;
window.fecharCatalogo = fecharCatalogo;
window.abrirEspecies = abrirEspecies;
window.fecharEspecies = fecharEspecies;
window.obterGolpesFortes = obterGolpesFortes;
window.itemCasouComRegras = itemCasouComRegras;
window.receberSugestao = receberSugestao;
window.resolverSugestao = resolverSugestao;
window.desenharSugestoes = desenharSugestoes;
window.abrirDetalhesPokemon = abrirDetalhesPokemon;
window.fecharDetalhesPokemon = fecharDetalhesPokemon;
window.montarSniper = montarSniper;
window.selecionarContaSniper = selecionarContaSniper;
window.atualizarSeletorConta = atualizarSeletorConta;
window.desenharRegras = desenharRegras;
window.abrirModalRegra = abrirModalRegra;
window.fecharModalRegra = fecharModalRegra;
window.registrarSorteio = registrarSorteio;
window.desenharSorteios = desenharSorteios;
window.pedirSprite = pedirSprite;
window.alternarTabLog = alternarTabLog;
