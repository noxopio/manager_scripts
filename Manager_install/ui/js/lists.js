// Listas .txt: datalist, recientes, explorador de archivos, editor e importación de GitHub.
import { $, el, api, toast, state, listName, loadCollapsed } from './core.js';
import { icon, emptyState } from './icons.js';
import { ask } from './dialogs.js';
import { loadRepos } from './repos.js';
import { loadRunCmd } from './sidebar.js';
import { pathCrumbs, recentLabels, historyPush } from './fs-path.js';
import { norm } from './repo-filter.js';

export async function loadLists() {
  const { files } = await api('/api/lists');
  const recent = JSON.parse(localStorage.getItem('mfs.recentLists') || '[]');
  const dl = $('#lists'); dl.innerHTML = '';
  for (const f of [...new Set([...files, ...recent])]) { const o = document.createElement('option'); o.value = f; dl.appendChild(o); }
}
export function rememberList(name) {
  localStorage.setItem('mfs.list', name);
  const recent = JSON.parse(localStorage.getItem('mfs.recentLists') || '[]').filter((x) => x !== name);
  localStorage.setItem('mfs.recentLists', JSON.stringify([name, ...recent].slice(0, 10)));
}

// Plantilla de ejemplo. "Importar de GitHub…" (equivalente a mfs list) está en github-import.js
$('#tplBtn').onclick = async () => {
  if ($('#editorText').value.trim() && !(await ask({
    title: 'Reemplazar contenido del editor',
    message: 'La plantilla de ejemplo reemplazará el contenido actual del editor.\nNo se guarda en disco hasta pulsar Guardar.',
    okText: 'Usar plantilla',
  }))) return;
  $('#editorText').value = [
    '# EXCLUDE ## Archivo de ejemplo para listar repositorios.',
    '# EXCLUDE # Cada línea debe contener la URL de un repositorio.',
    "# EXCLUDE # Para excluir repositorios específicos, agrega '#EXCLUDE'.",
    "# EXCLUDE # Utiliza '#NEW' para abrir el repositorio en una nueva ventana de terminal.",
    '# EXCLUDE # Se puede indicar el comando a ejecutar al final de la URL.',
    "# EXCLUDE # '## Nombre' agrupa en el panel los repos de debajo (la terminal lo ignora).",
    "# EXCLUDE # '#> health: /ruta' bajo un repo: el panel comprueba esa ruta mientras corre (punto verde/rojo).",
    '## Grupo A',
    'https://github.com/usuario/repo1.git #NEW',
    'https://github.com/usuario/repo2.git',
    '## Grupo B',
    'https://github.com/usuario/repo3.git #EXCLUDE',
    'https://github.com/usuario/repo4.git npm run dev #NEW',
    'https://github.com/usuario/repo5.git npm run dev',
    '#> health: /health',
    '',
  ].join('\n');
};
// ── Explorador / buscador de listas .txt ──
// Navegación como un navegador: historial atrás/adelante (búsquedas incluidas), migas de la ruta, teclado
// en la lista y filtro en vivo de la carpeta actual. Todo en el cliente: mismas peticiones que antes.
const FS_DIR_KEY = 'mfs.fsDir';   // última carpeta abierta (se recuerda entre sesiones)
const CRUMBS_MAX = 5;             // con más tramos se colapsa el centro en "…"
const fs_ = { dir: null, parent: null, sep: '\\', selected: null, history: { list: [], pos: -1 } };
const setOff = (b, off) => b.setAttribute('aria-disabled', String(!!off));
const isOff = (b) => b.getAttribute('aria-disabled') === 'true';

function fsSelect(file) {
  fs_.selected = file;
  $('#fsSelected').textContent = file || 'Ningún archivo seleccionado';
  $('#fsUse').disabled = $('#fsUseEdit').disabled = !file;
  document.querySelectorAll('#fsList .fsitem').forEach((n) => {
    const on = !!file && n.dataset.file === file;
    n.classList.toggle('sel', on);
    n.setAttribute('aria-selected', String(on));
  });
}
function fsItem(iconName, label, sub, { file, onopen } = {}) {
  const n = el('div', { class: 'fsitem', role: 'option', tabindex: '-1', 'aria-selected': 'false' },
    icon(iconName), el('span', { class: 'fs-label' }, label), sub ? el('span', { class: 'sub', title: sub }, sub) : null);
  n.dataset.name = label;
  if (file) {
    n.dataset.file = file;
    n.title = 'Doble clic o Enter: usar como lista';
    n.onclick = () => { fsSelect(file); focusItem(n); };
    n.ondblclick = () => fsUse(file, false);
    n.activate = () => fsUse(file, false);
  } else if (onopen) {
    n.title = 'Abrir carpeta';
    n.onclick = onopen;
    n.activate = onopen;
  }
  return n;
}

