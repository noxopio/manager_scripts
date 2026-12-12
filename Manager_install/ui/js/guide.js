// Guía (equivale a "mfs help"): pestañas Empezar · Diagramas · README.
// Empezar y los diagramas son para el usuario; el README es la referencia completa, renderizado desde readme.md.
import { $, el, api, toast } from './core.js';
import { renderMarkdown } from './markdown.js';
import { DIAGRAMS } from './guide-diagrams.js';

const TAB_KEY = 'mfs.guideTab', DIAGRAM_KEY = 'mfs.guideDiagram';
const TABS = ['start', 'diagrams', 'readme'];
const dlg = $('#helpDialog');

// ── Pestañas (ARIA: tablist / tab / tabpanel; ← → Inicio Fin entre pestañas) ──
const tabBtn = (t) => $(`#guideTab-${t}`);
function showTab(tab, { focus = false } = {}) {
  if (!TABS.includes(tab)) tab = 'start';
  for (const t of TABS) {
    const on = t === tab;
    tabBtn(t).setAttribute('aria-selected', String(on));
    tabBtn(t).tabIndex = on ? 0 : -1;
    $(`#guidePane-${t}`).hidden = !on;
  }
  if (focus) tabBtn(tab).focus();
  localStorage.setItem(TAB_KEY, tab);
  if (tab === 'readme') loadReadme();
}
$('.guide-tabs').addEventListener('click', (ev) => { const b = ev.target.closest('[role=tab]'); if (b) showTab(b.dataset.tab); });
$('.guide-tabs').addEventListener('keydown', (ev) => {
  const i = TABS.indexOf(document.activeElement?.dataset?.tab);
  if (i < 0) return;
  const next = { ArrowRight: (i + 1) % TABS.length, ArrowLeft: (i - 1 + TABS.length) % TABS.length, Home: 0, End: TABS.length - 1 }[ev.key];
  if (next == null) return;
  ev.preventDefault();
  showTab(TABS[next], { focus: true });
});

// Abre la guía en una pestaña (o en la última usada; la primera vez, "Empezar")
export function openGuide(tab) {
  localStorage.setItem(SEEN_KEY, '1');
  showTab(tab || localStorage.getItem(TAB_KEY) || 'start');
  if (!dlg.open) dlg.showModal();
}

// Primera vez en este navegador: abre la guía en "Empezar" (una sola vez; luego queda en Herramientas → Guía).
// No se abre encima de otro diálogo que ya esté abierto.
const SEEN_KEY = 'mfs.guideSeen';
export function openGuideFirstTime() {
  if (localStorage.getItem(SEEN_KEY)) return;
  if (document.querySelector('dialog[open]')) return;
  openGuide('start');
}
$('#helpBtn').onclick = () => openGuide();
$('#helpClose').onclick = () => dlg.close();

// Cierra la guía y hace algo en el panel (abrir el editor, el importador…)
const inPanel = (fn) => () => { dlg.close(); fn(); };

// ── Empezar: 4 pasos ──
const STEPS = [
  {
    title: 'Instala mfs', text: 'Una vez por máquina. En WSL, instálalo también dentro de WSL.',
    cmds: ['git clone https://github.com/noxopio/manager_scripts.git', 'cd manager_scripts/Manager_install', './manager_install.sh', 'mfs version   # en una terminal nueva'],
    diagram: 'install', readme: 'instalacion-de-la-herramienta',
  },
  {
    title: 'Prepara tu lista', text: 'listRep.txt dice qué repos gestionar: una URL por línea, un comando opcional detrás y ## Grupo para agruparlos en el panel.',
    // Ejemplo real y público: la cuenta octocat de GitHub, quedándose con los repos que contienen "hello"
    cmds: ['mfs list', '# Organización o usuario: octocat', '# Token: (vacío)', '# Contiene: hello   ·   No contiene: (vacío)'],
    panel: [
      ['Probar: octocat + hello', () => import('./github-import.js').then((m) => m.openGithubImport({ org: 'octocat', include: 'hello', exclude: '', load: true }))],
      ['Editar lista', () => $('#edit').click()],
    ],
    diagram: 'flow', readme: 'archivo-de-repositorios-listreptxt',
  },
  {
    title: 'Trae y arranca', text: 'Clona, instala las dependencias y levanta los microfrontends. En el panel, marca los repos y usa los botones.',
    cmds: ['mfs pull', 'mfs install', 'mfs run'],
    panel: [['Ir al botón Run', () => $('header [data-action=run]').focus()]],
    diagram: 'flow', readme: 'ejemplos-de-uso',
  },
  {
    title: 'Terminal o panel', text: 'Los dos usan la misma lógica. El panel añade logs en vivo, estado por repo, git y herramientas.',
    cmds: ['mfs ui                    # desde la carpeta de tu lista', 'mfs ui otra-lista.txt     # el panel con otra lista', 'mfs launcher              # añade la carpeta al icono «Launch Pad» (doble clic)', 'mfs run otra-lista.txt    # lo mismo en la terminal (y pull, install…)'],
    diagram: 'both', readme: 'panel-web-local-mfs-ui',
  },
];

