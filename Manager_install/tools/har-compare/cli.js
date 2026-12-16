#!/usr/bin/env node
'use strict';
// Uso: node cli.js dev.har pp.har [--names dev,pp] [--ignore ignore.json] [--out reporte.md] [--all]
// Código de salida: 0 sin cambios · 1 hay cambios · 2 error de lectura / argumentos
const fs = require('fs');
const path = require('path');
const { loadHar, loadJsonSet, compareHars } = require('./har-compare');

function parseJsonFile(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  try { return JSON.parse(text); } catch (err) { throw new Error(`${file}: no es JSON válido (${err.message})`); }
}

// Carpeta con .har → se unen (emparejado por URL) · carpeta con .json → emparejados por nombre de archivo
// Archivo HAR → loadHar · otro archivo JSON → una respuesta
function loadInput(p, loadOpts = {}) {
  if (!fs.existsSync(p)) throw new Error(`no existe: ${p}`);
  if (fs.statSync(p).isDirectory()) {
    const names = fs.readdirSync(p).sort();
    const hars = names.filter((f) => f.toLowerCase().endsWith('.har'));
    const files = names.filter((f) => f.toLowerCase().endsWith('.json'));
    if (hars.length && files.length) throw new Error(`${p}: la carpeta mezcla .har y .json; deja solo un tipo`);
    if (hars.length) {
      const entries = [];
      for (const f of hars) {
        const har = parseJsonFile(path.join(p, f));
        if (!Array.isArray(har?.log?.entries)) throw new Error(`${path.join(p, f)}: no parece un HAR (falta log.entries)`);
        entries.push(...har.log.entries);
      }
      return { kind: 'har', data: loadHar({ log: { entries } }, loadOpts) };
    }
    if (!files.length) throw new Error(`${p}: la carpeta no tiene archivos .har ni .json`);
    return { kind: 'json', data: loadJsonSet(files.map((f) => ({ key: f.replace(/\.json$/i, ''), value: parseJsonFile(path.join(p, f)) }))) };
  }
  const value = parseJsonFile(p);
  if (Array.isArray(value?.log?.entries)) return { kind: 'har', data: loadHar(value, loadOpts) };
  return { kind: 'json', data: loadJsonSet([{ key: 'respuesta', value }]) };
}

function parseArgs(argv) {
  const args = { files: [], names: null, ignore: null, renames: null, out: null, autoOut: false, all: false, strict: false, stripPrefixes: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--names') args.names = argv[++i];
    else if (a === '--strict') args.strict = true;
    else if (a === '--strip-prefix') args.stripPrefixes = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--ignore') args.ignore = argv[++i];
    else if (a === '--renames') args.renames = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--all') args.all = true;
    else if (a === '--auto-out') args.autoOut = true; // mfs har: sin --out, el detalle va a har-<A>-vs-<B>.md en la carpeta actual
    else if (a === '-h' || a === '--help') args.help = true;
    else args.files.push(a);
  }
  return args;
}

// mfs har exporta MFS_HAR=1: la ayuda muestra el comando con el que se llamó
const CMD = (process.env.MFS_HAR ? 'mfs har' : 'node cli.js').padEnd(11);
const USAGE = `Compara la ESTRUCTURA (campos, tipos y subtipos; nunca valores) de peticiones y respuestas JSON de dos ambientes.

  ${CMD} <a.har> <b.har> [opciones]      dos HAR exportados del navegador
  ${CMD} <a.json> <b.json> [opciones]    una respuesta frente a otra
  ${CMD} <carpetaA> <carpetaB> [opciones] con .har: se unen los HAR de cada carpeta (por URL)
                                               con .json: emparejados por nombre de archivo

  --names dev,pp        nombres de los ambientes en el informe (por defecto, los de los archivos)
  --ignore ignore.json  rutas a ignorar: ["$.meta.timestamp", "*.updatedAt", "$.debug.*"]
  --renames renames.json mapeo OPCIONAL de renombres confirmados por ruta JSON
  --out reporte.md      escribe el detalle en Markdown
  --auto-out            sin --out, guarda el detalle en har-<A>-vs-<B>.md (lo usa mfs har)
  --all                 en consola, lista también los endpoints sin cambios
  --strict              los hallazgos "revisar" (subtipo, entero/decimal, presencia, null) cuentan como cambio
  --strip-prefix /dev-api,/api  quita esos prefijos de ruta antes de emparejar endpoints`;

