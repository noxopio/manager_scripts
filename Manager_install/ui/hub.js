#!/usr/bin/env node
'use strict';
// Selector «Launch Pad» (mfs hub): la página que abre el acceso directo único de "mfs launcher".
// Lista las carpetas de ~/.mfs_ui/folders.tsv con su estado y abre el panel de la elegida:
//  - si ya tiene un panel abierto, lleva a él;
//  - si no, arranca "server.js --reuse --no-open" en esa carpeta (sin consola; salida en ~/.mfs_ui/logs/panel-<nombre>.log)
//    y espera a que se registre en ~/.mfs_ui/panels para llevar a su URL.
// No se queda ocupando memoria: sale poco después de abrir un panel o tras IDLE_MS sin uso. Si ya hay un selector
// vivo, abre el navegador en él y sale. Escucha solo en 127.0.0.1, con las mismas reglas que el panel (Host + X-MFS).
// Uso:  mfs hub [--no-open]
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const srv = require('./server.js'); // solo funciones (main() del panel no se ejecuta al importarlo)
const folders = require('./folders.js');

const HOST = '127.0.0.1';
const BASE_PORT = parseInt(process.env.MFS_HUB_PORT || '4776', 10);
const PORT_TRIES = 10;
let PORT = BASE_PORT;
const OPEN_BROWSER = !process.argv.includes('--no-open');
const MFS_DIR = path.join(os.homedir(), '.mfs_ui');
const HUB_FILE = path.join(MFS_DIR, 'hub.json');
const LOGS_DIR = path.join(MFS_DIR, 'logs');
const IDLE_MS = 10 * 60000;        // sin peticiones: sale
const AFTER_OPEN_MS = 20000;       // tras abrir un panel: sale si nadie más lo usa
const OPEN_TIMEOUT_MS = 25000;     // espera máxima a que un panel recién lanzado se registre

// Estado de cada carpeta para la página. panels: registros de ~/.mfs_ui/panels; exists/alive inyectables. Pura (tests).
// label: el nombre, o "nombre · carpeta-padre" si otra carpeta se llama igual.
function folderStatus(list, panels, { exists = fs.existsSync, alive = srv.pidAlive } = {}) {
  const sorted = folders.sortByUse(list);
  const labels = folders.displayNames(sorted);
  return sorted.map((f, i) => {
    const p = srv.findPanelFor(f.dir, panels, alive);
    return { dir: f.dir, name: f.name, label: labels[i], lastUsed: f.lastUsed || null, exists: exists(f.dir), port: p ? p.port : null };
  });
}

const tail = (file, n = 15) => { try { return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).slice(-n).join('\n'); } catch { return ''; } };
const safeName = (s) => String(s).replace(/[^\w.-]+/g, '_').slice(0, 60) || 'panel';
// Log del panel de una carpeta: nombre legible + hash corto de la ruta. Dos carpetas con el mismo nombre (o que
// safeName deja iguales) no comparten log, y la misma carpeta usa siempre el mismo. Pura (tests).
function panelLogName(name, dir) {
  const hash = require('crypto').createHash('sha1').update(folders.dirKey(dir)).digest('hex').slice(0, 6);
  return `panel-${safeName(name)}-${hash}.log`;
}

// Una sola apertura en curso por carpeta: si llega otra petición de la misma carpeta mientras el panel arranca
// (dos pestañas del selector, clic + Enter…), espera la misma y recibe la misma URL en vez de lanzar otro panel.
const opening = new Map();
function openOnce(dir, fn = openFolder) {
  const key = folders.dirKey(dir);
  if (!opening.has(key)) opening.set(key, Promise.resolve().then(() => fn(dir)).finally(() => opening.delete(key)));
  return opening.get(key);
}

// Abre (o reutiliza) el panel de una carpeta de la lista. Devuelve { url } o lanza un Error con el motivo.
async function openFolder(dir) {
  const list = folders.loadFolders();
  const f = list.find((x) => folders.dirKey(x.dir) === folders.dirKey(dir));
  if (!f) throw Object.assign(new Error('Esa carpeta no está en la lista de Launch Pad'), { code: 400 });
  if (!fs.existsSync(f.dir)) throw Object.assign(new Error(`La carpeta ya no existe: ${f.dir}`), { code: 404 });
  const open = srv.findPanelFor(f.dir, srv.readPanelFiles(), srv.pidAlive);
  if (open) return { url: `http://${HOST}:${open.port}`, reused: true };

  fs.mkdirSync(LOGS_DIR, { recursive: true });
  const log = path.join(LOGS_DIR, panelLogName(f.name, f.dir));
  const fd = fs.openSync(log, 'w');
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js'), '--reuse', '--no-open'], {
    cwd: f.dir, detached: true, windowsHide: true, stdio: ['ignore', fd, fd], env: process.env,
  });
  fs.closeSync(fd);
  let exited = null;
  child.on('exit', (code) => { exited = code; });
  child.on('error', (e) => { exited = e.message; });
  child.unref();

  const deadline = Date.now() + OPEN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 300));
    const p = srv.findPanelFor(f.dir, srv.readPanelFiles(), srv.pidAlive);
    if (p) return { url: `http://${HOST}:${p.port}`, reused: false };
    if (exited !== null) {
      throw Object.assign(new Error(`El panel de ${f.name} no arrancó.\n${tail(log) || `(código ${exited})`}`), { code: 500, log });
    }
  }
  throw Object.assign(new Error(`El panel de ${f.name} tarda demasiado en arrancar. Revisa ${log}`), { code: 504, log });
}

