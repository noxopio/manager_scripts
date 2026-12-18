// Paleta de comandos (Ctrl+K), atajos "g + letra" y atajo "/" para el filtro de repos.
// Cada comando reutiliza los botones y funciones que ya existen; no hay lógica nueva de acciones.
// Con la caja vacía se ve por secciones (Recientes primero) y sin los comandos de cada repo, que
// aparecen al escribir o con "@". Tab / Shift+Tab cambian de categoría.
import { $, el, state } from './core.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const GROUPS = ['Acciones', 'Git', 'Lista', 'Herramientas', 'Vista', 'Guía', 'Repos'];
const RECENT_KEY = 'mfs.paletteRecent', RECENT_MAX = 5;

// Comandos disponibles ahora mismo (se recalculan al abrir: dependen de los repos y de qué está visible).
// chord: segunda letra del atajo global "g + letra". keys: atajo que ya existe y se muestra a la derecha.
function commands() {
  const click = (sel) => () => document.querySelector(sel)?.click();
  const cmds = [
    { id: 'run', label: 'Run en los marcados', group: 'Acciones', run: click('header [data-action=run]') },
    { id: 'pull', label: 'Pull en los marcados', group: 'Acciones', run: click('#sidebar [data-action=pull]') },
    { id: 'install', label: 'Install en los marcados', group: 'Acciones', run: click('#sidebar [data-action=install]') },
    { id: 'updeps', label: 'Updeps en los marcados', group: 'Acciones', run: click('#sidebar [data-action=updeps]') },
    { id: 'stop-all', label: 'Detener todo', group: 'Acciones', run: click('#stopAll') },
    { id: 'reload', label: 'Recargar estado', group: 'Acciones', run: click('#refresh') },
    { id: 'git-status', label: 'Ver cambios (git status)', group: 'Git', chord: 's', run: click('#sidebar [data-git=status]') },
    { id: 'git-commit', label: 'Commit…', group: 'Git', run: click('#sidebar [data-git=commit]') },
    { id: 'git-push', label: 'Push', group: 'Git', run: click('#sidebar [data-git=push]') },
    { id: 'git-checkout', label: 'Checkout a la rama del panel', group: 'Git', run: click('#sidebar [data-git=checkout]') },
    { id: 'git-newbranch', label: 'Nueva rama…', group: 'Git', run: click('#sidebar [data-git=newbranch]') },
    { id: 'list-edit', label: 'Editar lista', group: 'Lista', chord: 'l', run: click('#edit') },
    { id: 'list-github', label: 'Importar repos de GitHub / Azure DevOps (con filtro)…', group: 'Lista', chord: 'i', run: () => import('./github-import.js').then((m) => m.openGithubImport()) },
    { id: 'list-browse', label: 'Buscar lista .txt…', group: 'Lista', chord: 'b', run: click('#browseBtn') },
    { id: 'repo-filter', label: 'Filtrar repos', group: 'Lista', keys: '/', run: () => { $('#repoFilter').focus(); $('#repoFilter').select(); } },
    { id: 'curl', label: 'cURL', group: 'Herramientas', chord: 'c', run: click('#curlBtn') },
    { id: 'codec', label: 'Base64 / Formatear JSON', group: 'Herramientas', run: click('#codecBtn') },
    { id: 'ps', label: 'Procesos Node', group: 'Herramientas', chord: 'p', run: click('#psBtn') },
    { id: 'doctor', label: 'Doctor: revisar el entorno (mfs doctor)', group: 'Herramientas', chord: 'd', run: click('#doctorBtn') },
    { id: 'log-search', label: 'Buscar en el log', group: 'Herramientas', keys: 'Ctrl+F', run: () => { $('#logSearch').focus(); $('#logSearch').select(); } },
    { id: 'shutdown', label: 'Cerrar panel', group: 'Herramientas', run: click('#shutdownBtn') },
    { id: 'sidebar', label: 'Mostrar u ocultar el panel lateral', group: 'Vista', run: click('#sidebarToggle') },
    { id: 'launchpad', label: 'LAUNCH PAD: información y apariencia', group: 'Vista', run: () => $('#mfsInfo').showPopover() },
    { id: 'new-panel', label: 'Nuevo panel: elegir otra carpeta (Launch Pad)', group: 'Vista', chord: 'n', run: click('#newPanelBtn') },
    { id: 'compact', label: 'Vista compacta (activar o desactivar)', group: 'Vista', chord: 'v', run: click('#compactToggle') },
    { id: 'splitter', label: 'Restablecer el ancho de la lista', group: 'Vista', run: () => $('#splitter').dispatchEvent(new MouseEvent('dblclick')) },
    { id: 'guide', label: 'Guía: empezar', group: 'Guía', chord: 'h', run: () => import('./guide.js').then((m) => m.openGuide('start')) },
    { id: 'guide-diagrams', label: 'Guía: diagramas', group: 'Guía', run: () => import('./guide.js').then((m) => m.openGuide('diagrams')) },
    { id: 'guide-readme', label: 'Guía: README completo', group: 'Guía', run: () => import('./guide.js').then((m) => m.openGuide('readme')) },
    { id: 'keys', label: 'Atajos de teclado', group: 'Guía', keys: '?', run: () => $('#keysHelp').showModal() },
  ];
  if (!$('#toggleGroups').hidden) cmds.push({ id: 'groups', label: 'Plegar o desplegar los grupos', group: 'Vista', run: click('#toggleGroups') });
  const repoCmd = (r, id, label, run) => ({ id: `${id}:${r.name}`, label: `${label}: ${r.name}`, group: 'Repos', hint: r.group || 'Repo', repo: r.name, run });
  for (const r of state.repos) {
    cmds.push(repoCmd(r, 'log', 'Ver log', () => import('./repos.js').then((m) => m.selectRepo(r.name))));
    if (r.cloned) {
      cmds.push(repoCmd(r, 'code', 'Abrir en VS Code', () => import('./repos.js').then((m) => m.openRepo(r.name, 'code'))));
      cmds.push(repoCmd(r, 'folder', 'Abrir la carpeta', () => import('./repos.js').then((m) => m.openRepo(r.name, 'folder'))));
      cmds.push(repoCmd(r, 'terminal', 'Abrir una terminal', () => import('./repos.js').then((m) => m.openRepo(r.name, 'terminal'))));
    }
  }
  return cmds;
}

