// ------------------------------------------------------------------ 📊 NEXO Dashboard: Métricas, Buffs e Status em Tempo Real
// Módulo de renderização do Dashboard das 4 contas.

const ICONE = {
  ouro: 'https://pokeidle.io/assets/site/assets/ui/moeda-ouro.png',
  gema: 'https://pokeidle.io/img/moeda-gema.png',
  diamante: 'https://pokeidle.io/img/moeda-diamante.png',
  xp: 'https://pokeidle.io/assets/site/assets/loja/exp.png',
  shiny: 'https://pokeidle.io/assets/site/assets/loja/shinysecretlure.png',
  bola: 'https://pokeidle.io/assets/site/assets/ui/ball-ultra.png',
  abate: 'https://pokeidle.io/assets/site/assets/ui/trofeu-1.png',
  boss: 'https://pokeidle.io/assets/site/assets/items/bronze_boss_token.png',
  chave: 'https://pokeidle.io/img/itens/fragmento-chave.png',
  shinyStone: 'https://pokeidle.io/img/itens/shiny-stone.png',
  bike: 'https://pokeidle.io/img/itens/fragmento-bicicleta.png',
  ovoShiny: 'https://pokeidle.io/img/itens/fragmento-ovo-shiny.png',
  mystic: 'https://pokeidle.io/img/itens/mystic-ticket.png',
  sniper: 'https://pokeidle.io/img/ball-beast.png',
  pocao: 'https://pokeidle.io/img/itens/golden-potion.png',
  vip: 'https://pokeidle.io/assets/site/assets/loja/vip.png',
  loot: 'https://pokeidle.io/assets/site/assets/loja/loot.png',
  captura: 'https://pokeidle.io/assets/site/assets/loja/catch.png',
  boost: 'https://pokeidle.io/assets/site/assets/loja/boost.png'
};

const ICONE_DO_BUFF = { vip: 'vip', xp: 'xp', pokexp: 'xp', loot: 'loot', captura: 'captura', shiny: 'shiny' };

function descreverBuff(b, agoraServidor) {
  const pct = (m) => (Number(m) > 1 ? `+${(Math.round((Number(m) - 1) * 1000) / 10).toLocaleString('pt-BR')}%` : '');
  let efeito = '';
  if (b.tr && b.pk && Math.abs(b.tr - b.pk) > 1e-6) efeito = b.tr > 1 ? `${pct(b.tr)} / pk ${pct(b.pk)}` : `pk ${pct(b.pk)}`;
  else efeito = pct(b.tr || b.pk);
  if (b.id === 'atrasados' && b.tr) efeito = `×${b.tr}`;
  if (b.efeitoTexto) efeito = b.efeitoTexto;
  if (b.id === 'twitch' && b.lives > 1) efeito += ` (${b.lives} lives)`;

  let falta = '';
  if (b.ate) {
    const ms = b.ate - agoraServidor;
    if (ms > 5 * 365 * 86_400_000) falta = 'permanente';
    else if (ms > 86_400_000) falta = `${Math.floor(ms / 86_400_000)}d`;
    else if (ms > 3_600_000) falta = `${Math.floor(ms / 3_600_000)}h${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0')}`;
    else if (ms > 0) falta = `${Math.ceil(ms / 60_000)}min`;
  }
  const classe = b.id === 'vip' ? 'vip' : b.id === 'twitch' ? 'twitch' : String(b.id).startsWith('kick') ? 'kick' : '';
  const glifo = () => (classe === 'twitch' || classe === 'kick'
    ? el('span', { class: 'glifo' }, classe === 'twitch' ? 'T' : 'K')
    : ICONE_DO_BUFF[b.id] ? ico(ICONE_DO_BUFF[b.id], 'ico-buff') : ico('boost', 'ico-buff'));
  return { efeito, falta, classe, glifo, resta: b.ate ? b.ate - agoraServidor : Infinity };
}

