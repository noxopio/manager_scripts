// Panel lateral: secciones plegables, toggle ☰, resúmenes, token git y la franja LAUNCH PAD (información de mfs).
import { $, el, api, toast, state, runCmdKey, saveRunCmd, listName } from './core.js';
import { refreshFavicon } from './favicon.js';
import { barcodeSvg } from './barcode.js';

// ── Franja LAUNCH PAD: al pulsarla muestra información de mfs (solo lectura) ──
let mfsInfo = null;
let clockTimer = null;
const fmtDate = (d) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const fmtDuration = (ms) => {
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d} d ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
};
// «Nuevo panel» (g n): abre el selector Launch Pad, que se cierra solo poco después de abrir un panel
const openHub = async () => {
  try { await api('/api/hub', { method: 'POST' }); toast('Abriendo Launch Pad…'); } catch (e) { toast(e.message); }
};
$('#newPanelBtn').onclick = openHub;

// Preferencias → LAUNCH PAD: si esta carpeta ya está en el icono «Launch Pad» (/api/info.inLauncher),
// lo dice y ofrece Nuevo panel; si no (o sin datos), el comando para añadirla, listo para copiar
const copyCmd = (cmd) => async () => {
  try { await navigator.clipboard.writeText(cmd); toast('Comando copiado'); } catch { toast('No se pudo copiar'); }
};
function renderLauncherPref(info = {}) {
  const box = $('#launcherPref');
  if (info.inLauncher) {
    box.replaceChildren(
      el('p', { class: 'launcher-state' }, 'Esta carpeta está en Launch Pad ✓ · se abre con doble clic en el icono del Escritorio o del Menú Inicio'),
      el('button', { class: 'sm', title: 'Abrir el panel de otra carpeta (Launch Pad) · g n', onclick: openHub }, 'Nuevo panel'),
    );
    return;
  }
  const cmd = info.workDir ? `cd ${toShell(info.workDir)} && mfs launcher` : 'mfs launcher';
  box.replaceChildren(
    el('p', { class: 'launcher-state muted' }, 'Ábrelo con doble clic: añade esta carpeta al icono «Launch Pad» desde Git Bash (la primera vez crea el icono)'),
    el('ul', { class: 'mfs-info-cmds' }, el('li', {},
      el('code', {}, cmd),
      el('button', { class: 'sm', title: 'Copiar el comando', onclick: copyCmd(cmd) }, 'Copiar'),
    )),
  );
}
renderLauncherPref();

// Datos de solo lectura
const infoRow = (label, value) => (value ? [el('dt', {}, label), el('dd', { title: value }, value)] : []);

// ── Pestañas de LAUNCH PAD (Preferencias · Bienestar · Info): cada una cabe sin scroll; se recuerda la última.
// Mismo patrón ARIA que la Guía: tablist / tab / tabpanel, ← → Inicio Fin entre pestañas.
const LAUNCH_TABS = ['prefs', 'wellbeing', 'info'];
const LAUNCH_TAB_KEY = 'mfs.launchTab';
function showLaunchTab(tab, { focus = false } = {}) {
  if (!LAUNCH_TABS.includes(tab)) tab = 'prefs';
  for (const t of LAUNCH_TABS) {
    const on = t === tab, btn = $(`#launchTab-${t}`);
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
    $(`#launchPane-${t}`).hidden = !on;
  }
  if (focus) $(`#launchTab-${tab}`).focus();
  localStorage.setItem(LAUNCH_TAB_KEY, tab);
}
const launchTabs = document.querySelector('.mfs-info-tabs');
launchTabs.addEventListener('click', (ev) => { const b = ev.target.closest('[role=tab]'); if (b) showLaunchTab(b.dataset.tab); });
launchTabs.addEventListener('keydown', (ev) => {
  const i = LAUNCH_TABS.indexOf(document.activeElement?.dataset?.tab);
  if (i < 0) return;
  const n = LAUNCH_TABS.length;
  const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
  if (next == null) return;
  ev.preventDefault();
  showLaunchTab(LAUNCH_TABS[next], { focus: true });
});
showLaunchTab(localStorage.getItem(LAUNCH_TAB_KEY));

