// ------------------------------------------------------------------ 🛒 NEXO Mercado Central: Relatório Diário, Cotações RMT, Radar & Histórico 24h
// Módulo dedicado para o Mercado no padrão visual Sniper.

const HG_JANELA_MS = 24 * 3600_000;
const HG_INTERVALO_MS = 60_000;
const HG_ESPERA_MS = 120_000;

// Estado local do Mercado
const mercado = {
  lidos: new Map(),
  medias: {},
  em: null,
  conta: 0,
  filtro: ''
};

const hgEstado = { leitor: -1, pediuEm: 0, recebidoEm: 0, falhou: false };

// Filtros do Relatório Diário de Operações
const filtroRelatorio = {
  periodo: 'hoje',
  tipo: 'todos',
  conta: 'todas',
  busca: ''
};

// ------------------------------------------------------------------ 📅 RELATÓRIO DIÁRIO DE OPERAÇÕES

// Normaliza o registro de compra/venda/sorteio
function normalizarOperacao(op, contaIdx = 0) {
  return {
    uid: op.uid || `op_${contaIdx}_${op.id || Date.now()}_${Math.random()}`,
    em: Number(op.em) || Date.now(),
    conta: op.conta != null ? Number(op.conta) : contaIdx,
    origem: op.origem || 'mercado',
    tipo: op.tipo || (op.resultado === 'vendido' ? 'venda' : 'compra'),
    alvo: op.alvo || (op.speciesId ? 'pokemon' : 'item'),
    nome: String(op.nome || op.name || 'Desconhecido'),
    qtd: Number(op.qtd || op.quantidade) || 1,
    preco: Number(op.preco || op.price) || 0,
    total: Number(op.total) || (Number(op.preco || op.price) || 0) * (Number(op.qtd || op.quantidade) || 1),
    moeda: op.moeda === 'orb' ? 'orb' : 'gold',
    resultado: op.resultado || 'sem resposta',
    motivo: String(op.motivo || '').slice(0, 200),
    speciesId: op.speciesId ?? null,
    itemId: op.itemId ?? null,
    nivel: op.nivel ?? null,
    shiny: Boolean(op.shiny)
  };
}

// Guarda uma compra/venda e atualiza a interface
function guardarCompra(registro) {
  const norm = normalizarOperacao(registro, registro.conta ?? 0);
  const lista = window.compras || [];
  window.compras = [norm, ...lista.filter((c) => c && c.uid !== norm.uid)].sort((a, b) => b.em - a.em).slice(0, 2000);
  if (window.central?.registrarCompras) {
    window.central.registrarCompras([norm]);
  }
  desenharRelatorioDiarioMercado();
  if (typeof window.desenharSorteios === 'function') {
    window.desenharSorteios();
  }
}

// Obtém todas as operações (histórico finalizado + sorteios abertos no momento)
function obterTodasOperacoes() {
  const ops = [];
  const listaCompras = window.compras || [];
  for (const c of listaCompras) {
    if (c && c.uid) ops.push(normalizarOperacao(c, c.conta));
  }

  const mapaAbertos = window.sorteiosAbertos || new Map();
  for (const s of mapaAbertos.values()) {
    if (s) {
      ops.push(normalizarOperacao({
        ...s,
        tipo: 'sorteio',
        resultado: 'aguardando'
      }, s.conta));
    }
  }

  return ops.sort((a, b) => b.em - a.em);
}

// Filtragem das operações
function filtrarOperacoes(operacoes) {
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const fimHoje = inicioHoje + 86400_000 - 1;
  const inicioOntem = inicioHoje - 86400_000;
  const fimOntem = inicioHoje - 1;

  const termoBusca = (filtroRelatorio.busca || '').trim().toLowerCase();

  return operacoes.filter((op) => {
    // Filtro de Período
    if (filtroRelatorio.periodo === 'hoje') {
      if (op.em < inicioHoje || op.em > fimHoje) return false;
    } else if (filtroRelatorio.periodo === 'ontem') {
      if (op.em < inicioOntem || op.em > fimOntem) return false;
    } else if (filtroRelatorio.periodo === '7d') {
      if (op.em < Date.now() - 7 * 86400_000) return false;
    } else if (filtroRelatorio.periodo === '30d') {
      if (op.em < Date.now() - 30 * 86400_000) return false;
    }

    // Filtro de Conta
    if (filtroRelatorio.conta !== 'todas') {
      if (op.conta !== Number(filtroRelatorio.conta)) return false;
    }

    // Filtro de Tipo de Operação
    if (filtroRelatorio.tipo === 'compras') {
      if (op.tipo === 'venda' || op.resultado === 'vendido') return false;
      if (op.resultado === 'perdeu') return false;
    } else if (filtroRelatorio.tipo === 'vendas') {
      if (op.tipo !== 'venda' && op.resultado !== 'vendido') return false;
    } else if (filtroRelatorio.tipo === 'sorteios') {
      if (op.tipo !== 'sorteio' && !['aguardando', 'ganhou', 'perdeu', 'recusado'].includes(op.resultado)) return false;
    } else if (filtroRelatorio.tipo === 'sorteios_ganhos') {
      if (op.resultado !== 'ganhou') return false;
      if (op.tipo !== 'sorteio' && op.origem !== 'sniper') return false;
    } else if (filtroRelatorio.tipo === 'sorteios_perdidos') {
      if (op.resultado !== 'perdeu') return false;
    }

    // Filtro de Busca Textual
    if (termoBusca) {
      const nomeMatch = op.nome.toLowerCase().includes(termoBusca);
      const motivoMatch = op.motivo && op.motivo.toLowerCase().includes(termoBusca);
      const origemMatch = op.origem && op.origem.toLowerCase().includes(termoBusca);
      if (!nomeMatch && !motivoMatch && !origemMatch) return false;
    }

    return true;
  });
}

// Filtra operações apenas por período e conta para os KPIs do Dashboard
function filtrarOperacoesParaKpis(operacoes) {
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const fimHoje = inicioHoje + 86400_000 - 1;
  const inicioOntem = inicioHoje - 86400_000;
  const fimOntem = inicioHoje - 1;

  return operacoes.filter((op) => {
    if (filtroRelatorio.periodo === 'hoje') {
      if (op.em < inicioHoje || op.em > fimHoje) return false;
    } else if (filtroRelatorio.periodo === 'ontem') {
      if (op.em < inicioOntem || op.em > fimOntem) return false;
    } else if (filtroRelatorio.periodo === '7d') {
      if (op.em < Date.now() - 7 * 86400_000) return false;
    } else if (filtroRelatorio.periodo === '30d') {
      if (op.em < Date.now() - 30 * 86400_000) return false;
    }
    if (filtroRelatorio.conta !== 'todas') {
      if (op.conta !== Number(filtroRelatorio.conta)) return false;
    }
    return true;
  });
}

function calcularKpisMercado(operacoesDoPeriodo) {
  let compras = 0;
  let vendas = 0;
  let gastoGold = 0;
  let gastoOrb = 0;
  let receitaGold = 0;
  let receitaOrb = 0;
  let sorteiosGanhos = 0;
  let sorteiosPerdidos = 0;
  let sorteiosAguardando = 0;

  for (const op of operacoesDoPeriodo) {
    if (op.tipo === 'venda' || op.resultado === 'vendido') {
      vendas++;
      if (op.moeda === 'orb') receitaOrb += op.total;
      else receitaGold += op.total;
    } else if (op.resultado === 'ganhou' || op.resultado === 'comprado' || op.tipo === 'compra') {
      if (op.resultado !== 'recusado' && op.resultado !== 'perdeu') {
        compras++;
        if (op.tipo === 'sorteio' || op.origem === 'sniper') sorteiosGanhos++;
        if (op.moeda === 'orb') gastoOrb += op.total;
        else gastoGold += op.total;
      }
    } else if (op.resultado === 'perdeu') {
      sorteiosPerdidos++;
    } else if (op.resultado === 'aguardando') {
      sorteiosAguardando++;
    }
  }

  const saldoGold = receitaGold - gastoGold;
  const saldoOrb = receitaOrb - gastoOrb;
  const totalSorteiosResolvidos = sorteiosGanhos + sorteiosPerdidos;
  const taxaVit = totalSorteiosResolvidos > 0 ? Math.round((sorteiosGanhos / totalSorteiosResolvidos) * 100) : 0;

  return {
    compras,
    vendas,
    gastoGold,
    gastoOrb,
    receitaGold,
    receitaOrb,
    saldoGold,
    saldoOrb,
    sorteiosGanhos,
    sorteiosPerdidos,
    sorteiosAguardando,
    taxaVit
  };
}

