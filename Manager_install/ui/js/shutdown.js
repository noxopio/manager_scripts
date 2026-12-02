// Botón "Cerrar panel": equivalente a Ctrl+C en la terminal de "mfs ui".
// Confirma, pide al servidor que se apague y muestra una cuenta atrás mientras detiene los procesos.
import { $, el, api, state } from './core.js';
import { ask } from './dialogs.js';
import { closeStream } from './stream.js';

// Segundos que quedan de la cuenta atrás (nunca negativo). Pura, para los tests.
export function secondsLeft(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

// pending: repos que no confirmaron su cierre (el servidor los mató a la fuerza al agotar el tope)
function finish(pending = []) {
  closeStream();
  const d = $('#shutdownDialog');
  d.classList.add('done'); // el átomo se "apaga": se detiene y pierde el neón
  d.classList.toggle('warn', pending.length > 0);
  $('#shutdownAtom').pauseAnimations();
  $('#shutdownCount').textContent = pending.length ? '!' : '✓';
  $('#shutdownMsg').textContent = 'El servidor de mfs se ha detenido. Ya puedes cerrar esta pestaña (vuelve a abrirlo con mfs ui).'
    + (pending.length ? `\n\nPuede que sigan activos: ${pending.join(', ')}. Revísalo con mfs ps.` : '');
  $('#shutdownList').replaceChildren();
  d.oncancel = (ev) => ev.preventDefault();
  if (!d.open) d.showModal();
  document.title = 'mfs · cerrado';
  window.close(); // solo funciona si la pestaña la abrió un script; si no, queda el mensaje
}

async function shutdownPanel() {
  const running = state.repos.filter((r) => r.status === 'running').map((r) => r.name);
  const ok = await ask({
    title: '', // sin título: el ⏻ de fondo ya lo dice
    message: running.length
      ? `Se detendrán ${running.length} proceso(s) lanzados desde el panel:\n${running.join('\n')}`
      : 'Se apagará el servidor del panel.',
    okText: 'Cerrar panel',
    danger: true,
    className: 'neon-card shutdown-ask',
    bgIcon: 'power',
  });
  if (!ok) return;

  let res;
  try { res = await api('/api/shutdown', { method: 'POST' }); } catch { return finish(); }

  const d = $('#shutdownDialog');
  d.oncancel = (ev) => ev.preventDefault(); // Esc no lo cierra: el servidor ya se está apagando
  $('#shutdownMsg').textContent = res.stopping.length ? 'Deteniendo los procesos lanzados desde el panel…' : 'Apagando el servidor…';
  const items = new Map(res.stopping.map((n) => [n, el('li', {}, el('span', { class: 'dot' }), ` ${n}`)]));
  $('#shutdownList').replaceChildren(...items.values());
  // Las animaciones SVG no obedecen a CSS: con "reducir movimiento" el átomo queda quieto
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) $('#shutdownAtom').pauseAnimations();
  if (!d.open) d.showModal();

  const onStatus = (ev) => {
    const li = items.get(ev.detail.repo);
    if (li && ev.detail.status === 'stopped') li.classList.add('done');
  };
  // Prórroga y cierre forzado que anuncia el servidor
  let forced = [];
  const onShutdown = (ev) => {
    const { phase, pending = [] } = ev.detail;
    if (phase === 'waiting') $('#shutdownMsg').textContent = `Esperando a que terminen ${pending.length} proceso(s)…`;
    if (phase === 'forced') forced = pending;
  };
  document.addEventListener('mfs:status', onStatus);
  document.addEventListener('mfs:shutdown', onShutdown);

  const started = Date.now();
  const deadline = started + res.graceMs;
  const hardLimit = started + Math.max(res.graceMs, res.maxMs || 0) + 3000; // el servidor sale como mucho aquí
  // Pasado el 0 (procesos que tardan en cerrarse), el núcleo muestra "…" mientras el átomo sigue girando
  const paint = () => { const s = secondsLeft(deadline); $('#shutdownCount').textContent = s ? String(s) : '…'; };
  paint();
  const countdown = setInterval(paint, 250);

  // El servidor deja de responder cuando ha terminado: entonces (o al pasar el tope) se da por cerrado.
  const probe = setInterval(async () => {
    let alive = true;
    try { await fetch('/api/info', { cache: 'no-store' }); } catch { alive = false; }
    if (!alive || Date.now() > hardLimit) {
      clearInterval(probe); clearInterval(countdown);
      document.removeEventListener('mfs:status', onStatus);
      document.removeEventListener('mfs:shutdown', onShutdown);
      finish(forced);
    }
  }, 500);
}

$('#shutdownBtn').onclick = shutdownPanel;