// Ruta de Windows → ruta de Git Bash (C:\a\b → /c/a/b), entrecomillada si hace falta
export function toShell(p) {
  let s = String(p || '');
  const m = /^([a-zA-Z]):[\\/](.*)$/.exec(s);
  if (m) s = `/${m[1].toLowerCase()}/${m[2]}`;
  s = s.replace(/\\/g, '/');
  return /^[\w@%+=:,./~-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}
// ── Aviso de versión nueva: el servidor compara VERSION con el último tag vX.Y.Z publicado (/api/latest).
// Una sola consulta, 5 s después de cargar, en segundo plano; sin red o sin versión nueva, no se muestra nada.
let latestInfo = null;
let latestChecked = false;
async function checkLatestVersion() {
  try { latestInfo = await api('/api/latest'); } catch { return; }
  if (!latestInfo?.newer) return;
  const title = `Hay una versión nueva: ${latestInfo.latest} (tienes ${latestInfo.current}). Actualiza con "mfs update" en Git Bash.`;
  const pill = document.querySelector('#infoUpdate') || el('span', { class: 'mfs-info-update', id: 'infoUpdate' });
  pill.textContent = `${latestInfo.latest} disponible`;
  pill.title = title;
  $('#infoVersion').after(pill);
  const rail = $('.sidebar-rail');
  rail.classList.add('has-update');
  rail.title = `${title} · Información y apariencia de mfs`;
  fillCommands();
}

// Comandos listos para pegar en Git Bash, con la carpeta de trabajo, la lista activa y la rama del panel
function fillCommands() {
  const i = mfsInfo || {};
  const list = toShell(listName());
  const branchVal = $('#branch').value.trim();
  const update = latestInfo?.newer;
  const cmds = [
    update && ['mfs update', `Hay una versión nueva (${latestInfo.latest}): actualiza mfs desde su repo de origen`, 'new'],
    i.workDir && [`cd ${toShell(i.workDir)}`, 'Ir a la carpeta de trabajo del panel'],
    [`mfs ui ${list}`, 'Abrir el panel con la lista activa'],
    i.workDir && [`cd ${toShell(i.workDir)} && mfs launcher`, 'Añadir esta carpeta al icono «Launch Pad» para abrir su panel con doble clic'],
    [`mfs ${branchVal ? '-b ' + toShell(branchVal) + ' ' : ''}pull ${list}`, 'Clonar o actualizar los repos de la lista'],
    [`mfs status ${list}`, 'Ver los cambios de todos los repos'],
    [`mfs -r "mkdir test" run ${list}`, 'Ejecutar un comando cualquiera en la carpeta de cada repo (-r sustituye al comando run del .txt)'],
    [`mfs -r "git log -1 --oneline" run ${list}`, '⚠ -r se ejecuta en TODOS los repos de la lista a la vez: nunca lo uses con rm -rf ni con comandos que borren', 'warn'],
    [`mfs -i "npm ci" updeps ${list}`, 'Reinstalar dependencias limpias desde el lockfile'],
    ['mfs kill', 'Cerrar todos los procesos de Node en ejecución'],
    !update && i.sourceDir && ['mfs update', 'Actualizar mfs desde su repo de origen'],
    ['mfs version', 'Ver la versión instalada'],
  ].filter(Boolean);
  $('#infoCmds').replaceChildren(...cmds.map(([cmd, desc, tone]) => el('li', {},
    el('code', {}, cmd),
    el('button', { class: 'sm', title: 'Copiar el comando', onclick: async () => {
      try { await navigator.clipboard.writeText(cmd); toast('Comando copiado'); } catch { toast('No se pudo copiar'); }
    } }, 'Copiar'),
    el('span', { class: tone === 'warn' ? 'muted cmd-warn' : tone === 'new' ? 'muted cmd-new' : 'muted' }, desc),
  )));
}
function tickClock() {
  const now = new Date();
  $('#infoTime').textContent = now.toLocaleTimeString();
  $('#infoDate').textContent = fmtDate(now);
  const up = $('#infoUptime');
  if (up && mfsInfo?.startedAt) up.textContent = `${new Date(mfsInfo.startedAt).toLocaleString()} · hace ${fmtDuration(now - new Date(mfsInfo.startedAt))}`;
}
function fillInfoList() {
  const i = mfsInfo || {};
  const list = $('#infoList');
  list.replaceChildren(
    ...infoRow('Instalado', i.installDate || 'sin instalar (panel lanzado desde el repo)'),
    ...infoRow('Instalación', i.installDir),
    ...infoRow('Repo origen', i.sourceDir),
    ...infoRow('Trabajo', i.workDir),
    ...infoRow('Lista', listName()),
    ...infoRow('Panel', i.port ? `http://127.0.0.1:${i.port}` : ''),
    el('dt', {}, 'Abierto'), el('dd', { id: 'infoUptime' }, ''),
    ...infoRow('Node', i.node ? `${i.node} · ${i.platform}` : ''),
    ...infoRow('Bash', i.bash),
  );
  fillCommands();
}
// Puerto del panel, girado al pie de la franja (solo se ve en Claro, theme-paper.css). location.port es siempre
// el real; /api/info lo confirma en renderMfsInfo
const RAIL_TITLE = $('.sidebar-rail').title;
function showRailPort(port) {
  if (!port) return;
  $('#railPort').textContent = `PUERTO ${port}`;
  $('.sidebar-rail').title = `${RAIL_TITLE} · panel en http://127.0.0.1:${port}`;
}
showRailPort(location.port);

export function renderMfsInfo(info) {
  mfsInfo = info;
  showRailPort(info.port || location.port);
  renderLauncherPref(info);
  if (!latestChecked) { latestChecked = true; setTimeout(checkLatestVersion, 5000); }
  $('#infoVersion').textContent = info.version ? 'v' + info.version : '';
  $('#railDigits').textContent = String(info.version || ''); // versión bajo el código de barras, con sus puntos (8.11.0)
  // Código de barras real (Code 128) de la versión en la franja.
  // Si no hay versión o no se puede codificar, la franja conserva su patrón decorativo.
  try {
    if (!info.version || info.version === 'desconocida') return;
    $('.rail-barcode').replaceChildren(barcodeSvg(info.version));
    $('.rail-barcode').classList.add('is-real');
  } catch { /* se queda el patrón decorativo */ }
}
$('#mfsInfo').addEventListener('toggle', (ev) => {
  clearInterval(clockTimer);
  if (ev.newState !== 'open') return;
  fillInfoList(); // la lista activa puede haber cambiado
  tickClock();
  clockTimer = setInterval(tickClock, 1000);
});

// ── Color de acento (violeta, verde neón, cian, rosa, rojo); el selector está en la tarjeta de LAUNCH PAD
//    y la elección se guarda en este navegador ──
const ACCENTS = ['violeta', 'verde', 'cian', 'rosa', 'rojo', 'blanco'];
function applyAccent(name) {
  const accent = ACCENTS.includes(name) ? name : 'violeta';
  if (accent === 'violeta') document.documentElement.removeAttribute('data-accent');
  else document.documentElement.setAttribute('data-accent', accent);
  document.querySelectorAll('#accentPicker .accent-swatch').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.accent === accent)));
  refreshFavicon(); // el hexágono del favicon toma el nuevo color
}
document.querySelectorAll('#accentPicker .accent-swatch').forEach((b) => b.addEventListener('click', () => {
  localStorage.setItem('mfs.accent', b.dataset.accent);
  applyAccent(b.dataset.accent);
}));
applyAccent(localStorage.getItem('mfs.accent'));

