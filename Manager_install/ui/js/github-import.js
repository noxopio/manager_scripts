// "Importar repos" (equivalente a mfs list) con filtro por nombre: GitHub (organización/usuario) o Azure DevOps (URL).
// Se carga la organización una vez y el filtro se aplica aquí, al instante, sin más llamadas a la API.
import { $, el, api, toast } from './core.js';
import { ask } from './dialogs.js';
import { filterRepos, parseTerms, termMatches, appendToList, fmtAgo, stripPassword, pushRecent, recentLabel } from './repo-filter.js';

const PREFS_KEY = 'mfs.ghImport';
const gh = { repos: [], shown: [], unchecked: new Set(), provider: '' }; // unchecked: URLs desmarcadas a mano

function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { return {}; }
}
// Organizaciones recientes (sin token). Versiones anteriores solo guardaban la última: se usa como semilla.
function loadRecent() {
  const p = loadPrefs();
  return Array.isArray(p.recent) ? pushRecent(p.recent, '') : pushRecent([], p.org || '');
}
function savePrefs(recent = loadRecent()) {
  localStorage.setItem(PREFS_KEY, JSON.stringify({
    org: stripPassword($('#ghOrg').value.trim()), include: $('#ghInclude').value, exclude: $('#ghExclude').value,
    skipArchived: $('#ghSkipArchived').checked, skipForks: $('#ghSkipForks').checked,
    recent: pushRecent(recent, ''),
  }));
}

// Chips de organizaciones recientes: clic = cargarla; × = quitarla de la lista
function renderRecent() {
  const box = $('#ghRecent');
  const recent = loadRecent();
  box.replaceChildren(...recent.map((org) => el('span', { class: 'gh-chip' },
    el('button', { class: 'sm', title: `Cargar ${org}`, onclick: () => { $('#ghOrg').value = org; gh.repos = []; load(); } }, recentLabel(org)),
    el('button', { class: 'sm x', title: `Quitar ${org} de recientes`, 'aria-label': `Quitar ${org} de recientes`,
      onclick: () => { savePrefs(recent.filter((x) => x !== org)); renderRecent(); } }, '×'))));
  box.hidden = !recent.length;
}

const filters = () => ({
  include: $('#ghInclude').value, exclude: $('#ghExclude').value,
  skipArchived: $('#ghSkipArchived').checked, skipForks: $('#ghSkipForks').checked,
});
const selected = () => gh.shown.filter((r) => !gh.unchecked.has(r.url));

// Nombre con la parte que coincide con "Contiene" resaltada (solo términos sin comodín)
function nameNode(name) {
  const terms = parseTerms($('#ghInclude').value).filter((t) => !t.includes('*') && termMatches(t, name));
  const span = el('span', { class: 'gh-name' });
  const lower = name.toLowerCase();
  const t = terms.find((x) => lower.includes(x));
  if (!t) { span.textContent = name; return span; }
  const i = lower.indexOf(t);
  span.append(name.slice(0, i), el('mark', {}, name.slice(i, i + t.length)), name.slice(i + t.length));
  return span;
}

function row(r) {
  const cb = el('input', { type: 'checkbox' });
  cb.checked = !gh.unchecked.has(r.url);
  const n = el('label', { class: 'fsitem gh-row' + (cb.checked ? '' : ' off'), title: r.url },
    cb, nameNode(r.name),
    r.archived ? el('span', { class: 'gh-tag' }, 'archivado') : null,
    r.fork ? el('span', { class: 'gh-tag' }, 'fork') : null,
    r.private ? el('span', { class: 'gh-tag' }, 'privado') : null,
    r.description ? el('span', { class: 'gh-desc' }, r.description) : null,
    el('span', { class: 'sub' }, [r.language, fmtAgo(r.pushedAt)].filter(Boolean).join(' · ')));
  cb.onchange = () => {
    if (cb.checked) gh.unchecked.delete(r.url); else gh.unchecked.add(r.url);
    n.classList.toggle('off', !cb.checked);
    paintCount();
  };
  return n;
}

function paintCount() {
  const sel = selected().length;
  const c = $('#ghCount'); c.textContent = '';
  if (gh.repos.length) {
    c.append(el('strong', {}, String(sel)), ` de ${gh.repos.length} repos` + (gh.provider ? ` · ${gh.provider}` : ''));
    const off = gh.shown.length - sel;
    if (off) c.append(` (${off} ${off === 1 ? 'desmarcado' : 'desmarcados'})`);
  }
  $('#ghAdd').disabled = !sel;
  $('#ghAdd').textContent = sel ? `Añadir ${sel} a la lista` : 'Añadir a la lista';
  $('#ghToggleAll').disabled = !gh.shown.length;
  $('#ghToggleAll').textContent = sel ? 'Marcar ninguno' : 'Marcar todos';
}

