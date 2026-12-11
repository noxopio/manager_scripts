// Avisos al terminar: con la pestaña en segundo plano, notificación del sistema y contador en el título
// cuando un repo termina (ok), falla (error / compilación fallida) o queda listo (run).
// Se activa en la tarjeta de LAUNCH PAD → Avisos y se guarda en este navegador (mfs.notify).
// Para no hacer ruido con muchos repos a la vez, los avisos que llegan juntos (ventana de GROUP_MS) se agrupan
// en una sola notificación; los lotes (pull/install… de varios repos) avisan una vez con su resumen.
import { $, toast, ACTION_LABEL } from './core.js';
import { setFaviconBadge } from './favicon.js';

const KEY = 'mfs.notify';
const GROUP_MS = 4000;

// Qué aviso corresponde a un cambio de estado (o null). Pura, para los tests.
// prev / next: { status, action, compile }
export function notifyKind(prev, next) {
  if (!prev || !next) return null;
  if (next.status === 'running' && next.action === 'run') {
    if (next.compile === 'ready' && prev.compile !== 'ready') return 'ready';
    if (next.compile === 'failed' && prev.compile !== 'failed') return 'failed';
    return null;
  }
  if (prev.status === 'running' && next.status === 'ok') return 'ok';
  if (prev.status === 'running' && next.status === 'error') return 'error';
  return null;
}