// ── Lista con teclado: foco itinerante (una sola fila con tabindex 0) ──
const visibleItems = () => [...document.querySelectorAll('#fsList .fsitem')].filter((n) => !n.hidden);
function focusItem(n, { focus = true } = {}) {
  for (const x of document.querySelectorAll('#fsList .fsitem')) x.tabIndex = x === n ? 0 : -1;
  if (n && focus) { n.focus(); n.scrollIntoView({ block: 'nearest' }); }
}

// ── Migas ──
function renderCrumbs() {
  const nav = $('#fsCrumbs');
  const all = pathCrumbs(fs_.dir, fs_.sep);
  const crumb = (c, last) => (last
    ? el('span', { class: 'fs-crumb current', 'aria-current': 'location', title: c.path }, c.label)
    : el('button', { class: 'sm fs-crumb', title: `Abrir ${c.path}`, onclick: () => fsOpen(c.path) }, c.label));
  const sepNode = () => el('span', { class: 'fs-crumb-sep', 'aria-hidden': 'true' }, '›');
  const nodes = [];
  if (all.length > CRUMBS_MAX) {
    // Primero, "…" con los tramos ocultos en un menú, y los dos últimos
    const hidden = all.slice(1, -2);
    const more = el('details', { class: 'fs-crumb-more' },
      el('summary', { class: 'fs-crumb', title: 'Carpetas intermedias', 'aria-label': 'Mostrar carpetas intermedias' }, '…'),
      el('div', { class: 'menu-list fs-crumb-menu' }, ...hidden.map((c) => el('button', { title: c.path, onclick: () => fsOpen(c.path) }, c.label))));
    nodes.push(crumb(all[0], false), sepNode(), more);
    for (const c of all.slice(-2)) nodes.push(sepNode(), crumb(c, c === all[all.length - 1]));
  } else {
    all.forEach((c, i) => { if (i) nodes.push(sepNode()); nodes.push(crumb(c, i === all.length - 1)); });
  }
  nav.replaceChildren(...nodes);
}

function renderNav() {
  const h = fs_.history;
  setOff($('#fsBack'), h.pos <= 0);
  setOff($('#fsFwd'), h.pos >= h.list.length - 1);
  setOff($('#fsUp'), !fs_.parent);
}

// ── Filtro en vivo de la carpeta actual (no toca disco: oculta filas ya cargadas) ──
function applyFilter() {
  const q = norm($('#fsQuery').value.trim());
  const items = [...document.querySelectorAll('#fsList .fsitem')];
  let shown = 0;
  for (const n of items) { n.hidden = !!q && !norm(n.dataset.name).includes(q); if (!n.hidden) shown++; }
  $('#fsCount').textContent = q && items.length ? `${shown} de ${items.length}` : '';
  let none = $('#fsList .fs-nomatch');
  if (q && items.length && !shown) {
    if (!none) { none = el('div', { class: 'empty fs-nomatch' }); $('#fsList').append(none); }
    none.textContent = `Nada aquí con «${$('#fsQuery').value.trim()}» · Enter busca en subcarpetas`;
  } else if (none) none.remove();
  const first = visibleItems()[0];
  if (first && !visibleItems().some((n) => n.tabIndex === 0)) focusItem(first, { focus: false });
}

