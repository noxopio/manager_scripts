'use strict';
// Carpetas del selector «Launch Pad» (mfs launcher / ui/hub.js): ~/.mfs_ui/folders.tsv, una por línea:
//   ruta<TAB>nombre<TAB>últimoUso(ISO, vacío si nunca)
// Texto plano a propósito: se lee y edita sin dependencias. Las funciones de lista son puras (tests);
// load/save tocan el disco. Con "node folders.js <orden>" lo usa también mfs launcher desde bash.
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const FOLDERS_FILE = path.join(os.homedir(), '.mfs_ui', 'folders.tsv');

// Clave de comparación de una ruta: absoluta, sin barra final y, en Windows, sin distinguir mayúsculas
function dirKey(dir, win = IS_WIN) {
  const r = path.resolve(String(dir || '')).replace(/[\\/]+$/, '');
  return win ? r.toLowerCase() : r;
}
const clean = (s) => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();

function parseFolders(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const [dir, name, lastUsed] = line.split('\t');
    if (!dir || !dir.trim()) continue;
    out.push({ dir: dir.trim(), name: clean(name) || path.basename(dir.trim()), lastUsed: clean(lastUsed) });
  }
  return out;
}
function serializeFolders(list) {
  return list.map((f) => `${f.dir}\t${clean(f.name)}\t${f.lastUsed || ''}`).join('\n') + (list.length ? '\n' : '');
}
const findIndex = (list, dir, win) => list.findIndex((f) => dirKey(f.dir, win) === dirKey(dir, win));

// Añade la carpeta (o actualiza su nombre si se indica). No duplica rutas.
function upsertFolder(list, dir, name, win = IS_WIN) {
  const i = findIndex(list, dir, win);
  if (i >= 0) return name ? list.map((f, j) => (j === i ? { ...f, name: clean(name) } : f)) : list;
  const abs = path.resolve(String(dir));
  return [...list, { dir: abs, name: clean(name) || path.basename(abs), lastUsed: '' }];
}
function removeFolder(list, dir, win = IS_WIN) {
  const i = findIndex(list, dir, win);
  return i < 0 ? list : list.filter((_, j) => j !== i);
}
function renameFolder(list, dir, name, win = IS_WIN) {
  const i = findIndex(list, dir, win);
  if (i < 0 || !clean(name)) return list;
  return list.map((f, j) => (j === i ? { ...f, name: clean(name) } : f));
}
// Último uso (al arrancar un panel en esa carpeta). Solo si la carpeta está en la lista.
function touchFolder(list, dir, when, win = IS_WIN) {
  const i = findIndex(list, dir, win);
  return i < 0 ? list : list.map((f, j) => (j === i ? { ...f, lastUsed: when } : f));
}
const hasFolder = (list, dir, win = IS_WIN) => findIndex(list, dir, win) >= 0;
// Más recientes primero; las nunca usadas, por nombre al final
function sortByUse(list) {
  return [...list].sort((a, b) => (b.lastUsed || '').localeCompare(a.lastUsed || '') || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

function loadFolders(file = FOLDERS_FILE) {
  try { return parseFolders(fs.readFileSync(file, 'utf8')); } catch { return []; }
}
function saveFolders(list, file = FOLDERS_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, serializeFolders(list), 'utf8');
  fs.renameSync(tmp, file); // reemplazo atómico: nunca queda a medias
}
// Modificar la lista guardada con una función pura
function updateFolders(fn, file = FOLDERS_FILE) {
  const next = fn(loadFolders(file));
  saveFolders(next, file);
  return next;
}

module.exports = {
  FOLDERS_FILE, dirKey, parseFolders, serializeFolders, upsertFolder, removeFolder, renameFolder, touchFolder,
  hasFolder, sortByUse, loadFolders, saveFolders, updateFolders,
};

// CLI para manager_repo.sh (mfs launcher):
//   node folders.js add <ruta> [nombre]   ·   forget <ruta>   ·   list   (ruta<TAB>nombre<TAB>últimoUso<TAB>ok|falta)
if (require.main === module) {
  const [cmd, dir, name] = process.argv.slice(2);
  if (cmd === 'add' && dir) {
    const existed = hasFolder(loadFolders(), dir);
    updateFolders((l) => upsertFolder(l, dir, name));
    console.log(existed ? 'actualizada' : 'añadida');
  } else if (cmd === 'forget' && dir) {
    const existed = hasFolder(loadFolders(), dir);
    updateFolders((l) => removeFolder(l, dir));
    console.log(existed ? 'quitada' : 'no estaba');
  } else if (cmd === 'list') {
    // "-" si nunca se usó: bash junta tabuladores seguidos al leer, y un campo vacío desplazaría las columnas
    for (const f of sortByUse(loadFolders())) console.log(`${f.dir}\t${f.name}\t${f.lastUsed || '-'}\t${fs.existsSync(f.dir) ? 'ok' : 'falta'}`);
  } else {
    console.error('Uso: node folders.js add <ruta> [nombre] | forget <ruta> | list');
    process.exit(2);
  }
}