// Formatação amigável do dia
function formatarTituloDia(chaveData, timestamp) {
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const inicioOntem = inicioHoje - 86400_000;

  const dataOp = new Date(timestamp);
  const dataFormatada = dataOp.toLocaleDateString('pt-BR');

  if (timestamp >= inicioHoje && timestamp < inicioHoje + 86400_000) {
    return `Hoje · ${dataFormatada}`;
  }
  if (timestamp >= inicioOntem && timestamp < inicioHoje) {
    return `Ontem · ${dataFormatada}`;
  }

  // Nome do dia da semana
  const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const diaSemana = diasSemana[dataOp.getDay()];
  return `${diaSemana} · ${dataFormatada}`;
}

// Agrupamento das operações por dia
function agruparOperacoesPorDia(operacoes) {
  const grupos = new Map(); // chaveData (YYYY-MM-DD) -> { chave, titulo, timestamp, operacoes: [], stats }

  for (const op of operacoes) {
    const d = new Date(op.em);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (!grupos.has(chave)) {
      grupos.set(chave, {
        chave,
        titulo: formatarTituloDia(chave, op.em),
        timestamp: op.em,
        operacoes: [],
        stats: {
          compras: 0,
          gastoGold: 0,
          gastoOrb: 0,
          vendas: 0,
          receitaGold: 0,
          receitaOrb: 0,
          sorteiosGanhos: 0,
          sorteiosPerdidos: 0,
          sorteiosAguardando: 0
        }
      });
    }

    const g = grupos.get(chave);
    g.operacoes.push(op);

    // Atualiza estatísticas do dia
    if (op.tipo === 'venda' || op.resultado === 'vendido') {
      g.stats.vendas++;
      if (op.moeda === 'orb') g.stats.receitaOrb += op.total;
      else g.stats.receitaGold += op.total;
    } else if (op.resultado === 'ganhou' || op.resultado === 'comprado') {
      g.stats.compras++;
      if (op.tipo === 'sorteio' || op.origem === 'sniper') g.stats.sorteiosGanhos++;
      if (op.moeda === 'orb') g.stats.gastoOrb += op.total;
      else g.stats.gastoGold += op.total;
    } else if (op.resultado === 'perdeu') {
      g.stats.sorteiosPerdidos++;
    } else if (op.resultado === 'aguardando') {
      g.stats.sorteiosAguardando++;
    }
  }

  // Ordena os grupos da data mais recente para a mais antiga
  return [...grupos.values()].sort((a, b) => b.chave.localeCompare(a.chave));
}

// Atualiza o Resumo Rápido de Hoje na barra lateral
function atualizarResumoHojeSidebar(todasOperacoes) {
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const opsHoje = todasOperacoes.filter((op) => op.em >= inicioHoje);

  let compras = 0;
  let vendas = 0;
  let sorteiosGanhos = 0;
  let sorteiosPerdidos = 0;
  let gastoGold = 0;
  let gastoOrb = 0;

  for (const op of opsHoje) {
    if (op.tipo === 'venda' || op.resultado === 'vendido') {
      vendas++;
    } else if (op.resultado === 'ganhou' || op.resultado === 'comprado') {
      compras++;
      if (op.tipo === 'sorteio' || op.origem === 'sniper') sorteiosGanhos++;
      if (op.moeda === 'orb') gastoOrb += op.total;
      else gastoGold += op.total;
    } else if (op.resultado === 'perdeu') {
      sorteiosPerdidos++;
    }
  }

  const elCompras = $('#mercado-resumo-compras');
  const elVendas = $('#mercado-resumo-vendas');
  const elSorteios = $('#mercado-resumo-sorteios');
  const elGasto = $('#mercado-resumo-gasto');

  if (elCompras) elCompras.textContent = compras;
  if (elVendas) elVendas.textContent = vendas;
  if (elSorteios) elSorteios.textContent = `${sorteiosGanhos + sorteiosPerdidos} (${sorteiosGanhos}🏆 / ${sorteiosPerdidos}❌)`;
  if (elGasto) elGasto.textContent = `${window.numBR(gastoGold)} Coins · ${window.numBR(gastoOrb)} Gemas`;
}

