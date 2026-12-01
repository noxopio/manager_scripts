import { $ } from './core.js';
import { icon } from './icons.js';

// Diálogo propio en lugar de confirm()/prompt() nativos.
// Confirmación: resuelve true/false. Con input: resuelve el texto, o null si se cancela.
// className: variante visual (p. ej. "neon-card"); bgIcon: icono grabado de fondo (p. ej. "power").
export function ask({ title, message = '', okText = 'Aceptar', danger = false, input = false, value = '', className = '', bgIcon = '' }) {
  return new Promise((resolve) => {
    const d = $('#askDialog'), ok = $('#askOk'), inp = $('#askInput');
    d.className = className;
    d.querySelector('.ask-bg')?.remove();
    if (bgIcon) { const bg = icon(bgIcon); bg.setAttribute('class', 'icon ask-bg'); d.prepend(bg); }
    $('#askTitle').textContent = title;
    $('#askTitle').style.display = title ? '' : 'none';
    $('#askMsg').textContent = message;
    $('#askMsg').style.display = message ? '' : 'none';
    inp.style.display = input ? '' : 'none';
    inp.value = value;
    ok.textContent = okText;
    ok.className = danger ? 'danger-solid' : 'primary';
    let done = false;
    const finish = (accepted) => {
      if (done) return;
      done = true;
      d.close();
      resolve(input ? (accepted ? inp.value.trim() : null) : accepted);
    };
    ok.onclick = () => finish(true);
    $('#askCancel').onclick = () => finish(false);
    d.oncancel = (ev) => { ev.preventDefault(); finish(false); }; // Esc
    inp.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } };
    d.showModal();
    if (input) { inp.focus(); inp.select(); } else ok.focus();
  });
}
