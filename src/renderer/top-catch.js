// ==========================================================================
// 🏆 NEXO — Central Dedicada de Top Catch Semanal
// Layout profissional e espaçoso baseado no padrão NEXO Sniper
// ==========================================================================

let tcContaSelecionada = 0;
let tcFiltroStatus = 'todos'; // 'todos' | 'faltam' | 'concluidos'
let tcFiltroRegiao = 'todas';
let tcTermoBusca = '';
let tcEventosConfigurados = false;

const NOME_REGIAO_TC = {
  kanto: 'Kanto',
  outland: 'Outland',
  johto: 'Johto',
  hoenn: 'Hoenn',
  sinnoh: 'Sinnoh',
  unova: 'Unova',
  kalos: 'Kalos',
  alola: 'Alola',
  galar: 'Galar',
  paldea: 'Paldea'
};

/**
 * Obtém todos os dados calculados de Top Catch para uma conta
 */
function obterDadosTopCatchConta(i) {
  const c = window.contas?.[i];
  const e = c?.estado || {};
  const t = e.tel || {};
  const d = window.hunts?.dados?.[i];
  const tc = window.config?.topCatch?.contas?.[i] || {};
  const cap = window.config?.captura?.contas?.[i] || {};
  const capturados = tc.capturados || {};
  const totalCapturados = Object.keys(capturados).length;
  const tcAtivo = Boolean(cap.ativo && cap.modo === 'topCatch' && tc.ativo);

  // Hunt atual da conta
  const huntAtualSlug = c?.estado?.huntSlug || c?.estado?.hunt || t.hunt;
  const huntAtualObj = d?.hunts?.find((h) => h.slug === huntAtualSlug || h.nome === huntAtualSlug || h.nome === t.hunt);
  const nomeHuntAtual = huntAtualObj?.nome || t.hunt || huntAtualSlug || 'sem hunt';
  const regiaoHuntAtual = huntAtualObj ? (huntAtualObj.regiao || 'kanto') : '';
  const nivelHuntAtual = huntAtualObj?.nivel != null ? huntAtualObj.nivel : null;

  // Espécies faltantes na hunt atual
  const especiesHuntAtual = huntAtualObj?.especies || [];
  const faltamHuntAtual = especiesHuntAtual.filter((esp) => esp && esp.pokeId && !capturados[esp.pokeId]);
  const totalHuntAtual = especiesHuntAtual.length;
  const pctHuntAtual = totalHuntAtual > 0 ? Math.round(((totalHuntAtual - faltamHuntAtual.length) / totalHuntAtual) * 100) : 0;

  const regioesPermitidas = Array.isArray(tc.regioes) && tc.regioes.length
    ? tc.regioes
    : (window.REGIOES_PADRAO_TOP_CATCH || ['kanto', 'outland', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea']);

  let mapasComStatus = [];
  let mapasPendentes = [];
  let mapasConcluidos = [];
  let resumoRegioes = [];

  if (d?.hunts && Array.isArray(d.hunts)) {
    const huntsValidas = d.hunts.filter((h) =>
      h && h.slug && h.slug !== 'centro_pokemon' && h.liberada && Array.isArray(h.especies) && h.especies.length > 0 &&
      regioesPermitidas.includes(h.regiao || 'kanto')
    );

    mapasComStatus = huntsValidas.map((h) => {
      const faltam = h.especies.filter((esp) => esp && esp.pokeId && !capturados[esp.pokeId]);
      const qtdFaltam = faltam.length;
      const total = h.especies.length;
      const pct = total > 0 ? Math.round(((total - qtdFaltam) / total) * 100) : 0;
      const ef = typeof window.avaliarEfetividadeHuntTopCatch === 'function'
        ? window.avaliarEfetividadeHuntTopCatch(h, d)
        : { tierEfetividade: 2, tem4x: false, tem2x: false, pct4x: 0, pctSuperEfetivo: 0, vantagem: 1 };
      return {
        slug: h.slug,
        nome: h.nome || h.slug,
        regiao: h.regiao || 'kanto',
        nivel: Number(h.nivel) || 1,
        especies: h.especies,
        total,
        faltam,
        qtdFaltam,
        completa: qtdFaltam === 0,
        pct,
        ...ef
      };
    }).sort((a, b) => {
      if (a.completa !== b.completa) return a.completa ? 1 : -1;
      if (a.nivel !== b.nivel) return a.nivel - b.nivel;
      if (a.tierEfetividade !== b.tierEfetividade) return a.tierEfetividade - b.tierEfetividade;
      if (b.pct4x !== a.pct4x) return b.pct4x - a.pct4x;
      return b.pctSuperEfetivo - a.pctSuperEfetivo;
    });

    mapasPendentes = mapasComStatus.filter((m) => !m.completa);
    mapasConcluidos = mapasComStatus.filter((m) => m.completa);

    // Resumo de regiões
    const regioesVistas = [...new Set(huntsValidas.map((h) => h.regiao || 'kanto'))];
    for (const regId of regioesVistas) {
      const huntsReg = huntsValidas.filter((h) => (h.regiao || 'kanto') === regId);
      const todasEspecies = new Set();
      for (const h of huntsReg) {
        for (const esp of (h.especies || [])) if (esp?.pokeId) todasEspecies.add(esp.pokeId);
      }
      const totalReg = todasEspecies.size;
      let pegosReg = 0;
      for (const id of todasEspecies) if (capturados[id]) pegosReg++;
      const nomeReg = NOME_REGIAO_TC[regId] || (window.NOME_REGIAO && window.NOME_REGIAO[regId]) || regId;
      resumoRegioes.push({
        id: regId,
        nome: nomeReg,
        total: totalReg,
        pegos: pegosReg,
        faltam: Math.max(0, totalReg - pegosReg),
        pct: totalReg > 0 ? Math.round((pegosReg / totalReg) * 100) : 0,
        concluida: pegosReg >= totalReg && totalReg > 0
      });
    }
  }

  return {
    contaIdx: i,
    nomeConta: window.config?.contas?.[i]?.nome || `Conta ${i + 1}`,
    on: Boolean(e.conectado),
    tcAtivo,
    totalCapturados,
    huntAtualSlug,
    huntAtualObj,
    nomeHuntAtual,
    regiaoHuntAtual,
    nivelHuntAtual,
    faltamHuntAtual,
    totalHuntAtual,
    pctHuntAtual,
    mapasComStatus,
    mapasPendentes,
    mapasConcluidos,
    resumoRegioes
  };
}

/**
 * Inicialização dos eventos da tela
 */
function montarTopCatch() {
  if (tcEventosConfigurados) return;
  tcEventosConfigurados = true;

  // Botões de filtro de status
  document.querySelectorAll('#topcatch-filtros-status .btn-tc-filtro-st').forEach((btn) => {
    btn.addEventListener('click', () => {
      tcFiltroStatus = btn.dataset.status || 'todos';
      document.querySelectorAll('#topcatch-filtros-status .btn-tc-filtro-st').forEach((b) => {
        b.classList.toggle('ativa', b.dataset.status === tcFiltroStatus);
      });
      desenharGradeMapasTopCatch();
    });
  });

  // Campo de busca com debounce
  const inputBusca = document.querySelector('#topcatch-busca-input');
  if (inputBusca) {
    inputBusca.addEventListener('input', (e) => {
      tcTermoBusca = (e.target.value || '').trim().toLowerCase();
      desenharGradeMapasTopCatch();
    });
  }

  // Botão de recarregar rotas
  document.querySelector('#btn-recarregar-topcatch')?.addEventListener('click', () => {
    if (typeof window.pedirHunts === 'function') {
      window.pedirHunts(tcContaSelecionada);
    }
    setTimeout(() => {
      desenharTopCatch();
    }, 600);
  });

  // Botão de atalho para configurações de Captura
  document.querySelector('#btn-ir-captura-topcatch')?.addEventListener('click', () => {
    if (typeof window.irPara === 'function') {
      window.irPara('captura');
    }
  });
}

/**
 * Disparado ao abrir a aba Top Catch
 */
function aoAbrirTopCatch() {
  desenharTopCatch();
}

/**
 * Seleciona uma conta no dock
 */
function selecionarContaTopCatch(i) {
  tcContaSelecionada = i;
  desenharTopCatch();
}

/**
 * Desenha a tela completa de Top Catch
 */
function desenharTopCatch() {
  const vista = document.querySelector('#vista-topcatch');
  if (!vista || !vista.classList.contains('ativa')) return;

  desenharResumoSemana();
  desenharDockContasTopCatch();
  desenharStatusTopCatchConta();
  desenharAbasRegioesTopCatch();
  desenharGradeMapasTopCatch();
}

/**
 * Desenha a contagem regressiva da temporada semanal
 */
function desenharResumoSemana() {
  const elTempo = document.querySelector('#topcatch-tempo-restante');
  if (!elTempo) return;

  const semana = typeof window.obterSemanaBRT === 'function' ? window.obterSemanaBRT() : null;
  if (!semana) {
    elTempo.textContent = 'Ciclo Semanal (Reinicia todo domingo 00:00 BRT)';
    return;
  }

  const d = semana.diasRestantes || 0;
  const h = semana.horasRestantes || 0;
  elTempo.textContent = `Reinicia em ${d}d ${h}h (Domingo 00:00 BRT)`;
}

/**
 * Desenha o dock horizontal com os cards das 4 contas (estilo Sniper)
 */
function desenharDockContasTopCatch() {
  const container = document.querySelector('#topcatch-dock-contas');
  if (!container) return;

  const cards = (window.contas || []).map((c, i) => {
    const info = obterDadosTopCatchConta(i);
    const selecionada = i === tcContaSelecionada;

    let subtituloRota = info.on ? `📍 ${info.nomeHuntAtual}` : 'Offline';
    let statusBadgeClasse = 'off';
    let statusBadgeTexto = 'Manual';

    if (info.tcAtivo) {
      statusBadgeClasse = 'on';
      statusBadgeTexto = 'Farm Ativo';
    }

    const cardEl = document.createElement('div');
    cardEl.className = 'topcatch-dock-card' + (selecionada ? ' selecionada' : '') + (info.on ? '' : ' off');
    cardEl.onclick = () => selecionarContaTopCatch(i);

    cardEl.innerHTML = `
      <div class="tc-dock-card-topo">
        <div class="tc-dock-conta-ident">
          <div class="avatar-mini">${info.nomeConta.charAt(0).toUpperCase()}</div>
          <div class="tc-dock-nomes">
            <b class="tc-dock-conta-nome">${info.nomeConta}</b>
            <span class="tc-dock-status-dot ${info.on ? 'online' : 'offline'}">${info.on ? 'Online' : 'Offline'}</span>
          </div>
        </div>
        <span class="badge-farm-tc ${statusBadgeClasse}">${statusBadgeTexto}</span>
      </div>
      <div class="tc-dock-card-metricas">
        <div class="tc-dock-placar">
          <span class="tc-dock-trofeu-ico">🏆</span>
          <span class="tc-dock-num">${info.totalCapturados}</span>
          <small class="tc-dock-rotulo-esp">espécies</small>
        </div>
        <div class="tc-dock-rota-atual" title="${subtituloRota}">
          <span>${subtituloRota}</span>
        </div>
      </div>
      <div class="tc-dock-card-rodape">
        <span class="tc-dock-pendentes-txt">${info.mapasPendentes.length > 0 ? `🎯 ${info.mapasPendentes.length} mapas pendentes` : (info.mapasComStatus.length > 0 ? '✅ 100% Concluído' : 'Sem rotas')}</span>
      </div>
    `;

    return cardEl;
  });

  container.replaceChildren(...cards);
}

/**
 * Desenha a coluna lateral esquerda com status detalhado da conta selecionada
 */
function desenharStatusTopCatchConta() {
  const container = document.querySelector('#topcatch-status-conta-conteudo');
  if (!container) return;

  const info = obterDadosTopCatchConta(tcContaSelecionada);
  const c = window.contas?.[tcContaSelecionada];
  const on = Boolean(c?.estado?.conectado);

  // Bloco 1: Rota Atual & Pokémons Faltantes no Mapa Atual
  const ehSemHunt = info.nomeHuntAtual === 'sem hunt' || !info.totalHuntAtual;
  let statusRotaHtml = '';

  if (!on) {
    statusRotaHtml = '<div class="tc-status-aviso">Conta desconectada do servidor. Conecte para ver a rota em tempo real.</div>';
  } else if (ehSemHunt) {
    statusRotaHtml = '<div class="tc-status-aviso">Treinador não está caçando em nenhuma rota no momento.</div>';
  } else if (info.faltamHuntAtual.length === 0) {
    statusRotaHtml = `
      <div class="tc-status-ok-rota">
        <span class="tc-ok-ico">✅</span>
        <div>
          <b>Rota 100% Concluída!</b>
          <p>Todos os ${info.totalHuntAtual} Pokémon desta rota já foram capturados nesta temporada semanal.</p>
        </div>
      </div>
    `;
  } else {
    const chipsFaltam = info.faltamHuntAtual.map((esp) => {
      const img = typeof window.spriteDaEspecie === 'function' ? window.spriteDaEspecie(esp.pokeId, 'tc-chip-pk-img') : null;
      const chipEl = document.createElement('div');
      chipEl.className = 'tc-chip-pk';
      chipEl.title = `#${esp.pokeId} ${esp.nome}`;
      if (img) chipEl.appendChild(img);
      const spanEl = document.createElement('span');
      spanEl.textContent = esp.nome || `#${esp.pokeId}`;
      chipEl.appendChild(spanEl);
      return chipEl;
    });

    const wrapChips = document.createElement('div');
    wrapChips.className = 'tc-chips-grid-status';
    chipsFaltam.forEach((ch) => wrapChips.appendChild(ch));

    statusRotaHtml = `
      <div class="tc-status-pendente-rota">
        <div class="tc-pendente-aviso">
          <span>🎯 Faltam <b>${info.faltamHuntAtual.length}</b> de <b>${info.totalHuntAtual}</b> Pokémon neste mapa:</span>
        </div>
      </div>
    `;
  }

  // Progresso por Região
  const barrasRegioes = info.resumoRegioes.map((reg) => `
    <div class="tc-regiao-prog-item">
      <div class="tc-regiao-prog-topo">
        <span class="tc-regiao-nome">${reg.nome}</span>
        <span class="tc-regiao-contagem ${reg.concluida ? 'completa' : ''}">${reg.pegos}/${reg.total} (${reg.pct}%)</span>
      </div>
      <div class="tc-barra-fina">
        <div class="tc-barra-fina-fill ${reg.concluida ? 'completa' : ''}" style="width: ${reg.pct}%"></div>
      </div>
    </div>
  `).join('');

  container.innerHTML = `
    <!-- CARD DE STATUS GERAL DO TOP CATCH -->
    <div class="tc-painel-bloco">
      <div class="tc-painel-bloco-topo">
        <div class="tc-bloco-tit-wrap">
          <span class="tc-bloco-ico">🏆</span>
          <div>
            <h3 class="tc-bloco-titulo">Progresso Semanal</h3>
            <span class="tc-bloco-sub">${info.nomeConta}</span>
          </div>
        </div>
        <span class="badge-status-farm ${info.tcAtivo ? 'on' : 'off'}">${info.tcAtivo ? 'Farm Ativo' : 'Manual'}</span>
      </div>

      <div class="tc-placar-destaque-box">
        <span class="tc-placar-grande">${info.totalCapturados}</span>
        <div class="tc-placar-detalhes">
          <b>Espécies Únicas</b>
          <small>Capturadas nesta semana</small>
        </div>
      </div>

      <div class="tc-kpis-mini-grid">
        <div class="tc-kpi-item ok">
          <span class="tc-kpi-val">${info.mapasConcluidos.length}</span>
          <span class="tc-kpi-rot">Mapas 100%</span>
        </div>
        <div class="tc-kpi-item alerta">
          <span class="tc-kpi-val">${info.mapasPendentes.length}</span>
          <span class="tc-kpi-rot">Com Faltantes</span>
        </div>
      </div>
    </div>

    <!-- CARD DA ROTA ATUAL -->
    <div class="tc-painel-bloco tc-bloco-rota-atual">
      <div class="tc-painel-bloco-topo">
        <div class="tc-bloco-tit-wrap">
          <span class="tc-bloco-ico">📍</span>
          <div>
            <h3 class="tc-bloco-titulo">Rota em Campo</h3>
            <span class="tc-bloco-sub">${info.nomeHuntAtual} ${info.nivelHuntAtual != null ? `· Nv ${info.nivelHuntAtual}` : ''}</span>
          </div>
        </div>
        ${info.totalHuntAtual > 0 ? `<span class="tc-pct-rota-badge ${info.pctHuntAtual === 100 ? 'ok' : ''}">${info.pctHuntAtual}%</span>` : ''}
      </div>

      ${statusRotaHtml}
      <div id="tc-chips-rota-container"></div>
    </div>

    <!-- CARD DE PROGRESSO POR REGIÃO -->
    <div class="tc-painel-bloco">
      <div class="tc-painel-bloco-topo">
        <div class="tc-bloco-tit-wrap">
          <span class="tc-bloco-ico">🗺️</span>
          <div>
            <h3 class="tc-bloco-titulo">Progresso por Região</h3>
            <span class="tc-bloco-sub">${info.resumoRegioes.length} regiões disponíveis</span>
          </div>
        </div>
      </div>
      <div class="tc-lista-regioes-prog">
        ${barrasRegioes || '<p class="tc-vazio-aviso">Nenhuma região carregada.</p>'}
      </div>
    </div>

    <!-- CARD DE ÚLTIMAS CAPTURAS DA CONTA -->
    <div class="tc-painel-bloco">
      <div class="tc-painel-bloco-topo">
        <div class="tc-bloco-tit-wrap">
          <span class="tc-bloco-ico">🕒</span>
          <div>
            <h3 class="tc-bloco-titulo">Últimas Capturas</h3>
            <span class="tc-bloco-sub">${info.nomeConta}</span>
          </div>
        </div>
      </div>
      <div class="tc-lista-regioes-prog">
        ${(() => {
          const caps = Object.values(window.config?.topCatch?.contas?.[tcContaSelecionada]?.capturados || {})
            .sort((a, b) => (Number(b.em) || 0) - (Number(a.em) || 0))
            .slice(0, 6);
          if (!caps.length) return '<p class="tc-vazio-aviso">Nenhuma captura registrada ainda esta semana.</p>';
          return caps.map((cap) => {
            const hora = cap.em ? new Date(cap.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
            const origem = cap.huntNome || cap.huntSlug || 'manual';
            return `<div class="tc-regiao-prog-item"><div class="tc-regiao-prog-topo"><span class="tc-regiao-nome">${cap.shiny ? '✨ ' : ''}${cap.nome || `#${cap.pokeId}`}</span><span class="tc-regiao-contagem">${origem}${hora ? ` · ${hora}` : ''}</span></div></div>`;
          }).join('');
        })()}
      </div>
    </div>
  `;

  // Se tem faltantes na rota atual, anexa os chips DOM diretamente para manter sprites
  if (on && info.faltamHuntAtual.length > 0) {
    const wrapChips = container.querySelector('#tc-chips-rota-container');
    if (wrapChips) {
      const grid = document.createElement('div');
      grid.className = 'tc-chips-grid-status';
      info.faltamHuntAtual.forEach((esp) => {
        const chipEl = document.createElement('div');
        chipEl.className = 'tc-chip-pk';
        chipEl.title = `#${esp.pokeId} ${esp.nome}`;
        if (typeof window.spriteDaEspecie === 'function') {
          const img = window.spriteDaEspecie(esp.pokeId, 'tc-chip-pk-img');
          if (img) chipEl.appendChild(img);
        }
        const spanEl = document.createElement('span');
        spanEl.textContent = esp.nome || `#${esp.pokeId}`;
        chipEl.appendChild(spanEl);
        grid.appendChild(chipEl);
      });
      wrapChips.appendChild(grid);
    }
  }
}

/**
 * Desenha as abas de seleção de região estilo chips no topo do explorador de mapas
 */
function desenharAbasRegioesTopCatch() {
  const container = document.querySelector('#topcatch-regioes-bar');
  if (!container) return;

  const info = obterDadosTopCatchConta(tcContaSelecionada);
  const regioes = [
    ['todas', 'Todas'], ['kanto', 'Kanto'], ['outland', 'Outland'], ['johto', 'Johto'],
    ['hoenn', 'Hoenn'], ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'],
    ['alola', 'Alola'], ['galar', 'Galar'], ['paldea', 'Paldea']
  ];

  const botoes = regioes.map(([id, rotulo]) => {
    const n = id === 'todas'
      ? info.mapasComStatus.length
      : info.mapasComStatus.filter((m) => m.regiao === id).length;

    if (id !== 'todas' && !n) return null;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-tc-aba-reg' + (tcFiltroRegiao === id ? ' ativa' : '');
    btn.textContent = `${rotulo} (${n})`;
    btn.onclick = () => {
      tcFiltroRegiao = id;
      document.querySelectorAll('#topcatch-regioes-bar .btn-tc-aba-reg').forEach((b) => b.classList.remove('ativa'));
      btn.classList.add('ativa');
      desenharGradeMapasTopCatch();
    };
    return btn;
  }).filter(Boolean);

  container.replaceChildren(...botoes);
}

/**
 * Desenha o grid espaçoso com os cards de mapas e seus pokémons faltantes
 */
function desenharGradeMapasTopCatch() {
  const container = document.querySelector('#topcatch-grade-mapas');
  if (!container) return;

  const info = obterDadosTopCatchConta(tcContaSelecionada);
  const c = window.contas?.[tcContaSelecionada];
  const on = Boolean(c?.estado?.conectado);

  const filtrados = info.mapasComStatus.filter((m) => {
    if (tcFiltroRegiao !== 'todas' && m.regiao !== tcFiltroRegiao) return false;
    if (tcFiltroStatus === 'faltam' && m.completa) return false;
    if (tcFiltroStatus === 'concluidos' && !m.completa) return false;
    if (tcTermoBusca) {
      const matchNome = m.nome.toLowerCase().includes(tcTermoBusca);
      const matchPk = m.especies.some((e) => (e.nome || '').toLowerCase().includes(tcTermoBusca));
      if (!matchNome && !matchPk) return false;
    }
    return true;
  });

  const contadorEl = document.querySelector('#topcatch-contador-rotas');
  if (contadorEl) {
    contadorEl.textContent = `Mostrando ${filtrados.length} de ${info.mapasComStatus.length} rotas disponíveis`;
  }

  if (!filtrados.length) {
    container.innerHTML = `
      <div class="tc-vazio-card-aviso">
        <span class="tc-vazio-ico">🔍</span>
        <h4>Nenhuma rota encontrada</h4>
        <p>Ajuste os filtros de região, status ou termo de busca acima para visualizar os mapas.</p>
      </div>
    `;
    return;
  }

  const cards = filtrados.map((m) => {
    const ehAtual = (m.slug === info.huntAtualSlug || m.nome === info.nomeHuntAtual);
    const cardEl = document.createElement('div');
    cardEl.className = 'tc-rota-card' + (ehAtual ? ' rota-atual' : '') + (m.completa ? ' concluida' : '');

    // Topo do Card
    const topoEl = document.createElement('div');
    topoEl.className = 'tc-rota-card-topo';

    const infoEsqEl = document.createElement('div');
    infoEsqEl.className = 'tc-rota-nome-wrap';

    const nomeEl = document.createElement('span');
    nomeEl.className = 'tc-rota-nome';
    nomeEl.textContent = m.nome;
    infoEsqEl.appendChild(nomeEl);

    const badgeNv = document.createElement('span');
    badgeNv.className = 'tc-rota-tag-nv';
    badgeNv.textContent = `Nv ${m.nivel}`;
    infoEsqEl.appendChild(badgeNv);

    const badgeReg = document.createElement('span');
    badgeReg.className = 'tc-rota-tag-regiao';
    badgeReg.textContent = NOME_REGIAO_TC[m.regiao] || m.regiao;
    infoEsqEl.appendChild(badgeReg);

    if (m.tem4x) {
      const badge4x = document.createElement('span');
      badge4x.className = 'vant 4x';
      badge4x.title = 'Prioridade 4× (Fraqueza Dupla)';
      badge4x.textContent = '💥 4×';
      infoEsqEl.appendChild(badge4x);
    } else if (m.tem2x) {
      const badge2x = document.createElement('span');
      badge2x.className = 'vant';
      badge2x.title = 'Prioridade 2× (Super Efetivo)';
      badge2x.textContent = '⚡ 2×';
      infoEsqEl.appendChild(badge2x);
    }

    if (ehAtual) {
      const badgeAtual = document.createElement('span');
      badgeAtual.className = 'tc-rota-badge-atual';
      badgeAtual.textContent = '📍 Rota Atual';
      infoEsqEl.appendChild(badgeAtual);
    }

    topoEl.appendChild(infoEsqEl);

    // Botão de Viagem Rápida
    if (on && !ehAtual) {
      const btnViajar = document.createElement('button');
      btnViajar.type = 'button';
      btnViajar.className = 'btn-tc-viajar-card';
      btnViajar.title = `Viajar e caçar em ${m.nome}`;
      btnViajar.innerHTML = '🚀 Viajar';
      btnViajar.onclick = (ev) => {
        ev.stopPropagation();
        viajarParaHunt(tcContaSelecionada, m.slug);
      };
      topoEl.appendChild(btnViajar);
    }

    cardEl.appendChild(topoEl);

    // Barra de Progresso
    const progWrap = document.createElement('div');
    progWrap.className = 'tc-rota-progresso-wrap';

    const progTxt = document.createElement('div');
    progTxt.className = 'tc-rota-progresso-info';
    progTxt.innerHTML = `
      <span>${m.completa ? '✅ 100% Concluído' : `${m.total - m.qtdFaltam}/${m.total} capturados`}</span>
      <b>${m.pct}%</b>
    `;
    progWrap.appendChild(progTxt);

    const barra = document.createElement('div');
    barra.className = 'tc-rota-barra';
    const fill = document.createElement('div');
    fill.className = 'tc-rota-barra-fill' + (m.completa ? ' concluida' : '');
    fill.style.width = `${m.pct}%`;
    barra.appendChild(fill);
    progWrap.appendChild(barra);

    cardEl.appendChild(progWrap);

    // Corpo: Lista de Faltantes ou Concluído
    const corpoEl = document.createElement('div');
    corpoEl.className = 'tc-rota-card-corpo';

    if (m.completa) {
      corpoEl.innerHTML = `
        <div class="tc-rota-completa-msg">
          <span class="tc-completa-ico">✨</span>
          <span>Todos os ${m.total} Pokémon desta rota foram capturados!</span>
        </div>
      `;
    } else {
      const titFaltam = document.createElement('div');
      titFaltam.className = 'tc-rota-faltam-tit';
      titFaltam.innerHTML = `<span>🎯 Faltam <b>${m.qtdFaltam}</b> de <b>${m.total}</b> Pokémon:</span>`;
      corpoEl.appendChild(titFaltam);

      const chipsGrid = document.createElement('div');
      chipsGrid.className = 'tc-rota-chips-grid';

      m.faltam.forEach((esp) => {
        const chip = document.createElement('div');
        chip.className = 'tc-chip-pk';
        chip.title = `#${esp.pokeId} ${esp.nome}`;
        if (typeof window.spriteDaEspecie === 'function') {
          const img = window.spriteDaEspecie(esp.pokeId, 'tc-chip-pk-img');
          if (img) chip.appendChild(img);
        }
        const spanNome = document.createElement('span');
        spanNome.textContent = esp.nome || `#${esp.pokeId}`;
        chip.appendChild(spanNome);
        chipsGrid.appendChild(chip);
      });

      corpoEl.appendChild(chipsGrid);
    }

    cardEl.appendChild(corpoEl);
    return cardEl;
  });

  container.replaceChildren(...cards);
}

/**
 * Dispara viagem rápida para a rota selecionada com cura automática
 */
function viajarParaHunt(contaIdx, slug) {
  if (typeof window.viajarParaHuntComCura === 'function') {
    window.viajarParaHuntComCura(contaIdx, slug);
  } else {
    const c = window.contas?.[contaIdx];
    if (c?.webview && c.pronta) {
      c.webview.send('central', { tipo: 'viajarHunt', hunt: slug });
    }
  }

  // Notificação visual suave
  const cNome = window.config?.contas?.[contaIdx]?.nome || `Conta ${contaIdx + 1}`;
  if (typeof window.adicionarLog === 'function') {
    window.adicionarLog(contaIdx, {
      nivel: 'info',
      msg: `🚀 [Top Catch] ${cNome} viajando para ${slug}...`
    });
  }

  setTimeout(() => {
    desenharTopCatch();
    if (typeof window.pedirDashboard === 'function') window.pedirDashboard();
  }, 1200);
}

// ==========================================================================
// Exportações Globais
// ==========================================================================
window.montarTopCatch = montarTopCatch;
window.aoAbrirTopCatch = aoAbrirTopCatch;
window.desenharTopCatch = desenharTopCatch;
window.obterDadosTopCatchConta = obterDadosTopCatchConta;
window.selecionarContaTopCatch = selecionarContaTopCatch;
window.viajarParaHuntTopCatch = viajarParaHunt;
