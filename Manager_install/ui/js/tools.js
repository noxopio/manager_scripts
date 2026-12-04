// Menú Herramientas: procesos Node (mfs ps / kill), ayuda (mfs help) y Base64.
import { $, el, api, toast } from './core.js';
import { ask } from './dialogs.js';

// Menú Herramientas: se cierra al elegir una opción, al pulsar fuera o con Esc
const toolsMenu = $('#toolsMenu');
toolsMenu.querySelector('.menu-list').addEventListener('click', (ev) => { if (ev.target.closest('button')) toolsMenu.open = false; });
document.addEventListener('click', (ev) => { if (toolsMenu.open && !toolsMenu.contains(ev.target)) toolsMenu.open = false; });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && toolsMenu.open) { toolsMenu.open = false; toolsMenu.querySelector('summary').focus(); } });

// Equivalente a "mfs ps" / "mfs kill". Cada fila dice a quién pertenece el proceso (servidor: /api/ps):
// "repo · acción" si es de un job de este panel (por su grupo de procesos o por el puerto del repo).
let psData = new Map();
const psOwner = (p) => p.self ? 'este panel'
  : p.panel ? `panel mfs :${p.panel.port}`
  : p.owner ? `${p.owner.repo}${p.owner.action ? ' · ' + p.owner.action : ''}`
  : '—';
const psPorts = (p) => (p.ports || []).map((x) => ':' + x).join(' ');
// Orden: lo de este panel (por repo), lo que tiene puertos, el resto y, al final, los paneles
const psRank = (p) => (p.self || p.panel ? 3 : p.owner ? 0 : (p.ports || []).length ? 1 : 2);

async function loadPs() {
  try {
    const { processes } = await api('/api/ps');
    psData = new Map(processes.map((p) => [p.pid, p]));
    const list = $('#psList'); list.textContent = '';
    if (!processes.length) { list.textContent = 'No hay procesos de Node en ejecución.'; return; }
    const sorted = [...processes].sort((a, b) => psRank(a) - psRank(b)
      || (a.owner?.repo || '').localeCompare(b.owner?.repo || '') || a.pid - b.pid);
    list.append(el('div', { class: 'ps-row ps-head' }, el('span', {}), el('span', {}, 'PID'), el('span', {}, 'Pertenece a'),
      el('span', {}, 'Puertos'), el('span', {}, 'Memoria'), el('span', {}, 'Comando')));
    for (const p of sorted) {
      const protectedProc = p.self || !!p.panel;
      const box = el('input', { type: 'checkbox', value: String(p.pid), ...(protectedProc ? { disabled: '' } : {}) });
      const how = p.owner ? (p.owner.via === 'puerto' ? 'Por el puerto del repo en este panel' : 'Lanzado por este panel') : '';
      const cmd = p.panel ? p.panel.workDir : (p.command || '');
      list.append(el('label', { class: 'ps-row' + (protectedProc ? ' ps-protected' : '') }, box,
        el('span', { class: 'ps-pid' }, String(p.pid)),
        el('span', { class: p.owner ? 'ps-owner' : 'ps-muted', title: how }, psOwner(p)),
        el('span', { class: 'ps-ports' }, psPorts(p) || '—'),
        el('span', { class: 'ps-muted' }, p.memory || ''),
        el('span', { class: 'ps-cmd ps-muted', title: cmd }, cmd)));
    }
  } catch (e) { $('#psList').textContent = e.message; }
}
const psBoxes = () => [...$('#psList').querySelectorAll('input[type=checkbox]:not(:disabled)')];
$('#psBtn').onclick = () => { $('#psDialog').showModal(); loadPs(); };
$('#psRefresh').onclick = loadPs;
$('#psClose').onclick = () => $('#psDialog').close();
$('#psSelectAll').onclick = () => {
  const boxes = psBoxes(); const all = boxes.every((b) => b.checked);
  boxes.forEach((b) => { b.checked = !all; });
};
$('#killNode').onclick = async () => {
  const pids = psBoxes().filter((b) => b.checked).map((b) => Number(b.value));
  if (!pids.length) return toast('Marca al menos un proceso');
  const lines = pids.map((pid) => {
    const p = psData.get(pid) || { pid };
    return `  PID ${pid} · ${psOwner(p)}${psPorts(p) ? ' · ' + psPorts(p) : ''}`;
  });
  const unknown = pids.filter((pid) => !psData.get(pid)?.owner).length;
  const ok = await ask({
    title: 'Matar procesos Node',
    message: `Se terminarán ${pids.length} proceso(s) de Node:\n\n${lines.join('\n')}`
      + (unknown ? `\n\n${unknown} de ellos no se sabe a qué pertenecen (iniciados fuera de este panel): revisa su puerto y su comando.` : ''),
    okText: 'Matar seleccionados',
    danger: true,
  });
  if (!ok) return;
  try {
    const r = await api('/api/kill-node', { method: 'POST', body: JSON.stringify({ pids }) });
    toast(`${r.killed} proceso(s) de Node terminados`); setTimeout(loadPs, 800);
  } catch (e) { toast(e.message); }
};

// Doctor: el mismo "mfs doctor" de la terminal, coloreado por nivel
const DOCTOR_CLASS = { '[OK]': 'ok', '[AVISO]': 'warn', '[FALLO]': 'fail', '[INFO]': 'info' };
async function loadDoctor() {
  const list = $('#doctorList');
  list.textContent = 'Revisando el entorno…';
  try {
    const { lines, code } = await api('/api/doctor');
    list.replaceChildren(...lines.map((l) => el('div', { class: 'doctor-line ' + (DOCTOR_CLASS[(l.match(/^\[\w+\]/) || [''])[0]] || '') }, l)));
    $('#doctorState').textContent = code === 0 ? 'sin fallos' : 'hay fallos';
    $('#doctorState').classList.toggle('warn', code !== 0);
  } catch (e) { list.textContent = e.message; }
}
$('#doctorBtn').onclick = () => { $('#doctorDialog').showModal(); loadDoctor(); };
$('#doctorRefresh').onclick = loadDoctor;
$('#doctorClose').onclick = () => $('#doctorDialog').close();

