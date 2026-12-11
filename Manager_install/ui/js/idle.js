// Aviso de inactividad: tras N minutos sin mover el ratón ni teclear (30 por defecto, configurable en la
// tarjeta de LAUNCH PAD → Inactividad) muestra una taza de café y uno de IDLE_MESSAGES. Se cierra al hacer clic fuera
// de la tarjeta o con Esc. Sin sondeos: un único setTimeout que se reprograma.
//
// Pausa activa (LAUNCH PAD → Pausas activas): cada N minutos FIJOS, toque o no el ratón (puede haber una llamada),
// la MISMA tarjeta muestra una sugerencia de BREAK_MESSAGES. Nunca hay dos avisos a la vez: si la pausa vence con el
// aviso de inactividad abierto, la tarjeta pasa a modo pausa. Otro setTimeout, sin escuchadores nuevos.
import { workProgress } from './workday.js';

const KEY = 'mfs.idleMinutes';
const DEFAULT_MINUTES = 30;
const BREAK_KEY = 'mfs.breakMinutes';          // 0 = desactivadas (por defecto)
const BREAK_ONLY_KEY = 'mfs.breakWorkdayOnly'; // '0' = también fuera de la jornada
const BREAK_LAST_KEY = 'mfs.breakLast';        // ms de la última pausa (o del inicio de la cuenta)
const SNOOZE_MS = 10 * 60000;

// ¿Toca la pausa? minutes <= 0 = desactivadas. Pura, para los tests.
export function breakDue(now, last, minutes) {
  return minutes > 0 && Number.isFinite(last) && now - last >= minutes * 60000;
}
// Milisegundos hasta la próxima pausa (Infinity si están desactivadas; sin last, cuenta desde ahora). Pura.
export function breakWait(now, last, minutes) {
  if (!(minutes > 0)) return Infinity;
  const from = Number.isFinite(last) ? last : now;
  return Math.max(0, from + minutes * 60000 - now);
}

// Sugerencias de la pausa activa (mismo formato que IDLE_MESSAGES; rotan sin repetir con pickIdleMessage)
export const BREAK_MESSAGES = [
  { l1: 'PAUSA ACTIVA', big: '20·20·20', l2: 'MIRA ALGO LEJANO', l3: 'a 6 metros, durante 20 segundos' },
  { l1: 'PAUSA ACTIVA', big: '↻', l2: 'CUELLO Y HOMBROS', l3: 'gira despacio y estira 30 segundos' },
  { l1: 'PAUSA ACTIVA', big: '2 min', l2: 'LEVÁNTATE Y CAMINA', l3: 'el código sigue aquí' },
  { l1: 'PAUSA ACTIVA', big: 'H₂O', l2: 'UN VASO DE AGUA', l3: 'npm install hidratación' },
  { l1: 'PAUSA ACTIVA', big: '✋', l2: 'MUÑECAS Y DEDOS', l3: 'abre, cierra y estira las manos' },
  { l1: 'PAUSA ACTIVA', big: '4·4·4', l2: 'RESPIRA', l3: 'inhala 4 s · mantén 4 s · exhala 4 s' },
];

// ¿Ya pasó el tiempo de inactividad? minutes <= 0 = desactivado. Pura, para los tests.
export function isIdle(last, now, minutes) {
  return minutes > 0 && now - last >= minutes * 60000;
}

// Mensajes del aviso: rotan en cada aparición (sin repetir el anterior). big = la palabra/número grande.
export const IDLE_MESSAGES = [
  { l1: 'ERROR', big: '404', l2: 'HUMAN NOT FOUND', l3: 'SORRY!' },
  { l1: 'SESIÓN EN PAUSA', big: 'AFK', l2: 'HUMANO FUERA DEL TECLADO', l3: 'vuelve cuando quieras' },
  { l1: 'fatal: timeout', big: '408', l2: 'HUMAN DID NOT RESPOND', l3: 'try: git pull coffee' },
  { l1: 'PROCESO EN SEGUNDO PLANO', big: 'Zzz', l2: 'CTRL+Z LA SIESTA', l3: 'sigue cuando quieras' },
];

// Índice de un mensaje distinto del anterior (si hay más de uno). Pura, para los tests.
export function pickIdleMessage(prevIndex = -1, rand = Math.random, count = IDLE_MESSAGES.length) {
  if (count <= 1) return 0;
  const valid = prevIndex >= 0 && prevIndex < count;
  const i = Math.min(count - (valid ? 2 : 1), Math.floor(rand() * (count - (valid ? 1 : 0))));
  return valid && i >= prevIndex ? i + 1 : i; // se salta el anterior
}

export function idleMinutes() {
  const raw = localStorage.getItem(KEY);
  const n = raw === null ? DEFAULT_MINUTES : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_MINUTES; // acepta decimales (útil para probar)
}

