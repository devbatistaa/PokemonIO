// Mdulo de resoluo visual do Mini Game (Silhueta e Zoom).
// Roda no processo principal (Node.js) com acesso rpido a buffer/zlib, net.fetch e cache em disco.
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { net } = require('electron');

class MinigameVisual {
  constructor(appDataPath) {
    this.appDataPath = appDataPath;
    this.spritesDir = path.join(appDataPath, 'sprites');
    this.index = new Map(); // id -> { id, w, h, mask, opaqueCount, fullW, fullH, pixels }
    this.carregado = false;
    this.carregando = false;
    this.preloadAtivo = false;
  }

  // Descomprime e desfiltra um buffer PNG (IHDR + IDAT -> RGBA desfiltrado).
  unfilterPng(buf) {
    if (!buf || buf.length < 24) return null;
    let pos = 8;
    const idatData = [];
    let width = 0;
    let height = 0;

    while (pos < buf.length) {
      if (pos + 8 > buf.length) break;
      const len = buf.readUInt32BE(pos);
      const type = buf.toString('ascii', pos + 4, pos + 8);
      if (type === 'IHDR') {
        width = buf.readUInt32BE(pos + 8);
        height = buf.readUInt32BE(pos + 12);
      } else if (type === 'IDAT') {
        idatData.push(buf.subarray(pos + 8, pos + 8 + len));
      }
      pos += 12 + len;
    }

    if (!width || !height || !idatData.length) return null;

    let raw;
    try {
      raw = zlib.inflateSync(Buffer.concat(idatData));
    } catch {
      return null;
    }

    const bpp = 4;
    const stride = 1 + width * bpp;
    if (raw.length < height * stride) return null;

    const pixels = Buffer.alloc(width * height * bpp);

    function paeth(a, b, c) {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) return a;
      if (pb <= pc) return b;
      return c;
    }

    for (let y = 0; y < height; y++) {
      const filter = raw[y * stride];
      const prevRowOffset = (y - 1) * width * bpp;
      const currRowOffset = y * width * bpp;

      for (let x = 0; x < width * bpp; x++) {
        const rawVal = raw[y * stride + 1 + x];
        const left = x >= bpp ? pixels[currRowOffset + x - bpp] : 0;
        const up = y > 0 ? pixels[prevRowOffset + x] : 0;
        const upLeft = y > 0 && x >= bpp ? pixels[prevRowOffset + x - bpp] : 0;

        let val = 0;
        if (filter === 0) val = rawVal;
        else if (filter === 1) val = (rawVal + left) & 0xff;
        else if (filter === 2) val = (rawVal + up) & 0xff;
        else if (filter === 3) val = (rawVal + Math.floor((left + up) / 2)) & 0xff;
        else if (filter === 4) val = (rawVal + paeth(left, up, upLeft)) & 0xff;

        pixels[currRowOffset + x] = val;
      }
    }

