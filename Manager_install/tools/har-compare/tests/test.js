'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadHar, loadJsonSet, compareHars } = require('../har-compare');
const read = name => loadHar(JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8')));
const result = compareHars(read('prueba-original.har'), read('prueba-modificado.har'));
const r = result.results[0];
assert.deepEqual([r.removed.length, r.added.length, r.renamed.length, r.typeChanged.length], [2,3,6,0]);
assert.equal(r.renamed.every(x => !x.confirmed && x.confidence >= 70), true);
const confirmed = compareHars(read('prueba-original.har'),read('prueba-modificado.har'),{renames:{'$.firstName':'$.givenName'}}).results[0];
assert.equal(confirmed.renamed.find(x => x.from === '$.firstName').confirmed,true);
const shapes = (a,b) => compareHars(loadJsonSet([{key:'ejemplo',value:a}]),loadJsonSet([{key:'ejemplo',value:b}])).results[0];
const simple = shapes({user:{name:'x',age:1}},{user:{name:'x',age:'1',newField:true}});
assert.equal(simple.typeChanged.some(x => x.path === '$.user.age'),true);
assert.equal(simple.added.some(x => x.path === '$.user.newField'),true);
const obscure = shapes({code:99},{identifier:99});
assert.equal(obscure.renamed.length,0);
assert.equal(obscure.removed.length,1);
assert.equal(obscure.added.length,1);
const nulls = shapes({items:[{id:1}]},{items:[]});
assert.equal(nulls.removed.length,0);
assert.ok(nulls.notes.length > 0);
const nested = shapes({data:{firstName:'a'}},{data:{givenName:'a'}});
assert.equal(nested.renamed.length,1);
const ambiguous = shapes({firstName:'a',givenName:'b'},{given_name:'a'});
assert.ok(ambiguous.renamed.length <= 1);

// ── Estructura fina: categorías de valor, nunca valores ──
const kinds = (r) => r.review.map((x) => x.kind + ' ' + x.path);
assert.deepEqual(kinds(shapes({ n: 1 }, { n: 1.5 })), ['número $.n']);
assert.deepEqual(kinds(shapes({ at: '2026-12-08T23:00:00Z' }, { at: '08/12/2026' })), ['subtipo $.at']);
assert.deepEqual(kinds(shapes({ l: [{ a: 1 }, { a: 1, b: 2 }] }, { l: [{ a: 1, b: 2 }, { a: 1, b: 2 }] })), ['presencia $.l[].b']);
assert.deepEqual(kinds(shapes({ l: [{ a: 'x' }, { a: 'y' }] }, { l: [{ a: 'x' }, { a: null }] })), ['nulabilidad $.l[].a']);
// Una sola muestra del padre: la presencia no se afirma
assert.equal(shapes({ a: 1, b: 2 }, { a: 1 }).review.length, 0);
// Valores distintos con la misma estructura: sin cambios ni hallazgos
const sameShape = shapes({ name: 'Ana', version: 'v1', type: 'USER', n: 3 }, { name: 'Zoe Q', version: 'v2', type: 'ADMIN', n: 99 });
assert.equal(sameShape.changes, 0);
assert.equal(sameShape.review.length, 0);
// Renombre con cambio de tipo
const renType = shapes({ userId: 1 }, { user_id: '1' });
assert.equal(renType.renamed.length, 1);
assert.equal(renType.renamed[0].typeChange, 'number → string');
// strict: los hallazgos "revisar" cuentan como cambio
assert.equal(shapes({ n: 1 }, { n: 1.5 }).changes, 0);
assert.equal(compareHars(loadJsonSet([{ key: 'x', value: { n: 1 } }]), loadJsonSet([{ key: 'x', value: { n: 1.5 } }]), { strict: true }).results[0].changes, 1);

// ── Petición, query, Content-Type y prefijos (HAR en memoria) ──
const entry = (method, url, resp, { body, mime = 'application/json' } = {}) => ({
  _resourceType: 'fetch', // como en los HAR reales de Chrome/Edge
  request: { method, url, ...(body ? { postData: { mimeType: 'application/json', text: JSON.stringify(body) } } : {}) },
  response: { status: 200, content: { mimeType: mime, text: JSON.stringify(resp) } },
});
const har = (...entries) => ({ log: { entries } });
const reqDiff = compareHars(
  loadHar(har(entry('POST', 'https://a.test/api/save', { ok: true }, { body: { name: 'a', phone: '1' } }))),
  loadHar(har(entry('POST', 'https://b.test/api/save', { ok: true }, { body: { name: 'b', email: 'x@y.z' } })))).results[0];
assert.deepEqual(reqDiff.request.removed.map((x) => x.path), ['$.phone']);
assert.deepEqual(reqDiff.request.added.map((x) => x.path), ['$.email']);
assert.ok(reqDiff.changes > 0);

const query = compareHars(
  loadHar(har(entry('GET', 'https://a.test/api/list?page=1&size=10', { items: [] }))),
  loadHar(har(entry('GET', 'https://b.test/api/list?page=1&limit=10', { items: [] }))));
assert.equal(query.summary.onlyA + query.summary.onlyB, 0);
assert.deepEqual([query.results[0].queryDiff.removed, query.results[0].queryDiff.added], [['size'], ['limit']]);

const mime = compareHars(
  loadHar(har(entry('GET', 'https://a.test/api/x', { a: 1 }))),
  loadHar(har(entry('GET', 'https://b.test/api/x', { a: 1 }, { mime: 'text/plain; charset=utf-8' })))).results[0];
assert.deepEqual(mime.mimeDiff, { a: 'application/json', b: 'text/plain' });

const prefixed = compareHars(
  loadHar(har(entry('GET', 'https://a.test/dev-api/users', { a: 1 })), { stripPrefixes: ['/dev-api', '/api'] }),
  loadHar(har(entry('GET', 'https://b.test/api/users', { a: 1 })), { stripPrefixes: ['/dev-api', '/api'] }));
assert.deepEqual([prefixed.summary.compared, prefixed.summary.withChanges], [1, 0]);
assert.ok(prefixed.results[0].unverified.some((u) => u.why.startsWith('una sola muestra')));

console.log('21 casos verificados: HAR, renombres (también con cambio de tipo), tipos, subtipos, presencia, nulabilidad, ambigüedad, null/arrays, anidados, petición, query, Content-Type, prefijos, strict y cobertura.');