// Renderiza o Dashboard de Mercado e a lista de operações
function desenharRelatorioDiarioMercado() {
  if (!$('#vista-mercado')?.classList.contains('ativa')) return;
  const container = $('#mercado-relatorio-dias');
  if (!container) return;

  const todas = obterTodasOperacoes();
  atualizarResumoHojeSidebar(todas);

  // Calcula KPIs do Dashboard para o período e conta selecionados
  const opsParaKpis = filtrarOperacoesParaKpis(todas);
  const kpis = calcularKpisMercado(opsParaKpis);

  // Atualiza os grandes cards de KPIs do Dashboard
  const elCmpQtd = $('#dash-kpi-compras-qtd');
  if (elCmpQtd) elCmpQtd.textContent = `${kpis.compras} ${kpis.compras === 1 ? 'compra' : 'compras'}`;
  const elCmpGasto = $('#dash-kpi-compras-gasto');
  if (elCmpGasto) elCmpGasto.textContent = `Gasto: ${window.numBR(kpis.gastoGold)} Coins · ${window.numBR(kpis.gastoOrb)} Gemas`;

  const elVenQtd = $('#dash-kpi-vendas-qtd');
  if (elVenQtd) elVenQtd.textContent = `${kpis.vendas} ${kpis.vendas === 1 ? 'venda' : 'vendas'}`;
  const elVenRec = $('#dash-kpi-vendas-receita');
  if (elVenRec) elVenRec.textContent = `Receita: ${window.numBR(kpis.receitaGold)} Coins · ${window.numBR(kpis.receitaOrb)} Gemas`;

  const elBalGold = $('#dash-kpi-balanco-gold');
  if (elBalGold) elBalGold.textContent = `${kpis.saldoGold >= 0 ? '+' : ''}${window.numBR(kpis.saldoGold)} Coins`;
  const elBalOrb = $('#dash-kpi-balanco-orb');
  if (elBalOrb) elBalOrb.textContent = `${kpis.saldoOrb >= 0 ? '+' : ''}${window.numBR(kpis.saldoOrb)} Gemas`;

  const elBalBadge = $('#dash-kpi-balanco-badge');
  if (elBalBadge) {
    if (kpis.saldoGold > 0 || (kpis.saldoGold === 0 && kpis.saldoOrb > 0)) {
      elBalBadge.className = 'badge-balanco lucro';
      elBalBadge.textContent = 'Lucro Líquido';
    } else if (kpis.saldoGold < 0 || (kpis.saldoGold === 0 && kpis.saldoOrb < 0)) {
      elBalBadge.className = 'badge-balanco deficit';
      elBalBadge.textContent = 'Déficit Líquido';
    } else {
      elBalBadge.className = 'badge-balanco neutro';
      elBalBadge.textContent = 'Equilibrado';
    }
  }

  const elSortTaxa = $('#dash-kpi-sorteios-taxa');
  if (elSortTaxa) elSortTaxa.textContent = `${kpis.taxaVit}% vitórias`;
  const elSortDet = $('#dash-kpi-sorteios-detalhe');
  if (elSortDet) elSortDet.textContent = `${kpis.sorteiosGanhos}🏆 / ${kpis.sorteiosPerdidos}❌${kpis.sorteiosAguardando ? ` · ${kpis.sorteiosAguardando}⏳ ativos` : ''}`;

  // Atualiza estado ativo dos chips de operação no topo do Dashboard
  const chipsTipo = $$('#mercado-dash-chips-tipo .dash-chip-btn');
  chipsTipo.forEach((btn) => {
    btn.classList.toggle('ativa', (btn.dataset.tipo || 'todos') === (filtroRelatorio.tipo || 'todos'));
  });

  // Filtra as operações aplicando também o tipo e busca
  const filtradas = filtrarOperacoes(todas);

  const contagemEl = $('#relatorio-contagem');
  if (contagemEl) {
    const rotuloTipo = filtroRelatorio.tipo === 'compras' ? 'compras'
      : filtroRelatorio.tipo === 'vendas' ? 'vendas'
      : filtroRelatorio.tipo === 'sorteios' ? 'sorteios'
      : 'operações';
    contagemEl.textContent = `(${filtradas.length} ${rotuloTipo})`;
  }

  if (!filtradas.length) {
    const msgVazio = filtroRelatorio.tipo === 'compras'
      ? 'Nenhuma compra registrada para o período e conta selecionados.'
      : filtroRelatorio.tipo === 'vendas'
      ? 'Nenhuma venda registrada para o período e conta selecionados.'
      : 'Não há registros de compras, vendas ou sorteios correspondentes aos filtros selecionados.';

    container.replaceChildren(
      el('div', { class: 'vazio-relatorio-card' },
        el('span', { class: 'ico-vazio' }, '📊'),
        el('strong', {}, 'Nenhuma operação encontrada'),
        el('p', {}, msgVazio)
      )
    );
    return;
  }

  const gruposPorDia = agruparOperacoesPorDia(filtradas);

  container.replaceChildren(...gruposPorDia.map((grupo) => {
    // Cabeçalho do Bloco do Dia
    const headerBloco = el('div', { class: 'relatorio-dia-header' },
      el('div', { class: 'relatorio-dia-titulo-wrap' },
        el('h3', { class: 'relatorio-dia-titulo' }, grupo.titulo),
        el('span', { class: 'relatorio-dia-qtd-badge' }, `${grupo.operacoes.length} ativ.`)
      ),
      el('div', { class: 'relatorio-dia-totais' },
        grupo.stats.compras > 0 ? el('span', { class: 'tag-tot-compra' }, `🛒 ${grupo.stats.compras} compr.`) : null,
        grupo.stats.vendas > 0 ? el('span', { class: 'tag-tot-venda' }, `💰 ${grupo.stats.vendas} vend.`) : null,
        (grupo.stats.sorteiosGanhos + grupo.stats.sorteiosPerdidos + grupo.stats.sorteiosAguardando) > 0 ?
          el('span', { class: 'tag-tot-sorteio' }, `🎲 ${grupo.stats.sorteiosGanhos}🏆 / ${grupo.stats.sorteiosPerdidos}❌${grupo.stats.sorteiosAguardando ? ` / ${grupo.stats.sorteiosAguardando}⏳` : ''}`) : null,
        el('span', { class: 'tag-tot-gasto' }, `🪙 Gasto: ${window.numBR(grupo.stats.gastoGold)} C · ${window.numBR(grupo.stats.gastoOrb)} G`)
      )
    );

    // Lista de cards das operações deste dia
    const listaOps = el('div', { class: 'relatorio-dia-lista' },
      ...grupo.operacoes.map((op) => renderizarCardOperacao(op))
    );

    return el('div', { class: 'relatorio-dia-bloco' }, headerBloco, listaOps);
  }));
}

// Renderiza cada card de operação individual
function renderizarCardOperacao(op) {
  const corConta = (window.CORES_CONTAS && window.CORES_CONTAS[op.conta % window.CORES_CONTAS.length]) || '#3b82f6';
  const contaNome = window.config?.contas?.[op.conta]?.nome || `Conta ${op.conta + 1}`;

  // Definição de classes e rótulos
  let badgeTipo = '';
  let badgeTipoClass = '';
  let resClass = (op.resultado || 'sem-resposta').replace(' ', '-');
  let rotuloRes = ROTULO_RESULTADO[op.resultado] || op.resultado;

  if (op.tipo === 'venda' || op.resultado === 'vendido') {
    badgeTipo = '💰 Venda';
    badgeTipoClass = 'badge-venda';
    resClass = 'vendido';
    rotuloRes = 'vendido';
  } else if (op.resultado === 'aguardando') {
    badgeTipo = '🎲 Sorteio';
    badgeTipoClass = 'badge-sorteio-aguardando';
    rotuloRes = 'aguardando…';
  } else if (op.resultado === 'ganhou') {
    badgeTipo = op.tipo === 'sorteio' || op.origem === 'sniper' ? '🏆 Sorteio Vencido' : '🛒 Compra Concluída';
    badgeTipoClass = 'badge-ganhou';
  } else if (op.resultado === 'perdeu') {
    badgeTipo = '❌ Sorteio Perdido';
    badgeTipoClass = 'badge-perdeu';
  } else if (op.resultado === 'recusado') {
    badgeTipo = '⚠️ Recusado';
    badgeTipoClass = 'badge-recusado';
  } else {
    badgeTipo = '🛒 Operação';
    badgeTipoClass = 'badge-neutro';
  }

  // Sprite / Ícone
  let imgEl = null;
  if (op.speciesId) {
    const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${op.speciesId}.png`;
    imgEl = el('img', { class: 'relatorio-op-sprite', src: spriteUrl, alt: op.nome, loading: 'lazy' });
  } else if (op.itemId && typeof window.iconeDoItem === 'function') {
    const iconeUrl = window.iconeDoItem(op.itemId);
    if (iconeUrl) {
      imgEl = el('img', { class: 'relatorio-op-sprite item-sprite', src: iconeUrl, alt: op.nome, loading: 'lazy' });
    }
  }

  if (!imgEl) {
    const iconeFallback = op.alvo === 'pokemon' ? '🐾' : (op.tipo === 'venda' ? '💰' : '📦');
    imgEl = el('span', { class: 'relatorio-op-icone-fallback' }, iconeFallback);
  }

  // Preço e Moeda
  const precoStr = `${window.numBR(op.total)} ${window.nomeMoeda(op.moeda)}`;

  return el('div', { class: `relatorio-card-operacao ${resClass}` },
    // Coluna 1: Hora e Conta
    el('div', { class: 'relatorio-col-meta' },
      el('span', { class: 'relatorio-hora' }, new Date(op.em).toLocaleTimeString('pt-BR')),
      el('span', { class: 'relatorio-badge-conta', style: `background: ${corConta}; color: #fff;` }, contaNome)
    ),

    // Coluna 2: Ícone / Sprite
    el('div', { class: 'relatorio-col-sprite' }, imgEl),

    // Coluna 3: Nome, quantidade e detalhes
    el('div', { class: 'relatorio-col-info' },
      el('div', { class: 'relatorio-nome-linha' },
        el('strong', { class: 'relatorio-nome' }, `${op.qtd > 1 ? `${op.qtd}× ` : ''}${op.nome}`),
        op.shiny ? el('span', { class: 'badge-shiny' }, '✨ Shiny') : null,
        op.nivel ? el('span', { class: 'badge-nivel' }, `Lv. ${op.nivel}`) : null
      ),
      el('div', { class: 'relatorio-detalhe-linha' },
        el('span', { class: `badge-operacao-tipo ${badgeTipoClass}` }, badgeTipo),
        op.origem ? el('small', { class: 'relatorio-origem' }, `Origem: ${op.origem}`) : null,
        op.motivo ? el('small', { class: 'relatorio-motivo', title: op.motivo }, op.motivo) : null
      )
    ),

    // Coluna 4: Preço e Status
    el('div', { class: 'relatorio-col-preco' },
      el('span', { class: `relatorio-valor ${op.moeda}` }, precoStr),
      el('span', { class: `resultado-sorteio-pill ${resClass}` }, rotuloRes)
    )
  );
}

