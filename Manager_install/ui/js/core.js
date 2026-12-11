// Núcleo compartido: helpers DOM, API, estado y claves de localStorage. No importa nada (evita problemas de carga circular).
export const $ = (s) => document.querySelector(s);
export const state = { repos: [], selected: null, checked: new Set(), first: true, collapsed: new Set() };
export const STATUS_LABEL = { idle: 'inactivo', running: 'en curso', ok: 'terminado', error: 'error', stopped: 'detenido', stopping: 'deteniendo…' };
// Estado de compilación de un Run (el puerto se anuncia antes de que termine de compilar)
export const COMPILE_LABEL = { compiling: 'compilando…', ready: 'listo', failed: 'error de compilación' };
export const ACTION_LABEL = { pull: 'pull', install: 'install', updeps: 'updeps', run: 'run', status: 'status', commit: 'commit', push: 'push', checkout: 'checkout', newbranch: 'nueva rama' };

// El toast es un popover: así entra en la top layer, encima de los diálogos abiertos con showModal()
// (ningún z-index los supera). Se reabre en cada aviso para quedar sobre el último modal abierto.
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg;
  clearTimeout(toast.t); clearTimeout(toast.h);
  if (t.showPopover) {
    try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch {}
    requestAnimationFrame(() => t.classList.add('show'));
  } else t.classList.add('show');
  // Errores largos (p. ej. de una API) se quedan más tiempo
  toast.t = setTimeout(() => {
    t.classList.remove('show');
    if (t.hidePopover) toast.h = setTimeout(() => { try { t.hidePopover(); } catch {} }, 220);
  }, msg.length > 80 ? 5000 : 2600);
}

export async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', 'X-MFS': '1', ...(opts.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
export const listName = () => $('#list').value || 'listRep.txt';
export const runCmdKey = () => 'mfs.runCmd.' + listName();
// Grupos plegados (## Nombre en el .txt), por lista y en este navegador
export const collapsedKey = () => 'mfs.collapsed.' + listName();
export function loadCollapsed() {
  try { state.collapsed = new Set(JSON.parse(localStorage.getItem(collapsedKey()) || '[]')); } catch { state.collapsed = new Set(); }
}
export function saveCollapsed() { localStorage.setItem(collapsedKey(), JSON.stringify([...state.collapsed])); }
export function saveRunCmd() {
  const value = $('#runCmd').value.trim();
  if (value) localStorage.setItem(runCmdKey(), value); else localStorage.removeItem(runCmdKey());
}

export function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}

// Selección de repos
export const selectedNames = () => state.repos.map((r) => r.name).filter((n) => state.checked.has(n));
export const repoBy = (n) => state.repos.find((r) => r.name === n);
export const isBusy = (r) => r.status === 'running' || r.status === 'stopping';
// Slot git paralelo (ver pickSlot en server.js): con un Run vivo se permiten status, commit, push y pull
export const GIT_SIDE_ACTIONS = new Set(['status', 'commit', 'push', 'pull']);
const GIT_ACTIONS = new Set([...GIT_SIDE_ACTIONS, 'checkout', 'newbranch']);
export const gitBusy = (r) => !!r && !!r.git && r.git.status === 'running';
// ¿Se puede lanzar ahora la acción en el repo? Mismo criterio que el servidor. Pura, para los tests.
export function canAct(r, action) {
  if (!r) return false;
  if (gitBusy(r) && GIT_ACTIONS.has(action)) return false;
  if (!isBusy(r)) return true;
  return r.status === 'running' && r.action === 'run' && GIT_SIDE_ACTIONS.has(action);
}
// Resumen corto de una acción git a partir de sus líneas de log ("ya al día", "3 archivos"). Pura, para los tests.
export function gitSummary(action, status, lines = []) {
  const label = ACTION_LABEL[action] || action;
  if (status === 'error') return `${label} con error · ver el log Git`;
  if (action === 'pull') {
    const text = lines.join('\n');
    if (/Already up[ -]to[ -]date|Ya está actualizado/i.test(text)) return 'pull: ya al día';
    const m = text.match(/(\d+) files? changed/);
    if (m) return `pull: ${m[1]} archivo${m[1] === '1' ? '' : 's'} actualizado${m[1] === '1' ? '' : 's'}`;
  }
  return `${label} ok`;
}
// ¿La acción iría al slot git (en paralelo al Run)? Pura.
export const goesToGitSlot = (r, action) => !!r && r.status === 'running' && r.action === 'run' && GIT_SIDE_ACTIONS.has(action);