    return { width, height, pixels };
  }

  // Extrai a mscara alfa aparada (bounding box) de uma imagem RGBA.
  extrairMascara(png) {
    if (!png || !png.pixels) return null;
    let minX = png.width;
    let maxX = -1;
    let minY = png.height;
    let maxY = -1;
    let opaqueCount = 0;

    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const a = png.pixels[(y * png.width + x) * 4 + 3];
        if (a > 64) {
          opaqueCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (opaqueCount === 0 || maxX < minX || maxY < minY) return null;

    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const mask = new Uint8Array(w * h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = png.pixels[((minY + y) * png.width + (minX + x)) * 4 + 3];
        mask[y * w + x] = a > 64 ? 1 : 0;
      }
    }

    return { w, h, opaqueCount, mask, minX, maxX, minY, maxY };
  }

  // Carrega todos os sprites salvos no disco em memria.
  carregarCacheDisco() {
    if (this.carregado || this.carregando) return;
    this.carregando = true;

    try {
      if (!fs.existsSync(this.spritesDir)) fs.mkdirSync(this.spritesDir, { recursive: true });
      const files = fs.readdirSync(this.spritesDir).filter((f) => f.endsWith('.txt'));

      for (const file of files) {
        const id = parseInt(file, 10);
        if (!id || id <= 0 || id > 1025) continue;
        this.indexarArquivo(id, path.join(this.spritesDir, file));
      }

      this.carregado = true;
    } catch (e) {
      // Ignora erro de leitura inicial
    } finally {
      this.carregando = false;
    }
  }

  indexarArquivo(id, caminho) {
    try {
      const txt = fs.readFileSync(caminho, 'utf8');
      if (!txt || !txt.startsWith('data:image/png;base64,')) return;
      const buf = Buffer.from(txt.replace('data:image/png;base64,', ''), 'base64');
      const png = this.unfilterPng(buf);
      if (!png) return;
      const maskObj = this.extrairMascara(png);
      if (!maskObj) return;

      this.index.set(id, {
        id,
        w: maskObj.w,
        h: maskObj.h,
        mask: maskObj.mask,
        opaqueCount: maskObj.opaqueCount,
        fullW: png.width,
        fullH: png.height,
        pixels: png.pixels
      });
    } catch {
      // Arquivo corrompido ou inacessvel
    }
  }

  // Compara uma silhueta contra os sprites indexados usando IoU.
  compararSilhueta(targetMask, idsCandidatos = null) {
    if (!targetMask || !targetMask.mask) return [];

    let alvos;
    if (Array.isArray(idsCandidatos) && idsCandidatos.length > 0) {
      alvos = idsCandidatos.map((id) => this.index.get(id)).filter(Boolean);
    } else {
      alvos = Array.from(this.index.values());
    }

    const resultados = [];
    const tw = targetMask.w;
    const th = targetMask.h;

    for (const m of alvos) {
      // Em pixel-art de recorte de silhueta, as dimenses da caixa diferem no mximo em 2 px
      if (Math.abs(m.w - tw) > 2 || Math.abs(m.h - th) > 2) continue;

      const maxW = Math.max(m.w, tw);
      const maxH = Math.max(m.h, th);
      let inter = 0;
      let union = 0;

      const offX_m = Math.floor((maxW - m.w) / 2);
      const offY_m = Math.floor((maxH - m.h) / 2);
      const offX_t = Math.floor((maxW - tw) / 2);
      const offY_t = Math.floor((maxH - th) / 2);

      for (let y = 0; y < maxH; y++) {
        for (let x = 0; x < maxW; x++) {
          const x_m = x - offX_m;
          const y_m = y - offY_m;
          const in_m = x_m >= 0 && x_m < m.w && y_m >= 0 && y_m < m.h ? m.mask[y_m * m.w + x_m] : 0;

          const x_t = x - offX_t;
          const y_t = y - offY_t;
          const in_t = x_t >= 0 && x_t < tw && y_t >= 0 && y_t < th ? targetMask.mask[y_t * tw + x_t] : 0;

          if (in_m && in_t) inter++;
          if (in_m || in_t) union++;
        }
      }

      const iou = union === 0 ? 0 : inter / union;
      if (iou >= 0.5) {
        resultados.push({ id: m.id, score: iou, w: m.w, h: m.h });
      }
    }

    resultados.sort((a, b) => b.score - a.score);
    return resultados;
  }

  // Faz template matching 2D do recorte (Zoom) contra os sprites candidatos.
  compararZoom(cropPng, idsCandidatos = null) {
    if (!cropPng || !cropPng.pixels) return [];

    let alvos;
    if (Array.isArray(idsCandidatos) && idsCandidatos.length > 0) {
      alvos = idsCandidatos.map((id) => this.index.get(id)).filter(Boolean);
    } else {
      alvos = Array.from(this.index.values());
    }

    // 1. Extrai a máscara e a caixa delimitadora dos pixels opacos do recorte
    const mask = this.extrairMascara(cropPng);
    if (!mask || mask.opaqueCount < 8) return [];

    // Cria o sub-buffer recortado sem bordas transparentes vazias
    let tw = mask.w;
    let th = mask.h;
    let tpx = Buffer.alloc(tw * th * 4);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const srcIdx = ((mask.minY + y) * cropPng.width + (mask.minX + x)) * 4;
        const dstIdx = (y * tw + x) * 4;
        tpx[dstIdx] = cropPng.pixels[srcIdx];
        tpx[dstIdx + 1] = cropPng.pixels[srcIdx + 1];
        tpx[dstIdx + 2] = cropPng.pixels[srcIdx + 2];
        tpx[dstIdx + 3] = cropPng.pixels[srcIdx + 3];
      }
    }

    // 2. Detecção de escala inteira de pixel-art (ex: 2x ou 3x)
    let escalaDetectada = 1;
    if (tw >= 16 && th >= 16 && tw % 2 === 0 && th % 2 === 0) {
      let eh2x = true;
      for (let y = 0; y < th && eh2x; y += 2) {
        for (let x = 0; x < tw && eh2x; x += 2) {
          const i0 = (y * tw + x) * 4;
          const i1 = (y * tw + (x + 1)) * 4;
          const i2 = ((y + 1) * tw + x) * 4;
          const i3 = ((y + 1) * tw + (x + 1)) * 4;
          if (
            tpx[i0] !== tpx[i1] || tpx[i0 + 1] !== tpx[i1 + 1] || tpx[i0 + 2] !== tpx[i1 + 2] ||
            tpx[i0] !== tpx[i2] || tpx[i0 + 1] !== tpx[i2 + 1] || tpx[i0 + 2] !== tpx[i2 + 2] ||
            tpx[i0] !== tpx[i3] || tpx[i0 + 1] !== tpx[i3 + 1] || tpx[i0 + 2] !== tpx[i3 + 2]
          ) {
            eh2x = false;
          }
        }
      }
      if (eh2x) escalaDetectada = 2;
    }

    if (escalaDetectada > 1) {
      const sw = Math.floor(tw / escalaDetectada);
      const sh = Math.floor(th / escalaDetectada);
      const spx = Buffer.alloc(sw * sh * 4);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const srcIdx = ((y * escalaDetectada) * tw + (x * escalaDetectada)) * 4;
          const dstIdx = (y * sw + x) * 4;
          spx[dstIdx] = tpx[srcIdx];
          spx[dstIdx + 1] = tpx[srcIdx + 1];
          spx[dstIdx + 2] = tpx[srcIdx + 2];
          spx[dstIdx + 3] = tpx[srcIdx + 3];
        }
      }
      tw = sw;
      th = sh;
      tpx = spx;
    }

    // Pré-calcula lista de pixels opacos do recorte (cx, cy, r, g, b, a) para matching rápido
    const pixelsOpacos = [];
    for (let cy = 0; cy < th; cy++) {
      for (let cx = 0; cx < tw; cx++) {
        const idx = (cy * tw + cx) * 4;
        if (tpx[idx + 3] >= 32) {
          pixelsOpacos.push({
            cx,
            cy,
            r: tpx[idx],
            g: tpx[idx + 1],
            b: tpx[idx + 2],
            a: tpx[idx + 3]
          });
        }
      }
    }

    const totalOpacos = pixelsOpacos.length;
    if (totalOpacos < 6) return [];

    const resultados = [];

    for (const sprite of alvos) {
      if (sprite.fullW < tw || sprite.fullH < th) continue;

      let menorErro = Infinity;
      const maxX = sprite.fullW - tw;
      const maxY = sprite.fullH - th;
      const spx = sprite.pixels;
      const sW = sprite.fullW;

      for (let sy = 0; sy <= maxY; sy++) {
        for (let sx = 0; sx <= maxX; sx++) {
          let diff = 0;
          for (let i = 0; i < totalOpacos; i++) {
            const p = pixelsOpacos[i];
            const sIdx = ((sy + p.cy) * sW + (sx + p.cx)) * 4;
            diff += Math.abs(p.r - spx[sIdx]) +
                    Math.abs(p.g - spx[sIdx + 1]) +
                    Math.abs(p.b - spx[sIdx + 2]) +
                    Math.abs(p.a - spx[sIdx + 3]);
            if (diff > menorErro) break;
          }
          if (diff < menorErro) menorErro = diff;
        }
      }

      const mediaErro = menorErro / totalOpacos;

      // Se a média de erro por pixel opaco for <= 25, temos um candidato real
      if (mediaErro <= 25) {
        let score = 0;
        if (mediaErro === 0) {
          score = 1.0;
        } else if (mediaErro <= 5) {
          score = Math.max(0.92, 1.0 - (mediaErro / 80));
        } else if (mediaErro <= 15) {
          score = Math.max(0.85, 0.95 - ((mediaErro - 5) / 100));
        } else {
          score = Math.max(0.70, 0.85 - ((mediaErro - 15) / 100));
        }
        resultados.push({ id: sprite.id, score, erro: menorErro, media: mediaErro });
      }
    }

    resultados.sort((a, b) => b.score - a.score);
    return resultados;
  }

  // Baixa ou lê a imagem do minigame e resolve visualmente.
  async resolver(tipo, urlImg, idsCandidatos = null) {
    this.carregarCacheDisco();

    let buf = null;
    if (typeof urlImg === 'string' && urlImg.startsWith('data:image/png;base64,')) {
      buf = Buffer.from(urlImg.replace('data:image/png;base64,', ''), 'base64');
    } else if (typeof urlImg === 'string' && urlImg.startsWith('/mg/i/')) {
      const fullUrl = `https://pokeidle.io${urlImg}`;
      try {
        const res = await net.fetch(fullUrl);
        if (res.ok) {
          buf = Buffer.from(await res.arrayBuffer());
        }
      } catch {
        return { ok: false, motivo: 'Falha no download da imagem' };
      }
    }

    if (!buf) return { ok: false, motivo: 'Imagem inválida ou vazia' };

    try {
      if (this.appDataPath) {
        fs.writeFileSync(path.join(this.appDataPath, `debug-minigame-last-${tipo}.png`), buf);
      }
    } catch {}

    const png = this.unfilterPng(buf);
    if (!png) return { ok: false, motivo: 'Falha ao decodificar PNG' };

    if (tipo === 'sombra') {
      const targetMask = this.extrairMascara(png);
      if (!targetMask) return { ok: false, motivo: 'Mscara vazia' };
      const matches = this.compararSilhueta(targetMask, idsCandidatos);
      const top = matches[0] || null;
      const confianca = top ? top.score : 0;
      return {
        ok: true,
        tipo: 'sombra',
        topId: top ? top.id : null,
        confianca,
        matches: matches.slice(0, 5)
      };
    } else if (tipo === 'zoom') {
      const matches = this.compararZoom(png, idsCandidatos);
      const top = matches[0] || null;
      const confianca = top ? top.score : 0;
      return {
        ok: true,
        tipo: 'zoom',
        topId: top ? top.id : null,
        confianca,
        matches: matches.slice(0, 5)
      };
    }

    return { ok: false, motivo: 'Tipo no suportado' };
  }

  // Preload em segundo plano: busca os sprites faltantes aos poucos
  iniciarPreload(rendererDeSprites, janelaSpritesProvider) {
    if (this.preloadAtivo) return;
    this.carregarCacheDisco();

    const faltam = [];
    for (let id = 1; id <= 1025; id++) {
      if (!this.index.has(id)) faltam.push(id);
    }

    if (faltam.length === 0) return;
    this.preloadAtivo = true;

    let offset = 0;
    const tamanhoLote = 50;

    const proximoLote = async () => {
      if (offset >= faltam.length) {
        this.preloadAtivo = false;
        return;
      }

      const lote = faltam.slice(offset, offset + tamanhoLote);
      offset += tamanhoLote;

      try {
        await rendererDeSprites();
        const win = janelaSpritesProvider();
        if (win && !win.isDestroyed()) {
          const novos = await win.webContents.executeJavaScript(`(async () => {
            const m = await window.__sprites;
            const out = {};
            for (const id of ${JSON.stringify(lote)}) {
              try {
                const s = await m.carregarOutfit(60000 + id);
                const q = s && m.quadrosDe(s, 3)[0];
                if (!q || !s.imagens[q.pagina]) { out[id] = ''; continue; }
                const c = document.createElement('canvas');
                c.width = q.w; c.height = q.h;
                const x = c.getContext('2d');
                x.imageSmoothingEnabled = false;
                x.drawImage(s.imagens[q.pagina], q.x, q.y, q.w, q.h, 0, 0, q.w, q.h);
                out[id] = c.toDataURL('image/png');
              } catch {
                out[id] = '';
              }
            }
            return out;
          })()`);

          if (novos && typeof novos === 'object') {
            for (const [idStr, url] of Object.entries(novos)) {
              const id = Number(idStr);
              if (url && typeof url === 'string') {
                const arq = path.join(this.spritesDir, `${id}.txt`);
                fs.writeFileSync(arq, url);
                this.indexarArquivo(id, arq);
              }
            }
          }
        }
      } catch {
        // Falha no lote, continua no prximo
      }

      if (offset < faltam.length) {
        setTimeout(proximoLote, 1500);
      } else {
        this.preloadAtivo = false;
      }
    };

    setTimeout(proximoLote, 3000);
  }
}

module.exports = MinigameVisual;