// ------------------------------------------------------------------ 🏷️ COTAÇÕES RMT

const primeiroNum = (...v) => v.map(Number).find((n) => isFinite(n) && n > 0) ?? null;
const numeroOuNulo = (...v) => v.find((x) => typeof x === 'number' && isFinite(x) && x >= 0) ?? null;

function leituraDe(r, em, cat) {
  const campos = { gold: ['minGold', 'gold', 'menorGold'], orb: ['minOrb', 'orb', 'minGema', 'menorOrb'] };
  const campo = {};
  const valor = {};
  for (const [moeda, nomes] of Object.entries(campos)) {
    campo[moeda] = nomes.some((n) => n in r);
    valor[moeda] = numeroOuNulo(...nomes.map((n) => r[n]));
  }
  return {
    em,
    cat: cat || '',
    nome: r.nome || r.name || '',
    anuncios: numeroOuNulo(r.anuncios),
    campo,
    valor,
    qtd: primeiroNum(r.qtd, r.quantidade, r.total, r.ofertas, r.anuncios)
  };
}

const SEM_LEITURA = { em: null, campo: {}, anuncios: null, valor: {} };

function estadoDoPreco(l, moeda, agora, limiteMs) {
  if (!l || l.em == null) return 'nao_lido';
  if (agora - l.em > limiteMs) return 'desatualizado';
  if (!l.campo[moeda]) return 'nao_lido';
  if (l.anuncios === 0 || l.valor[moeda] == null) return 'sem_oferta';
  return 'disp';
}

const ROTULO_ESTADO = { sem_oferta: 'sem oferta', nao_lido: 'não lido' };
const limiteDesatualizado = () => (Number((window.config?.radar || {}).minutos) || 2) * 2 * 60_000;

function tempoDesde(em) {
  const min = Math.floor((Date.now() - em) / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h`;
}

function categoriaDoItem(nome) {
  const n = String(nome || '').toLowerCase();
  if (/fragment|fragmento/.test(n)) return 'fragment';
  if (/token/.test(n)) return 'boss';
  if (/ticket/.test(n)) return 'ticket';
  if (/casa|house/.test(n)) return 'casa';
  if (/bicicleta|bike/.test(n)) return 'bicicleta';
  if (/caixa|box/.test(n)) return 'box';
  return '';
}

function candidatosNaoLidos() {
  return (window.catalogo?.lista || [])
    .filter((it) => ['pecas', 'fragmentos', 'tickets'].includes(it.grupo))
    .map((it) => ({ id: it.id, nome: it.name, icone: it.icone, cat: categoriaDoItem(it.name) }))
    .filter((c) => c.cat);
}

function desenharCategoriasMercado() {
  const contagem = {};
  for (const l of mercado.lidos.values()) if (l.cat) contagem[l.cat] = (contagem[l.cat] || 0) + 1;
  const container = $('#mercado-cats');
  if (!container) return;
  container.replaceChildren(...CATEGORIAS_MERCADO.map(([id, nome]) =>
    el('button', {
      class: 'cat' + (mercado.filtro === id ? ' on' : ''),
      onclick: () => { mercado.filtro = id; desenharMercado(); }
    },
      nome, id && mercado.em ? el('small', {}, ` ${contagem[id] || 0}`) : null)));
}

function linhaDoMercado(base, l, agora, limite) {
  const eG = estadoDoPreco(l, 'gold', agora, limite);
  const eO = estadoDoPreco(l, 'orb', agora, limite);
  const gold = eG === 'disp' ? l.valor.gold : null;
  const gema = eO === 'disp' ? l.valor.orb : null;
  const ambos = gold != null && gema != null && gema > 0;
  return {
    ...base, eG, eO, gold, gema, ambos,
    goldUlt: l.valor.gold ?? null, gemaUlt: l.valor.orb ?? null, em: l.em,
    coinsPorGema: ambos ? gold / (gema * (1 - COMISSAO)) : null,
    coinsPorGemaVendida: ambos ? (gold * (1 - COMISSAO)) / gema : null
  };
}

function linhasDoMercado(filtro, soAmbas) {
  const agora = Date.now();
  const limite = limiteDesatualizado();
  const linhas = [];
  const pendentes = new Map(candidatosNaoLidos().map((c) => [c.id, c]));

  for (const id of new Set([...mercado.lidos.keys(), ...pendentes.keys()])) {
    const l = mercado.lidos.get(id);
    const cand = pendentes.get(id);
    const cat = l ? l.cat : cand.cat;
    if (filtro && cat !== filtro) continue;

    const it = (window.catalogo?.lista || []).find((x) => x.id === id)
      || [...(window.catalogo?.nossos || []), ...(window.catalogo?.base || [])].filter((x) => x && x.id === id).map((x) => ({ name: x.name, icone: window.iconeDoItem?.(x.icon) }))[0];
    const md = ((mercado.medias || {})[id] || {}).orb || {};
    const row = linhaDoMercado({
      id, cat, nome: (it && it.name) || (l && l.nome) || (cand && cand.nome) || `Item #${id}`, icone: it && it.icone,
      qtd: l ? l.qtd : null, mediaGema: md.media || null, vendasGema: md.unidades || 0
    }, l || SEM_LEITURA, agora, limite);

    if (soAmbas && !row.ambos) continue;
    linhas.push(row);
  }

  const pct = (l) => (l.mediaGema && l.gema ? l.gema / l.mediaGema : Infinity);
  linhas.sort((a, b) => pct(a) - pct(b) || (a.coinsPorGema ?? Infinity) - (b.coinsPorGema ?? Infinity));
  return linhas;
}

