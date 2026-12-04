// Herramientas → cURL: ejecuta un comando curl en el servidor del panel y muestra la respuesta
// (JSON como árbol plegable o texto formateado, cabeceras y salida cruda).
import { $, el, api, toast } from './core.js';
import { formatHistory, parseHistoryText, redactCurl, historyEntry, isRedacted, HISTORY_MODES } from './curl-history.js';
import { ask } from './dialogs.js';

const HISTORY_KEY = 'mfs.curlHistory';
const MODE_KEY = 'mfs.curlHistoryMode'; // full (por defecto) | redacted | off
const HISTORY_MAX = 10;
const OPEN_DEPTH = 2; // niveles del árbol abiertos al pintar

const cur = { res: null, json: undefined, tab: 'body', tree: true };

// ── Historial (últimos 10, en este navegador) ──
const readHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; } };
function renderHistory() {
  const sel = $('#curlHistory');
  const items = readHistory();
  sel.replaceChildren(el('option', { value: '' }, items.length ? `Historial (${items.length})…` : 'Historial vacío'));
  items.forEach((cmd, i) => {
    const line = cmd.replace(/\s+/g, ' ').trim();
    sel.append(el('option', { value: String(i), title: line }, line.length > 90 ? line.slice(0, 90) + '…' : line));
  });
  $('#curlHistoryClear').disabled = !items.length;
  $('#curlExport').classList.toggle('is-disabled', !items.length);
  if (!items.length) $('#curlExport').open = false;
}

// ── Exportar / importar el historial (.txt) ──
const pad = (n) => String(n).padStart(2, '0');
function exportHistory(redacted) {
  const items = readHistory();
  if (!items.length) return toast('El historial está vacío');
  const now = new Date();
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const text = formatHistory(redacted ? items.map(redactCurl) : items, {
    version: $('#railDigits').textContent || '', // la versión que se ve bajo el código de barras de LAUNCH PAD
    date: `${day} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
  });
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = el('a', { href: url, download: `curl-historial-${day}${redacted ? '-sin-credenciales' : ''}.txt` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${items.length} comando${items.length > 1 ? 's' : ''} exportado${items.length > 1 ? 's' : ''}${redacted ? ' (sin credenciales)' : ''}`);
}
async function importHistory(file) {
  if (!file) return;
  if (file.size > 1e6) return toast('El archivo es demasiado grande (máx. 1 MB)');
  const cmds = parseHistoryText(await file.text());
  if (!cmds.length) return toast('No se encontró ningún curl en el archivo');
  const before = readHistory();
  const merged = [...cmds, ...before.filter((x) => !cmds.includes(x))];
  localStorage.setItem(HISTORY_KEY, JSON.stringify(merged.slice(0, HISTORY_MAX)));
  renderHistory();
  toast(`${cmds.length} comando${cmds.length > 1 ? 's' : ''} importado${cmds.length > 1 ? 's' : ''}` +
    (merged.length > HISTORY_MAX ? ` · se conservan los ${HISTORY_MAX} más recientes` : ''));
}
// Modo del historial: lo decide el usuario. Por defecto, completo (tokens incluidos), como siempre:
// es una herramienta local y personal, y el historial con credenciales es útil. Nada lo cambia sin preguntar.
const historyMode = () => (HISTORY_MODES.includes(localStorage.getItem(MODE_KEY)) ? localStorage.getItem(MODE_KEY) : 'full');
function remember(cmd) {
  const entry = historyEntry(cmd, historyMode());
  if (entry === null) return; // "No guardar"
  const items = [entry, ...readHistory().filter((x) => x !== entry)].slice(0, HISTORY_MAX);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  renderHistory();
}
$('#curlHistoryMode').value = historyMode();
$('#curlHistoryMode').onchange = async (ev) => {
  const mode = ev.target.value;
  const items = readHistory();
  const withSecrets = items.filter((c) => redactCurl(c) !== c).length;
  if (mode === 'redacted' && withSecrets) {
    // Solo si el usuario lo acepta: los ya guardados también pierden sus credenciales
    const hide = await ask({ title: 'Guardar sin credenciales', message: `Los comandos nuevos se guardarán con las credenciales como ***.\n\n¿Ocultar también las credenciales de los ${withSecrets} comando(s) ya guardados? (Cancelar los conserva tal cual)`, okText: 'Ocultarlas' });
    if (hide) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify([...new Set(items.map(redactCurl))]));
      toast('Credenciales ocultadas en el historial');
    }
  } else if (mode === 'off' && items.length) {
    const clear = await ask({ title: 'No guardar el historial', message: `A partir de ahora no se guardará ningún comando.\n\n¿Borrar también los ${items.length} comando(s) ya guardados en este navegador? (Cancelar los conserva)`, okText: 'Borrar' });
    if (clear) { localStorage.removeItem(HISTORY_KEY); toast('Historial de cURL borrado'); }
  }
  localStorage.setItem(MODE_KEY, mode);
  renderHistory();
};

