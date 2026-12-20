const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MinigameVisual = require('../src/minigame-visual.js');

const userDataDir = process.env.APPDATA
  ? path.join(process.env.APPDATA, 'pokeidle-central')
  : path.join(process.env.XDG_CONFIG_HOME || (process.env.HOME ? path.join(process.env.HOME, '.config') : os.tmpdir()), 'pokeidle-central');

test('MinigameVisual decodifica PNG e extrai mscara', (t) => {
  const mv = new MinigameVisual(userDataDir);
  const p133 = path.join(userDataDir, 'sprites', '133.txt');
  if (!fs.existsSync(p133)) return; // pula se ambiente sem cache

  const txt = fs.readFileSync(p133, 'utf8');
  const buf = Buffer.from(txt.replace('data:image/png;base64,', ''), 'base64');
  const png = mv.unfilterPng(buf);
  assert.ok(png, 'PNG deve ser desfiltrado');
  assert.strictEqual(png.width, 32);
  assert.strictEqual(png.height, 32);

  const mask = mv.extrairMascara(png);
  assert.ok(mask, 'Mscara deve ser extrada');
  assert.strictEqual(mask.w, 23);
  assert.strictEqual(mask.h, 27);
  assert.strictEqual(mask.opaqueCount, 379);
});

test('MinigameVisual reconhece silhueta de Eevee com 100% de preciso', (t) => {
  const mv = new MinigameVisual(userDataDir);
  const eeveePath = 'C:\\Users\\diego\\.gemini\\antigravity\\brain\\356769df-8d3d-4022-af2e-0a85cf2f6586\\scratch\\eevee-sombra.png';
  if (!fs.existsSync(eeveePath)) return;

  mv.carregarCacheDisco();
  assert.ok(mv.index.has(133), 'Eevee (133) deve estar indexado');

  const buf = fs.readFileSync(eeveePath);
  const png = mv.unfilterPng(buf);
  const targetMask = mv.extrairMascara(png);

  const matches = mv.compararSilhueta(targetMask);
  assert.ok(matches.length > 0, 'Deve encontrar matches');
  assert.strictEqual(matches[0].id, 133, 'Top 1 deve ser Eevee (ID 133)');
  assert.strictEqual(matches[0].score, 1.0, 'Score de Eevee deve ser 100% (1.0)');
});

test('MinigameVisual reconhece recorte Zoom (template matching)', (t) => {
  const mv = new MinigameVisual(userDataDir);
  mv.carregarCacheDisco();
  if (!mv.index.has(133)) return;

  const eevee = mv.index.get(133);
  // Cria um recorte 10x10 do Eevee
  const cropW = 10;
  const cropH = 10;
  const cropPixels = Buffer.alloc(cropW * cropH * 4);
  const ox = 10, oy = 10;
  for (let cy = 0; cy < cropH; cy++) {
    for (let cx = 0; cx < cropW; cx++) {
      const srcIdx = ((oy + cy) * eevee.fullW + (ox + cx)) * 4;
      const dstIdx = (cy * cropW + cx) * 4;
      cropPixels[dstIdx] = eevee.pixels[srcIdx];
      cropPixels[dstIdx + 1] = eevee.pixels[srcIdx + 1];
      cropPixels[dstIdx + 2] = eevee.pixels[srcIdx + 2];
      cropPixels[dstIdx + 3] = eevee.pixels[srcIdx + 3];
    }
  }

  const cropPng = { width: cropW, height: cropH, pixels: cropPixels };
  const matches = mv.compararZoom(cropPng);
  assert.ok(matches.length > 0);
  assert.strictEqual(matches[0].id, 133);
  assert.strictEqual(matches[0].score, 1.0);
});

test('MinigameVisual reconhece recorte real do servidor (rodada 9060 Beartic)', (t) => {
  const mv = new MinigameVisual(userDataDir);
  mv.carregarCacheDisco();
  if (!mv.index.has(614)) return;

  const fixPath = path.join(__dirname, 'fixtures', 'zoom-9060-beartic.png');
  if (!fs.existsSync(fixPath)) return;

  const buf = fs.readFileSync(fixPath);
  const png = mv.unfilterPng(buf);
  assert.ok(png);

  const matches = mv.compararZoom(png);
  assert.ok(matches.length > 0, 'Deve encontrar matches');
  assert.strictEqual(matches[0].id, 614, 'Top 1 deve ser Beartic (ID 614)');
  assert.ok(matches[0].score >= 0.90, `Score deve ser >= 90%, veio ${matches[0].score}`);
});

