// Tiempo real: eventos SSE del servidor, barra de resumen de lotes y recarga al volver a la pestaña.
import { $, el, state, toast, ACTION_LABEL, gitSummary } from './core.js';
import { render, scheduleRefresh, runAction, renderLogTabs, selectRepo } from './repos.js';
import { appendLog } from './logview.js';
import { notifyStatus, notifyBatch } from './notify.js';

let es = null;
// Al cerrar el panel: corta el SSE para que el navegador no intente reconectar a un servidor apagado.
export function closeStream() { if (es) { es.close(); es = null; } }

const GIT_TAIL = 40; // últimas líneas git por repo, solo para el resumen
const gitTail = new Map();

export function connectStream() {
  es = new EventSource('/api/stream');
  // Latido del servidor cada 25 s: despierta la pestaña en segundo plano (pausas activas, idle.js)
  es.addEventListener('tick', () => document.dispatchEvent(new Event('mfs:tick')));
  es.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    const r = state.repos.find((x) => x.name === msg.repo);
    if (msg.type === 'log') {
      const slot = msg.slot || 'main';
      if (slot === 'git') {
        const t = gitTail.get(msg.repo) || [];
        t.push(msg.line); if (t.length > GIT_TAIL) t.shift();
        gitTail.set(msg.repo, t);
      }
      if (msg.repo === state.selected && slot === (state.logSlot || 'main')) appendLog(msg.line);
    } else if (msg.type === 'status' && r) {
      const prev = { status: r.status, action: r.action, compile: r.compile, git: r.git };
      r.status = msg.status; r.action = msg.action; r.port = msg.port; r.compile = msg.compile; r.healthState = msg.healthState;
      r.startedAt = msg.startedAt; r.endedAt = msg.endedAt; r.git = msg.git || null;
      try { notifyStatus(r.name, prev, msg); } catch (e) { console.warn('Aviso no mostrado:', e.message); } // nunca impide repintar
      onGitChange(r, prev.git);
      render();
      document.dispatchEvent(new CustomEvent('mfs:status', { detail: msg }));
      if (msg.status !== 'running' && msg.status !== 'stopping') scheduleRefresh();
    } else if (msg.type === 'shutdown') {
      document.dispatchEvent(new CustomEvent('mfs:shutdown', { detail: msg })); // ver shutdown.js
    } else if (msg.type === 'batch') {
      showBatch(msg);
      try { notifyBatch(msg); } catch (e) { console.warn('Aviso no mostrado:', e.message); }
    }
  };
}

// Acción git en paralelo al Run: pestañas del log y toast con el resultado al terminar
function onGitChange(r, prevGit) {
  if (r.name === state.selected) {
    if (!r.git && state.logSlot === 'git') selectRepo(r.name, 'main'); // el slot git desapareció (nuevo trabajo)
    else renderLogTabs();
  }
  if (prevGit && prevGit.status === 'running' && r.git && r.git.status !== 'running' && !r.git.batch) {
    toast(`${r.name}: ${gitSummary(r.git.action, r.git.status, gitTail.get(r.name))}`);
    gitTail.delete(r.name);
    if (r.git.action !== 'status') scheduleRefresh(); // ramas, ↑↓ y cambios al día
  }
}

// Resumen de una acción lanzada sobre varios repos
let lastBatch = null;
function showBatch(b) {
  lastBatch = b;
  const label = ACTION_LABEL[b.action] || b.action;
  const text = $('#batchText'); text.textContent = '';
  text.append(el('strong', {}, `${label}: `), el('span', { class: 'ok' }, `${b.ok.length} ok`));
  if (b.error.length) text.append(' · ', el('span', { class: 'err' }, `${b.error.length} con error`), ` (${b.error.join(', ')})`);
  $('#batchBar').classList.toggle('has-errors', b.error.length > 0);
  $('#batchRetry').hidden = !b.error.length;
  $('#batchBar').hidden = false;
}
$('#batchRetry').onclick = () => {
  if (!lastBatch) return;
  $('#batchBar').hidden = true;
  runAction(lastBatch.action, lastBatch.error, lastBatch.extra || {});
};
$('#batchClose').onclick = () => { $('#batchBar').hidden = true; };

// Al volver a la pestaña se recarga el estado git (como mucho cada 10 s)
let lastFocusRefresh = 0;
function refreshOnReturn() {
  if (document.visibilityState !== 'visible' || Date.now() - lastFocusRefresh < 10000) return;
  lastFocusRefresh = Date.now();
  scheduleRefresh();
}
document.addEventListener('visibilitychange', refreshOnReturn);
window.addEventListener('focus', refreshOnReturn);