function copyBtn(text) {
  const b = el('button', { class: 'sm guide-copy', title: 'Copiar los comandos' }, 'Copiar');
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copiado ✓'; setTimeout(() => { b.textContent = 'Copiar'; }, 1500); }
    catch { toast('No se pudo copiar'); }
  };
  return b;
}

// Las URLs largas se parten tras cada "/" y no a mitad de palabra (<wbr> no añade nada al copiar)
const breakable = (text) => text.split('/').flatMap((part, i) => (i ? ['/', el('wbr'), part] : [part]));

function renderStart() {
  const pane = $('#guidePane-start');
  const cards = STEPS.map((s, i) => {
    const code = s.cmds.join('\n');
    return el('article', { class: 'guide-step' },
      el('div', { class: 'guide-step-n engraved', 'aria-hidden': 'true' }, String(i + 1)),
      el('div', { class: 'guide-step-body' },
        el('h3', {}, s.title),
        el('p', {}, s.text),
        el('div', { class: 'guide-cmd' }, el('pre', {}, el('code', {}, ...breakable(code))), copyBtn(code.replace(/\s+#.*$/gm, ''))),
        el('div', { class: 'guide-links' },
          ...(s.panel || []).map(([label, fn]) => el('button', { class: 'sm primary', onclick: inPanel(fn) }, label)),
          el('button', { class: 'sm', onclick: () => showDiagram(s.diagram, true) }, 'Ver diagrama'),
          el('button', { class: 'sm', onclick: () => goReadme(s.readme) }, 'Ver en README →'))));
  });
  pane.replaceChildren(
    el('p', { class: 'guide-lead' }, 'mfs gestiona muchos repos y microfrontends a la vez desde una lista. Funciona en la terminal y, si quieres, desde este panel. Cuatro pasos para empezar:'),
    el('div', { class: 'guide-steps' }, ...cards));
}

// Atajos a la vista (y pulsables) junto a las pestañas: sin esto, Ctrl+K y compañía solo los encuentra
// quien ya conoce la convención. "?" lleva a la tabla completa, "g + letra" incluido.
const IS_MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');
function renderKeys() {
  const kbds = (...ks) => ks.map((k) => (k === '+' ? '+' : el('kbd', {}, k))); // "+" = teclas a la vez
  const pill = (cls, keys, title, tip, onclick) => el('button', { type: 'button', class: `guide-key ${cls}`, title: tip, onclick },
    el('span', { class: 'guide-key-k' }, ...keys), el('span', { class: 'guide-key-t' }, title));
  $('#guideKeys').replaceChildren(
    pill('main', kbds(IS_MAC ? '⌘' : 'Ctrl', '+', 'K'), 'Paleta', 'Paleta de comandos: todo el panel, buscando por nombre',
      inPanel(() => import('./palette.js').then((m) => m.openPalette()))),
    pill('', kbds('?'), 'Atajos', 'Todos los atajos de teclado, también los de "g + letra"', () => $('#keysHelp').showModal()),
    pill('', kbds('/'), 'Filtrar', 'Filtrar la lista de repos', inPanel(() => { $('#repoFilter').focus(); $('#repoFilter').select(); })));
}

// ── Diagramas ──
function showDiagram(id, switchTab = false) {
  const d = DIAGRAMS.find((x) => x.id === id) || DIAGRAMS[0];
  localStorage.setItem(DIAGRAM_KEY, d.id);
  for (const b of $('#guideDiagramNav').children) b.setAttribute('aria-current', String(b.dataset.id === d.id));
  const fig = el('figure', { class: 'guide-figure' });
  fig.innerHTML = d.svg(); // SVG generado por guide-diagrams.js (todo el texto va escapado)
  const parts = [el('h3', {}, d.title), el('p', { class: 'guide-lead' }, d.intro), fig];
  if (d.table) {
    parts.push(el('div', { class: 'md-table' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'En la terminal'), el('th', {}, 'En el panel'))),
      el('tbody', {}, ...d.table.map(([a, b]) => el('tr', {}, el('td', {}, el('code', {}, a)), el('td', {}, b)))))));
  }
  parts.push(el('div', { class: 'guide-links' }, el('button', { class: 'sm', onclick: () => goReadme(d.readme) }, 'Ver en README →')));
  $('#guideDiagram').replaceChildren(...parts);
  $('#guideDiagram').scrollTop = 0;
  if (switchTab) showTab('diagrams');
}
function renderDiagramNav() {
  $('#guideDiagramNav').replaceChildren(...DIAGRAMS.map((d, i) =>
    el('button', { class: 'guide-nav-item', 'data-id': d.id, onclick: () => showDiagram(d.id) },
      el('span', { class: 'guide-nav-n' }, String(i + 1)), d.title)));
}

