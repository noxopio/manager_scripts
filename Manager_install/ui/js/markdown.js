// Markdown → HTML para la pestaña README de la Guía. Sin DOM, para los tests.
// Seguro: todo el texto se escapa antes de dar formato, así que ningún HTML del .md llega a la página.
// Cubre lo que usa readme.md: títulos, párrafos, listas (anidadas, con código dentro), tablas,
// bloques de código, separadores, citas y avisos de GitHub (> [!NOTE], [!TIP], [!WARNING]…).

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

// "Archivo de Repositorios (`listRep.txt`)" -> "archivo-de-repositorios-listreptxt"
export function slugify(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
}

// Formato en línea sobre texto YA escapado: `código`, **negrita**, *cursiva*, [enlace](url).
// Enlaces: http(s) abren en otra pestaña, "#ancla" salta dentro de la guía, el resto (rutas
// relativas del repo, que aquí no existen) se deja como texto.
export function inline(raw) {
  const codes = [];
  let s = escapeHtml(raw).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (_, text, url) => { // admite un nivel de ( ) en la URL
    if (/^https?:\/\//i.test(url)) return `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    if (url.startsWith('#')) return `<a href="${url}" data-anchor="${url.slice(1)}">${text}</a>`;
    return text;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

const ALERTS = { NOTE: 'Nota', TIP: 'Consejo', IMPORTANT: 'Importante', WARNING: 'Atención', CAUTION: 'Cuidado' };
const indentOf = (l) => l.match(/^ */)[0].length;
const isBlank = (l) => !l.trim();
const LIST_RE = /^( *)([-*+]|\d+[.)])\s+(.*)$/;
const isFence = (l) => /^\s*```/.test(l);
const isQuote = (l) => /^\s*>/.test(l);
const isHeading = (l) => /^#{1,6}\s+\S/.test(l);
const isHr = (l) => /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l);
const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const splitRow = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

function parseBlocks(lines, ctx) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }

    if (isFence(line)) { // ```lang … ```
      const ind = indentOf(line);
      const lang = line.trim().slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !isFence(lines[i])) { body.push(lines[i].slice(Math.min(ind, indentOf(lines[i])))); i++; }
      i++; // cierre
      out.push(`<pre class="md-code"${lang ? ` data-lang="${escapeHtml(lang)}"` : ''}><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }

    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const level = h[1].length, text = h[2];
      let id = slugify(text.replace(/`/g, '')) || 'seccion';
      const n = ctx.ids.get(id) || 0; ctx.ids.set(id, n + 1);
      if (n) id += `-${n}`;
      if (level >= 2 && level <= 3) ctx.toc.push({ level, id, text: text.replace(/`/g, '') });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i++; continue;
    }

    if (isHr(line)) { out.push('<hr>'); i++; continue; }

    if (isQuote(line)) { // cita o aviso: se quita "> " y se procesa por dentro
      const inner = [];
      while (i < lines.length && isQuote(lines[i])) { inner.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      const a = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i.exec(inner[0] || '');
      if (a) {
        const kind = a[1].toUpperCase();
        const title = a[2].trim() || ALERTS[kind];
        out.push(`<div class="md-alert md-${kind.toLowerCase()}"><p class="md-alert-title">${inline(title)}</p>${parseBlocks(inner.slice(1), ctx)}</div>`);
      } else out.push(`<blockquote>${parseBlocks(inner, ctx)}</blockquote>`);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && !isBlank(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      out.push(`<div class="md-table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    const li = LIST_RE.exec(line);
    if (li) { i = parseList(lines, i, ctx, out); continue; }

    // Párrafo: hasta una línea en blanco o el comienzo de otro bloque
    const para = [];
    while (i < lines.length && !isBlank(lines[i]) && !isFence(lines[i]) && !isQuote(lines[i]) && !isHeading(lines[i])
      && !isHr(lines[i]) && !LIST_RE.test(lines[i])) { para.push(lines[i].trim()); i++; }
    if (!para.length) { para.push(lines[i].trim()); i++; } // salvaguarda: nunca se queda atascado
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}

// Lista: cada elemento se lleva las líneas siguientes más sangradas (texto, sublistas, código)
function parseList(lines, start, ctx, out) {
  const first = LIST_RE.exec(lines[start]);
  const base = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items = [];
  let i = start;
  while (i < lines.length) {
    if (isBlank(lines[i])) { // "1. …" + línea en blanco + "2. …" sigue siendo la misma lista
      let j = i + 1; while (j < lines.length && isBlank(lines[j])) j++;
      const n = j < lines.length && LIST_RE.exec(lines[j]);
      if (n && n[1].length === base && /\d/.test(n[2]) === ordered) { i = j; continue; }
      break;
    }
    const m = LIST_RE.exec(lines[i]);
    if (!m || m[1].length !== base) break;
    const contentIndent = base + m[2].length + 1;
    const body = [m[3]];
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (isBlank(l)) {
        // la línea en blanco sigue dentro del elemento solo si después viene algo sangrado
        let j = i + 1; while (j < lines.length && isBlank(lines[j])) j++;
        if (j < lines.length && indentOf(lines[j]) > base && !(LIST_RE.test(lines[j]) && indentOf(lines[j]) === base)) { body.push(''); i++; continue; }
        break;
      }
      if (indentOf(l) <= base && (LIST_RE.test(l) || isHeading(l) || isQuote(l) || isHr(l) || isFence(l))) break;
      body.push(l.slice(Math.min(contentIndent, indentOf(l))));
      i++;
    }
    let html = parseBlocks(body, ctx);
    if (/^<p>[\s\S]*?<\/p>/.test(html)) html = html.replace(/^<p>([\s\S]*?)<\/p>/, '$1'); // primer párrafo sin <p>
    items.push(`<li>${html}</li>`);
  }
  const tag = ordered ? 'ol' : 'ul';
  out.push(`<${tag}>${items.join('')}</${tag}>`);
  return i;
}

// Devuelve { html, toc }: toc son los títulos ## y ### con su id, para el índice de la guía.
export function renderMarkdown(md) {
  const ctx = { toc: [], ids: new Map() };
  const lines = String(md || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  return { html: parseBlocks(lines, ctx), toc: ctx.toc };
}