// Lo que sigue usa el DOM: solo se ejecuta en el navegador (los tests importan solo isIdle)
if (typeof document !== 'undefined') {
  const overlay = document.querySelector('#idleOverlay');
  const card = document.querySelector('#idleCard');
  const select = document.querySelector('#idleMinutes');
  let lastActivity = Date.now();
  let timer = null;
  let returnFocus = null;
  let lastMessage = -1;

  const visible = () => !overlay.hidden;

  function fillMessage() {
    lastMessage = pickIdleMessage(lastMessage);
    const m = IDLE_MESSAGES[lastMessage];
    document.querySelector('#idleL1').textContent = m.l1;
    document.querySelector('#idleBig').textContent = m.big;
    document.querySelector('#idleL2').textContent = m.l2;
    document.querySelector('#idleL3').textContent = m.l3;
    card.setAttribute('aria-label', `Aviso de inactividad: ${m.l2}`);
  }

  function show() {
    if (visible()) return;
    fillMessage();
    returnFocus = document.activeElement;
    overlay.hidden = false;
    card.focus();
  }
  function hide() {
    overlay.hidden = true;
    lastActivity = Date.now();
    schedule();
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    if (breakWaiting) { breakWaiting = false; setTimeout(presentBreak, 400); } // la pausa esperaba a que volvieras
  }

  // ── Pausa activa: aviso lateral no modal (#breakCard) ──
  const breakCard = document.querySelector('#breakCard');
  let lastBreakMessage = -1;
  let breakTimer = null;
  let breakWaiting = false; // vencida, esperando a que se cierre un diálogo o el aviso de inactividad
  const breakShown = () => !breakCard.hidden;
  const elapsedMin = () => Math.max(1, Math.round((Date.now() - breakLast()) / 60000));

  // Muestra (o actualiza) el aviso lateral. No roba el foco. Si hay un diálogo modal abierto (todo lo de fuera
  // queda inerte) o el aviso de inactividad, espera a que se cierre: un solo evento "close", sin sondeo.
  function presentBreak() {
    if (!breakMinutes()) return;
    if (visible()) { breakWaiting = true; return; }
    const dialog = document.querySelector('dialog[open]');
    if (dialog) {
      if (!breakWaiting) {
        breakWaiting = true;
        dialog.addEventListener('close', () => { breakWaiting = false; setTimeout(presentBreak, 400); }, { once: true });
      }
      return;
    }
    if (!breakShown()) {
      lastBreakMessage = pickIdleMessage(lastBreakMessage, Math.random, BREAK_MESSAGES.length);
      const m = BREAK_MESSAGES[lastBreakMessage];
      document.querySelector('#breakBig').textContent = m.big;
      document.querySelector('#breakL2').textContent = m.l2;
      document.querySelector('#breakL3').textContent = m.l3;
      breakCard.setAttribute('aria-label', `Pausa activa: ${m.l2}, ${m.l3}`);
      breakCard.hidden = false;
    }
    document.querySelector('#breakMeta').textContent = `llevas ${elapsedMin()} min`;
  }
  function closeBreak(nextLast) {
    localStorage.setItem(BREAK_LAST_KEY, String(nextLast));
    lastBreakNotify = 0;
    breakCard.hidden = true;
    breakWaiting = false;
    scheduleBreak();
  }

  // ── Pausa activa: intervalo fijo desde la última pausa ──
  // Sin preferencia guardada: desactivadas
  const breakMinutes = () => { const n = Number(localStorage.getItem(BREAK_KEY) || 0); return Number.isFinite(n) && n > 0 ? n : 0; };
  const breakLast = () => {
    let last = Number(localStorage.getItem(BREAK_LAST_KEY));
    // Valor inválido o absurdo (más allá de lo que puede adelantarla Posponer): la cuenta empieza ahora
    if (!Number.isFinite(last) || last <= 0 || last > Date.now() + SNOOZE_MS) { last = Date.now(); localStorage.setItem(BREAK_LAST_KEY, String(last)); }
    return last;
  };
  // Fuera de la jornada configurada (antes o después) no se avisa; con la jornada desactivada, siempre
  function outsideWorkday() {
    if (localStorage.getItem(BREAK_ONLY_KEY) === '0') return false;
    const start = /^\d{2}:\d{2}$/.test(localStorage.getItem('mfs.workStart') || '') ? localStorage.getItem('mfs.workStart') : '09:00';
    const raw = localStorage.getItem('mfs.workHours');
    const state = workProgress(new Date(), start, raw === null ? 8 : Number(raw)).state;
    return state === 'before' || state === 'after';
  }
  function scheduleBreak() {
    clearTimeout(breakTimer);
    const minutes = breakMinutes();
    if (!minutes) return;
    breakTimer = setTimeout(checkBreak, Math.min(breakWait(Date.now(), breakLast(), minutes), 2 ** 31 - 1) + 50);
  }
  function checkBreak() {
    const minutes = breakMinutes();
    if (!minutes) return;
    if (!breakDue(Date.now(), breakLast(), minutes)) return scheduleBreak();
    // Ya avisada (a la vista o esperando un diálogo): se actualiza el tiempo; nunca se apilan avisos.
    // Si sigues fuera del panel, la notificación se repite como mucho cada SNOOZE_MS.
    if (breakShown() || breakWaiting) {
      presentBreak();
      if (Date.now() - lastBreakNotify >= SNOOZE_MS) notifyBreak();
      return;
    }
    if (outsideWorkday()) { localStorage.setItem(BREAK_LAST_KEY, String(Date.now())); return scheduleBreak(); } // se salta esta vuelta
    presentBreak();
    notifyBreak();
  }
  // Con el panel en segundo plano y Avisos activado, también notificación del sistema. Se queda en pantalla
  // hasta atenderla (requireInteraction) y, con el mismo tag, vuelve a mostrarse en cada pausa (renotify).
  let lastBreakNotify = 0;
  function notifyBreak() {
    const m = BREAK_MESSAGES[Math.max(0, lastBreakMessage)];
    import('./notify.js').then((n) => {
      const shown = n.notifyAway(`Pausa activa · llevas ${elapsedMin()} min`,
        `${m.l2[0]}${m.l2.slice(1).toLowerCase()}: ${m.l3}`,
        { tag: 'mfs-break', requireInteraction: true, onClick: () => { if (breakShown()) document.querySelector('#breakDone').focus(); } });
      if (shown) lastBreakNotify = Date.now();
    });
  }
  // Latido del servidor (stream.js, cada 25 s): los timers largos se congelan en pestañas ocultas; el SSE no
  document.addEventListener('mfs:tick', () => checkBreak());
  document.querySelector('#breakDone').addEventListener('click', () => closeBreak(Date.now()));
  // Posponer: la próxima pausa dentro de 10 min (se retrasa la marca de la última pausa)
  document.querySelector('#breakSnooze').addEventListener('click', () => closeBreak(Date.now() - breakMinutes() * 60000 + SNOOZE_MS));

  // Programa (o reprograma) la comprobación para cuando se cumpla el tiempo desde la última actividad
  function schedule() {
    clearTimeout(timer);
    const minutes = idleMinutes();
    if (minutes <= 0 || visible()) return;
    const wait = Math.max(0, lastActivity + minutes * 60000 - Date.now());
    timer = setTimeout(check, wait + 50);
  }
  function check() {
    if (isIdle(lastActivity, Date.now(), idleMinutes())) show();
    else schedule(); // hubo actividad: queda tiempo
  }

  // Actividad: solo actualiza la marca de tiempo (barato); mientras el aviso está visible no lo cierra
  const onActivity = () => { if (!visible()) lastActivity = Date.now(); };
  for (const ev of ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart']) {
    document.addEventListener(ev, onActivity, { passive: true, capture: true });
  }
  // Al volver a la pestaña (los navegadores ralentizan los timers en segundo plano)
  const onReturn = () => { if (document.visibilityState === 'visible') { check(); checkBreak(); } };
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);

  // Cierre: clic fuera de la tarjeta o Esc; los clics dentro de la tarjeta no lo cierran
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay) hide(); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && visible()) { ev.preventDefault(); ev.stopPropagation(); hide(); }
  }, true);

  // Selector en la tarjeta de LAUNCH PAD
  select.value = String(idleMinutes());
  select.addEventListener('change', () => {
    localStorage.setItem(KEY, select.value);
    lastActivity = Date.now();
    schedule();
  });

  // Pausas activas: al elegir intervalo la cuenta empieza ahora
  const breakSelect = document.querySelector('#breakMinutes');
  const breakOnly = document.querySelector('#breakWorkdayOnly');
  breakSelect.value = String(breakMinutes());
  // Valor guardado que ya no está en la lista (p. ej. el "1 min" de pruebas): se trata como desactivado y se borra
  if (!breakSelect.value) { breakSelect.value = '0'; localStorage.removeItem(BREAK_KEY); }
  breakOnly.checked = localStorage.getItem(BREAK_ONLY_KEY) !== '0';
  // Pausas activadas sin Avisos: en segundo plano no llegarían. Se indica bajo el selector.
  const breakHint = document.querySelector('#breakNotifyHint');
  const updateBreakHint = () => {
    const notifyOn = localStorage.getItem('mfs.notify') === '1' && 'Notification' in window && Notification.permission === 'granted';
    breakHint.hidden = !breakMinutes() || notifyOn;
  };
  document.addEventListener('mfs:notify-pref', updateBreakHint);
  updateBreakHint();
  breakSelect.addEventListener('change', () => {
    localStorage.setItem(BREAK_KEY, breakSelect.value);
    localStorage.setItem(BREAK_LAST_KEY, String(Date.now()));
    updateBreakHint();
    scheduleBreak();
  });
  breakOnly.addEventListener('change', () => localStorage.setItem(BREAK_ONLY_KEY, breakOnly.checked ? '1' : '0'));

  schedule();
  scheduleBreak();
}