function desenharMercado() {
  if (!$('#vista-mercado')?.classList.contains('ativa')) return;
  desenharCategoriasMercado();
  const tabela = $('#mercado-tabela');
  if (!tabela) return;
  if (!mercado.em) {
    tabela.replaceChildren(el('p', { class: 'vazio' }, 'Clique em "Atualizar Mercado" com uma conta conectada.'));
    return;
  }

  const soAmbas = $('#mercado-ambas')?.checked || false;
  const filtro = mercado.filtro;
  const NOME_CAT = Object.fromEntries(CATEGORIAS_MERCADO);
  const limite = limiteDesatualizado();
  const linhas = linhasDoMercado(filtro, soAmbas);

  if (!linhas.length) {
    return tabela.replaceChildren(el('p', { class: 'vazio' },
      soAmbas ? 'Nenhum item desta categoria à venda nas duas moedas agora. Desmarque "Só itens à venda nas duas moedas" para ver todos.' : 'Nenhum anúncio nesta categoria agora.'));
  }

  const num = (n, casas = 0) => (n == null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: casas }));
  const atualizado = new Date(mercado.em).toLocaleTimeString('pt-BR');

  const celulaPreco = (estado, valor, ultimo) => {
    if (estado === 'disp') return el('td', {}, num(valor));
    if (estado === 'desatualizado') {
      return el('td', { class: 'desatualizado', title: `sem leitura há mais de ${Math.round(limite / 60_000)} min` },
        ultimo != null ? [num(ultimo), el('small', {}, ' · desatualizado')] : 'desatualizado');
    }
    return el('td', { class: 'sem-dado' }, ROTULO_ESTADO[estado] || estado);
  };

  const celulaLido = (em) => el('td', { class: 'quando', title: em ? new Date(em).toLocaleString('pt-BR') : 'nunca lido nesta sessão' },
    em ? tempoDesde(em) : '—');

  const contaNome = window.config?.contas?.[mercado.conta]?.nome || `Conta ${mercado.conta + 1}`;

  tabela.replaceChildren(
    el('p', { class: 'nota' }, `${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'} · preços pela ${contaNome}, última leitura às ${atualizado}`),
    el('p', { class: 'nota legenda' }, 'Sem oferta: o jogo respondeu sem anúncio. Não lido: o jogo ainda não mandou o preço. Desatualizado: sem leitura há mais de 2× o intervalo.'),
    el('table', {},
      el('thead', {}, el('tr', {},
        el('th', {}, 'Item'),
        el('th', {}, 'Menor em Coins'),
        el('th', {}, 'Menor em Gemas'),
        el('th', { title: 'Preço médio vendido em Gemas nos últimos 7 dias (unidades vendidas)' }, 'Média 7d Gemas'),
        el('th', { title: 'Menor anúncio em Gemas comparado à média de 7 dias' }, '% da média'),
        el('th', { title: 'Comprar em Coins e revender em Gemas (menor = melhor)' }, 'Coins por Gema'),
        el('th', { title: 'Comprar em Gemas e revender em Coins (maior = melhor)' }, 'Coins/Gema Vend.'),
        el('th', { title: 'Quando o preço foi lido pela última vez' }, 'Lido'),
        el('th', {}, 'Ações')
      )),
      el('tbody', {}, ...linhas.map((l, n) => el('tr', {
        class: [n < 5 && l.mediaGema && l.gema && l.gema / l.mediaGema <= 0.85 ? 'destaque' : '', l.em == null ? 'nao-lido' : ''].filter(Boolean).join(' ')
      },
        el('td', { class: 'item' }, l.icone ? el('img', { src: l.icone, alt: '' }) : null, l.nome,
          el('small', {}, [NOME_CAT[l.cat] && !filtro ? ` · ${NOME_CAT[l.cat]}` : '', l.qtd ? ` · ${num(l.qtd)} à venda` : ''].join(''))),
        celulaPreco(l.eG, l.gold, l.goldUlt),
        celulaPreco(l.eO, l.gema, l.gemaUlt),
        el('td', {}, l.mediaGema ? `${num(l.mediaGema)} (${num(l.vendasGema)} un.)` : '—'),
        el('td', { class: l.mediaGema && l.gema && l.gema / l.mediaGema <= 0.7 ? 'barato' : '' }, l.mediaGema && l.gema ? `${Math.round((l.gema / l.mediaGema) * 100)}%` : '—'),
        el('td', { class: 'calc' }, num(l.coinsPorGema)),
        el('td', { class: 'calc' }, num(l.coinsPorGemaVendida)),
        celulaLido(l.em),
        el('td', {}, el('button', {
          type: 'button',
          class: 'discreto',
          style: 'padding: 3px 8px; font-size: 11px;',
          title: 'Ver vendedores deste item e criar regra no Sniper',
          onclick: () => abrirModalVendedores(l)
        }, '🔍 Ofertas'))
      )))
    )
  );
}

async function receberPrecos(i, dados) {
  if (dados.erro) {
    const tabela = $('#mercado-tabela');
    if (tabela) tabela.replaceChildren(el('p', { class: 'vazio' }, dados.erro));
    return;
  }
  const emItens = dados.emItens || {};
  for (const [id, r] of Object.entries(dados.resumo || {})) {
    if (r && typeof r === 'object') {
      mercado.lidos.set(Number(id), leituraDe(r, emItens[id] || dados.em, (dados.categoria || {})[id]));
    }
  }
  mercado.medias = dados.medias || {};
  mercado.em = dados.em;
  mercado.conta = i;

  const r = window.config?.radar || {};
  const statusRadar = $('#radar-status');
  if (statusRadar) {
    statusRadar.textContent = `Preços lidos às ${new Date(dados.em).toLocaleTimeString('pt-BR')}` +
      (r.ativo ? ` · radar procurando ${r.desconto}% abaixo da média` : '') +
      (r.auto || r.ativo ? ` · próxima leitura em ${r.minutos || 2} min` : '');
  }

  if (typeof window.carregarCatalogo === 'function') {
    await window.carregarCatalogo();
  }
  desenharMercado();
}

function atualizarPrecos(forcarConta) {
  const i = forcarConta != null ? forcarConta : (Number($('#mercado-conta')?.value) || 0);
  const c = window.contas?.[i];
  if (!c || !c.pronta || !(c.estado && c.estado.conectado)) {
    const tab = $('#mercado-tabela');
    if (tab) tab.replaceChildren(el('p', { class: 'vazio' }, 'A conta leitora escolhida não está pronta ou conectada ao jogo.'));
    return;
  }
  c.webview?.send('central', { tipo: 'pedirPrecos' });
}

// ------------------------------------------------------------------ 🎯 RADAR DE OFERTAS

function desenharRadar() {
  const r = window.config?.radar || {};
  const elAtivo = $('#radar-ativo');
  const elDesc = $('#radar-desconto');
  const elMoeda = $('#radar-moeda');
  const elVendas = $('#radar-vendas');
  const elAuto = $('#radar-auto');
  const elMin = $('#radar-minutos');

  if (elAtivo) elAtivo.checked = Boolean(r.ativo);
  if (elDesc) elDesc.value = r.desconto ?? 15;
  if (elMoeda) elMoeda.value = r.moeda || 'orb';
  if (elVendas) elVendas.value = r.vendas ?? 10;
  if (elAuto) elAuto.checked = Boolean(r.auto);
  if (elMin) elMin.value = r.minutos ?? 2;
}

function lerRadarDaTela() {
  return {
    ativo: $('#radar-ativo')?.checked || false,
    desconto: Number($('#radar-desconto')?.value) || 15,
    moeda: $('#radar-moeda')?.value || 'orb',
    vendas: Number($('#radar-vendas')?.value) || 10,
    auto: $('#radar-auto')?.checked || false,
    minutos: Number($('#radar-minutos')?.value) || 2
  };
}

async function salvarRadar() {
  const radar = lerRadarDaTela();
  if (window.config) window.config.radar = radar;
  if (typeof window.salvar === 'function') {
    await window.salvar({ radar });
  }
}

// ------------------------------------------------------------------ 🌐 MERCADO GLOBAL 24H

function podarHistoricoGlobal() {
  const corte = Date.now() - HG_JANELA_MS;
  for (const [id, l] of historicoGlobal) {
    if (l.em < corte) historicoGlobal.delete(id);
  }
}

function pedirHistoricoGlobal() {
  const i = Number($('#mercado-conta')?.value) || 0;
  const c = window.contas?.[i];
  hgEstado.falhou = !c || !c.pronta || !(c.estado && c.estado.conectado);
  if (!hgEstado.falhou) {
    hgEstado.leitor = i;
    hgEstado.pediuEm = Date.now();
    c.webview?.send('central', { tipo: 'pedirHistoricoGlobal' });
  }
  desenharHistoricoGlobal();
}

function receberHistoricoGlobal(i, dados) {
  if (dados.falhou) {
    hgEstado.falhou = true;
    return desenharHistoricoGlobal();
  }
  if (i !== hgEstado.leitor) return;
  const corte = Date.now() - HG_JANELA_MS;
  const novas = (dados.linhas || []).filter((l) => l && l.id != null && l.em >= corte);
  for (const l of novas) historicoGlobal.set(l.id, l);
  podarHistoricoGlobal();
  hgEstado.recebidoEm = Date.now();
  hgEstado.falhou = false;
  if (novas.length && window.central?.registrarGlobal) {
    window.central.registrarGlobal(novas);
  }
  desenharHistoricoGlobal();
}

