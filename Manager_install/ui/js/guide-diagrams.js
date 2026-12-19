// Diagramas de la Guía para el USUARIO (qué hago yo), no para desarrollo: los técnicos están en docs/.
// SVG en línea: los colores los pone guide.css con las variables del tema (claro/oscuro y color de acento).
// Sin DOM: cada diagrama es una cadena SVG, para poder probarlos con node --test.
import { escapeHtml as esc } from './markdown.js';

// ── Piezas ──
// Caja con título (monoespaciado) y hasta dos líneas de detalle. cls: hl (destacada), ok, bad, dash
function box(x, y, w, h, cls, t, s1, s2) {
  const lines = [t, s1, s2].filter((v) => v != null).length;
  const cx = x + w / 2, top = y + h / 2 - (lines - 1) * 8.5 + 4.5;
  let out = `<rect class="gd-box ${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>`;
  out += `<text class="gd-t" x="${cx}" y="${top}">${esc(t)}</text>`;
  if (s1 != null) out += `<text class="gd-s" x="${cx}" y="${top + 18}">${esc(s1)}</text>`;
  if (s2 != null) out += `<text class="gd-s" x="${cx}" y="${top + 34}">${esc(s2)}</text>`;
  return out;
}
// Número de paso grabado en un círculo
const step = (cx, cy, n) => `<circle class="gd-step" cx="${cx}" cy="${cy}" r="15"/><text class="gd-step-n" x="${cx}" y="${cy + 5}">${n}</text>`;
const arrow = (x1, y1, x2, y2, cls = '') => `<line class="gd-e ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#MARK)"/>`;
const path = (pts, cls = '') => `<polyline class="gd-e ${cls}" points="${pts}" marker-end="url(#MARK)"/>`;
const label = (x, y, text, anchor = 'middle') => `<text class="gd-l" x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;
const chip = (x, y, w, text, cls = '') => `<rect class="gd-chip ${cls}" x="${x}" y="${y}" width="${w}" height="26" rx="13"/><text class="gd-chip-t" x="${x + w / 2}" y="${y + 17.5}">${esc(text)}</text>`;
// Alineado a la izquierda: la clase gd-st (en CSS) gana al text-anchor: middle de gd-t / gd-s
const textLine = (x, y, text, cls = 'gd-s') => `<text class="${cls} gd-st" x="${x}" y="${y}">${esc(text)}</text>`;
const note = (x, y, w, h, title) => `<rect class="gd-box dash" x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>`
  + `<text class="gd-t gd-st" x="${x + 16}" y="${y + 24}">${esc(title)}</text>`;

function svg(id, title, desc, W, H, body) {
  return `<svg class="gd" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-t ${id}-d">`
    + `<title id="${id}-t">${esc(title)}</title><desc id="${id}-d">${esc(desc)}</desc>`
    + `<defs><marker id="${id}-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">`
    + `<path class="gd-ah" d="M0 0 L10 5 L0 10 z"/></marker></defs>`
    + body.join('').replace(/url\(#MARK\)/g, `url(#${id}-ar)`) + '</svg>';
}

// ── 1. Instalación y actualización ──
const install = {
  id: 'install', title: 'Instalación y actualización',
  intro: 'Se instala una vez por máquina. El instalador copia los scripts a ~/manager_scripts y añade mfs a tu ~/.bashrc; desde ahí, mfs funciona en cualquier carpeta.',
  readme: 'instalacion-de-la-herramienta',
  svg: () => {
    const L = 96, W = 360;
    const steps = [
      [20, 60, '', 'git clone', 'github.com/noxopio/manager_scripts.git'],
      [106, 60, '', 'cd manager_scripts/Manager_install', 'la carpeta del instalador'],
      [192, 78, 'hl', './manager_install.sh', 'copia los scripts a ~/manager_scripts', 'y añade mfs a ~/.bashrc'],
      [296, 60, '', 'Abre una terminal nueva', 'o ejecuta: source ~/.bashrc'],
      [382, 60, 'ok', 'mfs version', 'si responde, mfs está listo'],
    ];
    const body = [];
    steps.forEach(([y, h, cls, t, s1, s2], i) => {
      body.push(step(56, y + h / 2, i + 1), box(L, y, W, h, cls, t, s1, s2));
      if (i < steps.length - 1) body.push(arrow(L + W / 2, y + h + 2, L + W / 2, steps[i + 1][0] - 3));
    });
    // Columna derecha: según el sistema y actualizar
    body.push(note(510, 20, 350, 172, 'Según tu sistema'),
      textLine(526, 70, 'Windows: Git Bash (Git for Windows)'),
      textLine(526, 94, 'Linux / WSL: bash, nunca sh (es dash)'),
      textLine(526, 118, 'WSL: instala dentro de WSL, en ~'),
      textLine(526, 142, 'zsh: añade a ~/.zshrc el source de'),
      textLine(542, 160, '~/manager_scripts/manager_rc.sh'),
      textLine(526, 182, 'Node ≥ 18: solo para mfs ui y Launch Pad'));
    body.push(box(510, 230, 350, 56, 'hl', 'mfs update', 'para traer la última versión'),
      arrow(685, 288, 685, 309),
      box(510, 312, 350, 56, '', 'git pull --ff-only', 'en el repo que clonaste'),
      arrow(685, 370, 685, 391),
      box(510, 394, 350, 48, '', 'reinstala sin preguntas', 'manager_install.sh --force'));
    return svg('gd-install', install.title, 'Cinco pasos: clonar, entrar en Manager_install, ejecutar manager_install.sh, abrir una terminal nueva y comprobar con mfs version. A la derecha, notas por sistema y cómo actualizar con mfs update.', 880, 462, body);
  },
};

// ── 2. De la lista al microfrontend ──
const flow = {
  id: 'flow', title: 'De la lista al microfrontend',
  intro: 'Todo sale de listRep.txt. Cada paso tiene su comando en la terminal y su botón en el panel; en el panel se aplican a los repos marcados.',
  readme: 'ejemplos-de-uso',
  svg: () => {
    const cols = [
      ['hl', 'listRep.txt', 'una URL por línea', 'comando y ## Grupo'],
      ['', 'Pull', 'clona o actualiza', 'en la rama (-b, main)'],
      ['', 'Install', 'npm install (o -i)', 'en paralelo'],
      ['', 'Run', 'comando de la línea', 'o npm run start'],
      ['ok', 'Listo', 'localhost:PUERTO', 'health opcional'],
    ];
    const term = ['mfs list', 'mfs pull', 'mfs install', 'mfs run', 'abre el enlace'];
    const panel = ['Editar lista', 'Pull', 'Install', 'Run', 'enlace en la tarjeta'];
    const w = 148, gap = 30, x0 = 20;
    const body = [];
    cols.forEach(([cls, t, s1, s2], i) => {
      const x = x0 + i * (w + gap);
      body.push(box(x, 20, w, 86, cls, t, s1, s2));
      if (i < cols.length - 1) body.push(arrow(x + w + 2, 63, x + w + gap - 3, 63, 'acc'));
      body.push(chip(x + 6, 150, w - 12, term[i], 'term'), chip(x + 6, 214, w - 12, panel[i], 'panel'));
    });
    body.push(textLine(x0, 140, 'En la terminal', 'gd-k'), textLine(x0, 204, 'En el panel', 'gd-k'));
    body.push(note(x0, 262, 840, 92, 'Marcas útiles en la lista'),
      textLine(x0 + 16, 310, '#EXCLUDE  se salta el repo          #NEW  lo abre en su propia ventana'),
      textLine(x0 + 16, 334, '## Grupo  agrupa en el panel        #> health: /ruta  vigila el servicio mientras corre'));
    return svg('gd-flow', flow.title, 'listRep.txt pasa por Pull, Install y Run hasta que el microfrontend queda listo en localhost:PUERTO. Debajo, el comando de terminal y el botón del panel de cada paso, y las marcas de la lista.', 880, 374, body);
  },
};

// ── 3. Terminal y panel: la misma lógica ──
const both = {
  id: 'both', title: 'Terminal y panel',
  intro: 'El panel no es otra herramienta: lanza el mismo manager_repo.sh que la terminal, un proceso por repo. Puedes usar los dos según te convenga.',
  readme: 'panel-web-local-mfs-ui',
  svg: () => svg('gd-both', both.title, 'La terminal ejecuta manager_repo.sh directamente; el panel (mfs ui) lo lanza una vez por repo. Ambos leen listRep.txt y trabajan sobre los repos de la carpeta de trabajo.', 880, 372, [
    box(40, 20, 330, 72, 'hl', 'Terminal', 'mfs <acción> [lista.txt]', 'Git Bash, Linux o WSL'),
    box(510, 20, 330, 72, 'hl', 'Panel web', 'mfs ui → http://127.0.0.1:4777', 'botones · Ctrl+K · atajos'),
    path('205,94 205,128 330,128 330,158'), label(212, 120, 'ejecuta', 'start'),
    path('675,94 675,128 550,128 550,158'), label(668, 120, 'un proceso por repo', 'end'),
    box(250, 162, 380, 74, 'hl', 'manager_repo.sh', 'la misma lógica para los dos', 'pull · install · run · git · unlock'),
    path('360,238 360,262 270,262 270,286'), path('520,238 520,262 610,262 610,286'),
    box(110, 290, 320, 62, '', 'Repos en la carpeta de trabajo', 'clones · node_modules · procesos'),
    box(450, 290, 320, 62, '', 'listRep.txt', 'qué repos y con qué comando'),
  ]),
  // Equivalencias, como tabla HTML debajo del diagrama
  table: [
    ['mfs pull / install / updeps / run', 'Pull · Install · Updeps · Run'],
    ['mfs list', 'Editar lista → Importar repos…'],
    ['mfs status · commit · push · checkout', 'sección Git (Ver cambios, Commit…, Push…)'],
    ['mfs -b rama newbranch', 'Nueva rama…'],
    ['mfs unlock', 'botón Desbloquear de la tarjeta'],
    ['mfs ps / mfs kill', 'Herramientas → Procesos Node (solo los que marques)'],
    ['Ctrl+C en la terminal de mfs ui', 'Detener todo · ⏻ Cerrar panel'],
    ['mfs launcher', 'LAUNCH PAD → Preferencias: si la carpeta está en Launch Pad, y Nuevo panel'],
    ['mfs help', 'esta Guía'],
  ],
};

// ── 4. Estados de una tarjeta ──
const states = {
  id: 'states', title: 'Estados de una tarjeta',
  intro: 'Cada repo del panel muestra en qué punto está. Mientras está en curso o deteniéndose no admite otra acción; al terminar, se puede volver a lanzar.',
  readme: 'panel-web-local-mfs-ui',
  svg: () => svg('gd-states', states.title, 'Un repo pasa de inactivo a en curso al lanzar una acción; termina en terminado o error. Al detenerlo pasa por deteniendo hasta detenido. En Run, además, compilando, listo o error de compilación, y el punto de health.', 880, 420, [
    box(20, 120, 140, 56, '', 'inactivo'),
    arrow(162, 148, 236, 148), label(199, 140, 'acción'),
    box(240, 112, 170, 72, 'hl', 'en curso', 'no admite otra acción'),
    path('325,110 325,48 476,48'), label(400, 40, 'sale bien'),
    box(480, 20, 160, 56, 'ok', 'terminado'),
    arrow(412, 148, 476, 148), label(444, 140, 'falla'),
    box(480, 120, 160, 56, 'bad', 'error'),
    path('325,186 325,248 476,248'), label(400, 240, 'Detener'),
    box(480, 220, 160, 56, '', 'deteniendo…', 'cierra sus procesos'),
    arrow(642, 248, 696, 248), label(669, 240, 'puerto libre'),
    box(700, 220, 160, 56, '', 'detenido'),
    note(700, 20, 160, 160, 'Se puede repetir'),
    textLine(716, 70, 'terminado, error y'), textLine(716, 90, 'detenido admiten'), textLine(716, 110, 'otra acción'),
    note(20, 300, 840, 104, 'Solo en Run, mientras está en curso'),
    chip(40, 344, 130, 'compilando…'), arrow(172, 357, 206, 357),
    chip(210, 344, 90, 'listo', 'ok'), textLine(312, 362, 'o'), chip(330, 344, 190, 'error de compilación', 'bad'),
    `<circle class="gd-dot ok" cx="580" cy="357" r="6"/>`, textLine(594, 362, 'health responde'),
    `<circle class="gd-dot bad" cx="730" cy="357" r="6"/>`, textLine(744, 362, 'no responde'),
    textLine(40, 392, 'El enlace localhost:PUERTO se activa al quedar listo. El health solo aparece con #> health: /ruta en la lista.'),
  ]),
};

// ── 5. Varias carpetas: Launch Pad ──
const launchpad = {
  id: 'launchpad', title: 'Varias carpetas: Launch Pad',
  intro: 'Si trabajas con varias carpetas de repos, añade cada una a Launch Pad. Un único icono abre un selector, y cada carpeta se abre en su propio panel, cada uno en su puerto.',
  readme: 'panel-web-local-mfs-ui',
  svg: () => {
    const cols = [
      ['', 'mfs launcher', 'en cada carpeta, una vez', 'la añade a la lista'],
      ['', 'icono «Launch Pad»', 'Escritorio y Menú Inicio', 'se crea la primera vez'],
      ['hl', 'selector', '● abierta :PUERTO', '⚠ ya no existe'],
      ['ok', 'un panel por carpeta', 'Abrir → su panel', 'o el que ya está abierto'],
    ];
    const w = 185, gap = 30, x0 = 20, y = 52;
    const body = [];
    cols.forEach(([cls, t, s1, s2], i) => {
      const x = x0 + i * (w + gap);
      body.push(step(x + w / 2, 26, i + 1), box(x, y, w, 80, cls, t, s1, s2));
      if (i < cols.length - 1) body.push(arrow(x + w + 2, y + 40, x + w + gap - 3, y + 40, 'acc'));
    });
    const last = x0 + 3 * (w + gap) + w / 2;
    body.push(path(`${last},134 ${last},152 450,152 450,170`),
      note(x0, 174, 840, 104, 'Una ventana por carpeta'),
      chip(40, 210, 250, 'Launch Pad · :4777  clientes', 'panel'),
      chip(315, 210, 250, 'Launch Pad · :4778  backoffice', 'panel'),
      chip(590, 210, 250, 'Launch Pad · :4779  mocks', 'panel'),
      textLine(40, 262, 'Cada ventana lleva su puerto en el título: así se distinguen en la barra de tareas.'),
      note(x0, 296, 840, 92, 'Desde un panel'),
      textLine(40, 340, 'Nuevo panel (LAUNCH PAD → Preferencias o Info) o g n vuelve al selector.'),
      textLine(40, 364, 'mfs launcher --list   ·   --forget quita la carpeta actual   ·   --remove quita el icono y la lista'));
    return svg('gd-launchpad', launchpad.title, 'mfs launcher añade cada carpeta a Launch Pad; el icono abre un selector y cada carpeta se abre en su propio panel y puerto, que se ve en el título de la ventana. Desde un panel, Nuevo panel o g n vuelve al selector.', 880, 408, body);
  },
};

export const DIAGRAMS = [install, flow, both, states, launchpad];