// "Guía" (equivalente a mfs help) está en guide.js

// Codificador Base64 UTF-8, sin ejecutar comandos de shell ni enviar los datos al servidor.
let codecOutputAvailable = false;
function encodeBase64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
function decodeBase64Utf8(value) {
  const compact = value.replace(/\s/g, '');
  if (!compact) return '';
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) throw new Error('La entrada no tiene el formato Base64 estándar.');
  const firstPadding = compact.indexOf('=');
  const dataLength = firstPadding < 0 ? compact.length : firstPadding;
  const padding = compact.length - dataLength;
  if (dataLength % 4 === 1 || (padding && (compact.length % 4 !== 0 || (padding === 1 && dataLength % 4 !== 3) || (padding === 2 && dataLength % 4 !== 2)))) {
    throw new Error('La longitud o el relleno de la cadena Base64 no son válidos.');
  }
  const padded = compact + '='.repeat((4 - compact.length % 4) % 4);
  let binary;
  try { binary = atob(padded); }
  catch { throw new Error('No se pudo decodificar la cadena Base64.'); }
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('El contenido decodificado no es texto UTF-8 válido.'); }
}
function codecStatus(message, error = false) {
  const status = $('#codecStatus');
  status.textContent = message;
  status.classList.toggle('error', error);
}
// Formatea un JSON pegado tal cual (sin Base64). Tolera lo típico de la consola:
// JSON escapado como cadena ("{\"a\":1}") y texto antes o después ("respuesta: {...}").
function formatJsonText(input) {
  const text = input.replace(/^﻿/, '').trim();
  if (!text) throw new Error('Pega un JSON en la entrada.');
  const notes = [];
  let value;
  try { value = JSON.parse(text); } catch (e) {
    const start = text.search(/[[{]/);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    try {
      if (start < 0 || end <= start) throw e;
      value = JSON.parse(text.slice(start, end + 1));
      notes.push('se ignoró el texto antes o después del JSON');
    } catch { throw new Error(`No es JSON válido: ${e.message}`); }
  }
  // JSON que llega como cadena escapada: se vuelve a leer (hasta 3 niveles)
  for (let i = 0; i < 3 && typeof value === 'string' && /^\s*[[{]/.test(value); i++) {
    try { value = JSON.parse(value); if (!notes.includes('venía escapado como texto')) notes.push('venía escapado como texto'); } catch { break; }
  }
  return { result: JSON.stringify(value, null, 2), notes };
}

function transformCodec(mode) {
  try {
    const input = $('#codecInput').value;
    let result;
    if (mode === 'formatJson') {
      const f = formatJsonText(input);
      result = f.result;
      codecStatus('JSON formateado' + (f.notes.length ? ` (${f.notes.join('; ')})` : '') + '.');
    } else if (mode === 'encode') {
      result = encodeBase64Utf8(input);
      codecStatus('Texto codificado en Base64.');
    } else {
      const decoded = decodeBase64Utf8(input);
      if (mode === 'decodeJson') {
        try { result = JSON.stringify(JSON.parse(decoded), null, 2); }
        catch (e) { throw new Error(`El contenido decodificado no es JSON válido: ${e.message}`); }
        codecStatus('JSON decodificado y formateado.');
      } else {
        result = decoded;
        codecStatus('Texto decodificado.');
      }
    }
    $('#codecOutput').value = result;
    codecOutputAvailable = true;
    $('#codecCopy').disabled = $('#codecSwap').disabled = false;
  } catch (e) {
    $('#codecOutput').value = '';
    codecOutputAvailable = false;
    $('#codecCopy').disabled = $('#codecSwap').disabled = true;
    codecStatus(e.message, true);
  }
}
document.querySelectorAll('[data-codec-action]').forEach((button) => {
  button.addEventListener('click', () => transformCodec(button.dataset.codecAction));
});
$('#codecBtn').onclick = () => { $('#codecDialog').showModal(); $('#codecInput').focus(); };
$('#codecClose').onclick = () => $('#codecDialog').close();
$('#codecInput').oninput = () => {
  $('#codecOutput').value = '';
  codecOutputAvailable = false;
  $('#codecCopy').disabled = $('#codecSwap').disabled = true;
  codecStatus('');
};
$('#codecClear').onclick = () => {
  $('#codecInput').value = $('#codecOutput').value = '';
  codecOutputAvailable = false;
  $('#codecCopy').disabled = $('#codecSwap').disabled = true;
  codecStatus('');
  $('#codecInput').focus();
};
$('#codecSwap').onclick = () => {
  if (!codecOutputAvailable) return;
  $('#codecInput').value = $('#codecOutput').value;
  $('#codecOutput').value = '';
  codecOutputAvailable = false;
  $('#codecCopy').disabled = $('#codecSwap').disabled = true;
  codecStatus('Resultado pasado a la entrada.');
  $('#codecInput').focus();
};
$('#codecCopy').onclick = async () => {
  if (!codecOutputAvailable) return;
  try {
    await navigator.clipboard.writeText($('#codecOutput').value);
    codecStatus('Resultado copiado.');
  } catch {
    const output = $('#codecOutput'); output.focus(); output.select();
    const copied = document.execCommand('copy');
    codecStatus(copied ? 'Resultado copiado.' : 'No se pudo copiar; selecciona y copia el resultado manualmente.', !copied);
  }
};
