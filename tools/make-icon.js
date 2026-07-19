// Gera o icone do app: public/favicon.png (janela/app) e installer/assets/app.ico (atalhos)
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#22d3ee"/>
      <stop offset="0.5" stop-color="#8b5cf6"/>
      <stop offset="1" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="224" height="224" rx="58" fill="url(#g)"/>
  <rect x="74" y="74" width="108" height="108" rx="22" fill="none" stroke="#ffffff" stroke-width="15"/>
  <rect x="82" y="82" width="46" height="92" rx="14" fill="#ffffff" fill-opacity="0.92"/>
</svg>`;

function pngToIco(png) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  const dir = Buffer.alloc(16);
  dir.writeUInt8(0, 0); // 0 = 256px
  dir.writeUInt8(0, 1);
  dir.writeUInt16LE(1, 4); dir.writeUInt16LE(32, 6);
  dir.writeUInt32LE(png.length, 8);
  dir.writeUInt32LE(22, 12); // offset = 6 + 16
  return Buffer.concat([header, dir, png]);
}

(async () => {
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'favicon.png'), png);
  const icoDir = path.join(__dirname, '..', '..', 'installer', 'assets');
  fs.mkdirSync(icoDir, { recursive: true });
  fs.writeFileSync(path.join(icoDir, 'app.ico'), pngToIco(png));
  console.log('icone gerado: public/favicon.png + installer/assets/app.ico');
})();