// ── Árbol JSON ──
// Los hijos de cada nodo se crean al abrirlo por primera vez (JSON grandes no bloquean la página).
function keyNode(key) {
  if (key === undefined) return null;
  return typeof key === 'number'
    ? el('span', { class: 'jt-idx' }, key + ': ')
    : el('span', { class: 'jt-key' }, JSON.stringify(key), el('span', { class: 'jt-punct' }, ': '));
}
function valueNode(v) {
  if (v === null) return el('span', { class: 'jt-null' }, 'null');
  if (typeof v === 'string') return el('span', { class: 'jt-str' }, JSON.stringify(v));
  if (typeof v === 'number') return el('span', { class: 'jt-num' }, String(v));
  return el('span', { class: 'jt-bool' }, String(v));
}
function jsonNode(value, key, depth) {
  if (value === null || typeof value !== 'object') return el('div', { class: 'jt-row' }, keyNode(key), valueNode(value));
  const isArr = Array.isArray(value);
  const entries = isArr ? value.map((v, i) => [i, v]) : Object.entries(value);
  const [open, close] = isArr ? ['[', ']'] : ['{', '}'];
  if (!entries.length) return el('div', { class: 'jt-row' }, keyNode(key), el('span', { class: 'jt-punct' }, open + close));
  const d = el('details', { class: 'jt' },
    el('summary', {}, keyNode(key), el('span', { class: 'jt-punct' }, open),
      el('span', { class: 'jt-count' }, `${entries.length} ${isArr ? (entries.length === 1 ? 'elemento' : 'elementos') : (entries.length === 1 ? 'clave' : 'claves')}`),
      el('span', { class: 'jt-punct jt-close-inline' }, close)));
  d.build = () => {
    if (d.built) return;
    d.built = true;
    const box = el('div', { class: 'jt-children' });
    for (const [k, v] of entries) box.append(jsonNode(v, k, depth + 1));
    d.append(box, el('div', { class: 'jt-punct jt-close' }, close));
  };
  d.addEventListener('toggle', () => { if (d.open) d.build(); });
  if (depth < OPEN_DEPTH) { d.build(); d.open = true; }
  return d;
}
function expandAll() {
  const out = $('#curlOut');
  let guard = 0, pending;
  // Cada pasada abre los nodos visibles; los que se crean al abrir se abren en la siguiente
  while ((pending = [...out.querySelectorAll('details.jt:not([open])')]).length && guard++ < 200) {
    for (const d of pending) { d.build(); d.open = true; }
  }
}