function desenharHistoricoGlobal() {
  podarHistoricoGlobal();
  const agora = Date.now();
  const linhas = [...historicoGlobal.values()];
  const esperando = hgEstado.pediuEm > 0 && hgEstado.recebidoEm < hgEstado.pediuEm;
  const indisponivel = hgEstado.falhou || (esperando && agora - hgEstado.pediuEm > HG_ESPERA_MS);

  const statusEl = $('#hg-status');
  if (statusEl) {
    statusEl.textContent = indisponivel ? 'Histórico global indisponível agora'
      : hgEstado.recebidoEm ? `atualizado às ${new Date(hgEstado.recebidoEm).toLocaleTimeString('pt-BR')} · ${linhas.length} venda(s) em 24 h`
        : 'aguardando a primeira leitura';
  }

  const recentes = [...linhas].sort((a, b) => b.em - a.em).slice(0, 50);
  const containerRecentes = $('#hg-recentes');
  if (containerRecentes) {
    containerRecentes.replaceChildren(...(recentes.length ? recentes.map((l) => el('div', { class: 'hg-linha' },
      el('span', { class: 'hora' }, new Date(l.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })),
      el('span', { class: 'nome' }, l.descricao || l.nome || '—'),
      el('b', {}, `${window.numBR(l.bruto)} ${window.nomeMoeda(l.moeda)}`))) : [el('p', { class: 'vazio' }, 'Nenhuma venda nas últimas 24 h ainda.')]));
  }

  // Agrupamento dos mais vendidos
  const grupos = new Map();
  for (const l of linhas) {
    if (l.tipo !== 'item') continue;
    const m = /^\s*([\d.]+)\s*[×x]\s*(.+?)\s*$/.exec(l.descricao || '');
    const qtd = m ? Number(m[1].replace(/\./g, '')) : 0;
    if (!m || !(qtd > 0)) continue;
    const g = grupos.get(m[2]) || { nome: m[2], vendas: 0, qtd: 0, total: { gold: 0, orb: 0 }, qtdMoeda: { gold: 0, orb: 0 } };
    g.vendas++;
    g.qtd += qtd;
    g.total[l.moeda] = (g.total[l.moeda] || 0) + l.bruto;
    g.qtdMoeda[l.moeda] = (g.qtdMoeda[l.moeda] || 0) + qtd;
    grupos.set(m[2], g);
  }

  const top = [...grupos.values()].sort((a, b) => b.qtd - a.qtd || b.vendas - a.vendas || a.nome.localeCompare(b.nome)).slice(0, 10);
  const containerTop = $('#hg-top');
  if (containerTop) {
    containerTop.replaceChildren(...(top.length ? top.map((g) => el('div', { class: 'hg-linha top' },
      el('span', { class: 'nome' }, g.nome, el('small', {}, ` · ${g.vendas} venda(s)`)),
      el('span', {}, `${window.numBR(g.qtd)} un.`),
      el('span', { class: 'media' }, [
        g.qtdMoeda.gold ? `${window.numBR(Math.floor(g.total.gold / g.qtdMoeda.gold))} Coins/un.` : null,
        g.qtdMoeda.orb ? `${window.numBR(Math.floor(g.total.orb / g.qtdMoeda.orb))} Gemas/un.` : null
      ].filter(Boolean).join(' · ') || '—'),
      el('b', {}, [g.total.gold ? `${window.numBR(g.total.gold)} Coins` : null, g.total.orb ? `${window.numBR(g.total.orb)} Gemas` : null].filter(Boolean).join(' · ')))) : [el('p', { class: 'vazio' }, 'Nenhum item com quantidade nas vendas de 24 h.')]));
  }
}

// ------------------------------------------------------------------ 💾 PERSISTÊNCIA & CARREGAMENTO

async function migrarSorteiosAntigos() {
  const antigos = (window.config?.sorteios || []).filter((s) => s && s.resultado && s.resultado !== 'aguardando');
  if (!antigos.length) return;
  const listaCompras = window.compras || [];
  const uids = new Set(listaCompras.map((c) => c.uid));
  const novos = antigos
    .map((s) => normalizarOperacao({ ...s, uid: `antigo:${s.conta}:${s.id}:${s.em}` }, Number(s.conta) || 0))
    .filter((r) => !uids.has(r.uid));
  window.compras = [...novos, ...listaCompras].sort((a, b) => b.em - a.em).slice(0, 2000);
  if (novos.length && window.central?.registrarCompras) {
    window.central.registrarCompras(novos);
  }
  if (typeof window.salvar === 'function') {
    await window.salvar({ sorteios: [] });
  }
}

async function carregarHistoricos() {
  try {
    if (window.central?.historicoCompras) {
      const salvas = (await window.central.historicoCompras()) || [];
      window.compras = salvas.filter((c) => c && c.uid).map((c) => normalizarOperacao(c, c.conta));
    }
    if (window.central?.historicoGlobal) {
      for (const l of (await window.central.historicoGlobal()) || []) {
        if (l && l.id != null) historicoGlobal.set(l.id, l);
      }
    }
    await migrarSorteiosAntigos();
  } catch (err) {
    console.error('[mercado] erro ao carregar históricos:', err);
  }
}

// ------------------------------------------------------------------ 💼 MEUS ANÚNCIOS & MODAL DE VENDEDORES

const modalVendedoresEstado = { item: null, moeda: 'gold', ofertas: [] };

function pedirMeusAnunciosContas() {
  (window.contas || []).forEach((c) => {
    if (c?.pronta) c.webview?.send('central', { tipo: 'pedirMeusAnuncios' });
  });
}