function seloBuff(b, agoraServidor) {
  const { efeito, falta, classe, glifo } = descreverBuff(b, agoraServidor);
  return el('span', { class: 'buff ' + classe, title: [b.rotulo, efeito, falta].filter(Boolean).join(' · ') },
    glifo(), el('span', {}, b.rotulo), efeito ? el('b', { class: 'efeito' }, efeito) : null, falta ? el('small', {}, falta) : null);
}

const GRUPO_DO_BUFF = (id) => (String(id).startsWith('kick') ? 'kick' : id === 'guild' || id === 'guildBoost' ? 'guild' : null);
const NOME_DO_GRUPO = { kick: 'Kick', guild: 'Guild' };

function selosDeBuffs(itens, agoraServidor) {
  const grupos = new Map();
  const ordem = [];
  for (const b of itens) {
    const g = GRUPO_DO_BUFF(b.id);
    if (!g) { ordem.push(b); continue; }
    if (!grupos.has(g)) { grupos.set(g, []); ordem.push(g); }
    grupos.get(g).push(b);
  }
  return ordem.map((x) => {
    if (typeof x !== 'string') return seloBuff(x, agoraServidor);
    const lista = grupos.get(x);
    if (lista.length === 1) return seloBuff(lista[0], agoraServidor);
    const desc = lista.map((b) => ({ b, ...descreverBuff(b, agoraServidor) }));
    const efeitos = [...new Set(desc.map((d) => d.efeito).filter(Boolean))];
    const menor = desc.reduce((a, d) => (d.resta < a.resta ? d : a));
    const selo = el('span', { class: 'buff grupo tem-dica ' + desc[0].classe },
      desc[0].glifo(), el('span', {}, NOME_DO_GRUPO[x]),
      el('b', { class: 'efeito' }, efeitos.length === 1 ? `${efeitos[0]} ×${lista.length}` : `${lista.length} bônus`),
      menor.falta ? el('small', {}, menor.falta) : null);
    selo._dica = { titulo: `${NOME_DO_GRUPO[x]} · ${lista.length} bônus ativos`, linhas: desc.map((d) => [d.b.rotulo, d.efeito, d.falta]) };
    return selo;
  });
}

const dicaBuff = { el: null, x: 0, y: 0 };
function mostrarDicaBuff(alvo) {
  if (!dicaBuff.el) { dicaBuff.el = el('div', { class: 'dica-buff' }); document.body.append(dicaBuff.el); }
  const d = dicaBuff.el;
  if (!alvo || !alvo._dica) { d.style.display = 'none'; return; }
  d.replaceChildren(el('b', {}, alvo._dica.titulo),
    ...alvo._dica.linhas.map(([r, e, f]) => el('div', { class: 'linha' }, el('span', {}, r), el('b', {}, e || ''), el('small', {}, f || ''))));
  d.style.display = 'block';
  const r = alvo.getBoundingClientRect();
  const larg = d.offsetWidth; const alt = d.offsetHeight;
  d.style.left = `${Math.max(6, Math.min(r.left, innerWidth - larg - 6))}px`;
  d.style.top = `${r.bottom + 6 + alt > innerHeight ? r.top - alt - 6 : r.bottom + 6}px`;
}

document.addEventListener('mousemove', (ev) => {
  if (!$('#vista-dashboard')?.classList.contains('ativa')) return;
  dicaBuff.x = ev.clientX; dicaBuff.y = ev.clientY;
  mostrarDicaBuff(ev.target.closest && ev.target.closest('.tem-dica'));
});

function reapontarDicaBuff() {
  if (!dicaBuff.el || dicaBuff.el.style.display === 'none') return;
  const sob = document.elementFromPoint(dicaBuff.x, dicaBuff.y);
  mostrarDicaBuff(sob && sob.closest('.tem-dica'));
}

const ICONE_BOLA = {
  1: 'https://pokeidle.io/assets/site/assets/ui/ball-poke.png',
  2: 'https://pokeidle.io/assets/site/assets/ui/ball-great.png',
  3: 'https://pokeidle.io/img/ball-super.png',
  4: 'https://pokeidle.io/assets/site/assets/ui/ball-ultra.png',
  5: 'https://pokeidle.io/img/ball-beast.png'
};