// ── Pintado de la respuesta ──
const fmtSize = (n) => (n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const headersText = (r) => r.headers.map(([k, v]) => `${k}: ${v}`).join('\n');
const rawText = (r) => [r.statusLine, headersText(r)].filter(Boolean).join('\n') + (r.statusLine ? '\n\n' : '') + r.body;
function parseJson(r) {
  const t = r.body.trim();
  if (!t || !(/json/i.test(r.contentType) || /^[[{]/.test(t))) return undefined;
  try { return JSON.parse(t); } catch { return undefined; }
}
function copyText() {
  const r = cur.res;
  if (!r) return '';
  if (cur.tab === 'headers') return headersText(r);
  if (cur.tab === 'raw') return rawText(r);
  return cur.json !== undefined ? JSON.stringify(cur.json, null, 2) : r.body;
}

function renderMeta(r) {
  const meta = $('#curlMeta'); meta.replaceChildren();
  if (r.status) {
    const reason = (r.statusLine.match(/^HTTP\/\S+ \d{3} ?(.*)$/) || [])[1] || '';
    meta.append(el('span', { class: `curl-code c${String(r.status)[0]}xx` }, `${r.status}${reason ? ' ' + reason : ''}`));
  }
  const bits = r.status ? [r.timeMs != null ? `${r.timeMs} ms` : null, fmtSize(r.size), r.contentType || null].filter(Boolean) : [];
  if (bits.length) meta.append(el('span', { class: 'muted' }, bits.join(' · ')));
  if (r.truncated) meta.append(el('span', { class: 'badge warn' }, 'respuesta recortada a 10 MB'));
  if (r.timedOut) meta.append(el('span', { class: 'badge warn' }, 'tiempo agotado'));
  if (r.stderr && (r.exitCode || !r.status)) meta.append(el('span', { class: 'curl-err' }, r.stderr));
}

function renderOut() {
  const r = cur.res, out = $('#curlOut');
  out.replaceChildren();
  document.querySelectorAll('.curl-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === cur.tab)));
  const isTree = cur.tab === 'body' && cur.json !== undefined && cur.tree;
  $('#curlView').hidden = !(cur.tab === 'body' && cur.json !== undefined);
  $('#curlView').textContent = cur.tree ? 'Ver texto' : 'Ver árbol';
  $('#curlExpand').hidden = !isTree;
  if (isTree) { out.append(el('div', { class: 'jt-root' }, jsonNode(cur.json, undefined, 0))); return; }
  if (cur.tab === 'headers') {
    if (!r.headers.length) { out.append(el('div', { class: 'empty' }, 'Sin cabeceras')); return; }
    const pre = el('pre', { class: 'curl-pre' });
    if (r.statusLine) pre.append(el('span', { class: 'jt-punct' }, r.statusLine + '\n'));
    for (const [k, v] of r.headers) pre.append(el('span', { class: 'jt-key' }, k), el('span', { class: 'jt-punct' }, ': '), v + '\n');
    out.append(pre); return;
  }
  const text = cur.tab === 'raw' ? rawText(r) : (cur.json !== undefined ? JSON.stringify(cur.json, null, 2) : r.body);
  out.append(text ? el('pre', { class: 'curl-pre' }, text) : el('div', { class: 'empty' }, 'Respuesta sin cuerpo'));
}

// ── Ejecución ──
async function runCurl() {
  const command = $('#curlInput').value.trim();
  if (!command) return toast('Pega un comando curl');
  const btn = $('#curlRun');
  btn.disabled = true; btn.textContent = 'Ejecutando…';
  $('#curlMeta').replaceChildren(el('span', { class: 'muted' }, 'Ejecutando…'));
  try {
    const r = await api('/api/curl', { method: 'POST', body: JSON.stringify({ command }) });
    remember(command);
    cur.res = r; cur.json = parseJson(r); cur.tab = 'body';
    renderMeta(r);
    $('#curlResult').hidden = false;
    renderOut();
  } catch (e) {
    $('#curlMeta').replaceChildren(el('span', { class: 'curl-err' }, e.message));
  } finally {
    btn.disabled = false; btn.textContent = 'Ejecutar';
  }
}

// ── Eventos ──
$('#curlBtn').onclick = () => { renderHistory(); $('#curlDialog').showModal(); $('#curlInput').focus(); };
$('#curlClose').onclick = () => $('#curlDialog').close();
$('#curlRun').onclick = runCurl;
$('#curlInput').onkeydown = (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); runCurl(); } };
$('#curlClear').onclick = () => {
  $('#curlInput').value = '';
  cur.res = null; cur.json = undefined;
  $('#curlResult').hidden = true; $('#curlMeta').replaceChildren();
  $('#curlInput').focus();
};
$('#curlHistory').onchange = (ev) => {
  const cmd = readHistory()[Number(ev.target.value)];
  if (ev.target.value !== '' && cmd) {
    $('#curlInput').value = cmd;
    if (isRedacted(cmd)) toast('Este comando se guardó sin credenciales (***): vuelve a pegarlas antes de ejecutarlo');
  }
  ev.target.value = '';
  $('#curlInput').focus();
};
// Menú Exportar: se cierra al elegir, al pulsar fuera o con Esc (como el menú Herramientas)
const exportMenu = $('#curlExport');
exportMenu.querySelector('summary').addEventListener('click', (ev) => { if (exportMenu.classList.contains('is-disabled')) { ev.preventDefault(); toast('El historial está vacío'); } });
exportMenu.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', () => {
  exportMenu.open = false;
  exportHistory(b.dataset.export === 'redacted');
}));
$('#curlDialog').addEventListener('click', (ev) => { if (exportMenu.open && !exportMenu.contains(ev.target)) exportMenu.open = false; });
$('#curlDialog').addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && exportMenu.open) { ev.preventDefault(); exportMenu.open = false; exportMenu.querySelector('summary').focus(); }
});
$('#curlImport').onclick = () => $('#curlImportFile').click();
$('#curlImportFile').onchange = async (ev) => {
  try { await importHistory(ev.target.files[0]); } catch (e) { toast(e.message); }
  ev.target.value = ''; // permite volver a importar el mismo archivo
};
$('#curlHistoryClear').onclick = () => { localStorage.removeItem(HISTORY_KEY); renderHistory(); toast('Historial de cURL borrado'); };
document.querySelectorAll('.curl-tab').forEach((b) => { b.onclick = () => { cur.tab = b.dataset.tab; renderOut(); }; });
$('#curlView').onclick = () => { cur.tree = !cur.tree; renderOut(); };
$('#curlExpand').onclick = expandAll;
$('#curlCopy').onclick = async () => {
  const text = copyText();
  try { await navigator.clipboard.writeText(text); toast('Copiado'); }
  catch { toast('No se pudo copiar'); }
};