function desenharMeusAnuncios() {
  if (!$('#vista-mercado')?.classList.contains('ativa')) return;
  const grid = $('#mercado-meus-grid');
  if (!grid) return;
  const contas = window.contas || [];
  const cfgContas = window.config?.contas || [];
  const blocos = contas.map((c, idx) => {
    const nome = (c?.estado?.tel?.nick) || cfgContas[idx]?.nome || `Conta ${idx + 1}`;
    const m = c?.mercado || {};
    const lista = Array.isArray(m.anuncios) ? m.anuncios : [];
    const ativas = m.vagasAtivas ?? lista.length;
    const limite = m.limiteVagas || 3;
    const online = Boolean(c?.estado?.conectado);

    return el('div', { class: 'mercado-meus-conta-box' },
      el('div', { class: 'mercado-meus-conta-topo' },
        el('b', {}, `${online ? '🟢' : '⚪'} ${nome}`),
        el('span', { class: 'badge-contagem-regras' }, `${ativas} / ${limite} vagas`)),
      lista.length
        ? el('div', { class: 'mercado-meus-lista' }, ...lista.map((an) => {
            const moedaNome = an.moeda === 'orb' ? 'Gemas' : 'Coins';
            return el('div', { class: 'mercado-meus-item' },
              el('div', { class: 'mercado-meus-item-esq' },
                el('b', {}, `${an.qtd > 1 ? `${an.qtd}× ` : ''}${an.nome || `#${an.id}`}`),
                an.nivel ? el('small', { class: 'nota' }, `Nv. ${an.nivel}${an.potencia ? ` · P${an.potencia}` : ''}${an.shiny ? ' · ✨ Shiny' : ''}`) : null),
              el('b', { style: an.moeda === 'orb' ? 'color:#c084fc;' : 'color:#fbbf24;' }, `${window.numBR(an.preco)} ${moedaNome}`));
          }))
        : el('p', { class: 'vazio', style: 'margin:6px 0;' }, online ? 'Nenhum anúncio ativo nesta conta.' : 'Conta offline.'));
  });
  grid.replaceChildren(...blocos);
}

function renderizarListaVendedores() {
  const box = $('#mv-lista-ofertas');
  if (!box) return;
  const ofertas = (modalVendedoresEstado.ofertas || []).filter((o) => o && o.aberto !== false);
  if (!ofertas.length) {
    box.replaceChildren(el('p', { class: 'vazio' }, 'Aguardando ou nenhuma oferta aberta encontrada nesta moeda.'));
    return;
  }
  const moedaNome = modalVendedoresEstado.moeda === 'orb' ? 'Gemas' : 'Coins';
  const contaIdx = Number($('#mercado-conta')?.value) || 0;
  const nomeConta = window.config?.contas?.[contaIdx]?.nome || `Conta ${contaIdx + 1}`;
  box.replaceChildren(...ofertas
    .slice()
    .sort((a, b) => (Number(a.preco) || 0) - (Number(b.preco) || 0))
    .map((o) => el('div', { class: 'tf-item-row' },
      el('div', { style: 'flex:1; min-width:0;' },
        el('b', {}, `${o.qtd > 1 ? `${o.qtd}× ` : ''}${window.numBR(o.preco)} ${moedaNome}`),
        el('small', { class: 'nota', style: 'margin-left:8px;' }, o.vendedor ? `Vendedor: ${o.vendedor}` : `Anúncio #${o.id}`)),
      el('button', {
        type: 'button',
        class: 'comprar',
        style: 'padding:4px 10px; font-size:11.5px;',
        onclick: () => {
          const c = (window.contas || [])[contaIdx];
          if (c?.pronta) c.webview.send('central', { tipo: 'comprarOfertaDireta', id: o.id });
        }
      }, `🛒 Comprar (${nomeConta})`))));
}

function pedirOfertasModalVendedores() {
  const it = modalVendedoresEstado.item;
  const box = $('#mv-lista-ofertas');
  if (!it) return;
  modalVendedoresEstado.ofertas = [];
  if (box) box.replaceChildren(el('p', { class: 'vazio' }, 'Consultando vendedores no servidor…'));
  const contaIdx = Number($('#mercado-conta')?.value) || 0;
  const c = (window.contas || [])[contaIdx];
  if (c?.pronta) {
    c.webview.send('central', { tipo: 'pedirOfertasItem', itemId: it.id, moeda: modalVendedoresEstado.moeda });
  } else if (box) {
    box.replaceChildren(el('p', { class: 'vazio' }, 'Conecte a conta leitora selecionada para buscar vendedores.'));
  }
}

function abrirModalVendedores(item) {
  modalVendedoresEstado.item = item;
  modalVendedoresEstado.moeda = item.eG === 'disp' ? 'gold' : (item.eO === 'disp' ? 'orb' : 'gold');
  const modal = $('#modal-mercado-vendedores');
  if (!modal) return;
  const iconeEl = $('#mv-item-icone');
  if (iconeEl) {
    iconeEl.src = item.icone || '';
    iconeEl.hidden = !item.icone;
  }
  const nomeEl = $('#mv-item-nome');
  if (nomeEl) nomeEl.textContent = item.nome || `Item #${item.id}`;
  document.querySelectorAll('#mv-moeda-nav [data-mv-moeda]').forEach((b) => {
    b.classList.toggle('ativa', b.dataset.mvMoeda === modalVendedoresEstado.moeda);
  });
  modal.hidden = false;
  pedirOfertasModalVendedores();
}

function receberOfertasItem(i, dados) {
  if (!dados || !modalVendedoresEstado.item) return;
  if (Number(dados.itemId) !== Number(modalVendedoresEstado.item.id)) return;
  if (dados.moeda && dados.moeda !== modalVendedoresEstado.moeda) return;
  modalVendedoresEstado.ofertas = Array.isArray(dados.linhas) ? dados.linhas : [];
  renderizarListaVendedores();
}

// ------------------------------------------------------------------ 🔄 NAVEGAÇÃO E SETUP DO MERCADO

function trocarSubabaMercado(subabaNome) {
  const botoes = $$('#mercado-subabas-nav .cfg-subaba-btn');
  botoes.forEach((btn) => {
    btn.classList.toggle('ativa', btn.dataset.subaba === subabaNome);
  });

  const secoes = {
    relatorio: $('#subsecao-mercado-relatorio'),
    precos: $('#subsecao-mercado-precos'),
    meus: $('#subsecao-mercado-meus'),
    radar: $('#subsecao-mercado-radar'),
    global: $('#subsecao-mercado-global'),
    consultor: $('#subsecao-mercado-consultor')
  };

  for (const [nome, elSecao] of Object.entries(secoes)) {
    if (elSecao) {
      elSecao.hidden = (nome !== subabaNome);
    }
  }

  // Executa o redesenho específico da sub-aba aberta
  if (subabaNome === 'relatorio') {
    desenharRelatorioDiarioMercado();
  } else if (subabaNome === 'precos') {
    desenharMercado();
  } else if (subabaNome === 'meus') {
    desenharMeusAnuncios();
    pedirMeusAnunciosContas();
  } else if (subabaNome === 'radar') {
    desenharRadar();
  } else if (subabaNome === 'global') {
    desenharHistoricoGlobal();
    pedirHistoricoGlobal();
  } else if (subabaNome === 'consultor') {
    desenharConsultorMercado();
  }
}

function desenharConsultorMercado() {
  const host = $('#mercado-consultor-grid');
  if (!host) return;
  const i = Number($('#mercado-conta')?.value) || 0;
  const c = contas?.[i];
  const d = window.hunts?.dados?.[i];
  if (!c?.estado?.conectado || !d?.pokemons?.length) {
    if (c?.pronta && typeof window.pedirHunts === 'function') window.pedirHunts(i);
    host.replaceChildren(el('p', { class: 'vazio' }, c?.estado?.conectado ? 'Carregando elenco desta conta… clique novamente em Analisar Carteira em 2s.' : 'Conecte a conta selecionada para analisar a carteira.'));
    return;
  }
  if (!window.AutomacoesExtras) return;
  const recs = window.AutomacoesExtras.analisarCarteiraMercado(d.pokemons, window.PokemonCalc).slice(0, 60);
  if (!recs.length) {
    host.replaceChildren(el('p', { class: 'vazio' }, 'Nenhum Pokémon avaliável encontrado nesta conta.'));
    return;
  }
  const badgeAcao = {
    anunciar: ['💰 Anunciar', 'on'],
    sacrificar: ['🔥 Sacrificar', ''],
    proteger: ['🛡️ Proteger', 'on'],
    avaliar: ['🔎 Avaliar', '']
  };
  host.replaceChildren(...recs.map((r) => {
    const [rotAcao, cls] = badgeAcao[r.acao] || ['🔎', ''];
    const precoTxt = r.precoSugeridoCoins
      ? `~${fmt(r.precoSugeridoCoins)} C${r.precoSugeridoGemas ? ` / ${fmt(r.precoSugeridoGemas)} G` : ''}`
      : 'Sem referência';
    return el('div', { class: 'consultor-card' },
      el('div', { class: 'consultor-topo' },
        el('strong', {}, `${r.shiny ? '✨ ' : ''}${r.nome} (Nv ${fmt(r.nivel)})`),
        el('span', { class: `selo ${cls}` }, rotAcao)),
      el('small', { class: 'nota' }, r.motivo),
      el('div', { class: 'consultor-preco' },
        el('span', {}, `Nota: ${r.nota ? r.nota.toFixed(1) : '—'}`),
        el('b', {}, precoTxt)));
  }));
}

function aoAbrirMercado() {
  if (typeof window.desenharDockContas === 'function') {
    window.desenharDockContas('mercado-dock-contas');
  }
  desenharRelatorioDiarioMercado();
  pedirHistoricoGlobal();
}

function atualizarSeletorContasMercado() {
  const sel = $('#mercado-conta');
  if (!sel) return;
  const contas = window.config?.contas || [];
  sel.replaceChildren(...contas.map((c, i) =>
    el('option', { value: String(i) }, c.nome || `Conta ${i + 1}`)
  ));
}

function montarMercado() {
  atualizarSeletorContasMercado();

  // Sub-abas
  const botoesSubabas = $$('#mercado-subabas-nav .cfg-subaba-btn');
  botoesSubabas.forEach((btn) => {
    btn.addEventListener('click', () => {
      trocarSubabaMercado(btn.dataset.subaba);
    });
  });

  // Chips do Dashboard de Mercado (Ambos, Só Compras, Só Vendas, Sorteios)
  const chipsTipo = $$('#mercado-dash-chips-tipo .dash-chip-btn');
  chipsTipo.forEach((btn) => {
    btn.addEventListener('click', () => {
      filtroRelatorio.tipo = btn.dataset.tipo || 'todos';
      chipsTipo.forEach((b) => b.classList.toggle('ativa', b === btn));
      const elTipo = $('#relatorio-filtro-tipo');
      if (elTipo) elTipo.value = filtroRelatorio.tipo;
      desenharRelatorioDiarioMercado();
    });
  });

  // Filtros do Dashboard e da Barra Lateral (Sincronizados)
  const conectarSelectPeriodo = (sel) => {
    if (!sel) return;
    sel.addEventListener('change', (e) => {
      filtroRelatorio.periodo = e.target.value;
      const outro = sel.id === 'dash-filtro-periodo' ? $('#relatorio-filtro-periodo') : $('#dash-filtro-periodo');
      if (outro) outro.value = e.target.value;
      desenharRelatorioDiarioMercado();
    });
  };
  conectarSelectPeriodo($('#dash-filtro-periodo'));
  conectarSelectPeriodo($('#relatorio-filtro-periodo'));

  const conectarSelectConta = (sel) => {
    if (!sel) return;
    sel.addEventListener('change', (e) => {
      filtroRelatorio.conta = e.target.value;
      const outro = sel.id === 'dash-filtro-conta' ? $('#relatorio-filtro-conta') : $('#dash-filtro-conta');
      if (outro) outro.value = e.target.value;
      desenharRelatorioDiarioMercado();
    });
  };
  conectarSelectConta($('#dash-filtro-conta'));
  conectarSelectConta($('#relatorio-filtro-conta'));

  const conectarBusca = (inp) => {
    if (!inp) return;
    inp.addEventListener('input', (e) => {
      filtroRelatorio.busca = e.target.value;
      const outro = inp.id === 'dash-relatorio-busca' ? $('#relatorio-busca') : $('#dash-relatorio-busca');
      if (outro && outro.value !== e.target.value) outro.value = e.target.value;
      desenharRelatorioDiarioMercado();
    });
  };
  conectarBusca($('#dash-relatorio-busca'));
  conectarBusca($('#relatorio-busca'));

  const elTipo = $('#relatorio-filtro-tipo');
  if (elTipo) {
    elTipo.addEventListener('change', (e) => {
      filtroRelatorio.tipo = e.target.value;
      chipsTipo.forEach((b) => b.classList.toggle('ativa', b.dataset.tipo === e.target.value));
      desenharRelatorioDiarioMercado();
    });
  }

  // Botão Atualizar Mercado
  const btnAtualizar = $('#mercado-atualizar');
  if (btnAtualizar) {
    btnAtualizar.addEventListener('click', () => {
      atualizarPrecos();
      pedirHistoricoGlobal();
      pedirMeusAnunciosContas();
    });
  }

  $('#mercado-meus-atualizar')?.addEventListener('click', () => {
    pedirMeusAnunciosContas();
    desenharMeusAnuncios();
  });

  $('#mercado-consultor-atualizar')?.addEventListener('click', () => {
    const i = Number($('#mercado-conta')?.value) || 0;
    if (typeof window.pedirHunts === 'function') window.pedirHunts(i);
    setTimeout(desenharConsultorMercado, 300);
  });

  $('#mercado-estender-btn')?.addEventListener('click', async () => {
    const i = Number($('#mercado-conta')?.value) || 0;
    const c = contas?.[i];
    const anuncios = c?.estado?.extras?.meusAnuncios || c?.mercado?.anuncios || [];
    const lista = window.AutomacoesExtras?.listarAnunciosParaEstender?.(anuncios) || [];
    if (!lista.length) {
      if (typeof window.adicionarLog === 'function') window.adicionarLog(i, { nivel: 'info', msg: '⏳ [Mercado] Nenhum anúncio com menos de 6h restantes.' });
      return;
    }
    for (const a of lista) {
      await window.executarAcaoJogo?.(i, 'marketEstender', { id: a.id, dias: 1 }, 6000);
    }
    if (typeof window.adicionarLog === 'function') window.adicionarLog(i, { nivel: 'sucesso', msg: `⏳ [Mercado] Solicitada extensão (+1d) para ${lista.length} anúncio(s).` });
  });

  const fecharVendedores = () => { const m = $('#modal-mercado-vendedores'); if (m) m.hidden = true; };
  $('#fechar-modal-vendedores')?.addEventListener('click', fecharVendedores);
  $('#btn-fechar-vendedores-rodape')?.addEventListener('click', fecharVendedores);
  $('#mv-moeda-nav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mv-moeda]');
    if (!btn) return;
    modalVendedoresEstado.moeda = btn.dataset.mvMoeda || 'gold';
    document.querySelectorAll('#mv-moeda-nav [data-mv-moeda]').forEach((b) => b.classList.toggle('ativa', b === btn));
    pedirOfertasModalVendedores();
  });
  $('#mv-criar-regra-btn')?.addEventListener('click', () => {
    const it = modalVendedoresEstado.item;
    fecharVendedores();
    if (it && typeof window.abrirModalRegraParaItem === 'function') {
      window.abrirModalRegraParaItem(it);
    }
  });

  // Filtro "Só itens à venda nas duas moedas"
  const checkAmbas = $('#mercado-ambas');
  if (checkAmbas) {
    checkAmbas.addEventListener('change', () => {
      desenharMercado();
    });
  }

  // Controles do Radar
  for (const id of ['radar-ativo', 'radar-desconto', 'radar-moeda', 'radar-vendas', 'radar-auto', 'radar-minutos']) {
    const campo = $(`#${id}`);
    if (campo) {
      campo.addEventListener('change', () => salvarRadar());
    }
  }

  // Inicializa o desenho do Relatório Diário e Dock
  desenharRelatorioDiarioMercado();
  desenharRadar();
  if (typeof window.desenharDockContas === 'function') {
    window.desenharDockContas('mercado-dock-contas');
  }
}

