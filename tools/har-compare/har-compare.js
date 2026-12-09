'use strict';
// Comparador de ESTRUCTURA de respuestas JSON entre dos HAR (p. ej. dev vs pp).
// Módulo puro: sin dependencias, sin consola ni archivos (lo usa cli.js y, más adelante, el panel de mfs).
// Solo compara nombres de campos y tipos, nunca valores. No guarda cabeceras (tokens, cookies).

// ── Lectura del HAR ──────────────────────────────────────────────────────────

const ID_SEGMENT = [
  /^\d+$/,                                                              // 123
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,    // UUID
  /^[0-9a-f]{16,}$/i,                                                   // hash / ObjectId largo
];
const looksLikeId = (s) => {
  if (ID_SEGMENT.some((re) => re.test(s))) return true;
  // Cadenas largas con letras y dígitos mezclados (tokens, base64, ids opacos)
  return s.length >= 20 && /\d/.test(s) && /[a-z]/i.test(s) && /^[A-Za-z0-9_\-=+.~]+$/.test(s);
};

/** Clave estable de un endpoint: MÉTODO /ruta/:id?param1&param2 (sin host ni valores de query). */
function endpointKey(entry) {
  const method = (entry.request?.method || 'GET').toUpperCase();
  let url;
  try { url = new URL(entry.request.url); } catch { return `${method} ${entry.request?.url || '?'}`; }
  const path = url.pathname.split('/').map((seg) => {
    let s = seg;
    try { s = decodeURIComponent(seg); } catch {}
    return s && looksLikeId(s) ? ':id' : seg;
  }).join('/');
  const params = [...new Set([...url.searchParams.keys()])].sort();
  return `${method} ${path}${params.length ? '?' + params.join('&') : ''}`;
}

function responseText(entry) {
  const c = entry.response?.content;
  if (!c || typeof c.text !== 'string' || c.text === '') return null;
  return c.encoding === 'base64' ? Buffer.from(c.text, 'base64').toString('utf8') : c.text;
}

function isCandidate(entry) {
  const mime = (entry.response?.content?.mimeType || '').toLowerCase();
  if (mime.includes('json')) return true;
  const type = (entry._resourceType || '').toLowerCase();
  return type === 'xhr' || type === 'fetch';
}

/**
 * Lee un HAR (texto) y devuelve los endpoints con su forma unida.
 * @returns {{ endpoints: Map<string, Endpoint>, stats: {entries, json, noContent, notJson} }}
 */
function loadHar(text) {
  const har = typeof text === 'string' ? JSON.parse(text.replace(/^﻿/, '')) : text; // texto o HAR ya parseado
  const entries = har?.log?.entries;
  if (!Array.isArray(entries)) throw new Error('No parece un HAR: falta log.entries');
  const stats = { entries: entries.length, json: 0, noContent: 0, notJson: 0 };
  const groups = new Map();
  for (const entry of entries) {
    if (!isCandidate(entry)) continue;
    const mimeJson = (entry.response?.content?.mimeType || '').toLowerCase().includes('json');
    const status = entry.response?.status;
    const body = responseText(entry);
    let value, parsed = false;
    if (body != null) { try { value = JSON.parse(body); parsed = true; } catch {} }
    // Solo cuentan las respuestas JSON (por tipo o porque el cuerpo lo es): imágenes, HTML, etc. se descartan
    if (!parsed && !mimeJson) continue;
    const key = endpointKey(entry);
    const g = groups.get(key) || { key, statuses: new Set(), ok: [], other: [], count: 0 };
    groups.set(key, g);
    g.count++;
    if (status) g.statuses.add(status);
    if (body == null) { if (status !== 204 && status !== 304) stats.noContent++; continue; }
    if (!parsed) { stats.notJson++; continue; }
    stats.json++;
    (status >= 200 && status < 300 ? g.ok : g.other).push(value);
  }
  // La forma sale de las respuestas 2xx; si no hay ninguna, de las demás (errores)
  const endpoints = new Map();
  for (const g of groups.values()) {
    const values = g.ok.length ? g.ok : g.other;
    const shape = new Map();
    for (const v of values) shapeOf(v, shape);
    endpoints.set(g.key, { key: g.key, statuses: g.statuses, count: g.count, samples: values.length, fromErrors: !g.ok.length && g.other.length > 0, shape });
  }
  return { endpoints, stats };
}

