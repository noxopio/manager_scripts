// Memoria por repo: se abre al pulsar la píldora "N comandos en ejecución" (#matrixStatus).
// Una medición al abrir y otra con ↻ (servidor: /api/repo-usage, los mismos datos de "Procesos Node"
// agrupados por repo); nunca se mide en segundo plano.
import { $, el, api, state } from './core.js';
import { elapsedText } from './time.js';

const mb = (kb) => (kb >= 1024 * 1024 ? `${(kb / 1024 / 1024).toFixed(1)} GB` : `${Math.round(kb / 1024)} MB`);
const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;

function row({ name, sub, kb, max, total, aside = false }) {
  const pct = total ? Math.round((kb / total) * 100) : 0;
  return el('div', { class: 'mem-row' + (aside ? ' mem-aside' : '') },
    el('span', { class: 'mem-name', title: name }, name, sub ? el('small', {}, sub) : null),
    el('span', { class: 'mem-bar', title: `${pct} % del total` }, el('i', { style: `width:${max ? (kb / max) * 100 : 0}%` })),
    el('span', { class: 'mem-mb' }, mb(kb)),
    el('span', { class: 'mem-pct' }, `${pct}%`));
}

async function loadUsage() {
  const list = $('#memList');
  list.textContent = 'Midiendo…';
  try {
    const u = await api('/api/repo-usage');
    const max = Math.max(1, ...u.repos.map((r) => r.memKB), u.panels.memKB, u.other.memKB);
    const reposKB = u.repos.reduce((n, r) => n + r.memKB, 0);
    $('#memTotal').textContent = `repos: ${mb(reposKB)} · total node: ${mb(u.totalKB)}`;
    const rows = u.repos.map((r) => {
      const repo = state.repos.find((x) => x.name === r.repo);
      const since = repo ? elapsedText(repo) : '';
      const sub = [r.action, plural(r.processes, 'proceso'), r.ports.length ? r.ports.map((p) => ':' + p).join(' ') : null, since || null]
        .filter(Boolean).join(' · ');
      return row({ name: r.repo, sub, kb: r.memKB, max, total: u.totalKB });
    });
    if (!rows.length) rows.push(el('div', { class: 'muted' }, 'Ningún proceso node pertenece a un repo de este panel ahora mismo.'));
    const aside = [];
    if (u.other.processes) aside.push(row({ name: 'Sin dueño', sub: `${plural(u.other.processes, 'proceso')} ${u.other.processes === 1 ? 'iniciado' : 'iniciados'} fuera de este panel`, kb: u.other.memKB, max, total: u.totalKB, aside: true }));
    if (u.panels.processes) aside.push(row({ name: 'Paneles mfs', sub: `${plural(u.panels.processes, 'panel')} (este incluido)`, kb: u.panels.memKB, max, total: u.totalKB, aside: true }));
    list.replaceChildren(...rows, ...(aside.length ? [el('div', { class: 'mem-sep' }), ...aside] : []));
  } catch (e) { list.textContent = e.message; }
}

$('#matrixStatus').onclick = () => { $('#memDialog').showModal(); loadUsage(); };
$('#memRefresh').onclick = loadUsage;
$('#memClose').onclick = () => $('#memDialog').close();
$('#memPs').onclick = () => { $('#memDialog').close(); $('#psBtn').click(); };
