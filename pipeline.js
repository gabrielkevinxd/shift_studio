// FotoPrep - pipeline: remove marca de agua Gemini -> filtro imobiliario -> formatos padrao
// Uso: node pipeline.js [--src <pasta>] [--out <pasta>] [--preset exterior|interior|neutro] [--formats 3x4,16x9,...]
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const { WATERMARK, PRESETS, FORMATS } = require('./presets');

// Remove a estrela clonando o retalho imediatamente a esquerda (espelhado),
// com mascara elipsoidal suavizada para nao deixar emenda visivel.
async function removeWatermark(buffer) {
  const img = sharp(buffer);
  const { width, height } = await img.metadata();
  const s = WATERMARK.size;
  const cx = width - WATERMARK.offsetX;
  const cy = height - WATERMARK.offsetY;
  const left = Math.max(0, Math.round(cx - s / 2));
  const top = Math.max(0, Math.round(cy - s / 2));

  // retalho fonte: mesma altura, imediatamente a esquerda da caixa
  const srcLeft = Math.max(0, left - s);
  const patch = await sharp(buffer)
    .extract({ left: srcLeft, top, width: s, height: s })
    .flop() // espelha para alinhar textura na emenda
    .toBuffer();

  // mascara: elipse branca desfocada (feather)
  const mask = Buffer.from(
    `<svg width="${s}" height="${s}">
      <defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="${s * 0.06}"/></filter></defs>
      <ellipse cx="${s / 2}" cy="${s / 2}" rx="${s * 0.42}" ry="${s * 0.42}" fill="#fff" filter="url(#b)"/>
    </svg>`
  );
  const maskPng = await sharp(mask).png().toBuffer();
  const patchMasked = await sharp(patch)
    .ensureAlpha()
    .composite([{ input: maskPng, blend: 'dest-in' }])
    .png()
    .toBuffer();

  return sharp(buffer).composite([{ input: patchMasked, left, top }]).toBuffer();
}

function applyPreset(img, preset) {
  const p = PRESETS[preset];
  if (!p) return img; // 'nenhum' ou desconhecido -> sem filtro
  img = img.modulate(p.modulate).linear(p.linear.a, p.linear.b).gamma(p.gamma);
  if (p.warm) img = img.recomb(p.warm);
  img = img.sharpen(p.sharpen);
  return img;
}

// Executa fn em paralelo com limite de concorrencia (pool). Preserva ordem.
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Remove marca -> (recorte manual opcional) -> filtro. Retorna Buffer JPEG.
// Usado para preview individual; nao aplica formato de saida.
// maxWidth: reduz a resolucao do preview (o recorte volta a mapear no original).
async function cleanBuffer(buffer, { preset = 'exterior', crop = null, maxWidth = null } = {}) {
  let clean = await removeWatermark(buffer);
  if (validCrop(crop)) clean = await cropBuffer(clean, crop);
  let img = applyPreset(sharp(clean), preset);
  if (maxWidth) img = img.resize({ width: maxWidth, withoutEnlargement: true });
  return img.jpeg({ quality: 90, mozjpeg: true }).withMetadata({}).toBuffer();
}

// Recorte valido? (numeros finitos e area util). Evita gerar imagem degenerada.
function validCrop(crop) {
  if (!crop) return false;
  const v = [crop.left, crop.top, crop.width, crop.height];
  return v.every(n => Number.isFinite(n)) && crop.width >= 8 && crop.height >= 8;
}

async function cropBuffer(buffer, crop) {
  const { width, height } = await sharp(buffer).metadata();
  const left = Math.max(0, Math.min(Math.round(crop.left), width - 1));
  const top = Math.max(0, Math.min(Math.round(crop.top), height - 1));
  const w = Math.max(1, Math.min(Math.round(crop.width), width - left));
  const h = Math.max(1, Math.min(Math.round(crop.height), height - top));
  return sharp(buffer).extract({ left, top, width: w, height: h }).toBuffer();
}

async function processImage(buffer, { preset = 'exterior', formats = ['3x4'], baseName = 'foto', outDir = 'output', crop = null }) {
  let clean = await removeWatermark(buffer);
  if (validCrop(crop)) clean = await cropBuffer(clean, crop);
  const results = [];
  for (const key of formats) {
    const f = FORMATS[key];
    if (!f) continue;
    const dir = path.join(outDir, key);
    fs.mkdirSync(dir, { recursive: true });
    const outPath = path.join(dir, `${baseName}_${key}.jpg`);
    let img = sharp(clean);
    // "original" mantem o tamanho; demais reenquadram no formato pedido
    if (!f.original) img = img.resize(f.width, f.height, { fit: 'cover', position: sharp.strategy.attention });
    img = applyPreset(img, preset);
    await img.jpeg({ quality: 88, mozjpeg: true }).withMetadata({}).toFile(outPath);
    results.push(outPath);
  }
  return results;
}

async function runBatch({ src, out, preset, formats, concurrency = 4 }) {
  const files = fs.readdirSync(src).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
  console.log(`Shift Studio: ${files.length} imagens | preset=${preset} | formatos=${formats.join(',')} | paralelo=${concurrency}`);
  let done = 0, failed = 0;
  await mapLimit(files, concurrency, async (f) => {
    try {
      const baseName = path.parse(f).name.replace(/^Gemini_Generated_Image_/, 'foto_');
      const buffer = fs.readFileSync(path.join(src, f));
      const outs = await processImage(buffer, { preset, formats, baseName, outDir: out });
      console.log(`[${++done}/${files.length}] ${f} -> ${outs.length} formato(s)`);
    } catch (e) {
      failed++;
      console.error(`FALHOU ${f}: ${e.message}`);
    }
  });
  console.log(`Concluido: ${done} ok, ${failed} falha(s). Saida em: ${path.resolve(out)}`);
}

module.exports = { processImage, removeWatermark, cleanBuffer, mapLimit };

if (require.main === module) {
  const arg = (name, def) => {
    const idx = process.argv.indexOf('--' + name);
    return idx > -1 ? process.argv[idx + 1] : def;
  };
  runBatch({
    src: arg('src', path.join(__dirname, 'input')),
    out: arg('out', path.join(__dirname, 'output')),
    preset: arg('preset', 'exterior'),
    formats: arg('formats', '3x4').split(','),
  }).catch(e => { console.error(e); process.exit(1); });
}