// opts.history: false al moverse con atrás/adelante (no se añade al historial)
async function fsOpen(dir, { history = true, focusList = false } = {}) {
  try {
    const r = await api('/api/fs/list' + (dir ? '?dir=' + encodeURIComponent(dir) : ''));
    Object.assign(fs_, { dir: r.dir, parent: r.parent, sep: r.sep });
    localStorage.setItem(FS_DIR_KEY, r.dir);
    if (history) fs_.history = historyPush(fs_.history, { dir: r.dir });
    $('#fsPath').value = r.dir;
    const box = $('#fsDrives'); box.innerHTML = '';
    for (const d of r.drives) box.append(el('button', { class: 'sm', title: `Abrir ${d}`, onclick: () => fsOpen(d) }, d.replace(/\\$/, '')));
    const list = $('#fsList'); list.innerHTML = '';
    const join = (name) => r.dir.replace(/[\\/]$/, '') + r.sep + name;
    if (!r.entries.length) list.append(emptyState('folder', 'Carpeta vacía', 'No hay subcarpetas ni archivos .txt aquí.'));
    for (const e of r.entries) {
      list.append(e.type === 'dir' ? fsItem('folder', e.name, null, { onopen: () => fsOpen(join(e.name), { focusList: true }) }) : fsItem('file', e.name, null, { file: join(e.name) }));
    }
    $('#fsQuery').value = ''; // el filtro es de la carpeta en la que se escribió
    applyFilter();
    renderCrumbs(); renderNav();
    fsSelect(null);
    const first = visibleItems()[0];
    if (first) focusItem(first, { focus: focusList });
    return true;
  } catch (e) { toast(e.message); return false; }
}
async function fsSearch({ q = $('#fsQuery').value.trim(), dir = fs_.dir, history = true } = {}) {
  if (!q) return toast('Escribe parte del nombre del archivo');
  const list = $('#fsList'); list.innerHTML = ''; list.append(el('div', { class: 'empty' }, 'Buscando...'));
  $('#fsCount').textContent = '';
  try {
    const r = await api(`/api/fs/search?dir=${encodeURIComponent(dir || '')}&q=${encodeURIComponent(q)}`);
    if (history) fs_.history = historyPush(fs_.history, { dir, search: q });
    list.innerHTML = '';
    if (!r.results.length) list.append(emptyState('search', 'No se encontraron archivos', `No hay .txt con "${q}" bajo ${r.root} · ← vuelve a la carpeta`));
    for (const f of r.results) list.append(fsItem('file', f.split(/[\\/]/).pop(), f, { file: f }));
    if (r.truncated) list.append(el('div', { class: 'empty' }, 'Resultados truncados: afina el nombre o busca desde una carpeta más concreta.'));
    $('#fsCount').textContent = `${r.results.length} en subcarpetas`;
    renderNav();
    fsSelect(null);
    const first = visibleItems()[0];
    if (first) focusItem(first, { focus: false });
  } catch (e) { list.innerHTML = ''; toast(e.message); }
}
// Atrás (-1) / adelante (+1): vuelve a mostrar la carpeta o la búsqueda de esa posición
function fsStep(dir) {
  const h = fs_.history;
  const pos = h.pos + dir;
  if (pos < 0 || pos >= h.list.length) return;
  fs_.history = { ...h, pos };
  const entry = h.list[pos];
  if (entry.search) {
    fs_.dir = entry.dir; $('#fsPath').value = entry.dir; renderCrumbs();
    $('#fsQuery').value = entry.search;
    fsSearch({ q: entry.search, dir: entry.dir, history: false });
  } else fsOpen(entry.dir, { history: false, focusList: true });
}
const fsParent = () => fs_.parent && fsOpen(fs_.parent, { focusList: true });
async function fsUse(file, edit) {
  $('#list').value = file;
  loadRunCmd(); loadCollapsed();
  rememberList(file); loadLists(); state.first = true;
  $('#fsDialog').close();
  await loadRepos();
  if (edit) $('#edit').onclick();
}
$('#browseBtn').onclick = async () => {
  // Recientes: etiquetas distintas aunque el archivo se llame igual (carpeta/archivo); la lista actual, marcada
  const recent = JSON.parse(localStorage.getItem('mfs.recentLists') || '[]');
  const labels = recentLabels(recent);
  const current = listName();
  const box = $('#fsRecent'); box.innerHTML = '';
  recent.forEach((f, i) => box.append(el('button', {
    class: 'sm', title: f === current ? `${f} (lista actual)` : f, onclick: () => fsUse(f, false),
    ...(f === current ? { 'aria-current': 'true' } : {}),
  }, labels[i])));
  $('#fsRecentRow').style.display = recent.length ? '' : 'none';
  $('#fsQuery').value = '';
  $('#fsDialog').showModal();
  // Última carpeta usada (también tras cerrar el panel); si ya no existe, la carpeta de trabajo
  if (fs_.dir) return fsOpen(fs_.dir);
  const saved = localStorage.getItem(FS_DIR_KEY);
  if (saved && !(await fsOpen(saved))) { localStorage.removeItem(FS_DIR_KEY); toast('La última carpeta ya no existe; se abre la de trabajo'); fsOpen(null); }
  else if (!saved) fsOpen(null);
};
$('#fsBack').onclick = () => !isOff($('#fsBack')) && fsStep(-1);
$('#fsFwd').onclick = () => !isOff($('#fsFwd')) && fsStep(1);
$('#fsUp').onclick = () => !isOff($('#fsUp')) && fsParent();
$('#fsGo').onclick = () => fsOpen($('#fsPath').value);
$('#fsPath').onkeydown = (ev) => { if (ev.key === 'Enter') fsOpen($('#fsPath').value); };
$('#fsHome').onclick = () => fsOpen(null);
$('#fsSearch').onclick = () => fsSearch();
$('#fsQuery').addEventListener('input', applyFilter);
$('#fsQuery').onkeydown = (ev) => {
  if (ev.key === 'Enter') fsSearch();
  else if (ev.key === 'ArrowDown') { const first = visibleItems()[0]; if (first) { ev.preventDefault(); focusItem(first); } }
};
// Teclado en la lista: ↑↓ Inicio Fin mueven, Enter abre/usa, Espacio selecciona un archivo
$('#fsList').addEventListener('keydown', (ev) => {
  const n = ev.target.closest('.fsitem');
  if (!n) return;
  const items = visibleItems();
  const i = items.indexOf(n);
  const go = (j) => { ev.preventDefault(); focusItem(items[Math.max(0, Math.min(items.length - 1, j))]); };
  if (ev.key === 'ArrowDown') go(i + 1);
  else if (ev.key === 'ArrowUp') { if (i === 0) { ev.preventDefault(); $('#fsQuery').focus(); } else go(i - 1); }
  else if (ev.key === 'Home') go(0);
  else if (ev.key === 'End') go(items.length - 1);
  else if (ev.key === 'Enter') { ev.preventDefault(); n.activate?.(); }
  else if (ev.key === ' ' && n.dataset.file) { ev.preventDefault(); fsSelect(n.dataset.file); }
});
// En todo el diálogo: Alt+← / Alt+→ atrás y adelante; Retroceso (fuera de un campo de texto) sube de nivel
$('#fsDialog').addEventListener('keydown', (ev) => {
  const typing = ev.target.matches('input, textarea');
  if (ev.altKey && ev.key === 'ArrowLeft') { ev.preventDefault(); fsStep(-1); }
  else if (ev.altKey && ev.key === 'ArrowRight') { ev.preventDefault(); fsStep(1); }
  else if (ev.key === 'Backspace' && !typing) { ev.preventDefault(); fsParent(); }
});
$('#fsCancel').onclick = () => $('#fsDialog').close();
$('#fsUse').onclick = () => fs_.selected && fsUse(fs_.selected, false);
$('#fsUseEdit').onclick = () => fs_.selected && fsUse(fs_.selected, true);
$('#fsNew').onclick = async () => {
  let name = (await ask({ title: 'Nuevo archivo .txt', message: `Se creará en:\n${fs_.dir}`, okText: 'Crear', input: true, value: 'listRep.txt' })) || '';
  if (!name) return;
  if (/[\\/:*?"<>|]/.test(name)) return toast('Nombre no válido');
  if (!name.toLowerCase().endsWith('.txt')) name += '.txt';
  fsUse(fs_.dir.replace(/[\\/]$/, '') + fs_.sep + name, true);
};

$('#edit').onclick = async () => {
  try {
    const { file, content } = await api('/api/list?list=' + encodeURIComponent(listName()));
    $('#editorTitle').textContent = file; $('#editorText').value = content; $('#editor').showModal();
  } catch (e) { toast(e.message); }
};
$('#editorCancel').onclick = () => $('#editor').close();
$('#editorSave').onclick = async () => {
  try {
    await api('/api/list', { method: 'PUT', body: JSON.stringify({ list: listName(), content: $('#editorText').value }) });
    $('#editor').close(); toast('Lista guardada'); state.first = true; loadRepos();
  } catch (e) { toast(e.message); }
};