/**
 * Respuestas JSON sueltas (sin HAR): [{ key, value }] → misma forma que loadHar, para compareHars.
 */
function loadJsonSet(items) {
  const endpoints = new Map();
  for (const { key, value } of items) {
    endpoints.set(key, { key, statuses: new Set(), count: 1, samples: 1, fromErrors: false, shape: shapeOf(value) });
  }
  return { endpoints, stats: { entries: items.length, json: items.length, noContent: 0, notJson: 0 } };
}

// ── Forma de un JSON ─────────────────────────────────────────────────────────
// Map<ruta, { types:Set, n, parent, key }>: n = veces vista (para saber si es opcional en arrays).

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const childPath = (parent, key) => (IDENT.test(key) || key === '{*}' ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`);
// Objeto usado como diccionario por id ({ "123": {...}, "456": {...} }): se colapsa a {*}
const isIdDictionary = (keys) => keys.length >= 2 && keys.every((k) => /^\d+$/.test(k) || ID_SEGMENT[1].test(k));

function shapeOf(value, out = new Map(), path = '$', parent = null, key = '$') {
  const t = typeOf(value);
  let rec = out.get(path);
  if (!rec) { rec = { types: new Set(), n: 0, parent, key }; out.set(path, rec); }
  rec.types.add(t);
  rec.n++;
  if (t === 'array') {
    for (const item of value) shapeOf(item, out, `${path}[]`, path, '[]');
  } else if (t === 'object') {
    const keys = Object.keys(value);
    if (isIdDictionary(keys)) {
      for (const k of keys) shapeOf(value[k], out, childPath(path, '{*}'), path, '{*}');
    } else {
      for (const k of keys) shapeOf(value[k], out, childPath(path, k), path, k);
    }
  }
  return out;
}

// ── Comparación ──────────────────────────────────────────────────────────────

const nonNull = (types) => [...types].filter((t) => t !== 'null').sort();
const fmtTypes = (types) => [...types].sort().join('|');
const globToRegex = (glob) => new RegExp('^' + glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');

function applyIgnore(shape, ignoreRes) {
  if (!ignoreRes.length) return shape;
  const out = new Map();
  for (const [p, rec] of shape) if (!ignoreRes.some((re) => re.test(p))) out.set(p, rec);
  return out;
}

// ¿Algún ancestro de la ruta es, en la otra forma, solo null o un array vacío? Entonces no hay con qué comparar.
function uncomparable(path, shapeSelf, shapeOther) {
  let p = shapeSelf.get(path)?.parent;
  while (p) {
    const other = shapeOther.get(p);
    if (other) {
      const nn = nonNull(other.types);
      if (!nn.length) return 'null';
      if (nn.length === 1 && nn[0] === 'array' && !shapeOther.has(`${p}[]`)) return 'array vacío';
      return null; // el ancestro existe con datos: sí es comparable
    }
    p = shapeSelf.get(p)?.parent;
  }
  return null;
}

function levenshtein(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
const normName = (s) => s.toLowerCase().replace(/[_\-\s]/g, '');
const similarNames = (a, b) => normName(a) === normName(b) || (Math.min(a.length, b.length) > 3 && levenshtein(a.toLowerCase(), b.toLowerCase()) <= 2);

// Alias habituales de APIs: son SUGERENCIAS, no renombres confirmados.
// Se aplican solo entre campos hermanos, con tipos compatibles y emparejamiento no ambiguo.
const FIELD_ALIASES = [
  ['id', 'accountId'],
  ['firstName', 'givenName'],
  ['lastName', 'familyName'],
  ['email', 'emailAddress'],
  ['role', 'accessLevel'],
  ['active', 'enabled'],
];
const knownAlias = (a, b) => FIELD_ALIASES.some(([left, right]) =>
  (normName(a) === normName(left) && normName(b) === normName(right)) ||
  (normName(a) === normName(right) && normName(b) === normName(left))
);

// Quita los hijos cuyo ancestro ya está en la lista; el ancestro lleva la cuenta de campos que contiene
function collapse(paths, shape) {
  const set = new Set(paths);
  const result = [];
  for (const p of paths) {
    let anc = shape.get(p)?.parent, covered = false;
    while (anc) { if (set.has(anc)) { covered = true; break; } anc = shape.get(anc)?.parent; }
    if (!covered) result.push({ path: p, types: fmtTypes(shape.get(p).types), children: 0 });
  }
  for (const item of result) {
    const prefix = item.path;
    item.children = paths.filter((p) => p !== prefix && (p.startsWith(prefix + '.') || p.startsWith(prefix + '[') )).length;
  }
  return result;
}

function compareShapes(shapeA, shapeB, renames = {}) {
  const removedRaw = [], addedRaw = [], typeChanged = [], nullWarn = [], notes = [];
  for (const [p, recA] of shapeA) {
    const recB = shapeB.get(p);
    if (!recB) {
      const why = uncomparable(p, shapeA, shapeB);
      if (why) notes.push({ path: p, side: 'B', why }); else removedRaw.push(p);
      continue;
    }
    const a = nonNull(recA.types), b = nonNull(recB.types);
    if (!a.length && !b.length) continue;
    if (!a.length || !b.length) { nullWarn.push({ path: p, a: fmtTypes(recA.types), b: fmtTypes(recB.types) }); continue; }
    if (a.join('|') !== b.join('|')) typeChanged.push({ path: p, a: fmtTypes(recA.types), b: fmtTypes(recB.types) });
  }
  for (const p of shapeB.keys()) {
    if (shapeA.has(p)) continue;
    const why = uncomparable(p, shapeB, shapeA);
    if (why) notes.push({ path: p, side: 'A', why }); else addedRaw.push(p);
  }
  let removed = collapse(removedRaw, shapeA);
  let added = collapse(addedRaw, shapeB);

  // Confirmación explícita + propuestas conservadoras por similitud, nombre, tipo y estructura.
  // El porcentaje es una puntuación heurística, NO una probabilidad estadística.
  const renamed = [], suggestions = [];
  const usedA = new Set(), usedB = new Set();
  for (const r of removed) {
    if (!Object.prototype.hasOwnProperty.call(renames, r.path)) continue;
    const target = renames[r.path];
    const match = added.find(x => x.path === target);
    if (!match) continue;
    if (usedB.has(match.path)) continue;
    renamed.push({ from: r.path, to: match.path, types: r.types,
      confidence: 100, detection: 'confirmado por configuración', confirmed: true });
    usedA.add(r.path); usedB.add(match.path);
  }

  const candidates = [];
  for (const r of removed.filter(x => !usedA.has(x.path))) {
    const old = shapeA.get(r.path);
    for (const x of added.filter(y => !usedB.has(y.path))) {
      const next = shapeB.get(x.path);
      if (old.parent !== next.parent) continue;
      if (nonNull(old.types).join('|') !== nonNull(next.types).join('|')) continue;
      if (!nonNull(old.types).length) continue;
      // Comparar firmas de hijos inmediatos, sin leer ni conservar valores de respuesta.
      const signature = (shape, root) => new Set([...shape.values()]
        .filter(rec => rec.parent === root).map(rec => rec.key + ':' + nonNull(rec.types).join('|')));
      const sa = signature(shapeA, r.path), sb = signature(shapeB, x.path);
      const union = new Set([...sa, ...sb]);
      const overlap = union.size ? [...sa].filter(v => sb.has(v)).length / union.size : 0;
      const aName = normName(old.key), bName = normName(next.key);
      const maxLen = Math.max(aName.length, bName.length, 1);
      const nameScore = 1 - levenshtein(aName, bName) / maxLen;
      const alias = knownAlias(old.key, next.key);
      const structural = sa.size && sb.size && overlap >= 0.65;
      let confidence = Math.round(Math.max(alias ? 94 : 0, nameScore * 100, structural ? 70 + 25 * overlap : 0));
      // No suponer equivalencia entre dos nombres no relacionados por compartir tipo.
      if (!alias && nameScore < 0.65 && !structural) continue;
      if (confidence < 70) continue;
      candidates.push({ from: r.path, to: x.path, types: r.types,
        confidence, detection: alias ? 'alias conocido' : structural && nameScore < 0.65 ? 'estructura de hijos' : 'similitud de nombre',
        confirmed: false });
    }
  }
  candidates.sort((a, b) => b.confidence - a.confidence || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  for (const c of candidates) {
    if (usedA.has(c.from) || usedB.has(c.to)) continue;
    const rivalsOld = candidates.filter(x => x.from === c.from && x.to !== c.to && !usedB.has(x.to));
    const rivalsNew = candidates.filter(x => x.to === c.to && x.from !== c.from && !usedA.has(x.from));
    const runnerUp = Math.max(0, ...rivalsOld.map(x => x.confidence), ...rivalsNew.map(x => x.confidence));
    // Si hay dos interpretaciones plausibles, conservar como agregado/eliminado y avisar.
    if (runnerUp >= c.confidence - 10) {
      suggestions.push({ ...c, reason: 'ambiguo: existen varias correspondencias parecidas' });
      continue;
    }
    renamed.push(c); usedA.add(c.from); usedB.add(c.to);
  }
  added = added.filter(x => !usedB.has(x.path));
  removed = removed.filter(x => !usedA.has(x.path));
  return { removed, added, typeChanged, renamed, suggestions, nullWarn, notes };
}

/**
 * Compara dos HAR ya cargados con loadHar.
 * @param opts.ignore patrones con * sobre las rutas ($.meta.timestamp, *.updatedAt, $.debug.*)
 */
function compareHars(harA, harB, opts = {}) {
  const ignoreRes = (opts.ignore || []).map(globToRegex);
  const renames = opts.renames || {};
  const results = [];
  const keys = new Set([...harA.endpoints.keys(), ...harB.endpoints.keys()]);
  for (const key of [...keys].sort()) {
    const a = harA.endpoints.get(key), b = harB.endpoints.get(key);
    if (!a || !b) { results.push({ key, only: a ? 'A' : 'B', count: (a || b).count }); continue; }
    const statusA = [...a.statuses].sort().join(','), statusB = [...b.statuses].sort().join(',');
    const statusDiff = statusA !== statusB ? { a: statusA, b: statusB } : null;
    // Un lado solo tiene respuestas de error y el otro de éxito: comparar sus campos solo daría ruido;
    // basta con el aviso de status
    const mixed = a.fromErrors !== b.fromErrors && (a.samples && b.samples);
    const diff = mixed
      ? { removed: [], added: [], typeChanged: [], renamed: [], suggestions: [], nullWarn: [], notes: [], skipped: true }
      : compareShapes(applyIgnore(a.shape, ignoreRes), applyIgnore(b.shape, ignoreRes), renames);
    const changes = diff.removed.length + diff.added.length + diff.typeChanged.length + diff.renamed.length + (statusDiff ? 1 : 0);
    results.push({ key, ...diff, statusDiff, changes, fromErrors: { a: a.fromErrors, b: b.fromErrors }, samples: { a: a.samples, b: b.samples } });
  }
  const compared = results.filter((r) => !r.only);
  return {
    results,
    summary: {
      compared: compared.length,
      withChanges: compared.filter((r) => r.changes).length,
      onlyA: results.filter((r) => r.only === 'A').length,
      onlyB: results.filter((r) => r.only === 'B').length,
      statsA: harA.stats, statsB: harB.stats,
    },
  };
}

module.exports = { loadHar, loadJsonSet,endpointKey, shapeOf, compareShapes, compareHars, looksLikeId };