// ── Lógica pura (tests) ──

// "@api pagos" -> { repoOnly: true, text: 'api pagos' }
export function parseQuery(q) {
  const s = String(q || '').trimStart();
  return s.startsWith('@') ? { repoOnly: true, text: s.slice(1).trim() } : { repoOnly: false, text: s.trim() };
}

// Filtra (todas las palabras deben aparecer, sin tildes ni mayúsculas) y ordena por relevancia:
// al inicio del texto > al inicio de una palabra > en medio; en el texto del comando > solo en su
// grupo o pista; los usados hace poco suben. Con empate, se respeta el orden original.
export function rankCommands(cmds, query, recent = []) {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return cmds.slice();
  const scored = [];
  cmds.forEach((c, i) => {
    const label = norm(c.label);
    const hay = `${label} ${norm(c.hint)} ${norm(c.group)}`;
    if (!terms.every((t) => hay.includes(t))) return;
    let score = 0;
    for (const t of terms) {
      if (label.startsWith(t)) score += 30;
      else if (new RegExp(`(^|[\\s:/(·-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(label)) score += 20;
      else if (label.includes(t)) score += 10;
      else score += 3; // solo en el grupo o la pista
    }
    const r = c.id ? recent.indexOf(c.id) : -1;
    if (r >= 0) score += 15 - r * 2;
    scored.push({ c, i, score });
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.c);
}

// Compatibilidad: lo que había antes (filtrar por palabras), ahora además ordenado
export function filterCommands(cmds, query) { return rankCommands(cmds, query); }

// Filas a pintar: cabeceras de sección, comandos y avisos. cat: 'Todo' o un grupo.
export function buildRows(cmds, query, { cat = 'Todo', recent = [], limit = 60 } = {}) {
  const { repoOnly, text } = parseQuery(query);
  let pool = cmds;
  if (repoOnly || cat === 'Repos') pool = cmds.filter((c) => c.group === 'Repos');
  else if (cat !== 'Todo') pool = cmds.filter((c) => c.group === cat);
  if (text) return rankCommands(pool, text, recent).slice(0, limit).map((c) => ({ type: 'cmd', c }));
  if (repoOnly || cat !== 'Todo') return pool.slice(0, limit).map((c) => ({ type: 'cmd', c })); // una categoría: tal cual
  // Caja vacía en "Todo": Recientes y secciones, sin los comandos de cada repo
  const rows = [];
  const byId = new Map(cmds.map((c) => [c.id, c]));
  const rec = recent.map((id) => byId.get(id)).filter(Boolean);
  if (rec.length) rows.push({ type: 'head', text: 'Recientes' }, ...rec.map((c) => ({ type: 'cmd', c })));
  for (const g of GROUPS.filter((x) => x !== 'Repos')) {
    const items = cmds.filter((c) => c.group === g && !rec.includes(c));
    if (items.length) rows.push({ type: 'head', text: g }, ...items.map((c) => ({ type: 'cmd', c })));
  }
  if (cmds.some((c) => c.group === 'Repos')) rows.push({ type: 'tip', text: 'Escribe el nombre de un repo (o @nombre) para ver su log, abrirlo en VS Code o su carpeta' });
  return rows;
}

// Abre la paleta desde otros módulos (la Guía) sin simular teclas
let openFn = null;
export function openPalette() { openFn?.(); }

// ── Interfaz ──
if (typeof document !== 'undefined' && $('#cmdPalette')) {
  const dlg = $('#cmdPalette'), input = $('#cmdInput'), list = $('#cmdList'), cats = $('#cmdCats');
  const CATS = ['Todo', ...GROUPS.filter((g) => g !== 'Guía')]; // Guía se alcanza desde "Todo" o escribiendo
  let all = [], rows = [], active = -1, cat = 'Todo';

  const loadRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
  const remember = (id) => localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...loadRecent().filter((x) => x !== id)].slice(0, RECENT_MAX)));
  const keysOf = (c) => c.keys || (c.chord ? `g ${c.chord}` : '');
  const cmdIdx = () => rows.map((r, i) => (r.type === 'cmd' ? i : -1)).filter((i) => i >= 0);

  // Resalta en el texto la primera palabra buscada (si se puede ubicar sin tildes de por medio)
  function labelNode(label) {
    const t = parseQuery(input.value).text.split(/\s+/).filter(Boolean)[0];
    const i = t ? label.toLowerCase().indexOf(t.toLowerCase()) : -1;
    if (i < 0) return el('span', { class: 'cmd-label' }, label);
    return el('span', { class: 'cmd-label' }, label.slice(0, i), el('mark', {}, label.slice(i, i + t.length)), label.slice(i + t.length));
  }

  function paintCats() {
    cats.replaceChildren(...CATS.map((c) => el('button', {
      class: 'cmd-cat', type: 'button', 'aria-pressed': String(c === cat), tabindex: '-1',
      onclick: () => { cat = c; active = -1; paint(); input.focus(); },
    }, c)));
  }

  function paint() {
    rows = buildRows(all, input.value, { cat, recent: loadRecent() });
    const idx = cmdIdx();
    if (!idx.includes(active)) active = idx[0] ?? -1;
    paintCats();
    if (!rows.length) { list.replaceChildren(el('li', { class: 'cmd-empty' }, 'Ningún comando coincide')); return; }
    const searching = !!parseQuery(input.value).text;
    list.replaceChildren(...rows.map((r, i) => {
      if (r.type === 'head') return el('li', { class: 'cmd-head', role: 'presentation' }, r.text);
      if (r.type === 'tip') return el('li', { class: 'cmd-tip', role: 'presentation' }, r.text);
      const k = keysOf(r.c);
      return el('li', {
        class: 'cmd-item' + (i === active ? ' active' : ''), role: 'option', 'aria-selected': String(i === active), id: `cmd-${i}`,
        onmousemove: () => { if (active !== i) { active = i; paint(); } },
        onclick: () => exec(r.c),
      }, labelNode(r.c.label),
      // A la derecha: la pista del repo o, al buscar (sin cabeceras), el grupo del comando
      r.c.hint || searching ? el('span', { class: 'cmd-hint' }, r.c.hint || r.c.group) : null,
      k ? el('span', { class: 'cmd-keys' }, ...k.split(' ').map((x) => el('kbd', {}, x))) : null);
    }));
    input.setAttribute('aria-activedescendant', active >= 0 ? `cmd-${active}` : '');
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }

  function move(step) {
    const idx = cmdIdx();
    if (!idx.length) return;
    const pos = Math.max(0, idx.indexOf(active));
    const next = Math.abs(step) === 1 ? (pos + step + idx.length) % idx.length : Math.min(idx.length - 1, Math.max(0, pos + step));
    active = idx[next]; paint();
  }
  function exec(c) { if (c.id) remember(c.id); dlg.close(); setTimeout(c.run, 0); }
  function open() {
    if (dlg.open) return;
    all = commands(); cat = 'Todo'; active = -1; input.value = '';
    paint(); dlg.showModal(); input.focus();
  }
  openFn = open;

  input.addEventListener('input', () => { active = -1; paint(); });
  input.addEventListener('keydown', (ev) => {
    const empty = !input.value;
    const k = ev.key;
    if (k === 'ArrowDown') { ev.preventDefault(); move(1); }
    else if (k === 'ArrowUp') { ev.preventDefault(); move(-1); }
    else if (k === 'PageDown') { ev.preventDefault(); move(8); }
    else if (k === 'PageUp') { ev.preventDefault(); move(-8); }
    else if ((k === 'Home' || k === 'End') && empty) { ev.preventDefault(); const idx = cmdIdx(); active = k === 'Home' ? idx[0] : idx[idx.length - 1]; paint(); }
    else if (k === 'Tab') { // cambiar de categoría sin soltar el teclado
      ev.preventDefault();
      cat = CATS[(CATS.indexOf(cat) + (ev.shiftKey ? -1 : 1) + CATS.length) % CATS.length];
      active = -1; paint();
    } else if (k === 'Enter') { ev.preventDefault(); const r = rows[active]; if (r?.type === 'cmd') exec(r.c); }
  });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); }); // clic fuera

  // ── Atajos globales ──
  const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const isFree = (ev) => !ev.ctrlKey && !ev.metaKey && !ev.altKey && !typing(ev.target) && !document.querySelector('dialog[open]');

  // "g + letra": se escucha en captura para que la segunda letra no llegue a los atajos de tarjeta (R/P/I/D/O)
  let chordTimer = null;
  const badge = el('div', { class: 'chord-badge', role: 'status', 'aria-live': 'polite', hidden: '' }, el('kbd', {}, 'g'), ' …');
  document.body.append(badge);
  const endChord = () => { clearTimeout(chordTimer); chordTimer = null; badge.hidden = true; };
  document.addEventListener('keydown', (ev) => {
    if (chordTimer) {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return;
      ev.preventDefault(); ev.stopPropagation();
      const letter = ev.key.toLowerCase();
      endChord();
      const c = commands().find((x) => x.chord === letter);
      if (c) { remember(c.id); c.run(); }
      return;
    }
    if (ev.key === 'g' && isFree(ev)) {
      ev.preventDefault(); ev.stopPropagation();
      badge.hidden = false;
      chordTimer = setTimeout(endChord, 1200);
    }
  }, true);

  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); open(); return; }
    // "/" enfoca el filtro de repos (si no se está escribiendo en otro campo ni hay un diálogo abierto)
    if (ev.key === '/' && isFree(ev)) { ev.preventDefault(); $('#repoFilter').focus(); $('#repoFilter').select(); }
    // "?" muestra la ayuda de atajos
    if (ev.key === '?' && isFree(ev)) { ev.preventDefault(); $('#keysHelp').showModal(); }
  });

  // La tabla de "?" se genera de los mismos comandos: no se desincroniza
  // sep ' + ' para teclas a la vez (Ctrl + K); ' ' para una después de otra (g l)
  const keyRow = (keys, text, sep = ' ') => el('tr', {}, el('td', {}, ...keys.flatMap((k, i) => (i ? [sep, el('kbd', {}, k)] : [el('kbd', {}, k)]))), el('td', {}, text));
  $('#keysGlobal').replaceChildren(
    keyRow(['Ctrl', 'K'], 'Paleta de comandos (Tab cambia de categoría, @ busca repos)', ' + '),
    keyRow(['/'], 'Filtrar repos (Esc limpia)'),
    keyRow(['Ctrl', 'F'], 'Buscar en el log (con el foco en el log)', ' + '),
    keyRow(['?'], 'Esta ayuda'));
  $('#keysChord').replaceChildren(...commands().filter((c) => c.chord).map((c) => keyRow(['g', c.chord], c.label)));

  // Pestañas de la ayuda (Lista · Panel · Ir a…): mismo patrón ARIA que las de LAUNCH PAD; se recuerda la última
  const KEYS_TABS = ['repo', 'global', 'chord'], KEYS_TAB_KEY = 'mfs.keysTab';
  const showKeysTab = (tab, { focus = false } = {}) => {
    if (!KEYS_TABS.includes(tab)) tab = 'repo';
    for (const t of KEYS_TABS) {
      const on = t === tab, btn = $(`#keysTab-${t}`);
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      $(`#keysPane-${t}`).hidden = !on;
    }
    if (focus) $(`#keysTab-${tab}`).focus();
    localStorage.setItem(KEYS_TAB_KEY, tab);
  };
  const keysTabs = $('#keysHelp .keys-tabs');
  keysTabs.addEventListener('click', (ev) => { const b = ev.target.closest('[role=tab]'); if (b) showKeysTab(b.dataset.tab); });
  keysTabs.addEventListener('keydown', (ev) => {
    const i = KEYS_TABS.indexOf(document.activeElement?.dataset?.tab);
    if (i < 0) return;
    const n = KEYS_TABS.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
    if (next == null) return;
    ev.preventDefault();
    showKeysTab(KEYS_TABS[next], { focus: true });
  });
  showKeysTab(localStorage.getItem(KEYS_TAB_KEY));
  $('#keysHelpClose').onclick = () => $('#keysHelp').close();
  $('#keysHelp').addEventListener('click', (ev) => { if (ev.target === $('#keysHelp')) $('#keysHelp').close(); });
}