// ── Tema (Auto / Claro / Oscuro): lo aplica window.mfsApplyTheme de theme-boot.js (también antes de pintar) ──
function applyTheme(mode) {
  const m = window.mfsApplyTheme ? window.mfsApplyTheme(mode) : 'auto';
  document.querySelectorAll('#themePicker .theme-opt').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeOpt === m)));
  // Póster usa su propio magenta: el selector de acento queda atenuado (se conserva el acento guardado)
  const picker = $('#accentPicker');
  const poster = m === 'poster';
  picker.setAttribute('aria-disabled', String(poster));
  picker.title = poster ? 'El tema Póster usa su propio magenta' : '';
  picker.querySelectorAll('.accent-swatch').forEach((b) => { b.disabled = poster; });
  // La primera muestra es «el acento por defecto del tema»: magenta en Tinta (theme-poster.css),
  // grafito en Claro y plata en Noir (theme-paper.css), violeta en el resto. Se pinta y se nombra así
  const first = picker.querySelector('.accent-swatch[data-accent="violeta"]');
  const paper = document.documentElement.hasAttribute('data-paper');
  const firstName = m === 'ink' ? 'Magenta (Póster)' : m === 'noir' ? 'Plata' : paper ? 'Grafito' : 'Violeta';
  first.title = firstName; first.setAttribute('aria-label', firstName);
  refreshFavicon(); // algunos acentos cambian en claro (blanco → grafito)
}
document.querySelectorAll('#themePicker .theme-opt').forEach((b) => b.addEventListener('click', () => {
  localStorage.setItem('mfs.theme', b.dataset.themeOpt);
  applyTheme(b.dataset.themeOpt);
}));
applyTheme(localStorage.getItem('mfs.theme'));
// En Auto, si el sistema pasa de claro a oscuro (o al revés), la primera muestra cambia de nombre (Grafito ↔ Violeta)
document.documentElement.addEventListener('mfs-theme', () => applyTheme(localStorage.getItem('mfs.theme')));

