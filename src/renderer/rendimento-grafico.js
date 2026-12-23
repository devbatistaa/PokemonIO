// Histórico de amostras em tempo real e gerador de minicurvas SVG para o Gráfico de Rendimento.
// Compatível com navegador (<script>) e Node.js (testes unitários via require).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RendimentoGrafico = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const INTERVALO_AMOSTRA_MS = 10_000;
  const MAX_AMOSTRAS = 180; // ~30 minutos com 1 amostra a cada 10s
  const JANELA_TAXA_MS = 55_000;
  const MAX_PONTOS_SVG = 48;

  function num(v, padrao = null) {
    if (v == null || v === '' || typeof v === 'boolean') return padrao;
    const n = Number(v);
    return Number.isFinite(n) ? n : padrao;
  }

  function compactarNumero(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    const sinal = v < 0 ? '-' : '';
    const a = Math.abs(v);
    if (a >= 1e9) return `${sinal}${(a / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}B`;
    if (a >= 1e6) return `${sinal}${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M`;
    if (a >= 1e4) return `${sinal}${(a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
    return `${sinal}${Math.round(a).toLocaleString('pt-BR')}`;
  }

  function formatarHoraCurta(ts) {
    if (!Number.isFinite(ts) || ts <= 0) return '--:--';
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }

  /** Cria armazenador de amostras de rendimento para até 4 contas. */
  function criarHistoricoRendimento(opcoes = {}) {
    const intervaloMs = Math.max(1000, Number(opcoes.intervaloMs) || INTERVALO_AMOSTRA_MS);
    const maxAmostras = Math.max(10, Number(opcoes.maxAmostras) || MAX_AMOSTRAS);
    const janelaMs = Math.max(15_000, Number(opcoes.janelaMs) || JANELA_TAXA_MS);
    const porConta = new Map();

    function listaDe(contaIdx) {
      const idx = Number(contaIdx) || 0;
      if (!porConta.has(idx)) porConta.set(idx, []);
      return porConta.get(idx);
    }

    function limpar(contaIdx = null) {
      if (contaIdx == null) {
        porConta.clear();
      } else {
        porConta.set(Number(contaIdx) || 0, []);
      }
    }

    function registrar(contaIdx, tel, agora = Date.now()) {
      if (!tel || typeof tel !== 'object') return false;
      const lista = listaDe(contaIdx);
      const ultimo = lista[lista.length - 1];

      const inicio = num(tel.inicio, 0);
      const xpTotal = num(tel.xpPokemon, num(tel.xpTreinador, null));
      const goldTotal = num(tel.goldLiquido, num(tel.goldGanho, null));
      const abates = Math.max(0, num(tel.abates, 0));
      const capturas = Math.max(0, num(tel.capturas, 0));

      const houveReset = Boolean(ultimo) && (
        (inicio > 0 && ultimo.inicio > 0 && inicio !== ultimo.inicio)
        || abates < ultimo.abates
        || capturas < ultimo.capturas
        || (xpTotal != null && ultimo.xpTotal != null && xpTotal < ultimo.xpTotal)
      );
      if (houveReset) {
        lista.length = 0;
      } else if (ultimo && agora - ultimo.t < intervaloMs) {
        return false;
      }

      // Busca amostra base há ~1 minuto para medir ritmo recente real (não só média acumulada desde 0h).
      let base = null;
      for (let i = lista.length - 1; i >= 0; i--) {
        if (agora - lista[i].t >= janelaMs) {
          base = lista[i];
          break;
        }
      }
      if (!base && lista.length > 0 && agora - lista[0].t >= 20_000) {
        base = lista[0];
      }

      const dtMs = base ? agora - base.t : 0;
      const fatorHora = dtMs >= 20_000 ? 3_600_000 / dtMs : 0;
      const uptimeH = inicio > 0 && agora - inicio >= 15_000 ? (agora - inicio) / 3_600_000 : 0;

      const xpRate = fatorHora && xpTotal != null && base.xpTotal != null
        ? Math.max(0, (xpTotal - base.xpTotal) * fatorHora)
        : num(tel.xpH, uptimeH > 0 && xpTotal != null ? xpTotal / uptimeH : null);

      const goldRate = fatorHora && goldTotal != null && base.goldTotal != null
        ? (goldTotal - base.goldTotal) * fatorHora
        : num(tel.goldH, uptimeH > 0 && goldTotal != null ? goldTotal / uptimeH : null);

      const abatesRate = fatorHora
        ? Math.max(0, (abates - base.abates) * fatorHora)
        : (uptimeH > 0 ? abates / uptimeH : null);

      const dAbates = base ? abates - base.abates : 0;
      const capPct = dAbates > 0
        ? Math.max(0, ((capturas - base.capturas) / dAbates) * 100)
        : (abates > 0 ? (capturas / abates) * 100 : null);

      lista.push({
        t: agora,
        inicio,
        xpTotal,
        goldTotal,
        abates,
        capturas,
        xpRate,
        goldRate,
        abatesRate,
        capPct
      });
      if (lista.length > maxAmostras) lista.splice(0, lista.length - maxAmostras);
      return true;
    }

    function obter(contaIdx) {
      return listaDe(contaIdx);
    }

    return { registrar, obter, limpar };
  }

  /** Calcula tendência recente comparando os últimos 2 min com os 2..10 min anteriores. */
  function calcularTendencia(amostras, chave) {
    const validos = (Array.isArray(amostras) ? amostras : []).filter((p) => Number.isFinite(p?.[chave]));
    if (validos.length < 6) return { direcao: 'flat', variacaoPct: 0 };
    const agora = validos[validos.length - 1].t;
    const recentes = validos.filter((p) => agora - p.t <= 120_000);
    const antigos = validos.filter((p) => agora - p.t > 120_000 && agora - p.t <= 600_000);
    if (!recentes.length || !antigos.length) return { direcao: 'flat', variacaoPct: 0 };
    const mediaRec = recentes.reduce((s, p) => s + p[chave], 0) / recentes.length;
    const mediaAnt = antigos.reduce((s, p) => s + p[chave], 0) / antigos.length;
    if (Math.abs(mediaAnt) < 1e-6) return { direcao: 'flat', variacaoPct: 0 };
    const rel = (mediaRec - mediaAnt) / Math.abs(mediaAnt);
    const pct = Math.round(rel * 100);
    if (Math.abs(rel) < 0.06) return { direcao: 'flat', variacaoPct: pct };
    return { direcao: rel > 0 ? 'up' : 'down', variacaoPct: pct };
  }

  function compactarPontos(amostras, chave, maxPontos = MAX_PONTOS_SVG) {
    const pontos = (Array.isArray(amostras) ? amostras : []).filter((p) => Number.isFinite(p?.[chave]));
    if (pontos.length <= maxPontos) return pontos;
    const passo = pontos.length / maxPontos;
    const out = [];
    for (let i = 0; i < maxPontos; i++) {
      const ini = Math.floor(i * passo);
      const fim = Math.max(ini + 1, Math.floor((i + 1) * passo));
      const fatia = pontos.slice(ini, fim);
      const media = fatia.reduce((s, p) => s + p[chave], 0) / fatia.length;
      out.push({ t: fatia[fatia.length - 1].t, de: fatia[0].t, [chave]: media });
    }
    return out;
  }

  /** Calcula geometria suave (spline monótona de Fritsch-Carlson) para o SVG da curva. */
  function gerarDadosCurva(amostras, chave, largura = 120, altura = 32) {
    const pts = compactarPontos(amostras, chave, MAX_PONTOS_SVG);
    if (pts.length < 2) {
      return { vazio: true, pontos: pts, dLinha: '', dArea: '', min: 0, max: 0, ultimo: pts[0]?.[chave] ?? null, delta: 0 };
    }
    const vals = pts.map((p) => p[chave]);
    const piso = Math.min(...vals);
    const teto = Math.max(...vals);
    const centro = (piso + teto) / 2;
    const span = Math.max(teto - piso, Math.max(Math.abs(centro) * 0.02, 1)) * 1.18;
    const min = centro - span / 2;
    const margemV = 3;
    const utilH = Math.max(8, altura - margemV * 2);

    const n = vals.length;
    const xs = vals.map((_, i) => (i / (n - 1)) * largura);
    const ys = vals.map((v) => {
      const norm = Math.max(0, Math.min(1, (v - min) / span));
      return (margemV + utilH) - norm * utilH;
    });

    const dx = xs.slice(1).map((x, i) => Math.max(0.01, x - xs[i]));
    const m = ys.slice(1).map((y, i) => (y - ys[i]) / dx[i]);
    const tang = new Array(n);
    tang[0] = m[0];
    tang[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      tang[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) {
        tang[i] = 0;
        tang[i + 1] = 0;
        continue;
      }
      const a = tang[i] / m[i];
      const b = tang[i + 1] / m[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        tang[i] = (3 * a / h) * m[i];
        tang[i + 1] = (3 * b / h) * m[i];
      }
    }

    const f = (v) => v.toFixed(1);
    let dLinha = `M${f(xs[0])},${f(ys[0])}`;
    for (let i = 0; i < n - 1; i++) {
      const w = dx[i] / 3;
      dLinha += ` C${f(xs[i] + w)},${f(ys[i] + tang[i] * w)} ${f(xs[i + 1] - w)},${f(ys[i + 1] - tang[i + 1] * w)} ${f(xs[i + 1])},${f(ys[i + 1])}`;
    }
    const dArea = `${dLinha} L${f(largura)},${f(altura)} L0,${f(altura)} Z`;
    const faixas = pts.map((p, i) => {
      const esq = i === 0 ? 0 : (xs[i - 1] + xs[i]) / 2;
      const dir = i === n - 1 ? largura : (xs[i] + xs[i + 1]) / 2;
      return {
        x: esq,
        width: Math.max(1, dir - esq),
        t: p.t,
        de: p.de,
        valor: p[chave]
      };
    });

    return {
      vazio: false,
      pontos: pts,
      dLinha,
      dArea,
      xs,
      ys,
      faixas,
      min: piso,
      max: teto,
      ultimo: vals[n - 1],
      delta: vals[n - 1] - vals[0]
    };
  }

  /** Cria elemento <svg> seguro usando DOM SVG (sem strings HTML injetadas). */
  function criarSvgCurva(amostras, {
    chave,
    classe = 'xp',
    rotulo = 'Rendimento',
    unidade = '/h',
    formatador = compactarNumero,
    largura = 120,
    altura = 36,
    valorAtual = null
  } = {}) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', `rend-svg ${classe}`);
    svg.setAttribute('viewBox', `0 0 ${largura} ${altura}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');

    let amostrasEfetivas = Array.isArray(amostras) ? amostras : [];
    const ptsValidos = amostrasEfetivas.filter((p) => Number.isFinite(p?.[chave]));
    if (ptsValidos.length === 1) {
      const p0 = ptsValidos[0];
      amostrasEfetivas = [p0, { ...p0, t: (p0.t || Date.now()) + 1000 }];
    } else if (ptsValidos.length === 0 && Number.isFinite(valorAtual)) {
      const agora = Date.now();
      amostrasEfetivas = [
        { t: agora - 1000, [chave]: valorAtual },
        { t: agora, [chave]: valorAtual }
      ];
    }

    const geo = gerarDadosCurva(amostrasEfetivas, chave, largura, altura);
    const titleGlobal = document.createElementNS(NS, 'title');

    if (geo.vazio) {
      svg.classList.add('vazio');
      titleGlobal.textContent = `${rotulo} · Aguardando conta online…`;
      svg.appendChild(titleGlobal);
      const base = document.createElementNS(NS, 'line');
      base.setAttribute('class', 'rend-base');
      base.setAttribute('x1', '0');
      base.setAttribute('y1', String(altura - 3));
      base.setAttribute('x2', String(largura));
      base.setAttribute('y2', String(altura - 3));
      svg.appendChild(base);
      return svg;
    }

    const sinalDelta = geo.delta > 0 ? '+' : '';
    const textoResumo = `${rotulo}\nAtual: ${formatador(geo.ultimo)}${unidade}\nMín: ${formatador(geo.min)}${unidade} · Máx: ${formatador(geo.max)}${unidade}\nVariação: ${sinalDelta}${formatador(geo.delta)}${unidade}`;
    titleGlobal.textContent = textoResumo;
    svg.appendChild(titleGlobal);

    const area = document.createElementNS(NS, 'path');
    area.setAttribute('class', 'rend-area');
    area.setAttribute('d', geo.dArea);
    svg.appendChild(area);

    const linha = document.createElementNS(NS, 'path');
    linha.setAttribute('class', 'rend-linha');
    linha.setAttribute('d', geo.dLinha);
    svg.appendChild(linha);

    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('class', 'rend-ponto-atual');
    dot.setAttribute('cx', geo.xs[geo.xs.length - 1].toFixed(1));
    dot.setAttribute('cy', geo.ys[geo.ys.length - 1].toFixed(1));
    dot.setAttribute('r', '2.5');
    svg.appendChild(dot);

    for (const fx of geo.faixas) {
      const rect = document.createElementNS(NS, 'rect');
      rect.setAttribute('class', 'rend-hit');
      rect.setAttribute('x', fx.x.toFixed(1));
      rect.setAttribute('y', '0');
      rect.setAttribute('width', fx.width.toFixed(1));
      rect.setAttribute('height', String(altura));
      const tTip = document.createElementNS(NS, 'title');
      const faixaHora = fx.de && fx.de !== fx.t
        ? `${formatarHoraCurta(fx.de)}–${formatarHoraCurta(fx.t)}`
        : formatarHoraCurta(fx.t);
      tTip.textContent = `${rotulo} · ${faixaHora}\n${formatador(fx.valor)}${unidade}\n${sinalDelta}${formatador(geo.delta)}${unidade} no período`;
      rect.appendChild(tTip);
      svg.appendChild(rect);
    }

    return svg;
  }

  /** Cria gráfico SVG multi-séries comparando a evolução temporal das contas na mesma escala. */
  function criarSvgMultiContas(series = [], {
    chave = 'xpRate',
    unidade = '/h',
    formatador = compactarNumero,
    largura = 460,
    altura = 110
  } = {}) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'dash-grafico-temporal-svg');
    svg.setAttribute('viewBox', `0 0 ${largura} ${altura}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');

    const padEsq = 4;
    const padDir = 6;
    const padTop = 8;
    const padBot = 8;
    const utilW = Math.max(20, largura - padEsq - padDir);
    const utilH = Math.max(20, altura - padTop - padBot);

    for (const frac of [0, 0.5, 1]) {
      const y = (padTop + utilH * frac).toFixed(1);
      const grid = document.createElementNS(NS, 'line');
      grid.setAttribute('class', 'rend-grid-line');
      grid.setAttribute('x1', String(padEsq));
      grid.setAttribute('y1', y);
      grid.setAttribute('x2', String(largura - padDir));
      grid.setAttribute('y2', y);
      svg.appendChild(grid);
    }

    const preparadas = (series || []).map((s) => {
      let pts = compactarPontos(s?.amostras, chave, MAX_PONTOS_SVG);
      if (pts.length === 1) pts = [pts[0], { ...pts[0], t: (pts[0].t || Date.now()) + 1000 }];
      else if (pts.length === 0 && s?.on && Number.isFinite(s?.valorAtual)) {
        const ag = Date.now();
        pts = [{ t: ag - 1000, [chave]: s.valorAtual }, { t: ag, [chave]: s.valorAtual }];
      }
      return { ...s, pts };
    }).filter((s) => s.pts.length >= 2);

    if (!preparadas.length) {
      svg.classList.add('vazio');
      const txt = document.createElementNS(NS, 'text');
      txt.setAttribute('class', 'rend-vazio-txt');
      txt.setAttribute('x', String(largura / 2));
      txt.setAttribute('y', String(altura / 2 + 4));
      txt.setAttribute('text-anchor', 'middle');
      txt.textContent = 'Conecte ao menos 1 conta para traçar as curvas ao vivo';
      svg.appendChild(txt);
      return { svg, maxVal: 0, minVal: 0 };
    }

    const todosVals = preparadas.flatMap((s) => s.pts.map((p) => p[chave]));
    const minBruto = Math.min(0, ...todosVals);
    const maxBruto = Math.max(...todosVals);
    const span = Math.max(maxBruto - minBruto, Math.max(Math.abs(maxBruto) * 0.1, 1)) * 1.1;
    const minVal = minBruto;
    const maxVal = minVal + span;

    for (const s of preparadas) {
      const n = s.pts.length;
      const xs = s.pts.map((_, idx) => padEsq + (idx / (n - 1)) * utilW);
      const ys = s.pts.map((p) => {
        const norm = Math.max(0, Math.min(1, (p[chave] - minVal) / span));
        return (padTop + utilH) - norm * utilH;
      });
      const f = (v) => v.toFixed(1);
      const d = xs.map((x, idx) => `${idx === 0 ? 'M' : 'L'}${f(x)},${f(ys[idx])}`).join(' ');

      const area = document.createElementNS(NS, 'path');
      area.setAttribute('d', `${d} L${f(xs[n - 1])},${f(padTop + utilH)} L${f(xs[0])},${f(padTop + utilH)} Z`);
      area.setAttribute('fill', s.cor || '#8b5cf6');
      area.setAttribute('fill-opacity', '0.10');
      svg.appendChild(area);

      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', s.cor || '#8b5cf6');
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      const tip = document.createElementNS(NS, 'title');
      tip.textContent = `${s.nome}: ${formatador(s.pts[n - 1][chave])}${unidade}`;
      path.appendChild(tip);
      svg.appendChild(path);

      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', f(xs[n - 1]));
      dot.setAttribute('cy', f(ys[n - 1]));
      dot.setAttribute('r', '3.2');
      dot.setAttribute('fill', s.cor || '#8b5cf6');
      svg.appendChild(dot);
    }

    return { svg, maxVal, minVal };
  }

  return {
    INTERVALO_AMOSTRA_MS,
    MAX_AMOSTRAS,
    JANELA_TAXA_MS,
    compactarNumero,
    criarHistoricoRendimento,
    calcularTendencia,
    compactarPontos,
    gerarDadosCurva,
    criarSvgCurva,
    criarSvgMultiContas
  };
});
