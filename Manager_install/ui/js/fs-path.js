// Utilidades puras del explorador de listas .txt (js/lists.js): migas de la ruta y etiquetas de recientes.
// Sin DOM: los tests las importan directamente.

// Tramos de una ruta, cada uno con la ruta completa hasta él. Admite C:\..., /home/... y \\servidor\recurso\...
// pathCrumbs('C:\\Users\\DARK-') → [{ label: 'C:', path: 'C:\\' }, { label: 'Users', path: 'C:\\Users' }, ...]
export function pathCrumbs(dir, sep = '\\') {
  const s = String(dir || '');
  if (!s) return [];
  const crumbs = [];
  let rest;
  let base;
  const unc = s.match(/^([\\/]{2}[^\\/]+[\\/][^\\/]+)[\\/]?(.*)$/);
  const drive = s.match(/^([A-Za-z]:)[\\/]?(.*)$/);
  if (unc) {
    base = unc[1].replace(/\//g, '\\');
    crumbs.push({ label: base, path: base + '\\' });
    rest = unc[2];
    sep = '\\';
  } else if (drive) {
    base = drive[1].toUpperCase();
    crumbs.push({ label: base, path: base + '\\' });
    rest = drive[2];
    sep = '\\';
  } else if (s.startsWith('/')) {
    base = '';
    crumbs.push({ label: '/', path: '/' });
    rest = s.slice(1);
    sep = '/';
  } else {
    base = null;
    rest = s;
  }
  let acc = base;
  for (const part of rest.split(/[\\/]+/).filter(Boolean)) {
    acc = acc === null ? part : `${acc}${sep}${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

// Etiquetas cortas y distintas para rutas de archivos: "carpeta/archivo" y, si aún se repite, más niveles.
// recentLabels(['C:\\a\\x\\listRep.txt', 'C:\\b\\x\\listRep.txt']) → ['a/x/listRep.txt', 'b/x/listRep.txt']
export function recentLabels(paths) {
  const parts = paths.map((p) => String(p).split(/[\\/]+/).filter(Boolean));
  const depth = parts.map(() => 2); // nivel inicial: carpeta + archivo
  const label = (i) => parts[i].slice(-depth[i]).join('/');
  for (let guard = 0; guard < 20; guard++) {
    const seen = new Map();
    paths.forEach((_, i) => { const l = label(i); seen.set(l, [...(seen.get(l) || []), i]); });
    let grew = false;
    for (const idx of seen.values()) {
      if (idx.length < 2) continue;
      for (const i of idx) if (depth[i] < parts[i].length) { depth[i]++; grew = true; }
    }
    if (!grew) break;
  }
  return paths.map((_, i) => label(i));
}

// Historial de navegación (atrás / adelante), como un navegador. Puro: devuelve un estado nuevo.
// entry: { dir } o { dir, search }
export const HISTORY_MAX = 50;
export function historyPush(h, entry) {
  const cur = h.list[h.pos];
  if (cur && cur.dir === entry.dir && cur.search === entry.search) return h; // misma vista: no se duplica
  const list = [...h.list.slice(0, h.pos + 1), entry].slice(-HISTORY_MAX);
  return { list, pos: list.length - 1 };
}