// ── Sin transparencias: fondos opacos y sin blur (data-solid, ver base.css) ──
$('#solidToggle').checked = localStorage.getItem('mfs.solid') === '1';
$('#solidToggle').addEventListener('change', (ev) => {
  localStorage.setItem('mfs.solid', ev.target.checked ? '1' : '0');
  document.documentElement.toggleAttribute('data-solid', ev.target.checked);
});

export function loadRunCmd() { $('#runCmd').value = localStorage.getItem(runCmdKey()) || ''; updateSummaries(); }

// ── Token git (solo en memoria del servidor) ──
export function showTokenState(has) {
  $('#tokenState').textContent = has ? 'token cargado ✓' : 'sin token';
  $('#tokenState').classList.toggle('warn', !has);
  // Con token cargado el campo se bloquea (si no, seguía diciendo "no cargado"); para cambiarlo: Quitar y pegar otro
  const input = $('#gitToken');
  input.disabled = has;
  input.placeholder = has ? 'cargado en memoria ✓' : 'pega el token';
  input.title = has ? 'Token cargado en la memoria del panel. Para cambiarlo, pulsa Quitar y pega el nuevo.' : '';
  if (has) input.value = '';
  $('#tokenApply').disabled = has;
  $('#tokenClear').disabled = !has;
  state.hasToken = has;
  updateSummaries();
}

