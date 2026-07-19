// FotoPrep - servidor web: upload em massa -> processa -> download ZIP
// + modo individual: preview limpo/filtrado e recorte manual
const express = require('express');
const multer = require('multer');
const archiver = require('archiver');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { processImage, cleanBuffer, mapLimit } = require('./pipeline');
const { PRESETS, FORMATS } = require('./presets');

const CONCURRENCY = 4; // fotos processadas em paralelo
const PREVIEW_MAX_WIDTH = 1600; // preview leve para o modo individual

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 100 } });

let httpServer = null;      // referencia do servidor (para encerrar)
let lastBeat = 0;           // ultimo heartbeat da janela do app
let watchdog = null;        // vigia que encerra o servidor quando a janela fecha
let updatePending = null;   // arquivos atualizados que valem no proximo inicio

function setUpdatePending(files) { updatePending = files; }

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/options', (_req, res) => {
  res.json({ presets: Object.keys(PRESETS), formats: FORMATS });
});

// A janela consulta se ha atualizacao ja baixada (efetiva no proximo inicio)
app.get('/api/update-status', (_req, res) => {
  res.json({ pending: !!updatePending, files: updatePending || [] });
});

// A janela do app pinga aqui a cada 2s. Quando ela fecha, os pings param e o
// servidor encerra sozinho (~8s depois). Ativo apenas no modo aplicativo (--app).
app.post('/api/heartbeat', (_req, res) => {
  lastBeat = Date.now();
  if (process.argv.includes('--app') && !watchdog) {
    watchdog = setInterval(() => {
      if (Date.now() - lastBeat > 8000) {
        clearInterval(watchdog);
        try { httpServer && httpServer.close(); } catch {}
        process.exit(0);
      }
    }, 3000);
  }
  res.json({ ok: true });
});

// Preview individual: remove marca (+filtro) e devolve a foto limpa, tamanho original.
// Dimensoes vao nos cabecalhos para mapear o recorte no cliente.
app.post('/api/clean', upload.single('photo'), async (req, res) => {
  try {
    const preset = req.body.preset || 'exterior';
    const meta = await sharp(req.file.buffer).metadata();
    const jpeg = await cleanBuffer(req.file.buffer, { preset, maxWidth: PREVIEW_MAX_WIDTH });
    // dimensoes originais para o cliente mapear o recorte no pixel real
    res.setHeader('X-Orig-Width', meta.width);
    res.setHeader('X-Orig-Height', meta.height);
    res.setHeader('Access-Control-Expose-Headers', 'X-Orig-Width, X-Orig-Height');
    res.setHeader('Content-Type', 'image/jpeg');
    res.send(jpeg);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Processamento: lote ou individual. Aceita recorte opcional (coords no pixel original).
app.post('/api/process', upload.array('photos'), async (req, res) => {
  try {
    const preset = req.body.preset || 'exterior';
    const formats = (req.body.formats || '3x4').split(',').filter(Boolean);
    const crop = req.body.crop ? JSON.parse(req.body.crop) : null;
    const jobDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shiftstudio-'));

    // Processa em paralelo; cada foto isola o proprio erro (uma falha nao derruba o lote)
    const results = await mapLimit(req.files, CONCURRENCY, async (file, idx) => {
      try {
        const baseName = path.parse(file.originalname).name
          .replace(/^Gemini_Generated_Image_/, '')
          .replace(/[^\w-]/g, '_')
          .slice(0, 40) || `foto_${idx + 1}`;
        const outs = await processImage(file.buffer, {
          preset, formats, crop, baseName: `${String(idx + 1).padStart(2, '0')}_${baseName}`, outDir: jobDir,
        });
        return { ok: true, outs };
      } catch (e) {
        console.error(`FALHOU ${file.originalname}: ${e.message}`);
        return { ok: false, name: file.originalname, error: e.message };
      }
    });

    const outputs = results.filter(r => r.ok).flatMap(r => r.outs);
    const failures = results.filter(r => !r.ok);
    if (failures.length) {
      res.setHeader('X-Failed', failures.length);
      res.setHeader('Access-Control-Expose-Headers', 'X-Failed');
    }
    if (!outputs.length) {
      fs.rmSync(jobDir, { recursive: true, force: true });
      return res.status(500).json({ error: `Nenhuma foto processada. Falhas: ${failures.map(f => f.name).join(', ')}` });
    }

    // Um unico resultado -> devolve a imagem direto; varios -> ZIP.
    if (outputs.length === 1) {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(outputs[0])}"`);
      fs.createReadStream(outputs[0]).pipe(res).on('close', () => fs.rmSync(jobDir, { recursive: true, force: true }));
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="fotoprep.zip"');
    const zip = archiver('zip', { zlib: { level: 6 } });
    zip.pipe(res);
    zip.directory(jobDir, false);
    await zip.finalize();
    res.on('finish', () => fs.rmSync(jobDir, { recursive: true, force: true }));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Abre uma janela de aplicativo dedicada (Edge/Chrome em modo --app: sem abas,
// sem barra de endereco). Perfil unico por execucao = janela limpa e isolada.
// O encerramento e feito pelo heartbeat (o Chromium relanca processos, entao
// nao da para confiar na saida do processo lancado aqui).
function openAppWindow(port) {
  const { spawn } = require('child_process');
  const url = `http://localhost:${port}`;
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const pfx = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const lad = process.env['LOCALAPPDATA'] || '';
  const browsers = [
    `${pfx}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
    `${pfx}\\Google\\Chrome\\Application\\chrome.exe`,
    `${lad}\\Google\\Chrome\\Application\\chrome.exe`,
  ].filter(p => p && fs.existsSync(p));

  if (!browsers.length) {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  const profile = path.join(os.tmpdir(), 'ShiftStudio', 'p' + Date.now());
  spawn(browsers[0], [
    `--app=${url}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1120,860',
  ], { detached: true, stdio: 'ignore' }).unref();
}

// Sobe o servidor (usado pelo launcher.js e por "node server.js" direto).
function startServer() {
  const PORT = process.env.PORT || 3777;
  const wantApp = process.argv.includes('--app');
  httpServer = app.listen(PORT);
  httpServer.on('listening', () => {
    console.log(`Shift Studio em http://localhost:${PORT}`);
    if (wantApp) {
      lastBeat = Date.now(); // carencia ate o primeiro heartbeat da janela
      openAppWindow(PORT);
    }
  });
  httpServer.on('error', (e) => {
    // servidor ja rodando nesta porta: so abre a janela e sai (reaproveita o existente)
    if (e.code === 'EADDRINUSE') {
      if (wantApp) { openAppWindow(PORT); setTimeout(() => process.exit(0), 1500); }
      else { console.error(e); process.exit(1); }
    } else { console.error(e); process.exit(1); }
  });
  return httpServer;
}

// "node server.js" direto sobe o servidor. No Vercel o app e exportado como handler.
if (require.main === module) startServer();

module.exports = app;
module.exports.startServer = startServer;
module.exports.setUpdatePending = setUpdatePending;