const ico = (nome, classe = 'ico') => el('img', { class: classe, src: ICONE[nome], alt: '', draggable: 'false' });

const DROPS = [
  ['boss', 'Boss Token'], ['chave', 'Frag. Chave'], ['shinyStone', 'Frag. Shiny Stone'],
  ['bike', 'Frag. Bicicleta'], ['ovoShiny', 'Frag. Ovo Shiny'], ['mystic', 'Mystic Ticket']
];

const curto = (n) => {
  if (typeof n !== 'number' || n < 0) return '—';
  if (n >= 1e9) return (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'B';
  if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M';
  if (n >= 1e4) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
  return n.toLocaleString('pt-BR');
};

const curtoMoeda = (n) => {
  if (typeof n !== 'number' || !isFinite(n)) return '—';
  const sinal = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e9) return sinal + (abs / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'B';
  if (abs >= 1e6) return sinal + (abs / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M';
  if (abs >= 1e4) return sinal + (abs / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
  return sinal + abs.toLocaleString('pt-BR');
};

const taxa = (n, online) => (!online ? '—' : n == null ? 'calculando…' : curto(n) + '/h');

const duracao = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

let dashboardPendente = false;
function pedirDashboard() {
  if (dashboardPendente) return;
  dashboardPendente = true;
  requestAnimationFrame(() => {
    dashboardPendente = false;
    desenharDashboard();
    if (typeof window.desenharCaptura === 'function') window.desenharCaptura(false);
    reapontarDicaBuff();
  });
}

function kpi(icone, rotulo, valor, extra, classe = '') {
  return el('div', { class: 'kpi ' + classe },
    icone ? ico(icone, 'ico-kpi') : null,
    el('div', { class: 'kpi-txt' }, el('small', {}, rotulo), el('b', {}, valor), extra ? el('span', {}, extra) : null));
}

const huntsPedidoEm = [0, 0, 0, 0];
const historicoRendimento = window.RendimentoGrafico?.criarHistoricoRendimento?.({ intervaloMs: 5000 }) || null;
let metricaComparativoDash = 'xpRate';

function badgeTendencia(amostras, chave) {
  if (!window.RendimentoGrafico) return null;
  const { direcao, variacaoPct } = window.RendimentoGrafico.calcularTendencia(amostras, chave);
  const seta = direcao === 'up' ? `↑ +${Math.abs(variacaoPct)}%` : direcao === 'down' ? `↓ -${Math.abs(variacaoPct)}%` : '→';
  const titulo = direcao === 'up'
    ? `Subindo ${Math.abs(variacaoPct)}% nos últimos minutos`
    : direcao === 'down'
      ? `Caindo ${Math.abs(variacaoPct)}% nos últimos minutos`
      : 'Ritmo estável';
  return el('span', { class: `rend-trend ${direcao}`, title: titulo }, seta);
}

function blocoRendimentoConta(i, t, on) {
  const amostras = historicoRendimento ? historicoRendimento.obter(i) : [];
  const ult = amostras[amostras.length - 1] || null;
  const valorXp = on ? (ult?.xpRate ?? t.xpH ?? null) : null;
  const valorGold = on ? (ult?.goldRate ?? t.goldH ?? null) : null;
  const dtH = on && t.inicio ? Math.max(0, Date.now() - t.inicio) / 3_600_000 : 0;
  const valorAbates = on ? (ult?.abatesRate ?? (dtH > 0.004 ? (Number(t.abates) || 0) / dtH : null)) : null;

  const cards = [
    {
      chave: 'xpRate',
      classe: 'xp',
      rotulo: 'XP/h recente',
      valor: valorXp != null ? `${curto(Math.round(valorXp))}/h` : (on ? 'calculando…' : '—'),
      unidade: ' XP/h',
      fmtFn: (v) => curto(Math.round(v))
    },
    {
      chave: 'goldRate',
      classe: valorGold != null && valorGold < 0 ? 'neg' : 'gold',
      rotulo: 'Lucro/h',
      valor: valorGold != null ? `${curtoMoeda(Math.round(valorGold))}/h` : (on ? 'calculando…' : '—'),
      unidade: ' gold/h',
      fmtFn: (v) => curtoMoeda(Math.round(v))
    },
    {
      chave: 'abatesRate',
      classe: 'abates',
      rotulo: 'Abates/h',
      valor: valorAbates != null ? `${curto(Math.round(valorAbates))}/h` : (on ? 'calculando…' : '—'),
      unidade: ' abates/h',
      fmtFn: (v) => curto(Math.round(v))
    }
  ];

  return el('div', { class: 'dash-rendimento' }, ...cards.map((m) => {
    const valInst = m.chave === 'xpRate' ? valorXp : (m.chave === 'goldRate' ? valorGold : valorAbates);
    const svg = window.RendimentoGrafico?.criarSvgCurva?.(amostras, {
      chave: m.chave,
      classe: m.classe,
      rotulo: m.rotulo,
      unidade: m.unidade,
      formatador: m.fmtFn,
      largura: 130,
      altura: 36,
      valorAtual: on ? valInst : null
    });
    return el('div', { class: `rend-mini-card ${m.classe}` },
      el('div', { class: 'rend-mini-topo' },
        el('small', {}, m.rotulo),
        badgeTendencia(amostras, m.chave),
        el('b', {}, m.valor)
      ),
      svg || null
    );
  }));
}

function desenharBarraResumoDashboard(est) {
  const host = document.getElementById('dash-resumo-barra');
  if (!host) return;

  let xpTotal = 0;
  let goldTotal = 0;
  let abatesTotal = 0;
  let shiniesVistos = 0;
  let shiniesCap = 0;
  let onlineN = 0;

  const itensComp = contas.map((c, i) => {
    const e = est[i] || {};
    const t = e.tel || {};
    const on = Boolean(e.conectado);
    const amostras = historicoRendimento ? historicoRendimento.obter(i) : [];
    const ult = amostras[amostras.length - 1] || null;
    const dtH = on && t.inicio ? Math.max(0, Date.now() - t.inicio) / 3_600_000 : 0;
    const xp = on ? Number(ult?.xpRate ?? t.xpH ?? 0) || 0 : 0;
    const gold = on ? Number(ult?.goldRate ?? t.goldH ?? 0) || 0 : 0;
    const abates = on ? Number(ult?.abatesRate ?? (dtH > 0.004 ? (Number(t.abates) || 0) / dtH : 0)) || 0 : 0;
    if (on) {
      onlineN += 1;
      xpTotal += xp;
      goldTotal += gold;
      abatesTotal += abates;
      shiniesVistos += Number(t.shiniesVistos) || 0;
      shiniesCap += Number(t.shiniesCapturados) || 0;
    }
    return {
      nome: t.nick || config?.contas?.[i]?.nome || `Conta ${i + 1}`,
      on,
      cor: (typeof CORES_CONTAS !== 'undefined' && CORES_CONTAS[i]) || '#8b5cf6',
      amostras,
      xpRate: xp,
      goldRate: gold,
      abatesRate: abates
    };
  });

  const maxComp = Math.max(1, ...itensComp.map((x) => Math.max(0, x[metricaComparativoDash] || 0)));
  const fmtComp = (v) => (metricaComparativoDash === 'goldRate' ? curtoMoeda(Math.round(v)) : curto(Math.round(v)));

  const btnMetricas = [
    ['xpRate', '⚡ XP/h'],
    ['goldRate', '💰 Lucro/h'],
    ['abatesRate', '⚔️ Abates/h']
  ].map(([k, rot]) => el('button', {
    type: 'button',
    class: `rend-tab-btn ${metricaComparativoDash === k ? 'ativa' : ''}`,
    onclick: () => {
      metricaComparativoDash = k;
      desenharDashboard();
    }
  }, rot));

  const unidadeMulti = metricaComparativoDash === 'goldRate' ? ' gold/h' : (metricaComparativoDash === 'abatesRate' ? ' abates/h' : ' XP/h');
  const multiGraf = window.RendimentoGrafico?.criarSvgMultiContas?.(
    itensComp.map((it) => ({
      nome: it.nome,
      cor: it.cor,
      on: it.on,
      amostras: it.amostras,
      valorAtual: it[metricaComparativoDash]
    })),
    {
      chave: metricaComparativoDash,
      unidade: unidadeMulti,
      formatador: fmtComp,
      largura: 460,
      altura: 96
    }
  );

  host.replaceChildren(
    el('div', { class: 'dash-resumo-totais' },
      el('div', { class: 'rend-kpi-pill' }, el('small', {}, `Contas (${onlineN}/4)`), el('b', {}, `${onlineN} online`)),
      el('div', { class: 'rend-kpi-pill xp' }, el('small', {}, '⚡ XP/h Combinado'), el('b', {}, onlineN ? `${curto(Math.round(xpTotal))}/h` : '—')),
      el('div', { class: 'rend-kpi-pill gold' }, el('small', {}, '💰 Lucro/h Combinado'), el('b', {}, onlineN ? `${curtoMoeda(Math.round(goldTotal))}/h` : '—')),
      el('div', { class: 'rend-kpi-pill abates' }, el('small', {}, '⚔️ Abates/h Total'), el('b', {}, onlineN ? `${curto(Math.round(abatesTotal))}/h` : '—')),
      el('div', { class: 'rend-kpi-pill shiny' }, el('small', {}, '✨ Shinies'), el('b', {}, `${shiniesCap}/${shiniesVistos}`))
    ),
    el('div', { class: 'dash-graficos-grid' },
      el('div', { class: 'dash-comp-painel' },
        el('div', { class: 'dash-comp-cab' },
          el('span', { class: 'dash-comp-tit' }, '📈 Gráfico de Rendimento ao Vivo'),
          el('div', { class: 'dash-comp-tabs' }, ...btnMetricas)
        ),
        multiGraf?.svg || null,
        el('div', { class: 'dash-grafico-legenda' }, ...itensComp.map((it) =>
          el('span', { class: `rend-leg-item${it.on ? '' : ' off'}` },
            el('i', { class: 'rend-leg-cor', style: `background:${it.cor}` }),
            it.nome,
            el('b', {}, it.on ? ` ${fmtComp(it[metricaComparativoDash])}/h` : ' —')
          )
        ))
      ),
      el('div', { class: 'dash-comp-painel' },
        el('div', { class: 'dash-comp-cab' },
          el('span', { class: 'dash-comp-tit' }, '📊 Ranking por Conta'),
          el('small', { class: 'nota' }, multiGraf?.maxVal > 0 ? `Topo: ${fmtComp(multiGraf.maxVal)}/h` : '')
        ),
        el('div', { class: 'dash-comp-barras' }, ...itensComp.map((it) => {
          const val = it[metricaComparativoDash] || 0;
          const pct = it.on && val > 0 ? Math.max(4, Math.min(100, Math.round((val / maxComp) * 100))) : 0;
          return el('div', { class: `dash-comp-linha ${it.on ? '' : 'off'}` },
            el('span', { class: 'dash-comp-nome', title: it.nome }, it.nome),
            el('div', { class: 'dash-comp-trilho' },
              el('div', { class: `dash-comp-fill ${metricaComparativoDash}${val < 0 ? ' neg' : ''}`, style: `width:${pct}%` })
            ),
            el('b', { class: 'dash-comp-val' }, it.on ? `${fmtComp(val)}/h` : '—')
          );
        }))
      )
    )
  );
}

function desenharDashboard() {
  if (!$('#vista-dashboard')?.classList.contains('ativa')) return;
  const est = contas.map((c) => c.estado || {});
  desenharBarraResumoDashboard(est);

  $('#cartoes-contas').replaceChildren(...contas.map((c, i) => {
    const e = est[i];
    const t = e.tel || {};
    const at = t.ativo || {};
    const stq = t.estoque || {};
    const nome = config?.contas?.[i]?.nome || `Conta ${i + 1}`;
    const sniper = config?.sniper?.contas?.[i] || { ativo: false };
    const ult = c.ultimoSniper;
    const on = Boolean(e.conectado);
    const pctHp = at.hp != null && at.hpMax ? Math.max(0, Math.min(100, Math.round((at.hp / at.hpMax) * 100))) : null;

    if (!window.hunts?.dados?.[i] && on && Date.now() - (huntsPedidoEm[i] || 0) > 20000) {
      huntsPedidoEm[i] = Date.now();
      if (typeof window.pedirHunts === 'function') window.pedirHunts(i);
    }

    if (!c.spriteEl) c.spriteEl = el('img', { class: 'sprite', alt: '', draggable: 'false' });
    const cena = el('div', { class: 'cena' + (at.shiny ? ' shiny' : '') },
      c.sprite && c.sprite.quadros.length ? c.spriteEl : el('span', { class: 'sem-sprite' }, on ? '…' : '—'),
      el('span', { class: 'cena-tempo', title: 'Tempo desta sessão' }, '⏱ ', on && t.inicio ? duracao(Date.now() - t.inicio) : '—'),
      el('span', { class: 'cena-hunt', title: t.hunt || 'sem hunt' }, '📍 ', t.hunt || 'sem hunt'));

    const iconeBola = stq.bola ? el('img', { class: 'ico-kpi', src: ICONE_BOLA[stq.bola.id] || ICONE.bola, alt: '' }) : ico('bola', 'ico-kpi');
    const caixa = (icone, rotulo, valor, classe = '', extra = null) =>
      el('div', { class: 'kpi ' + classe }, icone,
        el('div', { class: 'kpi-txt' }, el('small', {}, rotulo),
          el('b', {}, typeof valor === 'string' && valor.endsWith('/h') ? [valor.slice(0, -2), el('small', {}, '/h')] : valor),
          extra ? el('span', { class: 'kpi-extra' }, extra) : null));

    const gs = t.gastos || {};
    const restam = (x, limite) => x ? el('span', { class: x.qtd < limite ? 'acabando' : '' }, `${x.nome} · restam ${fmt(x.qtd)}`) : null;

    const drops = DROPS.map(([k, rotulo]) => {
      const n = (t.drops && t.drops[k]) || 0;
      return el('div', { class: 'mini' + (n ? ' tem' : ''), title: rotulo }, ico(k, 'ico-drop'), el('b', {}, String(n)));
    });
    drops.push(
      el('div', { class: 'mini' + (t.shiniesVistos ? ' tem' : ''), title: 'Shinies vistos' }, ico('shiny', 'ico-drop'), el('b', {}, String(t.shiniesVistos || 0))),
      el('div', { class: 'mini' + (t.shiniesCapturados ? ' tem shiny' : ''), title: 'Shinies capturados' }, ico('bola', 'ico-drop'), el('b', {}, String(t.shiniesCapturados || 0))));

    const tc = config?.topCatch?.contas?.[i];
    const totalTc = tc && tc.capturados ? Object.keys(tc.capturados).length : 0;
    if (totalTc > 0 || (tc && tc.ativo)) {
      drops.push(
        el('div', { class: 'mini tem tc-badge' + (tc && tc.ativo ? ' tc-ativo' : ''), title: `Top Catch Semanal: ${totalTc} espécies capturadas` },
          '🏆', el('b', {}, String(totalTc)))
      );
    }

    const bf = t.buffs;
    const pctXp = (m) => `+${(Math.round((m - 1) * 1000) / 10).toLocaleString('pt-BR')}%`;
    const agoraBf = bf ? bf.agoraServidor + (Date.now() - (e.recebidoEm || Date.now())) : Date.now();
    const itensBf = (bf && bf.itens) || [];
    const ehDeXp = (b) => !b.efeitoTexto && (Number(b.tr) > 1 || Number(b.pk) > 1);
    const deXp = itensBf.filter(ehDeXp);
    const outros = itensBf.filter((b) => !ehDeXp(b));
    const seloXp = el('span', { class: 'buff-xp' + (deXp.length ? ' tem-dica' : '') + (bf && bf.xpTr > 1 ? '' : ' neutro'), title: deXp.length ? null : 'Bônus de XP total (o mesmo do jogo)' }, 'XP ',
      el('b', {}, bf && bf.xpTr ? pctXp(bf.xpTr) : on ? '…' : '—'),
      bf && bf.xpPk && Math.abs(bf.xpPk - bf.xpTr) > 1e-6 ? el('small', {}, ` / pokémon ${pctXp(bf.xpPk)}`) : null,
      deXp.length ? el('small', {}, ` · ${deXp.length} bônus ▾`) : null);
    if (deXp.length) {
      seloXp._dica = {
        titulo: `XP total ${pctXp(bf.xpTr || 1)}` + (bf.xpPk && Math.abs(bf.xpPk - bf.xpTr) > 1e-6 ? ` · pokémon ${pctXp(bf.xpPk)}` : ''),
        linhas: deXp.map((b) => { const d = descreverBuff(b, agoraBf); return [b.rotulo, d.efeito, d.falta]; })
      };
    }
    const faixaBuffs = el('div', { class: 'dash-buffs' }, seloXp,
      ...(outros.length ? selosDeBuffs(outros, agoraBf)
        : deXp.length ? [] : [el('span', { class: 'sem-buff' }, on ? 'nenhum buff ativo' : '')]));

    return el('div', { class: 'cartao-dash' + (on ? '' : ' off') },
      el('div', { class: 'dash-topo' },
        el('div', { class: 'avatar' }, (t.nick || nome).charAt(0).toUpperCase()),
        el('div', { class: 'dash-nome' },
          el('b', {}, t.nick || nome),
          el('div', { class: 'selos' },
            el('span', { class: 'status ' + (on ? 'on' : 'off') }, on ? 'Online' : 'Offline'),
            t.nivel != null ? el('span', { class: 'selo-nv' }, `Treinador Nv ${fmt(t.nivel)}`) : null,
            t.nick && nome !== t.nick ? el('span', { class: 'selo-nv' }, nome) : null)),
        el('span', { class: 'saldos' },
          el('span', { class: 'pilula', title: 'Ouro' }, ico('ouro'), curto(e.gold)),
          el('span', { class: 'pilula', title: 'Gemas' }, ico('gema'), curto(e.gemas))),
        el('button', { class: 'redondo', title: 'Ver o jogo desta conta', 'aria-label': 'Ver o jogo desta conta', onclick: () => verJogo(i) }, '↗')),

      faixaBuffs,

      el('div', { class: 'dash-corpo' },
        cena,
        el('div', { class: 'dash-info' },
          el('div', { class: 'pk-linha' },
            el('b', { class: 'pk-nome' }, at.nome || (on ? 'Pokémon em campo' : '—')),
            el('span', { class: 'pk-nv' }, at.nivel != null ? `Nv. ${fmt(at.nivel)}` : '')),
          el('div', { class: 'hp' },
            el('small', {}, 'HP'),
            el('div', { class: 'barra' }, el('div', { class: 'cheio' + (pctHp != null && pctHp < 30 ? ' baixo' : ''), style: `width:${pctHp ?? 0}%` })),
            el('small', {}, pctHp != null ? `${pctHp}%` : '—')),
          el('div', { class: 'dash-taxas' },
            caixa(ico('xp', 'ico-kpi'), 'XP/h', taxa(t.xpH, on)),
            caixa(ico('ouro', 'ico-kpi'), 'Gold/h', taxa(t.goldH, on)),
            caixa(ico('pocao', 'ico-kpi'), 'Poções gastas', on ? fmt(gs.pocoes || 0) : '—', stq.pocao && stq.pocao.qtd < 20 ? 'alerta' : '',
              restam(stq.pocao, 20)),
            caixa(iconeBola, 'Bolas gastas', on ? fmt(gs.bolas || 0) : '—', stq.bola && stq.bola.qtd < 50 ? 'alerta' : '',
              restam(stq.bola, 50))))),

      el('div', { class: 'dash-rendimento-wrap' }, blocoRendimentoConta(i, t, on)),

      el('div', { class: 'dash-drops' }, ...drops),

      el('div', { class: 'dash-sniper' },
        el('span', { class: 'sniper-mini' + (sniper.ativo ? ' on' : '') }, ico('sniper'),
          sniper.ativo ? `Sniper ligado · ${e.agendados || 0} na fila` : 'Sniper desligado'),
        ult ? el('span', { class: 'dash-ultimo ' + ult.nivel, title: ult.msg }, ult.msg) : el('span', { class: 'dash-ultimo' }),
        el('button', {
          class: 'discreto',
          title: 'Zera os contadores desta sessão',
          onclick: () => {
            historicoRendimento?.limpar?.(i);
            if (c.pronta) c.webview.send('central', { tipo: 'resetSessao' });
          }
        }, 'Zerar')));
  }));
}

const spritesNossos = new Map();
function dexDoSprite(d) {
  const id = Number(d.especieId);
  if (id >= 1 && id <= 1025) return id;
  const look = Number(d.looktype) - 60000;
  return !d.especieId && look >= 1 && look <= 1025 ? look : null;
}

async function apararSprite(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = el('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width; let y0 = c.height; let x1 = -1; let y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (px[(y * c.width + x) * 4 + 3] < 8) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const out = el('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

function spriteNosso(dex, shiny) {
  const k = `${dex}:${shiny ? 's' : ''}`;
  if (!spritesNossos.has(k)) {
    spritesNossos.set(k, window.central.spriteNosso(dex, shiny)
      .then((url) => (url ? apararSprite(url) : null))
      .catch(() => null));
  }
  return spritesNossos.get(k);
}

function receberSprite(conta, dados) {
  conta.spritePedido = dados;
  const usar = (s) => {
    if (conta.spritePedido !== dados) return;
    conta.sprite = s;
    conta.spriteQuadro = 0;
    if (conta.spriteEl && s.quadros.length) conta.spriteEl.src = s.quadros[0];
    if (conta.spriteEl) conta.spriteEl.classList.toggle('do-jogo', !s.nosso);
    pedirDashboard();
  };
  const dex = dexDoSprite(dados);
  if (!dex) return usar(dados);
  spriteNosso(dex, dados.shiny).then((url) => usar(url ? { ...dados, quadros: [url], nosso: true } : dados));
}

setInterval(() => {
  if (!$('#vista-dashboard')?.classList.contains('ativa')) return;
  for (const c of contas) {
    if (!c.sprite || !c.sprite.quadros.length || !c.spriteEl) continue;
    c.spriteQuadro = ((c.spriteQuadro || 0) + 1) % c.sprite.quadros.length;
    c.spriteEl.src = c.sprite.quadros[c.spriteQuadro];
  }
}, 220);

function verJogo(i) {
  irPara('contas');
  if (typeof window.aplicarLayoutJogo === 'function') {
    window.aplicarLayoutJogo('solo', i);
  } else {
    $('#grade').classList.add('solo');
    contas.forEach((c, j) => c.el.classList.toggle('foco', j === i));
  }
  garantirVerificacao();
}

function atualizarRelogioDashboard() {
  if (window.janelaOculta || !$('#vista-dashboard')?.classList.contains('ativa')) return;
  const tempos = document.querySelectorAll('#cartoes-contas .cena-tempo');
  if (!tempos.length) return;
  const agora = Date.now();
  tempos.forEach((elTempo, idx) => {
    const e = contas[idx]?.estado || {};
    const t = e.tel || {};
    const on = Boolean(e.conectado);
    elTempo.textContent = `⏱ ${on && t.inicio ? duracao(agora - t.inicio) : '—'}`;
  });
}

window.desenharDashboard = desenharDashboard;
window.atualizarRelogioDashboard = atualizarRelogioDashboard;
window.pedirDashboard = pedirDashboard;
window.receberSprite = receberSprite;
window.verJogo = verJogo;
window.historicoRendimento = historicoRendimento;
window.ICONE = ICONE;
window.ico = ico;
window.curto = curto;
window.curtoMoeda = curtoMoeda;
window.kpi = kpi;
