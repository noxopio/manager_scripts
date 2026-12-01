// Botón "Cerrar panel": equivalente a Ctrl+C en la terminal de "mfs ui".
// Confirma, pide al servidor que se apague y muestra una cuenta atrás mientras detiene los procesos.
import { $, el, api, state } from './core.js';
import { ask } from './dialogs.js';
import { closeStream } from './stream.js';

// Segundos que quedan de la cuenta atrás (nunca negativo). Pura, para los tests.
export function secondsLeft(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function finish() {
  closeStream();
  $('#shutdownTitle').textContent = 'Panel cerrado';
  $('#shutdownCount').textContent = '✓';
  $('#shutdownMsg').textContent = 'El servidor de mfs se ha detenido. Ya puedes cerrar esta pestaña (vuelve a abrirlo con mfs ui).';
  $('#shutdownList').replaceChildren();
  const d = $('#shutdownDialog');
  d.oncancel = (ev) => ev.preventDefault();
  if (!d.open) d.showModal();
  document.title = 'mfs · cerrado';
  window.close(); // solo funciona si la pestaña la abrió un script; si no, queda el mensaje
}

async function shutdownPanel() {
  const running = state.repos.filter((r) => r.status === 'running').map((r) => r.name);
  const ok = await ask({
    title: 'Cerrar panel',
    message: running.length
      ? `Se detendrán ${running.length} proceso(s) lanzados desde el panel:\n${running.join('\n')}\n\nEs lo mismo que Ctrl+C en la terminal de mfs ui.`
      : 'Se apagará el servidor del panel (lo mismo que Ctrl+C en la terminal de mfs ui).',
    okText: 'Cerrar panel',
    danger: true,
  });
  if (!ok) return;

  let res;
  try { res = await api('/api/shutdown', { method: 'POST' }); } catch { return finish(); }

  const d = $('#shutdownDialog');
  d.oncancel = (ev) => ev.preventDefault(); // Esc no lo cierra: el servidor ya se está apagando
  $('#shutdownMsg').textContent = res.stopping.length ? 'Deteniendo los procesos lanzados desde el panel…' : 'Apagando el servidor…';
  const items = new Map(res.stopping.map((n) => [n, el('li', {}, el('span', { class: 'dot' }), ` ${n}`)]));
  $('#shutdownList').replaceChildren(...items.values());
  if (!d.open) d.showModal();

  const onStatus = (ev) => {
    const li = items.get(ev.detail.repo);
    if (li && ev.detail.status === 'stopped') li.classList.add('done');
  };
  document.addEventListener('mfs:status', onStatus);

  const deadline = Date.now() + res.graceMs;
  const paint = () => { $('#shutdownCount').textContent = String(secondsLeft(deadline)); };
  paint();
  const countdown = setInterval(paint, 250);

  // El servidor deja de responder cuando ha terminado: entonces (o al agotar la cuenta) se da por cerrado.
  const probe = setInterval(async () => {
    let alive = true;
    try { await fetch('/api/info', { cache: 'no-store' }); } catch { alive = false; }
    if (!alive || Date.now() > deadline + 2000) {
      clearInterval(probe); clearInterval(countdown);
      document.removeEventListener('mfs:status', onStatus);
      finish();
    }
  }, 500);
}

$('#shutdownBtn').onclick = shutdownPanel;