// Intervalo para atualizar histórico global enquanto a vista Mercado estiver ativa
setInterval(() => {
  const vistaMercado = $('#vista-mercado');
  if (vistaMercado && vistaMercado.classList.contains('ativa')) {
    pedirHistoricoGlobal();
  }
}, HG_INTERVALO_MS);

// Exportações para window
window.mercado = mercado;
window.historicoGlobal = historicoGlobal;
window.desenharRelatorioDiarioMercado = desenharRelatorioDiarioMercado;
window.desenharMercado = desenharMercado;
window.desenharMeusAnuncios = desenharMeusAnuncios;
window.receberOfertasItem = receberOfertasItem;
window.receberPrecos = receberPrecos;
window.atualizarPrecos = atualizarPrecos;
window.pedirHistoricoGlobal = pedirHistoricoGlobal;
window.receberHistoricoGlobal = receberHistoricoGlobal;
window.desenharHistoricoGlobal = desenharHistoricoGlobal;
window.guardarCompra = guardarCompra;
window.carregarHistoricos = carregarHistoricos;
window.aoAbrirMercado = aoAbrirMercado;
window.montarMercado = montarMercado;
window.atualizarSeletorContasMercado = atualizarSeletorContasMercado;
window.desenharRadar = desenharRadar;
window.salvarRadar = salvarRadar;
window.linhasDoMercado = linhasDoMercado;
window.linhaDoMercado = linhaDoMercado;
window.leituraDe = leituraDe;
window.estadoDoPreco = estadoDoPreco;