function render() {
  gh.shown = filterRepos(gh.repos, filters());
  const list = $('#ghList'); list.replaceChildren();
  if (!gh.repos.length) list.append(el('div', { class: 'empty' }, 'Escribe la organización o usuario de GitHub, o la URL de Azure DevOps, y pulsa Cargar.'));
  else if (!gh.shown.length) list.append(el('div', { class: 'empty' }, 'Ningún repo coincide con el filtro.'));
  else list.append(...gh.shown.map(row));
  paintCount();
}

let renderTimer = null;
const renderSoon = () => { clearTimeout(renderTimer); renderTimer = setTimeout(() => { render(); savePrefs(); }, 150); };

async function load() {
  const raw = $('#ghOrg').value.trim();
  if (!raw) return toast('Escribe la organización o usuario de GitHub, o la URL de Azure DevOps');
  const org = stripPassword(raw);
  if (org !== raw) { $('#ghOrg').value = org; toast('Se quitó el token de la URL: usa el campo token.'); }
  const btn = $('#ghLoad');
  btn.disabled = true; btn.textContent = 'Cargando…';
  $('#ghList').replaceChildren(el('div', { class: 'empty' }, `Leyendo los repos de ${org}…`));
  try {
    const { repos, providerLabel } = await api('/api/github', { method: 'POST', body: JSON.stringify({ org, token: $('#ghToken').value }) });
    gh.repos = repos; gh.provider = providerLabel || ''; gh.unchecked = new Set();
    savePrefs(pushRecent(loadRecent(), org)); // solo tras una carga correcta: un nombre mal escrito no se guarda
    renderRecent(); render();
    $('#ghInclude').focus();
  } catch (e) { gh.repos = []; render(); toast(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Cargar'; }
}

async function addToList() {
  const urls = selected().map((r) => r.url);
  if (!urls.length) return;
  const editor = $('#editorText');
  const group = $('#ghGroup').value;
  if ($('input[name=ghMode]:checked').value === 'replace') {
    if (editor.value.trim() && !(await ask({
      title: 'Reemplazar la lista',
      message: `Se sustituirá el contenido del editor por ${urls.length} repos.\nNo se guarda en disco hasta pulsar Guardar.`,
      okText: 'Reemplazar', danger: true,
    }))) return;
    editor.value = '';
  }
  const { text, added, skipped } = appendToList(editor.value, urls, group);
  editor.value = text;
  $('#ghDialog').close();
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  toast(`${plural(added, 'repo añadido', 'repos añadidos')}`
    + (skipped ? `, ${plural(skipped, 'ya estaba', 'ya estaban')} en la lista` : '') + '. Revisa y pulsa Guardar.');
}

// Abre el diálogo con lo último usado; si ya hay repos cargados de esa organización, no recarga
$('#ghImport').onclick = () => {
  const p = loadPrefs();
  if (!$('#ghOrg').value && p.org) $('#ghOrg').value = p.org;
  if (p.include != null) $('#ghInclude').value = p.include;
  if (p.exclude != null) $('#ghExclude').value = p.exclude;
  if (p.skipArchived != null) $('#ghSkipArchived').checked = p.skipArchived;
  if (p.skipForks != null) $('#ghSkipForks').checked = p.skipForks;
  $('#ghGroup').value = '';
  renderRecent();
  render();
  $('#ghDialog').showModal();
  (gh.repos.length ? $('#ghInclude') : $('#ghOrg')).focus();
};
// El importador vive dentro del editor de listas: abre el editor y, cuando está abierto, el importador
// (lo usan la paleta Ctrl+K y la Guía)
// Con valores iniciales opcionales (la Guía: { org: 'octocat', include: 'hello', load: true })
export async function openGithubImport({ org, include, exclude, load: autoLoad = false } = {}) {
  if (!$('#editor').open) {
    $('#edit').click();
    for (let i = 0; i < 30 && !$('#editor').open; i++) await new Promise((r) => setTimeout(r, 100));
    if (!$('#editor').open) return;
  }
  $('#ghImport').click();
  if (org != null && $('#ghOrg').value.trim() !== org) { $('#ghOrg').value = org; gh.repos = []; render(); }
  if (include != null) $('#ghInclude').value = include;
  if (exclude != null) $('#ghExclude').value = exclude;
  if (autoLoad && !gh.repos.length) await load();
  else render();
}

$('#ghLoad').onclick = load;
$('#ghOrg').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); load(); } };
$('#ghOrg').oninput = () => { if (gh.repos.length) { gh.repos = []; render(); } }; // otra organización: hay que recargar
for (const id of ['#ghInclude', '#ghExclude']) $(id).oninput = renderSoon;
for (const id of ['#ghSkipArchived', '#ghSkipForks']) $(id).onchange = renderSoon;
$('#ghToggleAll').onclick = () => {
  const none = selected().length > 0;
  gh.unchecked = none ? new Set(gh.shown.map((r) => r.url)) : new Set();
  render();
};
$('#ghAdd').onclick = addToList;
$('#ghCancel').onclick = () => $('#ghDialog').close();