// Aviso de la acción git en paralelo al Run (campo "git" del estado): al terminar, ok o error. Pura.
export function notifyGitKind(prev, next) {
  if (!prev || !next || prev.status !== 'running') return null;
  return next.status === 'ok' ? 'ok' : next.status === 'error' ? 'error' : null;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// Una notificación para varios avisos: errores primero; sonora solo si hay algún error. Pura, para los tests.
// list: [{ repo, kind: 'ready' | 'failed' | 'ok' | 'error' }]
export function groupNotices(list) {
  const bad = list.filter((n) => n.kind === 'error' || n.kind === 'failed');
  const ready = list.filter((n) => n.kind === 'ready');
  const ok = list.filter((n) => n.kind === 'ok');
  const parts = [];
  if (bad.length) parts.push(plural(bad.length, 'con error', 'con error'));
  if (ready.length) parts.push(plural(ready.length, 'listo', 'listos'));
  if (ok.length) parts.push(plural(ok.length, 'terminado', 'terminados'));
  const names = [...new Set([...bad, ...ready, ...ok].map((n) => n.repo))];
  const MAX = 4;
  const body = names.slice(0, MAX).join(', ') + (names.length > MAX ? ` y ${names.length - MAX} más` : '');
  return { title: parts.join(' · '), body, silent: !bad.length, errors: [...new Set(bad.map((n) => n.repo))] };
}

// Resumen de un lote (evento "batch" del servidor). Pura, para los tests.
export function batchNotice(b) {
  const label = ACTION_LABEL[b.action] || b.action;
  const title = `${label}: ${b.ok.length} ok` + (b.error.length ? ` · ${b.error.length} con error` : '');
  const body = b.error.length ? `Con error: ${b.error.slice(0, 4).join(', ')}${b.error.length > 4 ? ` y ${b.error.length - 4} más` : ''}` : 'Todos terminaron sin errores.';
  return { title, body, silent: !b.error.length };
}

// La llama stream.js en cada cambio de estado de un repo (se rellena abajo, solo en el navegador)
export let notifyStatus = () => {};
// La llama stream.js al terminar un lote
export let notifyBatch = () => {};
// Notificación del sistema si los Avisos están activados y el panel está en segundo plano (la usa también
// la pausa activa). Devuelve true si se mostró. onClick: qué hacer al pulsarla (además de volver al panel).
export let notifyAway = () => false;
// ¿Están activados los Avisos (y concedido el permiso)?
export let notifyEnabled = () => false;

if (typeof document !== 'undefined') {
  const toggle = $('#notifyToggle');
  const baseTitle = document.title;
  let unseen = 0;
  const enabled = () => localStorage.getItem(KEY) === '1' && 'Notification' in window && Notification.permission === 'granted';
  notifyEnabled = enabled;
  const away = () => document.visibilityState !== 'visible' || !document.hasFocus();

  toggle.checked = localStorage.getItem(KEY) === '1';
  toggle.addEventListener('change', async () => {
    if (!toggle.checked) { localStorage.setItem(KEY, '0'); document.dispatchEvent(new Event('mfs:notify-pref')); return; }
    if (!('Notification' in window)) { toggle.checked = false; return toast('Este navegador no admite notificaciones'); }
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (perm !== 'granted') {
      toggle.checked = false; localStorage.setItem(KEY, '0');
      document.dispatchEvent(new Event('mfs:notify-pref'));
      return toast('El navegador bloqueó las notificaciones para este panel');
    }
    localStorage.setItem(KEY, '1');
    document.dispatchEvent(new Event('mfs:notify-pref'));
    toast('Avisos activados');
  });

  const resetTitle = () => { unseen = 0; document.title = baseTitle; setFaviconBadge(false); };
  document.addEventListener('visibilitychange', () => { if (!away()) resetTitle(); });
  window.addEventListener('focus', resetTitle);

  const TEXT = {
    ready: (n) => [`${n} está listo`, 'El servidor ya responde; puedes abrirlo.'],
    failed: (n) => [`${n}: error de compilación`, 'Revisa el log en el panel.'],
    ok: (n, a) => [`${n}: ${ACTION_LABEL[a] || a} terminado`, 'Terminó sin errores.'],
    error: (n, a) => [`${n}: ${ACTION_LABEL[a] || a} con error`, 'Revisa el log en el panel.'],
  };

  // renotify: con el mismo tag, la nueva sustituye a la anterior Y se vuelve a mostrar (sin él, Windows/Chrome
  // la reemplazan en silencio en el centro de notificaciones y pasa inadvertida).
  notifyAway = (title, body, { tag, silent = false, onClick, requireInteraction = false } = {}) => {
    if (!enabled() || !away()) return false;
    unseen += 1;
    document.title = `(${unseen}) ${baseTitle}`;
    setFaviconBadge(true); // punto rojo en el favicon hasta volver al panel
    let n;
    try { n = new Notification(title, { body, tag, silent, renotify: !!tag, requireInteraction }); }
    catch { n = new Notification(title, { body, tag, silent }); } // navegadores sin renotify / requireInteraction
    n.onclick = () => { window.focus(); if (onClick) onClick(); n.close(); };
    return true;
  };

  const openLog = (repo, slot) => import('./repos.js').then((m) => m.selectRepo(repo, slot));
  const filterErrors = () => { const f = $('#repoFilter'); f.value = 'error'; f.dispatchEvent(new Event('input')); };

  // ── Agrupación: cola + un único setTimeout por ráfaga ──
  let queue = [];
  let groupTimer = null;
  function flush() {
    groupTimer = null;
    const list = queue; queue = [];
    if (!list.length) return;
    if (list.length === 1) {
      const { repo, kind, action, slot } = list[0];
      const [title, body] = TEXT[kind](repo, action);
      notifyAway(title, slot === 'git' ? `${body} (en paralelo al run)` : body, {
        tag: `mfs-${repo}`, silent: kind === 'ok' || kind === 'ready', onClick: () => openLog(repo, slot),
      });
      return;
    }
    const g = groupNotices(list);
    notifyAway(g.title, g.body, {
      tag: 'mfs-repos', silent: g.silent,
      onClick: () => (g.errors.length === 1 ? openLog(g.errors[0]) : g.errors.length ? filterErrors() : null),
    });
  }
  function queueNotice(n) {
    if (!enabled() || !away()) return; // a la vista no hay notificación (ni cola)
    queue.push(n);
    if (!groupTimer) groupTimer = setTimeout(flush, GROUP_MS);
  }

  notifyStatus = (repo, prev, next) => {
    // Los repos de un lote avisan una sola vez, con el resumen del lote (notifyBatch)
    const kind = next.batch ? null : notifyKind(prev, next);
    if (kind) queueNotice({ repo, kind, action: next.action });
    const gKind = next.git && next.git.batch ? null : notifyGitKind(prev.git, next.git);
    if (gKind) queueNotice({ repo, kind: gKind, action: next.git.action, slot: 'git' });
  };

  notifyBatch = (b) => {
    const n = batchNotice(b);
    notifyAway(n.title, n.body, {
      tag: 'mfs-batch', silent: n.silent,
      onClick: () => (b.error.length === 1 ? openLog(b.error[0]) : b.error.length ? filterErrors() : null),
    });
  };
}