// ── Vida del selector: sale solo cuando no hace falta ──
let idleTimer = null;
function keepAlive(ms = IDLE_MS) {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => process.exit(0), ms);
}

const allowed = (req) => {
  const host = req.headers.host || '';
  if (host !== `${HOST}:${PORT}` && host !== `localhost:${PORT}`) return false;
  return req.method === 'GET' || req.headers['x-mfs'] === '1';
};

const server = http.createServer(async (req, res) => {
  if (!allowed(req)) return srv.send(res, 403, { error: 'Prohibido' });
  keepAlive();
  const p = new URL(req.url, `http://${req.headers.host}`).pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      return srv.send(res, 200, fs.readFileSync(path.join(__dirname, 'hub.html'), 'utf8'), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && (p.startsWith('/css/') || p.startsWith('/js/'))) {
      const st = srv.staticFile(p);
      if (!st || !fs.existsSync(st.file)) return srv.send(res, 404, { error: 'No encontrado' });
      return srv.send(res, 200, fs.readFileSync(st.file, 'utf8'), st.type);
    }
    if (req.method === 'GET' && p === '/api/folders') {
      return srv.send(res, 200, { version: srv.VERSION, folders: folderStatus(folders.loadFolders(), srv.readPanelFiles()) });
    }
    if (req.method === 'POST' && p === '/api/open') {
      const body = await srv.readBody(req);
      const r = await openOnce(String(body.dir || ''));
      keepAlive(AFTER_OPEN_MS); // la pestaña se va al panel: el selector ya no hace falta
      return srv.send(res, 200, r);
    }
    if (req.method === 'POST' && (p === '/api/forget' || p === '/api/rename')) {
      const body = await srv.readBody(req);
      const dir = String(body.dir || '');
      if (!folders.hasFolder(folders.loadFolders(), dir)) return srv.send(res, 400, { error: 'Esa carpeta no está en la lista' });
      if (p === '/api/forget') folders.updateFolders((l) => folders.removeFolder(l, dir));
      else {
        const name = String(body.name || '').trim();
        if (!name || name.length > 80) return srv.send(res, 400, { error: 'Nombre no válido (1 a 80 caracteres)' });
        // Renombrar es deliberado: no se deja repetir el nombre de otra carpeta (mfs launcher solo avisa)
        const other = folders.sameNameAs(folders.loadFolders(), name, dir);
        if (other) return srv.send(res, 409, { error: `Ya hay otra carpeta llamada «${other.name}»: ${other.dir}` });
        folders.updateFolders((l) => folders.renameFolder(l, dir, name));
      }
      return srv.send(res, 200, { ok: true });
    }
    return srv.send(res, 404, { error: 'No encontrado' });
  } catch (e) {
    return srv.send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message });
  }
});

function main() {
  // ¿Ya hay un selector vivo? Abrir el navegador en él y salir
  try {
    const h = JSON.parse(fs.readFileSync(HUB_FILE, 'utf8'));
    if (h.pid !== process.pid && srv.pidAlive(h.pid)) {
      const url = `http://${HOST}:${h.port}`;
      console.log(`\n  Launch Pad ya está abierto: ${url}`);
      if (OPEN_BROWSER) srv.openBrowser(url);
      setTimeout(() => process.exit(0), 300);
      return;
    }
  } catch {}

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && PORT < BASE_PORT + PORT_TRIES - 1) { PORT++; server.listen(PORT, HOST); return; }
    console.error('[ERROR]', err.code === 'EADDRINUSE' ? `No hay puertos libres desde ${BASE_PORT}` : err.message);
    process.exit(1);
  });
  server.on('listening', () => {
    try { fs.mkdirSync(MFS_DIR, { recursive: true }); fs.writeFileSync(HUB_FILE, JSON.stringify({ pid: process.pid, port: PORT })); } catch {}
    const url = `http://${HOST}:${PORT}`;
    console.log(`\n  Launch Pad (mfs ${srv.VERSION}) en ${url}`);
    console.log('  Se cierra solo al abrir un panel o tras 10 min sin uso. Ctrl+C para cerrarlo ya.\n');
    if (OPEN_BROWSER) srv.openBrowser(url);
    keepAlive();
  });
  process.on('exit', () => {
    try { if (JSON.parse(fs.readFileSync(HUB_FILE, 'utf8')).pid === process.pid) fs.unlinkSync(HUB_FILE); } catch {}
  });
  process.on('SIGINT', () => process.exit(0));
  process.on('SIGTERM', () => process.exit(0));
  server.listen(PORT, HOST);
}

if (require.main === module) main();

module.exports = { folderStatus, panelLogName, openOnce };
