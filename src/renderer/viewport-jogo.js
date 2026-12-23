(function initViewportJogo(globalScope) {
  const LAYOUTS_JOGO = Object.freeze([
    { id: '2x2', rotulo: '2×2', icone: '⊞', desc: 'Grade clássica 2×2' },
    { id: 'colunas', rotulo: '4 Colunas', icone: '▥', desc: '4 telas lado a lado' },
    { id: 'linhas', rotulo: '4 Linhas', icone: '☰', desc: '4 telas empilhadas' },
    { id: 'destaque-esq', rotulo: 'Destaque 1+3', icone: '◧', desc: '1 conta grande à esquerda e 3 menores à direita' },
    { id: 'destaque-topo', rotulo: 'Destaque Topo', icone: '▣', desc: '1 conta grande no topo e 3 embaixo' },
    { id: 'solo', rotulo: '1 Tela', icone: '⛶', desc: 'Foca apenas 1 conta em tela cheia' }
  ]);

  const IDS_VALIDOS = new Set(LAYOUTS_JOGO.map((l) => l.id));

  function normalizarLayoutJogo(layout) {
    const s = String(layout || '').trim();
    return IDS_VALIDOS.has(s) ? s : '2x2';
  }

  function calcularZoomViewportSlot(slotWidth, slotHeight, { minZoom = 0.45, maxZoom = 1.25 } = {}) {
    const w = Number(slotWidth);
    const h = Number(slotHeight);
    if (!(w > 0 && h > 0)) return 1;

    const refW = 1101;
    const refH = 700;
    const byWidth = w / refW;
    const byHeight = h / refH;

    let bruto;
    if (byWidth < 1 || byHeight < 1) {
      bruto = Math.min(byWidth, byHeight);
    } else {
      bruto = Math.min(maxZoom, byWidth, byHeight);
    }

    const limitado = Math.max(minZoom, Math.min(maxZoom, bruto));
    return Math.round(limitado * 20) / 20;
  }

  const api = {
    LAYOUTS_JOGO,
    normalizarLayoutJogo,
    calcularZoomViewportSlot
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.ViewportJogo = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
