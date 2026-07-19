// Extrai o canto inferior direito (30% x 25%) de cada imagem para calibrar a marca de agua
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const src = path.resolve(__dirname, '..', '..', 'img_gemini');
const out = path.resolve(__dirname, 'corners');
fs.mkdirSync(out, { recursive: true });

(async () => {
  for (const f of fs.readdirSync(src).filter(f => /\.(png|jpe?g|webp)$/i.test(f))) {
    const img = sharp(path.join(src, f));
    const { width, height } = await img.metadata();
    const w = Math.round(width * 0.30), h = Math.round(height * 0.25);
    await img.extract({ left: width - w, top: height - h, width: w, height: h })
      .png()
      .toFile(path.join(out, f.slice(23, 31) + '_corner.png'));
    console.log(`${f}: ${width}x${height}, corner ${w}x${h}`);
  }
})();
