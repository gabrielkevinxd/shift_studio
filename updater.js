// Auto-atualizacao: compara os arquivos locais com o manifest do GitHub e baixa
// apenas os que mudaram. Node embutido e node_modules NAO sao atualizados aqui
// (mudanca de dependencia exige novo instalador).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = 'gabrielkevinxd/shift_studio';
const BRANCH = 'main';
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;
const TIMEOUT_MS = 6000;

function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

async function fetchBuf(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return Buffer.from(await res.arrayBuffer());
  } finally { clearTimeout(t); }
}

// Retorna { updated: bool, files: [...] }. Nunca lanca para o chamador: em caso de
// falha (offline, etc.) resolve como { updated:false } e o app roda a versao local.
async function checkAndApply() {
  try {
    const manifestBuf = await fetchBuf(`${RAW}/update-manifest.json`);
    const remote = JSON.parse(manifestBuf.toString());
    const files = remote.files || {};

    // quais arquivos locais diferem do manifest remoto
    const changed = [];
    for (const [rel, hash] of Object.entries(files)) {
      if (rel.includes('..') || path.isAbsolute(rel)) continue; // seguranca
      let localHash = '';
      try { localHash = sha(fs.readFileSync(path.join(__dirname, rel))); } catch {}
      if (localHash !== hash) changed.push(rel);
    }
    if (!changed.length) return { updated: false, files: [] };

    // baixa TODOS antes de aplicar (aplica so se todos vierem integros)
    const downloaded = {};
    for (const rel of changed) {
      const buf = await fetchBuf(`${RAW}/${rel}`);
      if (sha(buf) !== files[rel]) throw new Error('hash divergente em ' + rel);
      downloaded[rel] = buf;
    }
    for (const [rel, buf] of Object.entries(downloaded)) {
      const dest = path.join(__dirname, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
    }
    fs.writeFileSync(path.join(__dirname, 'update-manifest.json'), manifestBuf);
    return { updated: true, files: changed };
  } catch (e) {
    return { updated: false, files: [], error: e.message };
  }
}

module.exports = { checkAndApply };