const C = process.stdout.isTTY && !process.env.NO_COLOR
  ? { red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` }
  : { red: (s) => s, green: (s) => s, yellow: (s) => s, dim: (s) => s, bold: (s) => s };

function counts(r) {
  const parts = [];
  if (r.removed.length) parts.push(C.red(`−${r.removed.length}`));
  if (r.added.length) parts.push(C.green(`+${r.added.length}`));
  if (r.typeChanged.length) parts.push(C.yellow(`~${r.typeChanged.length}`));
  if (r.renamed.length) parts.push(C.yellow(`⇄${r.renamed.length}`));
  const req = r.request ? r.request.removed.length + r.request.added.length + r.request.typeChanged.length + r.request.renamed.length : 0;
  if (req) parts.push(C.yellow(`req:${req}`));
  if (r.queryDiff) parts.push(C.yellow('query'));
  if (r.mimeDiff) parts.push(C.yellow('mime'));
  if (r.statusDiff) parts.push(C.yellow(`status ${r.statusDiff.a}→${r.statusDiff.b}`));
  const rev = r.review.length + (r.request ? r.request.review.length : 0);
  if (rev) parts.push(C.dim(`revisar:${rev}`));
  if (r.nullWarn.length) parts.push(C.dim(`null:${r.nullWarn.length}`));
  return parts.join(' ');
}

const renameNote = (x) => (x.typeChange ? ` · tipo ${x.typeChange}` : '');

const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
const kids = (x) => (x.children ? ` (con ${plural(x.children, 'campo')})` : '');

// Consola: una línea por campo cambiado bajo cada endpoint (los avisos de null quedan en el reporte)
function fieldRows(d, prefix = '') {
  return [
    ...d.removed.map((x) => [prefix + C.red('−'), x.path, x.types + kids(x)]),
    ...d.typeChanged.map((x) => [prefix + C.yellow('~'), x.path, `${x.a} → ${x.b}`]),
    ...d.renamed.map((x) => [prefix + C.yellow('⇄'), `${x.from} → ${x.to}`, `${x.types}${renameNote(x)} · ${x.detection} · confianza heurística ${x.confidence}%`]),
    ...d.added.map((x) => [prefix + C.green('+'), x.path, x.types + kids(x)]),
    ...d.review.map((x) => [prefix + C.dim('△'), x.path, `${x.kind}: ${x.a} → ${x.b} · revisar`]),
  ];
}

function details(r, A, B) {
  const rows = [...fieldRows(r), ...(r.request ? fieldRows(r.request, 'req ') : [])];
  if (r.queryDiff) rows.push([C.yellow('?q'), 'query', `${r.queryDiff.removed.map((q) => '−' + q).join(' ')} ${r.queryDiff.added.map((q) => '+' + q).join(' ')}`.trim() + ` (${B}: ${r.queryDiff.keyB})`]);
  if (r.mimeDiff) rows.push([C.yellow('ct'), 'Content-Type', `${r.mimeDiff.a} → ${r.mimeDiff.b}`]);
  // Ancho visible (sin códigos ANSI) para alinear
  const vis = (s) => s.replace(/\x1b\[\d+m/g, '');
  const w = Math.max(0, ...rows.map((x) => x[1].length)), sw = Math.max(0, ...rows.map((x) => vis(x[0]).length));
  const out = rows.map(([s, p, t]) => `    ${s}${' '.repeat(sw - vis(s).length)} ${p.padEnd(w)}  ${C.dim(t)}`);
  for (const x of [...(r.suggestions || []), ...(r.request?.suggestions || [])]) out.push(C.yellow(`    ? ${x.from} → ${x.to} (${x.confidence}%; ${x.reason}; no confirmado)`));
  if (r.skipped) out.push(C.dim(`    campos sin comparar: ${r.fromErrors.a ? A : B} solo tiene respuestas de error`));
  return out;
}

// Avisos que no son cambios: null en un lado, y campos que no se pudieron comparar porque en el otro
// ambiente su contenedor venía null o como array vacío
function pushWarnings(L, r, A, B) {
  if (r.nullWarn.length) {
    L.push('', '<details><summary>Avisos: null en un lado (suele ser un dato, no un cambio de estructura)</summary>', '');
    for (const x of r.nullWarn) L.push(`- \`${x.path}\` ${A}: _${x.a}_ · ${B}: _${x.b}_`);
    L.push('', '</details>');
  }
  if (r.notes.length) {
    L.push('', `<details><summary>${plural(r.notes.length, 'campo')} sin comparar (en el otro ambiente venía null o un array vacío)</summary>`, '');
    for (const x of r.notes) L.push(`- \`${x.path}\` solo en ${x.side === 'B' ? A : B} (en ${x.side === 'B' ? B : A}: ${x.why})`);
    L.push('', '</details>');
  }
}