// ── Secciones plegables de la cabecera ──
// Todas abiertas por defecto; las que el usuario pliega se recuerdan en este navegador.
// Plegada, cada sección muestra un resumen de su estado para no perder de vista rama, lista, etc.
const sections = [...document.querySelectorAll('.hsec')];
// Se filtran nombres de secciones que ya no existen (p. ej. la antigua "config")
state.sectionsClosed = new Set(JSON.parse(localStorage.getItem('mfs.sectionsClosed') || '[]').filter((s) => sections.some((x) => x.dataset.sec === s)));
function applySections() {
  for (const s of sections) {
    const open = !state.sectionsClosed.has(s.dataset.sec);
    s.dataset.open = open;
    s.querySelector('.hsec-head').setAttribute('aria-expanded', open);
  }
}
function setSection(sec, open) {
  open ? state.sectionsClosed.delete(sec) : state.sectionsClosed.add(sec);
  localStorage.setItem('mfs.sectionsClosed', JSON.stringify([...state.sectionsClosed]));
  applySections();
}
for (const s of sections) {
  s.querySelector('.hsec-head').onclick = () => setSection(s.dataset.sec, state.sectionsClosed.has(s.dataset.sec));
  s.querySelector('.hsec-summary').onclick = () => setSection(s.dataset.sec, true); // pulsar el resumen también despliega
}
// ☰ muestra u oculta el panel de control lateral; se recuerda en este navegador
export function applySidebar(open) {
  document.body.classList.toggle('sidebar-closed', !open);
  $('#sidebarToggle').setAttribute('aria-expanded', open);
}
$('#sidebarToggle').onclick = () => {
  const open = document.body.classList.contains('sidebar-closed');
  localStorage.setItem('mfs.sidebarOpen', open ? '1' : '0');
  applySidebar(open);
};
applySidebar(localStorage.getItem('mfs.sidebarOpen') !== '0');
export function updateSummaries() {
  const v = (id) => $(id).value.trim();
  const sum = (sec, text, title = text) => { const n = document.querySelector(`.hsec[data-sec="${sec}"] .hsec-summary`); n.textContent = text; n.title = title; };
  const branch = 'rama: ' + (v('#branch') || 'auto');
  const token = 'token: ' + (state.hasToken ? 'cargado' : 'no');
  const running = state.repos.filter((r) => r.status === 'running' || r.status === 'stopping').length;
  const changes = state.repos.filter((r) => r.cloned && r.changes).length;
  const checked = state.repos.filter((r) => state.checked.has(r.name)).length;
  sum('repos', [`${checked} seleccionados de ${state.repos.length}`, running ? `${running} en ejecución` : null, branch,
    'install: ' + (v('#installCmd') || 'npm install'), 'run: ' + (v('#runCmd') || 'del .txt')].filter(Boolean).join(' · '));
  sum('git', changes ? `${changes} con cambios` : 'sin cambios');
  sum('token', token);
}
['#branch', '#installCmd', '#runCmd', '#list'].forEach((id) => $(id).addEventListener('input', updateSummaries));
// Rama, Install con y Run con se guardan al escribir (antes solo al lanzar una acción)
$('#branch').addEventListener('input', () => localStorage.setItem('mfs.branch', $('#branch').value.trim()));
$('#installCmd').addEventListener('input', () => localStorage.setItem('mfs.installCmd', $('#installCmd').value.trim()));
$('#runCmd').addEventListener('input', saveRunCmd);
applySections();

$('#tokenApply').onclick = async () => {
  const token = $('#gitToken').value.trim();
  if (!token) return toast('Escribe el token');
  try { const r = await api('/api/token', { method: 'POST', body: JSON.stringify({ token }) }); $('#gitToken').value = ''; showTokenState(r.hasToken); toast('Token cargado en memoria del panel'); }
  catch (e) { toast(e.message); }
};
$('#gitToken').onkeydown = (ev) => { if (ev.key === 'Enter') $('#tokenApply').onclick(); };
$('#tokenClear').onclick = async () => {
  try { const r = await api('/api/token', { method: 'POST', body: JSON.stringify({ token: '' }) }); showTokenState(r.hasToken); toast('Token eliminado'); }
  catch (e) { toast(e.message); }
};
