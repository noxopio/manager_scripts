// Filtro de "Importar de GitHub": qué repos de una organización pasan a la lista.
// Módulo puro (sin DOM) para poder probarlo con node --test.

// Minúsculas y sin tildes, para comparar "Pagos" con "pagos" o "Gestión" con "gestion".
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// "api, core  web" -> ['api', 'core', 'web']: separa por comas o espacios.
export function parseTerms(text) {
  return norm(text).split(/[\s,;]+/).filter(Boolean);
}

// Un término coincide si está contenido en el nombre. Con "*" se usa como comodín:
// "api-*" = empieza por "api-", "*-test" = termina en "-test", "*pay*" = contiene "pay".
export function termMatches(term, name) {
  const n = norm(name);
  if (!term.includes('*')) return n.includes(term);
  const re = new RegExp('^' + term.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return re.test(n);
}

// include: basta con que coincida UNA palabra (vacío = todos). exclude: descarta si coincide CUALQUIERA.
export function filterRepos(repos, { include = '', exclude = '', skipArchived = true, skipForks = false } = {}) {
  const inc = parseTerms(include), exc = parseTerms(exclude);
  return repos.filter((r) => {
    if (skipArchived && r.archived) return false;
    if (skipForks && r.fork) return false;
    if (inc.length && !inc.some((t) => termMatches(t, r.name))) return false;
    if (exc.some((t) => termMatches(t, r.name))) return false;
    return true;
  });
}

// Antigüedad del último push: "hoy", "hace 3 días", "hace 2 meses", "hace 1 año".
export function fmtAgo(iso, now = Date.now()) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const days = Math.floor((now - t) / 86400000);
  if (days < 1) return 'hoy';
  if (days < 30) return days === 1 ? 'ayer' : `hace ${days} días`;
  const months = Math.floor(days / 30);
  if (months < 12) return `hace ${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(days / 365);
  return `hace ${years} ${years === 1 ? 'año' : 'años'}`;
}

// URL de una línea de lista (lo que va antes del primer espacio), normalizada para comparar
// "https://github.com/o/r", "https://github.com/o/r.git" y "…/r/" como el mismo repo.
export function urlKey(url) {
  return String(url || '').trim().split(/\s+/)[0].replace(/\/+$/, '').replace(/\.git$/i, '').toLowerCase();
}

// Añade URLs al final del texto de una lista sin repetir las que ya están (activas o no).
// group: si se indica, escribe "## group" antes de las nuevas. Devuelve { text, added, skipped }.
// Una URL pegada como https://usuario:token@dev.azure.com/... no debe guardar el token (ni en localStorage ni en el campo)
export function stripPassword(v) {
  if (!/^https?:\/\/[^/]*:[^/]*@/i.test(v)) return v;
  try { const u = new URL(v); u.password = ''; return u.toString(); } catch { return v; }
}

// Organizaciones recientes del importador: `org` al principio, sin duplicados (mayúsculas y barra final
// no cuentan) y como mucho `max`. Nunca guarda un valor con credenciales. Pura, para los tests.
export function pushRecent(list, org, max = 8) {
  const clean = stripPassword(String(org || '').trim());
  const key = (s) => s.replace(/\/+$/, '').toLowerCase();
  const prev = (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x && key(x) !== key(clean));
  if (!clean || /^https?:\/\/[^/]*:[^/]*@/i.test(clean)) return prev.slice(0, max);
  return [clean, ...prev].slice(0, max);
}

// Texto corto de un chip: la URL de Azure DevOps como "org/proyecto"; GitHub tal cual
export function recentLabel(org) {
  const m = /dev\.azure\.com\/([^/]+)\/([^/?#]+)/i.exec(org) || /\/\/([^./]+)\.visualstudio\.com\/([^/?#]+)/i.exec(org);
  return m ? `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}` : org;
}

export function appendToList(text, urls, group = '') {
  const have = new Set();
  for (const line of String(text || '').split(/\r?\n/)) {
    const l = line.trim();
    if (/^https?:\/\//i.test(l)) have.add(urlKey(l)); // también las marcadas "#EXCLUDE" al final
  }
  const fresh = urls.filter((u) => { const k = urlKey(u); if (have.has(k)) return false; have.add(k); return true; });
  if (!fresh.length) return { text, added: 0, skipped: urls.length };
  let out = String(text || '');
  if (out && !out.endsWith('\n')) out += '\n';
  if (out.trim()) out += '\n';
  if (group.trim()) out += `## ${group.trim().replace(/^#+\s*/, '')}\n`;
  out += fresh.join('\n') + '\n';
  return { text: out, added: fresh.length, skipped: urls.length - fresh.length };
}

// Rama a la que va Pull con el campo Rama vacío: "#> branch:" del repo → rama por defecto del remoto → main.
export const pullTarget = (r) => r.branchPref || r.defaultBranch || 'main';

// Repos (de names, ya clonados) que un Pull cambiaría de rama. `target` es una rama fija o una función
// (repo) → rama; por defecto, la de cada repo (pullTarget). Se excluye HEAD separado. Pura, para los tests.
export function pullBranchSwitches(repos, names, target = pullTarget) {
  const wanted = new Set(names);
  const to = typeof target === 'function' ? target : () => target;
  return repos.filter((r) => wanted.has(r.name) && r.cloned && r.branch && !r.branch.startsWith('HEAD') && r.branch !== to(r))
    .map((r) => ({ name: r.name, from: r.branch, to: to(r) }));
}