function markdown(report, A, B) {
  const { results, summary } = report;
  const L = [];
  L.push(`# Comparación de estructura: ${A} vs ${B}`, '');
  L.push(`- Endpoints comparados: **${summary.compared}** · con cambios: **${summary.withChanges}**`);
  L.push(`- Solo en ${A}: **${summary.onlyA}** · solo en ${B}: **${summary.onlyB}**`);
  const totals = results.filter((r) => !r.only).reduce((acc, r) => {
    for (const key of ['removed', 'added', 'renamed', 'typeChanged']) acc[key] += r[key].length;
    return acc;
  }, { removed: 0, added: 0, renamed: 0, typeChanged: 0 });
  L.push(`- **Campos eliminados: ${totals.removed}** · **agregados: ${totals.added}** · **posibles/confirmados renombres: ${totals.renamed}** · **cambios de tipo: ${totals.typeChanged}**`);
  L.push(`- Hallazgos a revisar (dependen de la muestra): **${summary.review}** · endpoints con partes no verificadas: **${summary.unverified}**${report.strict ? ' · modo estricto' : ''}`);
  for (const [name, s] of [[A, summary.statsA], [B, summary.statsB]]) {
    if (report.kind === 'json') { L.push(`- ${name}: ${plural(s.json, 'archivo')} JSON`); continue; }
    L.push(`- ${name}: ${s.entries} peticiones, ${s.json} respuestas JSON` + (s.noContent ? `, **${plural(s.noContent, "respuesta")} sin contenido** (¿HAR exportado sin contenido?)` : '') + (s.notJson ? `, ${s.notJson} no parseables` : ''));
  }
  L.push('', 'Leyenda: −quitado (está en ' + A + ', no en ' + B + ') · +añadido · ~tipo cambiado · ⇄renombre confirmado por mapeo o posible por heurística. Un posible renombre requiere validación.', '');

  const changed = results.filter((r) => !r.only && r.changes);
  if (changed.length) L.push('## Endpoints con cambios', '');
  for (const r of changed) {
    L.push(`### \`${r.key}\``, '');
    if (r.statusDiff) L.push(`- **Status:** ${A} ${r.statusDiff.a} → ${B} ${r.statusDiff.b}`);
    if (r.skipped) L.push(`- _Campos sin comparar: ${r.fromErrors.a ? A : B} solo tiene respuestas de error_`);
    else if (r.fromErrors.a || r.fromErrors.b) L.push(`- _Forma tomada de respuestas de error en ${[r.fromErrors.a && A, r.fromErrors.b && B].filter(Boolean).join(' y ')}_`);
    pushEndpointDetail(L, r, A, B);
    L.push('');
  }

  // Endpoints sin cambios pero con hallazgos "revisar" (sin --strict no cuentan como cambio)
  const reviewOnly = results.filter((r) => !r.only && !r.changes && (r.review.length || r.request.review.length));
  if (reviewOnly.length) {
    L.push('## Sin cambios de estructura, con puntos a revisar', '');
    for (const r of reviewOnly) { L.push(`### \`${r.key}\``); pushEndpointDetail(L, r, A, B); L.push(''); }
  }

  const onlyA = results.filter((r) => r.only === 'A'), onlyB = results.filter((r) => r.only === 'B');
  if (onlyA.length) L.push(`## Solo en ${A}`, '', ...onlyA.map((r) => `- \`${r.key}\``), '');
  if (onlyB.length) L.push(`## Solo en ${B}`, '', ...onlyB.map((r) => `- \`${r.key}\``), '');

  const warnOnly = results.filter((r) => !r.only && !r.changes && !reviewOnly.includes(r) && (r.nullWarn.length || r.notes.length));
  if (warnOnly.length) {
    L.push('## Sin cambios de estructura, con avisos', '');
    for (const r of warnOnly) { L.push(`### \`${r.key}\``); pushWarnings(L, r, A, B); L.push(''); }
  }
  const same = results.filter((r) => !r.only && !r.changes && !reviewOnly.includes(r) && !r.nullWarn.length && !r.notes.length);
  if (same.length) L.push('## Sin cambios', '', ...same.map((r) => `- \`${r.key}\``), '');

  // Lo que estas capturas no permiten afirmar: para saber dónde hace falta otra captura
  const unv = results.filter((r) => !r.only && r.unverified.length);
  if (unv.length) {
    L.push('## No verificado', '', 'Partes que estas capturas no permiten afirmar. Un "sin cambios" aquí es parcial.', '');
    const side = (s) => (s === 'A' ? A : s === 'B' ? B : 'ambos');
    for (const r of unv) L.push(`- \`${r.key}\`: ${r.unverified.map((u) => `${side(u.side)}: ${u.why}`).join(' · ')}`);
    L.push('');
  }
  return L.join('\n');
}