// ── README: renderizado, índice y buscador ──
let readmeState = 'idle'; // idle | loading | ready
async function loadReadme() {
  if (readmeState !== 'idle') return;
  readmeState = 'loading';
  const body = $('#readmeBody');
  body.replaceChildren(el('p', { class: 'guide-lead' }, 'Cargando el README…'));
  try {
    const { content } = await api('/api/readme');
    const { html, toc } = renderMarkdown(content);
    body.innerHTML = html; // markdown.js escapa todo el texto del .md antes de darle formato
    $('#readmeToc').replaceChildren(...toc.map((t) =>
      el('a', { href: `#${t.id}`, class: `toc-l${t.level}`, 'data-anchor': t.id }, t.text)));
    readmeState = 'ready';
  } catch (e) { body.replaceChildren(el('p', {}, e.message)); readmeState = 'idle'; }
}
function scrollToAnchor(id) {
  const body = $('#readmeBody');
  const target = body.querySelector(`#${CSS.escape(id)}`);
  if (!target) return;
  // Se desplaza solo el artículo (no el diálogo): posición del título relativa al artículo
  const top = body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
  body.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
}
async function goReadme(id) {
  showTab('readme');
  await loadReadme();
  for (let i = 0; i < 50 && readmeState !== 'ready'; i++) await new Promise((r) => setTimeout(r, 50));
  if (id) scrollToAnchor(id);
}
// Enlaces internos (índice y "#ancla" dentro del README): sin cambiar la URL del panel
dlg.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[data-anchor]');
  if (!a) return;
  ev.preventDefault();
  goReadme(a.dataset.anchor);
});

// Buscador: resalta todas las coincidencias; Enter / Shift+Enter salta entre ellas
let hits = [], hitIdx = -1;
function clearHits() {
  for (const m of $('#readmeBody').querySelectorAll('mark.md-hit')) m.replaceWith(...m.childNodes);
  $('#readmeBody').normalize();
  hits = []; hitIdx = -1;
}
function search(q) {
  clearHits();
  const needle = q.trim().toLowerCase();
  $('#readmeHits').textContent = '';
  if (needle.length < 2) return;
  const walker = document.createTreeWalker($('#readmeBody'), NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue.toLowerCase().includes(needle)) nodes.push(walker.currentNode);
  for (const node of nodes) {
    let n = node;
    let i;
    while (n && (i = n.nodeValue.toLowerCase().indexOf(needle)) >= 0) {
      const match = n.splitText(i);
      const rest = match.splitText(needle.length);
      const mark = el('mark', { class: 'md-hit' }, match.nodeValue);
      match.replaceWith(mark);
      hits.push(mark);
      n = rest;
    }
  }
  $('#readmeHits').textContent = hits.length ? `${hits.length}` : '0';
  if (hits.length) jump(0);
}
function jump(i) {
  if (!hits.length) return;
  hits[hitIdx]?.classList.remove('current');
  hitIdx = (i + hits.length) % hits.length;
  hits[hitIdx].classList.add('current');
  hits[hitIdx].scrollIntoView({ block: 'center' });
  $('#readmeHits').textContent = `${hitIdx + 1}/${hits.length}`;
}
let searchTimer = null;
$('#readmeSearch').addEventListener('input', (ev) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => search(ev.target.value), 200); });
$('#readmeSearch').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  if (!hits.length) search(ev.target.value); else jump(hitIdx + (ev.shiftKey ? -1 : 1));
});

renderStart();
renderKeys();
renderDiagramNav();
showDiagram(localStorage.getItem(DIAGRAM_KEY) || DIAGRAMS[0].id);
