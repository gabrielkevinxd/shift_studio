// Gera update-manifest.json com o hash SHA-256 de cada arquivo que faz parte da
// auto-atualizacao. Rode antes de publicar (git push). Os apps instalados baixam
// apenas os arquivos cujo hash mudou.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Arquivos versionados pela auto-atualizacao (codigo + UI + assets).
// NAO inclui package.json/node_modules: mudanca de dependencia exige novo instalador.
const FILES = [
  'server.js',
  'pipeline.js',
  'presets.js',
  'updater.js',
  'launcher.js',
  'public/index.html',
  'public/favicon.png',
];

const root = path.join(__dirname, '..');
const files = {};
for (const rel of FILES) {
  const buf = fs.readFileSync(path.join(root, rel));
  files[rel] = crypto.createHash('sha256').update(buf).digest('hex');
}
const manifest = { app: 'shift-studio', generatedAt: new Date().toISOString(), files };
fs.writeFileSync(path.join(root, 'update-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`update-manifest.json gerado com ${FILES.length} arquivos.`);