const esc = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function tableRows(d, label = '') {
  return [
    ...d.removed.map((x) => [label + 'Eliminado', x.path, '—', x.types + kids(x)]),
    ...d.added.map((x) => [label + 'Agregado', '—', x.path, x.types + kids(x)]),
    ...d.renamed.map((x) => [label + (x.typeChange ? 'Renombrado + tipo' : 'Renombrado'), x.from, x.to, `${x.types}${renameNote(x)}; ${x.detection}; ${x.confidence}% (estimación)`]),
    ...d.typeChanged.map((x) => [label + 'Cambio de tipo', x.path, x.path, `${x.a} → ${x.b}`]),
  ];
}

function pushEndpointDetail(L, r, A, B) {
  const rows = [...tableRows(r), ...tableRows(r.request, 'Request: ')];
  if (r.queryDiff) rows.push(['Query', r.key, r.queryDiff.keyB, `${r.queryDiff.removed.map((q) => '−' + q).join(' ')} ${r.queryDiff.added.map((q) => '+' + q).join(' ')}`.trim()]);
  if (r.mimeDiff) rows.push(['Content-Type', r.mimeDiff.a, r.mimeDiff.b, 'tipo de contenido de la respuesta']);
  if (rows.length) {
    L.push('', `| Cambio | ${A}: ruta anterior | ${B}: ruta nueva | Tipo / criterio |`, '|---|---|---|---|');
    for (const row of rows) L.push(`| ${row.map(esc).join(' | ')} |`);
  }
  const review = [...r.review.map((x) => ['', x]), ...r.request.review.map((x) => ['Request: ', x])];
  if (review.length) {
    L.push('', '**Revisar (depende de los datos de la muestra; no se comparan valores):**', '', `| Hallazgo | Ruta | ${A} | ${B} |`, '|---|---|---|---|');
    for (const [pre, x] of review) L.push(`| ${esc(pre + x.kind)} | ${esc(x.path)} | ${esc(x.a)} | ${esc(x.b)} |`);
  }
  const sugg = [...(r.suggestions || []), ...(r.request.suggestions || [])];
  if (sugg.length) {
    L.push('', '**Candidatos ambiguos (sin confirmar, permanecen como campos agregados/eliminados):**');
    for (const x of sugg) L.push(`- ? \`${x.from}\` → \`${x.to}\` (${x.confidence}%; ${x.reason})`);
  }
  pushWarnings(L, r, A, B);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.files.length !== 2) { console.log(USAGE); return process.exit(args.help ? 0 : 2); }
  const [fa, fb] = args.files;
  // Nombres por defecto: el del archivo; si coinciden (dev/user.json y pp/user.json), el de su carpeta
  const label = (f) => path.basename(f).replace(/\.(har|json)$/i, '');
  let [A, B] = args.names ? args.names.split(',') : [fa, fb].map(label);
  if (!args.names && A === B) [A, B] = [fa, fb].map((f) => path.basename(path.dirname(path.resolve(f))) || label(f));
  if (!args.out && args.autoOut) {
    const safe = (n) => String(n).replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
    args.out = `har-${safe(A)}-vs-${safe(B)}.md`;
  }

  let inA, inB, ignore = [];
  try {
    inA = loadInput(fa, { stripPrefixes: args.stripPrefixes });
    inB = loadInput(fb, { stripPrefixes: args.stripPrefixes });
    if (inA.kind !== inB.kind) throw new Error(`no se puede comparar un HAR con JSON sueltos (${fa}: ${inA.kind}, ${fb}: ${inB.kind})`);
    if (args.ignore) ignore = parseJsonFile(args.ignore);
    if (!Array.isArray(ignore) || ignore.some(x => typeof x !== "string")) throw new Error("--ignore requiere una lista JSON de rutas");
    if (args.renames) args.renameMap = parseJsonFile(args.renames);
    if (args.renameMap && (typeof args.renameMap !== "object" || Array.isArray(args.renameMap) || Object.values(args.renameMap).some((v) => typeof v !== "string"))) throw new Error("--renames requiere un objeto JSON de rutas origen a rutas destino");
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    return process.exit(2);
  }

  let report;
  try { report = compareHars(inA.data, inB.data, { ignore, renames: args.renameMap || {}, strict: args.strict }); }
  catch (err) { console.error(`[ERROR] ${err.message}`); return process.exit(2); }
  report.kind = inA.kind;
  report.strict = args.strict;
  const { results, summary } = report;

  // Consola: primero los cambios, luego solo-en-uno; los iguales solo con --all
  const changed = results.filter((r) => !r.only && r.changes);
  for (const r of changed) {
    console.log(`${C.red('✖')} ${r.key}  ${counts(r)}`);
    for (const line of details(r, A, B)) console.log(line);
  }
  // Sin cambios, pero con hallazgos que dependen de la muestra (solo cuentan como cambio con --strict)
  for (const r of results.filter((x) => !x.only && !x.changes && (x.review.length || x.request.review.length))) {
    console.log(`${C.dim('△')} ${r.key}  ${counts(r)}`);
    for (const line of details(r, A, B)) console.log(line);
  }
  for (const r of results.filter((x) => x.only)) console.log(`${C.yellow('◌')} ${r.key}  ${C.dim('solo en ' + (r.only === 'A' ? A : B))}`);
  if (args.all) for (const r of results.filter((x) => !x.only && !x.changes && !x.review.length && !x.request.review.length)) console.log(`${C.green('✔')} ${r.key}${r.nullWarn.length ? '  ' + C.dim('null:' + r.nullWarn.length) : ''}`);

  console.log('');
  console.log(C.bold(`${plural(summary.compared, 'endpoint')} comparado${summary.compared === 1 ? '' : 's'} · ${summary.withChanges} con cambios · ${summary.onlyA} solo en ${A} · ${summary.onlyB} solo en ${B}`));
  console.log(C.dim('−quitado +añadido ~tipo ⇄renombre △revisar · req = cuerpo de la petición (de ' + A + ' a ' + B + ')'));
  if (summary.unverified) console.log(C.yellow(`[no verificado] ${plural(summary.unverified, 'endpoint')} con partes que estas capturas no permiten afirmar (una sola muestra, sin cuerpo, solo errores…); detalle ${args.out ? 'en ' + args.out : 'con --out'}`));
  for (const [name, s] of [[A, summary.statsA], [B, summary.statsB]]) {
    if (s.noContent) console.log(C.yellow(`[aviso] ${name}: ${plural(s.noContent, "respuesta")} sin contenido en el HAR (expórtalo "with content")`));
  }

  if (args.out) {
    fs.writeFileSync(args.out, markdown(report, A, B), 'utf8');
    console.log(`Detalle: ${args.out}`);
  } else if (changed.length) {
    console.log(C.dim('Usa --out reporte.md para guardar el detalle, con avisos de null y campos sin comparar.'));
  }
  process.exit(changed.length || summary.onlyA || summary.onlyB ? 1 : 0);
}

main();
