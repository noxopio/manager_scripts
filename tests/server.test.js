// Tests del panel (sin dependencias). Ejecutar desde la raíz del repo:  node --test
// Esta carpeta no se instala: manager_install.sh solo copia el contenido de Manager_install/.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  isNewer, latestTag, terminalCommand, parseNetstat, parseLsof, msysGroupWinpids, attributeProcesses, parseMemKB, groupUsage,
  browserCommand, tabCommand, browserPref, defaultBrowserExe, isChromium, firstPositional, hubCommand, parseList, updateRepoEntry, jobOptionsFor, healthUrl, resolveRepoDir, normalizePath, isInside, staticFile, readInstallDate, parseCurl, parseCurlOutput, stripCreds, parseAzureSource, parseGithubSource, detectRepoProvider, PORT_RE, COMPILE_OK_RE, COMPILE_FAIL_RE, BUNDLER_RE,
} = require('../Manager_install/ui/server.js');

test('parseList: ignora vacías, comentarios y #EXCLUDE', () => {
  const repos = parseList([
    '',
    '# comentario',
    '   # comentario con espacios',
    'https://github.com/u/excluido.git #EXCLUDE',
    'https://github.com/u/uno.git',
  ].join('\n'));
  assert.equal(repos.length, 1);
  assert.equal(repos[0].name, 'uno');
});

test('parseList: comando por defecto, comando propio y #NEW', () => {
  const [a, b, c] = parseList([
    'https://github.com/u/a.git',
    'https://github.com/u/b.git npm run dev',
    'https://github.com/u/c.git npm run dev #NEW',
  ].join('\r\n')); // también con saltos de línea Windows
  assert.deepEqual([a.command, a.isNew], ['npm run start', false]);
  assert.deepEqual([b.command, b.isNew], ['npm run dev', false]);
  assert.deepEqual([c.command, c.isNew], ['npm run dev', true]);
});

test('parseList: nombre como git clone y sin credenciales en la URL', () => {
  const [r] = parseList('https://user:secreto@dev.azure.com/org/proj/_git/mi-repo/');
  assert.equal(r.name, 'mi-repo');
  assert.equal(r.url, 'https://dev.azure.com/org/proj/_git/mi-repo/');
  assert.equal(stripCreds('https://github.com/u/x.git'), 'https://github.com/u/x.git');
});

test('parseList: directiva "#> health:" bajo el repo', () => {
  const [a, b, c] = parseList([
    '#> health: /ignorada',              // sin repo anterior: se ignora
    'https://github.com/u/api.git npm run dev',
    '  #> health: /actuator/health  ',
    'https://github.com/u/web.git',
    '# comentario normal',
    'https://github.com/u/otra.git',
    '#> HEALTH: http://localhost:9000/ping',
  ].join('\n'));
  assert.equal(a.health, '/actuator/health');
  assert.equal(a.command, 'npm run dev');
  assert.equal(b.health, undefined);
  assert.equal(c.health, 'http://localhost:9000/ping');
});

test('parseList: directivas "#> install:" y "#> branch:" y comando propio', () => {
  const [a, b] = parseList([
    'https://github.com/u/api.git npm run dev',
    '#> install: pnpm install',
    '#> branch: develop',
    '#> health: /health',
    'https://github.com/u/web.git',
  ].join('\n'));
  assert.deepEqual([a.installCmd, a.branchPref, a.health, a.hasCommand], ['pnpm install', 'develop', '/health', true]);
  assert.deepEqual([b.installCmd, b.branchPref, b.hasCommand, b.command], [undefined, undefined, false, 'npm run start']);
});

test('updateRepoEntry: cambia solo la entrada del repo y conserva el resto', () => {
  const src = [
    '## Front',
    'https://github.com/u/api.git npm run dev #NEW',
    '#> health: /health',
    '#> install: npm ci',
    'https://github.com/u/web.git',
    'https://github.com/u/old.git #EXCLUDE',
    '',
  ].join('\r\n');
  const out = updateRepoEntry(src, 'api', { run: 'npm run start:x', install: 'pnpm i', branch: 'develop' });
  assert.equal(out, [
    '## Front',
    'https://github.com/u/api.git npm run start:x #NEW',
    '#> health: /health',
    '#> install: pnpm i',
    '#> branch: develop',
    'https://github.com/u/web.git',
    'https://github.com/u/old.git #EXCLUDE',
    '',
  ].join('\r\n')); // conserva CRLF
  // Vacío = quitar: comando por defecto y sin directivas propias (health se queda)
  const cleared = updateRepoEntry(out, 'api', {});
  assert.match(cleared, /^https:\/\/github\.com\/u\/api\.git #NEW\r\n#> health: \/health\r\nhttps:\/\/github\.com\/u\/web\.git/m);
  // Repo sin directivas: se añaden debajo de su línea
  const [w] = parseList(updateRepoEntry(src, 'web', { install: 'yarn' }).split('\r\n').slice(4).join('\n'));
  assert.equal(w.installCmd, 'yarn');
  // Excluidos o inexistentes: null
  assert.equal(updateRepoEntry(src, 'old', { run: 'x' }), null);
  assert.equal(updateRepoEntry(src, 'nada', { run: 'x' }), null);
});

test('jobOptionsFor: tarjeta = lo del repo primero; global/grupo = el global primero', () => {
  const own = { hasCommand: true, installCmd: 'pnpm i', branchPref: 'develop' };
  const none = { hasCommand: false };
  const g = { installCmd: 'npm ci', runCmd: 'npm run x', branch: '' };
  // Tarjeta: el run propio (sin -r: bash usa el de la lista) y el install propio, aunque haya globales
  assert.deepEqual(pick(jobOptionsFor(own, g, 'card')), ['pnpm i', '', 'develop']);
  // Tarjeta sin nada propio: los globales
  assert.deepEqual(pick(jobOptionsFor(none, g, 'card')), ['npm ci', 'npm run x', '']);
  // Global relleno: manda el global
  assert.deepEqual(pick(jobOptionsFor(own, g)), ['npm ci', 'npm run x', 'develop']);
  // Global vacío: lo del repo
  assert.deepEqual(pick(jobOptionsFor(own, { installCmd: '', runCmd: '', branch: '' })), ['pnpm i', '', 'develop']);
  // Rama: en la tarjeta manda la del repo aunque el campo global tenga "main"; en global/grupo, el campo global
  assert.equal(jobOptionsFor(own, { branch: 'main' }, 'card').branch, 'develop');
  assert.equal(jobOptionsFor(own, { branch: 'main' }).branch, 'main');
  assert.equal(jobOptionsFor(none, { branch: 'main' }, 'card').branch, 'main');
  // "Mantener su rama" (sin rama global) anula la del repo
  assert.equal(jobOptionsFor(own, { branch: '', keepBranch: true }, 'card').branch, '');
  function pick(o) { return [o.installCmd, o.runCmd, o.branch]; }
});

test('healthUrl: ruta relativa al puerto o URL completa', () => {
  assert.equal(healthUrl('/health', 3000), 'http://localhost:3000/health');
  assert.equal(healthUrl('health', 3000), 'http://localhost:3000/health');
  assert.equal(healthUrl('https://api.dev/ping', null), 'https://api.dev/ping');
  assert.equal(healthUrl('/health', null), null); // aún sin puerto
  assert.equal(healthUrl(null, 3000), null);
});

test('resolveRepoDir: solo repos de la lista y dentro del directorio de trabajo', () => {
  const wd = path.resolve('trabajo');
  const repos = [{ name: 'api' }, { name: 'web' }];
  assert.equal(resolveRepoDir('api', repos, wd), path.join(wd, 'api'));
  assert.equal(resolveRepoDir('otro', repos, wd), null);          // no está en la lista
  assert.equal(resolveRepoDir('../api', repos, wd), null);        // intento de salir
  assert.equal(resolveRepoDir('..', [{ name: '..' }], wd), null);
  assert.equal(resolveRepoDir('a/b', [{ name: 'a/b' }], wd), null);
  assert.equal(resolveRepoDir('', repos, wd), null);
});

test('time: duraciones y texto de tiempo de la tarjeta', async () => {
  const { fmtElapsed, elapsedText } = await import('../Manager_install/ui/js/time.js');
  assert.equal(fmtElapsed(8000), '8 s');
  assert.equal(fmtElapsed(3 * 60000 + 5000), '3 min');
  assert.equal(fmtElapsed(72 * 60000), '1 h 12 min');
  assert.equal(fmtElapsed(2 * 3600000), '2 h');
  const t0 = Date.parse('2026-11-27T10:00:00Z');
  const iso = (ms) => new Date(t0 + ms).toISOString();
  assert.equal(elapsedText({ status: 'running', action: 'run', startedAt: iso(0) }, t0 + 72 * 60000), '⏱ arriba 1 h 12 min');
  assert.equal(elapsedText({ status: 'running', action: 'pull', startedAt: iso(0) }, t0 + 25000), '⏱ 25 s');
  assert.equal(elapsedText({ status: 'ok', action: 'pull', startedAt: iso(0), endedAt: iso(8000) }, t0 + 8000 + 180000), 'pull ok en 8 s · hace 3 min');
  assert.equal(elapsedText({ status: 'error', action: 'install', startedAt: iso(0), endedAt: iso(41000) }, t0 + 41000), 'install con error en 41 s · hace 0 s');
  assert.equal(elapsedText({ status: 'idle' }), '');
});

test('normalizePath: rutas relativas al directorio de trabajo', () => {
  assert.equal(normalizePath('lista.txt'), path.resolve(process.cwd(), 'lista.txt'));
});

test('normalizePath: rutas de Git Bash en Windows', { skip: process.platform !== 'win32' }, () => {
  assert.equal(normalizePath('/c/ruta/lista.txt'), path.resolve('C:/ruta/lista.txt'));
  assert.equal(normalizePath('d:'), path.resolve('D:/'));
});

test('isInside', () => {
  const root = path.resolve('raiz');
  assert.equal(isInside(root, path.join(root, 'a.txt')), true);
  assert.equal(isInside(root, path.join(root, 'sub', 'a.txt')), true);
  assert.equal(isInside(root, root), true);
  assert.equal(isInside(root, path.resolve('otra', 'a.txt')), false);
  assert.equal(isInside(root, path.resolve(root, '..', 'raiz-falsa', 'a.txt')), false);
});

test('PORT_RE: detecta el puerto en la salida de los dev servers', () => {
  assert.equal('  ➜  Local:   http://localhost:5173/'.match(PORT_RE)[1], '5173');
  assert.equal('** Angular Live Development Server is listening on 127.0.0.1:4200 **'.match(PORT_RE)[1], '4200');
  assert.equal('On Your Network: http://0.0.0.0:3000'.match(PORT_RE)[1], '3000');
  assert.equal('sin puerto aquí'.match(PORT_RE), null);
});

test('COMPILE_OK_RE / COMPILE_FAIL_RE', () => {
  assert.ok(COMPILE_OK_RE.test('Compiled successfully.'));
  assert.ok(COMPILE_OK_RE.test('webpack 5.90.1 compiled successfully in 1200 ms'));
  assert.ok(COMPILE_OK_RE.test('Application bundle generation complete. [3.2 seconds]'));
  assert.ok(COMPILE_OK_RE.test('  VITE v5.0.0  ready in 300 ms'));
  assert.ok(COMPILE_FAIL_RE.test('Failed to compile.'));
  assert.ok(COMPILE_FAIL_RE.test('webpack 5.90.1 compiled with 2 errors in 900 ms'));
  assert.ok(!COMPILE_OK_RE.test('webpack 5.90.1 compiled with 2 errors in 900 ms'));
});

test('COMPILE_OK_RE / BUNDLER_RE: servidores Node sin empaquetador', () => {
  assert.ok(COMPILE_OK_RE.test('[Nest] 1234  - LOG [NestApplication] Nest application successfully started +3ms'));
  assert.ok(COMPILE_OK_RE.test(' ✓ Ready in 2.3s')); // Next
  assert.ok(COMPILE_OK_RE.test('Server listening on port 3000'));
  assert.ok(COMPILE_OK_RE.test('Listening on 8080'));
  // Angular anuncia el puerto antes de terminar de compilar: no debe contar como listo
  assert.ok(!COMPILE_OK_RE.test('** Angular Live Development Server is listening on localhost:4200 **'));
  assert.ok(BUNDLER_RE.test('webpack 5.90.1 compiled successfully'));
  assert.ok(BUNDLER_RE.test('Compiling...'));
  assert.ok(BUNDLER_RE.test('  VITE v5.0.0  ready in 300 ms'));
  assert.ok(!BUNDLER_RE.test('Server listening on port 3000'));
  assert.ok(!BUNDLER_RE.test('$ mfs run  (api-mock)'));
});

test('staticFile: solo /css/*.css y /js/*.js dentro de ui/', () => {
  const root = path.resolve('ui-root');
  assert.deepEqual(staticFile('/js/main.js', root), { file: path.join(root, 'js', 'main.js'), type: 'text/javascript; charset=utf-8' });
  assert.equal(staticFile('/css/base.css', root).type, 'text/css; charset=utf-8');
  assert.equal(staticFile('/js/../server.js', root), null);
  assert.equal(staticFile('/js/%2e%2e/server.js', root), null);
  assert.equal(staticFile('/js/main.css', root), null);
  assert.equal(staticFile('/css/x.txt', root), null);
  assert.equal(staticFile('/server.js', root), null);
  assert.equal(staticFile('/js/sub/a.js', root), null);
  assert.equal(staticFile('/assets/logo.svg', root), null); // el favicon se genera en js/favicon.js, no hay assets
  assert.equal(staticFile('/css/logo.svg', root), null);
});

test('barcode: Code 128 B real de la versión', async () => {
  const { CODE128, code128Values, code128B } = await import('../Manager_install/ui/js/barcode.js');
  const sum = (p) => p.split('').reduce((a, b) => a + Number(b), 0);
  assert.equal(CODE128.length, 107);
  CODE128.slice(0, 106).forEach((p, i) => assert.equal(sum(p), 11, `patrón ${i}`));
  assert.equal(sum(CODE128[106]), 13); // Stop
  // Suma de comprobación calculada a mano con la fórmula del estándar:
  // '8'=24 '.'=14 '1'=17 '6'=22 '.'=14 '0'=16 → 104 + 24·1 + 14·2 + 17·3 + 22·4 + 14·5 + 16·6 = 461 → 461 mod 103 = 49
  assert.equal(code128Values('8.16.0').checksum, 49);
  // 'PJJ123C': 104 + 48 + 42·2 + 42·3 + 17·4 + 18·5 + 19·6 + 35·7 = 879 → 879 mod 103 = 55
  assert.equal(code128Values('PJJ123C').checksum, 55);
  const w = code128B('8.16.0');
  assert.equal(w.reduce((a, b) => a + b, 0), 11 * (1 + 6 + 1) + 13); // 101 módulos
  assert.equal(w.length % 2, 1); // empieza y acaba en barra
  // Decodificar las barras de vuelta (grupos de 6 anchos) → Start B, texto, checksum y Stop
  const symbols = [];
  for (let i = 0; i < w.length - 7; i += 6) symbols.push(CODE128.indexOf(w.slice(i, i + 6).join('')));
  assert.deepEqual(symbols, [104, 24, 14, 17, 22, 14, 16, 49]);
  assert.equal(w.slice(-7).join(''), CODE128[106]);
  const decoded = symbols.slice(1, -1).map((v) => String.fromCharCode(v + 32)).join('');
  assert.equal(decoded, '8.16.0');
  assert.throws(() => code128B('ñ'), /no admite/);
});

test('favicon: hexágono con el color del tema y punto de aviso opcional', async () => {
  const { faviconSvg } = await import('../Manager_install/ui/js/favicon.js');
  const plain = faviconSvg('#b4a7f5', false);
  assert.match(plain, /stroke="#b4a7f5"/);
  assert.doesNotMatch(plain, /<circle/);
  assert.doesNotMatch(plain, /<rect|white/); // sin fondo y sin líneas blancas: todo en el color del tema
  const badge = faviconSvg('#3dff9e', true);
  assert.match(badge, /stroke="#3dff9e"/);
  assert.match(badge, /<circle[^>]+fill="#ff4d4f"/);
  assert.match(faviconSvg('', false), /stroke="#78DC9B"/); // sin color: el verde del logo
});

test('parseCurl: bash multilínea, comillas y $\'…\' (Copiar como cURL de Chrome)', () => {
  const { args } = parseCurl([
    "curl 'https://api.example.com/items?a=1&b=2' \\",
    "  -H 'accept: application/json' \\",
    '  -H "Authorization: Bearer abc\\"x" \\',
    "  --data-raw $'{\"name\":\"it\\'s\\n\"}'",
  ].join('\n'));
  assert.deepEqual(args, [
    'https://api.example.com/items?a=1&b=2',
    '-H', 'accept: application/json',
    '-H', 'Authorization: Bearer abc"x',
    '--data-raw', '{"name":"it\'s\n"}',
  ]);
});

test('parseCurl: formato cmd de Chrome (^) y PowerShell (`)', () => {
  const cmd = parseCurl('curl ^"https://x.dev/a^" ^\n  -H ^"accept: */*^" ^\n  --data-raw ^"^{\\^"k\\^":1^}^"');
  assert.deepEqual(cmd.args, ['https://x.dev/a', '-H', 'accept: */*', '--data-raw', '{"k":1}']);
  const ps = parseCurl('curl.exe https://x.dev `\n -X POST');
  assert.deepEqual(ps.args, ['https://x.dev', '-X', 'POST']);
});

test('parseCurl: opciones cortas agrupadas, descartadas y bloqueadas', () => {
  assert.deepEqual(parseCurl('curl -sSLk -XPOST -w "%{http_code}" -i https://x.dev').args, ['-Lk', '-X', 'POST', 'https://x.dev']);
  assert.deepEqual(parseCurl('curl --silent --write-out=x --max-time 5 https://x.dev').args, ['--max-time', '5', 'https://x.dev']);
  assert.equal(parseCurl('curl -m 5 https://x.dev').timeoutMs, 7000);
  assert.throws(() => parseCurl('curl -o salida.json https://x.dev'), /-o no se admite/);
  assert.throws(() => parseCurl('curl -sO https://x.dev/f.zip'), /-O no se admite/);
  assert.throws(() => parseCurl('curl --output=f https://x.dev'), /--output no se admite/);
  assert.throws(() => parseCurl('curl -H "x: 1"'), /URL/);
  assert.throws(() => parseCurl("curl 'https://x.dev"), /comillas/);
  assert.throws(() => parseCurl('  '), /Pega/);
});

test('readInstallDate: lee la fecha que escribe el instalador', () => {
  assert.equal(readInstallDate('#!/bin/bash\n# Fecha de creación: 2025-02-27\n# Fecha de instalación: 2026-11-27 10:42:05\n# resto'), '2026-11-27 10:42:05');
  assert.equal(readInstallDate('#!/bin/bash\n# sin instalar (repo de origen)\n'), null);
  assert.equal(readInstallDate(''), null);
});

// Módulo del navegador (ES module): Node 22 lo carga con import() aunque sea .js
const curlHistory = () => import('../Manager_install/ui/js/curl-history.js');

test('curl-history: exportar e importar conserva los comandos', async () => {
  const { formatHistory, parseHistoryText } = await curlHistory();
  const cmds = [
    "curl 'https://a.dev/x' \\\n  -H 'accept: application/json'",
    "curl -X POST https://b.dev --data-raw $'{\\n\\n  \"k\": 1\\n}'",
    "curl https://c.dev -d 'linea1\n\nlinea3'", // línea en blanco dentro del comando
  ];
  const txt = formatHistory(cmds, { version: '8.6.0', date: '2026-11-27 10:42' });
  assert.match(txt, /^# Historial cURL · mfs 8\.6\.0 · exportado 2026-11-27 10:42/);
  assert.match(txt, /# ── curl 3 ──/);
  assert.deepEqual(parseHistoryText(txt), cmds);
  assert.deepEqual(parseHistoryText(txt.replace(/\n/g, '\r\n')), cmds.map((c) => c.replace(/\n/g, '\n')));
});

test('curl-history: .txt escrito a mano, sin separadores', async () => {
  const { parseHistoryText } = await curlHistory();
  const txt = '﻿# mis curls\n\ncurl https://a.dev\n\n# login\ncurl -X POST https://b.dev \\\n  -d x=1\n\nesto no es un curl\n\ncurl https://a.dev\n';
  assert.deepEqual(parseHistoryText(txt), ['curl https://a.dev', 'curl -X POST https://b.dev \\\n  -d x=1']);
  assert.deepEqual(parseHistoryText(''), []);
});

test('curl-history: redactCurl oculta credenciales y deja lo demás', async () => {
  const { redactCurl } = await curlHistory();
  assert.equal(redactCurl("curl https://a.dev -H 'Authorization: Bearer abc.def' -H 'accept: application/json'"),
    "curl https://a.dev -H 'Authorization: ***' -H 'accept: application/json'");
  assert.equal(redactCurl('curl https://a.dev -H "cookie: a=b; c=d"'), 'curl https://a.dev -H "cookie: ***"');
  assert.equal(redactCurl('curl -u user:pass https://a.dev'), 'curl -u *** https://a.dev');
  assert.equal(redactCurl("curl --cookie='s=1' --user-agent 'x' https://a.dev"), "curl --cookie='***' --user-agent 'x' https://a.dev");
  assert.equal(redactCurl('curl ^"https://a.dev^" -H ^"X-Api-Key: k1^" -b ^"s=1^"'), 'curl ^"https://a.dev^" -H ^"X-Api-Key: ***^" -b ^"***^"');
  assert.equal(redactCurl('curl https://a.dev?token=abc'), 'curl https://a.dev?token=abc'); // la URL no se toca
});

test('quips: la frase del 👾 depende del estado del panel', async () => {
  const { pickQuip, RANDOM_QUIPS } = await import('../Manager_install/ui/js/quips.js');
  const r = (o) => ({ status: 'idle', cloned: true, changes: 0, locked: false, ...o });
  // rand fijo 0.3: no cae en la frase al azar (≥ 0.25) y elige la frase 0 de las categorías de 3 y la 1 de las de 4
  const at = (v) => () => v;
  assert.equal(pickQuip([], at(0.5)), 'Sin repos a la vista. ¿Editar lista?');
  // Prioridad: bloqueado gana a cambios sin commit; error gana a en ejecución
  assert.equal(pickQuip([r({ locked: true, changes: 2 })], at(0.3)), '1 repo con index.lock. Git está en huelga');
  assert.equal(pickQuip([r({ status: 'error' }), r({ status: 'running' })], at(0.3)), '1 error. Respira, lee el log, vuelve a intentar');
  assert.equal(pickQuip([r({ status: 'running' }), r({ status: 'running' }), r({ status: 'stopping' })], at(0.3)), '3 procesos corriendo: el ventilador lo sabe');
  assert.equal(pickQuip([r({ status: 'running' })], at(0.3)), '1 proceso corriendo: el ventilador lo sabe'); // singular
  assert.equal(pickQuip([r({ changes: 4 }), r({ changes: 1 })], at(0.6)), '2 repos piden un commit con buen mensaje');
  assert.equal(pickQuip([r({ cloned: false })], at(0.3)), '1 repo esperando su primer pull');
  assert.equal(pickQuip([r(), r()], at(0.3)), 'Working tree clean. Disfruta el momento');
  // Por debajo de 0.25: frase al azar aunque haya categoría
  assert.equal(pickQuip([r({ status: 'running' })], at(0)), RANDOM_QUIPS[0]);
});

test('idle: aviso de inactividad tras N minutos', async () => {
  const { isIdle } = await import('../Manager_install/ui/js/idle.js');
  const t0 = 1_000_000;
  assert.equal(isIdle(t0, t0 + 10 * 3600000, 0), false); // desactivado
  assert.equal(isIdle(t0, t0 + 30 * 60000 - 1000, 30), false); // 29:59
  assert.equal(isIdle(t0, t0 + 30 * 60000, 30), true); // 30:00
  assert.equal(isIdle(t0, t0 + 3000, 0.05), true); // 0.05 min = 3 s
  assert.equal(isIdle(t0, t0 + 2999, 0.05), false);
});

test('idle: los mensajes rotan sin repetir el anterior', async () => {
  const { pickIdleMessage, IDLE_MESSAGES } = await import('../Manager_install/ui/js/idle.js');
  const n = IDLE_MESSAGES.length;
  for (const m of IDLE_MESSAGES) for (const k of ['l1', 'big', 'l2', 'l3']) assert.ok(m[k] && m[k].trim(), `falta ${k}`);
  assert.notEqual(pickIdleMessage(0, () => 0), 0);
  for (let prev = -1; prev < n; prev++) {
    for (const r of [0, 0.25, 0.5, 0.75, 0.9999]) {
      const i = pickIdleMessage(prev, () => r);
      assert.ok(i >= 0 && i < n, `fuera de rango: ${i}`);
      assert.notEqual(i, prev);
    }
  }
  assert.equal(pickIdleMessage(0, () => 0.5, 1), 0); // un solo mensaje: siempre ese
});

test('workday: estado y avance de la jornada', async () => {
  const { workProgress, fmtRemaining } = await import('../Manager_install/ui/js/workday.js');
  const at = (h, m = 0) => new Date(2026, 10, 27, h, m);
  assert.equal(workProgress(at(13), '09:00', 0).state, 'off');
  assert.equal(workProgress(at(8), '09:00', 8).state, 'before');
  const mid = workProgress(at(13), '09:00', 8);
  assert.equal(mid.state, 'during');
  assert.equal(mid.progress, 0.5);
  assert.equal(fmtRemaining(mid.remainingMs), '4 h 00 min');
  assert.equal(workProgress(at(17, 30), '09:00', 8).state, 'after');
  // Turno nocturno: 22:00 + 8 h, a las 02:00 del día siguiente va por la mitad
  const night = workProgress(at(2), '22:00', 8);
  assert.equal(night.state, 'during');
  assert.equal(night.progress, 0.5);
  assert.equal(workProgress(at(21), '22:00', 8).state, 'before');
  assert.equal(fmtRemaining(45 * 60000), '45 min');
});

test('logview: color de las líneas del log', async () => {
  const { lineClass: cls } = await import('../Manager_install/ui/js/logview.js');
  assert.equal(cls('[ERROR] No se pudo clonar'), 'err');
  assert.equal(cls('npm ERR! code ENOENT'), 'err');
  assert.equal(cls('TypeError: Exception in thread'), 'err');
  assert.equal(cls('fatal: not a git repository'), 'err');
  assert.equal(cls('webpack compiled with 2 errors'), 'err');
  assert.equal(cls('[WARNING] Rama inexistente'), 'warn');
  assert.equal(cls('WARN deprecated package'), 'warn');
  assert.equal(cls('Found 0 errors. Watching for file changes.'), '');
  assert.equal(cls('[INFO] Procesando app'), '');
});

test('notify: qué cambios de estado generan aviso', async () => {
  const { notifyKind } = await import('../Manager_install/ui/js/notify.js');
  const run = (compile) => ({ status: 'running', action: 'run', compile });
  assert.equal(notifyKind(run('compiling'), run('ready')), 'ready');
  assert.equal(notifyKind(run('ready'), run('ready')), null); // sin repetir
  assert.equal(notifyKind(run('compiling'), run('failed')), 'failed');
  assert.equal(notifyKind({ status: 'running', action: 'pull' }, { status: 'ok', action: 'pull' }), 'ok');
  assert.equal(notifyKind({ status: 'running', action: 'install' }, { status: 'error', action: 'install' }), 'error');
  assert.equal(notifyKind({ status: 'stopping', action: 'run' }, { status: 'stopped', action: 'run' }), null); // detener no avisa
  assert.equal(notifyKind({ status: 'idle' }, { status: 'running', action: 'pull' }), null);
});

test('notify: aviso al terminar la acción git en paralelo al run', async () => {
  const { notifyGitKind } = await import('../Manager_install/ui/js/notify.js');
  assert.equal(notifyGitKind({ status: 'running' }, { status: 'ok' }), 'ok');
  assert.equal(notifyGitKind({ status: 'running' }, { status: 'error' }), 'error');
  assert.equal(notifyGitKind({ status: 'ok' }, { status: 'ok' }), null); // sin repetir
  assert.equal(notifyGitKind(null, { status: 'running' }), null);
  assert.equal(notifyGitKind({ status: 'running' }, null), null);
});

test('notify: agrupa varios avisos en una notificación (errores primero, sonora solo con error)', async () => {
  const { groupNotices } = await import('../Manager_install/ui/js/notify.js');
  const all = groupNotices([
    { repo: 'a', kind: 'ready' }, { repo: 'b', kind: 'ready' }, { repo: 'c', kind: 'failed' }, { repo: 'd', kind: 'ok' },
  ]);
  assert.equal(all.title, '1 con error · 2 listos · 1 terminado');
  assert.equal(all.body, 'c, a, b, d');
  assert.equal(all.silent, false);
  assert.deepEqual(all.errors, ['c']);
  const many = groupNotices('abcdefg'.split('').map((repo) => ({ repo, kind: 'ready' })));
  assert.equal(many.title, '7 listos');
  assert.equal(many.body, 'a, b, c, d y 3 más');
  assert.equal(many.silent, true);
});

test('notify: resumen de un lote', async () => {
  const { batchNotice } = await import('../Manager_install/ui/js/notify.js');
  assert.deepEqual(batchNotice({ action: 'pull', ok: ['a', 'b'], error: [] }), { title: 'pull: 2 ok', body: 'Todos terminaron sin errores.', silent: true });
  const bad = batchNotice({ action: 'install', ok: ['a'], error: ['b', 'c'] });
  assert.equal(bad.title, 'install: 1 ok · 2 con error');
  assert.equal(bad.body, 'Con error: b, c');
  assert.equal(bad.silent, false);
});

test('slot git: con Run vivo solo status/commit/push/pull van en paralelo; nunca dos git a la vez', async () => {
  const { pickSlot } = require('../Manager_install/ui/server.js');
  const run = { status: 'running', action: 'run' };
  assert.equal(pickSlot(undefined, undefined, 'install'), 'main');
  assert.equal(pickSlot(run, undefined, 'pull'), 'git');
  assert.equal(pickSlot(run, undefined, 'commit'), 'git');
  assert.equal(pickSlot(run, undefined, 'install'), null);
  assert.equal(pickSlot(run, undefined, 'checkout'), null);
  assert.equal(pickSlot(run, undefined, 'run'), null);
  assert.equal(pickSlot({ status: 'stopping', action: 'run' }, undefined, 'pull'), null);
  assert.equal(pickSlot({ status: 'running', action: 'install' }, undefined, 'pull'), null);
  assert.equal(pickSlot(run, { status: 'running', action: 'pull' }, 'push'), null);
  assert.equal(pickSlot({ status: 'stopped', action: 'run' }, { status: 'running', action: 'pull' }, 'checkout'), null);
  assert.equal(pickSlot({ status: 'stopped', action: 'run' }, { status: 'running', action: 'pull' }, 'install'), 'main');
  assert.equal(pickSlot(run, { status: 'ok', action: 'pull' }, 'push'), 'git');

  const { canAct, gitSummary } = await import('../Manager_install/ui/js/core.js');
  const card = { status: 'running', action: 'run', git: null };
  assert.equal(canAct(card, 'pull'), true);
  assert.equal(canAct(card, 'install'), false);
  assert.equal(canAct({ ...card, git: { status: 'running', action: 'pull' } }, 'commit'), false);
  assert.equal(canAct({ status: 'idle' }, 'install'), true);
  assert.equal(gitSummary('pull', 'ok', ['Already up to date.']), 'pull: ya al día');
  assert.equal(gitSummary('pull', 'ok', [' 3 files changed, 10 insertions(+)']), 'pull: 3 archivos actualizados');
  assert.equal(gitSummary('push', 'error', []), 'push con error · ver el log Git');
});

test('explorador: migas de la ruta (Windows, Unix, UNC, raíz)', async () => {
  const { pathCrumbs } = await import('../Manager_install/ui/js/fs-path.js');
  assert.deepEqual(pathCrumbs('C:\\Users\\DARK-'), [
    { label: 'C:', path: 'C:\\' }, { label: 'Users', path: 'C:\\Users' }, { label: 'DARK-', path: 'C:\\Users\\DARK-' },
  ]);
  assert.deepEqual(pathCrumbs('C:\\'), [{ label: 'C:', path: 'C:\\' }]);
  assert.deepEqual(pathCrumbs('/home/nox/tools', '/'), [
    { label: '/', path: '/' }, { label: 'home', path: '/home' }, { label: 'nox', path: '/home/nox' }, { label: 'tools', path: '/home/nox/tools' },
  ]);
  assert.deepEqual(pathCrumbs('\\\\srv\\share\\listas'), [
    { label: '\\\\srv\\share', path: '\\\\srv\\share\\' }, { label: 'listas', path: '\\\\srv\\share\\listas' },
  ]);
  assert.deepEqual(pathCrumbs(''), []);
});

test('explorador: recientes con etiquetas distintas aunque el archivo se llame igual', async () => {
  const { recentLabels } = await import('../Manager_install/ui/js/fs-path.js');
  assert.deepEqual(recentLabels(['C:\\tools\\manager_scripts\\listRep.txt', 'C:\\work\\apis\\listRep.txt']),
    ['manager_scripts/listRep.txt', 'apis/listRep.txt']);
  assert.deepEqual(recentLabels(['C:\\a\\x\\listRep.txt', 'C:\\b\\x\\listRep.txt', 'C:\\c\\otra.txt']),
    ['a/x/listRep.txt', 'b/x/listRep.txt', 'c/otra.txt']);
  assert.deepEqual(recentLabels(['listRep.txt']), ['listRep.txt']);
});

test('explorador: historial atrás/adelante como un navegador', async () => {
  const { historyPush, HISTORY_MAX } = await import('../Manager_install/ui/js/fs-path.js');
  let h = { list: [], pos: -1 };
  h = historyPush(h, { dir: 'C:\\' });
  h = historyPush(h, { dir: 'C:\\Users' });
  h = historyPush(h, { dir: 'C:\\Users' }); // misma vista: no se duplica
  assert.equal(h.list.length, 2);
  h = { ...h, pos: 0 }; // atrás
  h = historyPush(h, { dir: 'D:\\' }); // navegar desde atrás descarta lo de delante
  assert.deepEqual(h.list.map((e) => e.dir), ['C:\\', 'D:\\']);
  h = historyPush(h, { dir: 'D:\\', search: 'listRep' }); // una búsqueda es otra vista
  assert.equal(h.pos, 2);
  for (let i = 0; i < HISTORY_MAX + 10; i++) h = historyPush(h, { dir: `C:\\d${i}` });
  assert.equal(h.list.length, HISTORY_MAX);
  assert.equal(h.pos, HISTORY_MAX - 1);
});

test('palette: filtro de comandos por palabras, sin tildes', async () => {
  const { filterCommands } = await import('../Manager_install/ui/js/palette.js');
  const cmds = [
    { label: 'Run en los marcados', hint: 'Acción' },
    { label: 'Nueva rama…', hint: 'Git' },
    { label: 'Ver log: api-pagos', hint: 'APIs' },
  ];
  assert.deepEqual(filterCommands(cmds, '').length, 3);
  assert.deepEqual(filterCommands(cmds, 'accion').map((c) => c.label), ['Run en los marcados']);
  assert.deepEqual(filterCommands(cmds, 'git rama').map((c) => c.label), ['Nueva rama…']);
  assert.deepEqual(filterCommands(cmds, 'LOG pagos').map((c) => c.label), ['Ver log: api-pagos']);
  assert.deepEqual(filterCommands(cmds, 'nada'), []);
});

test('palette: orden por relevancia y recientes', async () => {
  const { rankCommands } = await import('../Manager_install/ui/js/palette.js');
  const cmds = [
    { id: 'log-search', label: 'Buscar en el log', group: 'Herramientas' },
    { id: 'log:api', label: 'Ver log: api', group: 'Repos' },
    { id: 'logo', label: 'Cambiar logotipo', group: 'Vista' },
    { id: 'ps', label: 'Procesos Node', group: 'Herramientas' },
  ];
  const ids = (r) => r.map((c) => c.id);
  // "log": al inicio de una palabra (Buscar en el log, Ver log) antes que dentro (logotipo empieza por "log" → prefijo de palabra también)
  assert.deepEqual(ids(rankCommands(cmds, 'logo')), ['logo']);
  assert.deepEqual(ids(rankCommands(cmds, 'proc')), ['ps']); // prefijo del texto
  assert.deepEqual(ids(rankCommands(cmds, 'herramientas')), ['log-search', 'ps']); // solo en el grupo: se conserva el orden
  assert.deepEqual(ids(rankCommands(cmds, 'node proc')), ['ps']); // todas las palabras, en cualquier orden
  // Prefijo del texto gana a palabra interna
  assert.deepEqual(ids(rankCommands([{ id: 'a', label: 'Ver cambios' }, { id: 'b', label: 'Cambiar rama' }], 'camb')), ['b', 'a']);
  // Recientes suben con el mismo encaje
  assert.deepEqual(ids(rankCommands(cmds, 'log', ['log:api'])), ['log:api', 'log-search', 'logo']);
  assert.equal(rankCommands(cmds, '').length, 4);
});

test('palette: secciones con la caja vacía, @ para repos y categorías', async () => {
  const { buildRows, parseQuery } = await import('../Manager_install/ui/js/palette.js');
  const cmds = [
    { id: 'run', label: 'Run en los marcados', group: 'Acciones' },
    { id: 'git-push', label: 'Push', group: 'Git' },
    { id: 'curl', label: 'cURL', group: 'Herramientas' },
    { id: 'log:api-pagos', label: 'Ver log: api-pagos', group: 'Repos', hint: 'Pagos' },
    { id: 'log:web', label: 'Ver log: web', group: 'Repos' },
  ];
  assert.deepEqual(parseQuery('  @api pagos'), { repoOnly: true, text: 'api pagos' });
  assert.deepEqual(parseQuery('push'), { repoOnly: false, text: 'push' });
  const shape = (rows) => rows.map((r) => (r.type === 'cmd' ? r.c.id : r.type === 'head' ? `head:${r.text}` : 'tip'));
  // Vacía: Recientes primero (sin repetirse abajo), secciones y aviso de repos en lugar de listarlos
  assert.deepEqual(shape(buildRows(cmds, '', { recent: ['curl', 'no-existe'] })),
    ['head:Recientes', 'curl', 'head:Acciones', 'run', 'head:Git', 'git-push', 'tip']);
  // @: solo repos; con texto, ordenados
  assert.deepEqual(shape(buildRows(cmds, '@')), ['log:api-pagos', 'log:web']);
  assert.deepEqual(shape(buildRows(cmds, '@pagos')), ['log:api-pagos']);
  assert.deepEqual(shape(buildRows(cmds, 'pu')), ['git-push']); // al escribir, sin cabeceras
  // Categoría
  assert.deepEqual(shape(buildRows(cmds, '', { cat: 'Git' })), ['git-push']);
  assert.deepEqual(shape(buildRows(cmds, 'ver', { cat: 'Repos' })), ['log:api-pagos', 'log:web']);
});

test('importar: organizaciones recientes sin duplicados, máximo 8 y nunca con token', async () => {
  const { pushRecent, recentLabel, stripPassword } = await import('../Manager_install/ui/js/repo-filter.js');
  let r = pushRecent([], 'octocat');
  r = pushRecent(r, 'https://dev.azure.com/org/proj');
  r = pushRecent(r, 'Octocat/'); // mismo que octocat: sube al principio, sin duplicar
  assert.deepEqual(r, ['Octocat/', 'https://dev.azure.com/org/proj']);
  // Máximo 8, el más reciente primero
  let many = [];
  for (let i = 1; i <= 10; i++) many = pushRecent(many, `org${i}`);
  assert.equal(many.length, 8);
  assert.equal(many[0], 'org10');
  // Con credenciales en la URL: se guarda sin el token
  const withTok = pushRecent([], 'https://usuario:secreto@dev.azure.com/org/proj');
  assert.deepEqual(withTok, ['https://usuario@dev.azure.com/org/proj']);
  assert.doesNotMatch(JSON.stringify(withTok), /secreto/);
  assert.equal(stripPassword('octocat'), 'octocat');
  // Valores vacíos o basura en localStorage no rompen
  assert.deepEqual(pushRecent(['a', '', null, 3], ''), ['a']);
  assert.deepEqual(pushRecent(undefined, ''), []);
  // Etiqueta corta del chip
  assert.equal(recentLabel('https://dev.azure.com/mi%20org/Pagos'), 'mi org/Pagos');
  assert.equal(recentLabel('https://empresa.visualstudio.com/Pagos/_git/api'), 'empresa/Pagos');
  assert.equal(recentLabel('octocat'), 'octocat');
});

test('empty-art: personaje al azar sin repetir y frases suficientes', async () => {
  const { EMPTY_ARTS, pickEmptyArt, pickPhrase } = await import('../Manager_install/ui/js/empty-art.js');
  const ids = EMPTY_ARTS.map((a) => a.id);
  assert.deepEqual(ids, ['pulpo', 'gato', 'astronauta', 'terminal']);
  for (const a of EMPTY_ARTS) assert.ok(a.phrases.length >= 3, `${a.id}: pocas frases`);
  for (const prev of [null, ...ids]) {
    for (const r of [0, 0.3, 0.6, 0.9999]) {
      const id = pickEmptyArt(prev, () => r);
      assert.ok(ids.includes(id)); assert.notEqual(id, prev);
    }
  }
  assert.ok(EMPTY_ARTS[1].phrases.includes(pickPhrase('gato', () => 0.5)));
});

test('list-art: ilustración del final de la lista al azar sin repetir la anterior', async () => {
  const { LIST_ARTS, pickListArt } = await import('../Manager_install/ui/js/list-art.js');
  assert.deepEqual(LIST_ARTS, ['audifonos', 'auriculares', 'cerebro']);
  for (const prev of [null, ...LIST_ARTS]) {
    for (const r of [0, 0.5, 0.9999]) {
      const id = pickListArt(prev, () => r);
      assert.ok(LIST_ARTS.includes(id)); assert.notEqual(id, prev);
    }
  }
});

// Importar de GitHub: filtro por nombre (repo-filter.js)
const ghRepos = [
  { url: 'https://github.com/o/api-pagos', name: 'api-pagos' },
  { url: 'https://github.com/o/api-pagos-test', name: 'api-pagos-test' },
  { url: 'https://github.com/o/core-Gestión', name: 'core-Gestión' },
  { url: 'https://github.com/o/web-front', name: 'web-front', fork: true },
  { url: 'https://github.com/o/api-legacy', name: 'api-legacy', archived: true },
];
const names = (rs) => rs.map((r) => r.name);

test('repo-filter: contiene / no contiene, sin tildes ni mayúsculas', async () => {
  const { filterRepos } = await import('../Manager_install/ui/js/repo-filter.js');
  // Sin filtro: todos menos los archivados (ocultos por defecto)
  assert.deepEqual(names(filterRepos(ghRepos)), ['api-pagos', 'api-pagos-test', 'core-Gestión', 'web-front']);
  assert.equal(filterRepos(ghRepos, { skipArchived: false }).length, 5);
  // Contiene: basta una palabra (OR), separadas por comas o espacios
  assert.deepEqual(names(filterRepos(ghRepos, { include: 'pagos, gestion' })), ['api-pagos', 'api-pagos-test', 'core-Gestión']);
  assert.deepEqual(names(filterRepos(ghRepos, { include: 'CORE' })), ['core-Gestión']);
  // No contiene: descarta si coincide cualquiera, y gana sobre "contiene"
  assert.deepEqual(names(filterRepos(ghRepos, { include: 'api', exclude: 'test' })), ['api-pagos']);
  assert.deepEqual(names(filterRepos(ghRepos, { exclude: 'api web' })), ['core-Gestión']);
  // Forks
  assert.deepEqual(names(filterRepos(ghRepos, { skipForks: true })), ['api-pagos', 'api-pagos-test', 'core-Gestión']);
  assert.deepEqual(filterRepos(ghRepos, { include: 'nada' }), []);
});

test('repo-filter: comodín *', async () => {
  const { filterRepos, termMatches } = await import('../Manager_install/ui/js/repo-filter.js');
  assert.deepEqual(names(filterRepos(ghRepos, { include: 'api-*' })), ['api-pagos', 'api-pagos-test']);
  assert.deepEqual(names(filterRepos(ghRepos, { exclude: '*-test' })), ['api-pagos', 'core-Gestión', 'web-front']);
  assert.equal(termMatches('*pag*', 'api-pagos'), true);
  assert.equal(termMatches('pagos*', 'api-pagos'), false); // con comodín el patrón es completo
  assert.equal(termMatches('a.i*', 'api-x'), false); // el punto es literal, no "cualquier carácter"
});

test('repo-filter: añadir a la lista sin duplicar y con grupo', async () => {
  const { appendToList, urlKey } = await import('../Manager_install/ui/js/repo-filter.js');
  assert.equal(urlKey('https://github.com/O/r.git npm run dev #NEW'), 'https://github.com/o/r');
  const list = '## Grupo A\nhttps://github.com/o/a.git\nhttps://github.com/o/b #EXCLUDE';
  const r = appendToList(list, ['https://github.com/o/a', 'https://github.com/o/b', 'https://github.com/o/c', 'https://github.com/o/c'], 'Pagos');
  assert.equal(r.added, 1);
  assert.equal(r.skipped, 3);
  assert.equal(r.text, list + '\n\n## Pagos\nhttps://github.com/o/c\n');
  // Nada nuevo: el texto no cambia
  assert.deepEqual(appendToList(list, ['https://github.com/o/a/']), { text: list, added: 0, skipped: 1 });
  // Lista vacía y "## " ya escrito en el grupo
  assert.equal(appendToList('', ['https://github.com/o/x'], '## X').text, '## X\nhttps://github.com/o/x\n');
});

test('repo-filter: antigüedad del último push', async () => {
  const { fmtAgo } = await import('../Manager_install/ui/js/repo-filter.js');
  const now = Date.parse('2026-12-01T12:00:00Z');
  const ago = (d) => new Date(now - d * 86400000).toISOString();
  assert.equal(fmtAgo(ago(0.2), now), 'hoy');
  assert.equal(fmtAgo(ago(1), now), 'ayer');
  assert.equal(fmtAgo(ago(5), now), 'hace 5 días');
  assert.equal(fmtAgo(ago(45), now), 'hace 1 mes');
  assert.equal(fmtAgo(ago(400), now), 'hace 1 año');
  assert.equal(fmtAgo(null, now), '');
});

// Guía: markdown.js (README renderizado) y guide-diagrams.js
test('markdown: escapa el HTML del .md y solo enlaza http(s) y anclas', async () => {
  const { renderMarkdown, inline } = await import('../Manager_install/ui/js/markdown.js');
  const { html } = renderMarkdown('Hola <script>alert(1)</script> <img src=x onerror=alert(1)>');
  assert.ok(!html.includes('<script') && !html.includes('<img'));
  assert.match(html, /&lt;script&gt;/);
  assert.equal(inline('[web](https://a.dev) [ir](#requisitos) [archivo](VERSION) [js](javascript:alert(1))'),
    '<a href="https://a.dev" target="_blank" rel="noopener noreferrer">web</a> <a href="#requisitos" data-anchor="requisitos">ir</a> archivo js');
  assert.equal(inline('`**no**` **sí** *cursiva* `a*b*c`'), '<code>**no**</code> <strong>sí</strong> <em>cursiva</em> <code>a*b*c</code>');
});

test('markdown: títulos con id e índice, listas, código, tablas y avisos', async () => {
  const { renderMarkdown } = await import('../Manager_install/ui/js/markdown.js');
  const md = [
    '# Título', '## Archivo de Repositorios (`listRep.txt`)', '### Instalación', '## Instalación',
    '1. **Uno**:', '   - a', '   - b', '', '2. Dos:', '   ```bash', '   chmod +x *.sh', '   ```',
    '', '| Comando | Descripción |', '|---|---|', '| `mfs pull` | Clona |',
    '', '>[!WARNING]', '> Cuidado con `mfs kill`.', '', '>[!TIP] Notas', '- suelta',
  ].join('\n');
  const { html, toc } = renderMarkdown(md);
  assert.deepEqual(toc.map((t) => t.id), ['archivo-de-repositorios-listreptxt', 'instalacion', 'instalacion-1']);
  assert.equal((html.match(/<ol>/g) || []).length, 1); // "1." y "2." separados por una línea en blanco: una sola lista
  assert.match(html, /<li><strong>Uno<\/strong>:\n<ul><li>a<\/li><li>b<\/li><\/ul><\/li>/);
  assert.match(html, /<pre class="md-code" data-lang="bash"><code>chmod \+x \*\.sh<\/code><\/pre>/);
  assert.match(html, /<td><code>mfs pull<\/code><\/td><td>Clona<\/td>/);
  assert.match(html, /<div class="md-alert md-warning"><p class="md-alert-title">Atención<\/p><p>Cuidado con <code>mfs kill<\/code>\.<\/p><\/div>/);
  assert.match(html, /md-tip"><p class="md-alert-title">Notas<\/p><\/div>\n<ul><li>suelta<\/li><\/ul>/);
});

test('markdown: el readme.md real se renderiza entero', async () => {
  const { renderMarkdown } = await import('../Manager_install/ui/js/markdown.js');
  const md = require('node:fs').readFileSync(path.join(__dirname, '../Manager_install/readme.md'), 'utf8');
  const { html, toc } = renderMarkdown(md);
  let inFence = false; // los "## Grupo" del ejemplo de lista van dentro de un bloque de código: no son títulos
  const h2 = md.split('\n').filter((l) => { if (/^\s*```/.test(l)) inFence = !inFence; return !inFence && /^## /.test(l); }).length;
  assert.equal(toc.filter((t) => t.level === 2).length, h2);
  assert.ok(!/^&gt;/m.test(html), 'quedó una cita sin procesar');
  assert.ok(!/```/.test(html), 'quedó un bloque de código sin procesar');
  // Los enlaces de "Ver en README" de la guía apuntan a títulos que existen
  for (const id of ['instalacion-de-la-herramienta', 'archivo-de-repositorios-listreptxt', 'ejemplos-de-uso', 'panel-web-local-mfs-ui']) {
    assert.ok(html.includes(`id="${id}"`), `falta el título ${id}`);
  }
});

test('guide-diagrams: SVG accesibles y sin texto sin escapar', async () => {
  const { DIAGRAMS } = await import('../Manager_install/ui/js/guide-diagrams.js');
  assert.deepEqual(DIAGRAMS.map((d) => d.id), ['install', 'flow', 'both', 'states', 'launchpad']);
  for (const d of DIAGRAMS) {
    const s = d.svg();
    assert.match(s, /^<svg class="gd" viewBox="0 0 \d+ \d+" role="img" aria-labelledby=/);
    assert.match(s, /<title id="gd-[a-z]+-t">/);
    assert.ok(!s.includes('url(#MARK)'), `${d.id}: flecha sin marcador`);
    assert.ok(!/<text[^>]*>[^<]*<(?!\/text)/.test(s), `${d.id}: texto con < sin escapar`);
    assert.ok(d.intro && d.readme, `${d.id}: falta intro o enlace al README`);
  }
});

test('parseCurlOutput: último bloque de cabeceras, cuerpo y métricas', () => {
  const out = parseCurlOutput([
    'HTTP/1.1 301 Moved', 'Location: /b', '', 'HTTP/2 200', 'content-type: application/json', 'x-a: 1:2', '', '{"ok":true}',
  ].join('\r\n') + '\n__MFS_CURL__200 0.123 11 application/json');
  assert.equal(out.status, 200);
  assert.equal(out.timeMs, 123);
  assert.equal(out.size, 11);
  assert.equal(out.contentType, 'application/json');
  assert.deepEqual(out.headers, [['content-type', 'application/json'], ['x-a', '1:2']]);
  assert.equal(out.body, '{"ok":true}');
});

test('parseAzureSource: URL de un repo con usuario:token → org + proyecto, sin token', () => {
  const src = parseAzureSource('https://usuario.ejemplo:secreto@dev.azure.com/OrgEjemplo/ProyectoDemo/_git/portal-app-demo');
  assert.deepEqual(src, { org: 'OrgEjemplo', project: 'ProyectoDemo', user: 'usuario.ejemplo' });
});

test('parseAzureSource: solo org, proyecto con espacios, visualstudio.com y forma corta', () => {
  assert.deepEqual(parseAzureSource('https://dev.azure.com/miorg'), { org: 'miorg', project: '', user: '' });
  assert.deepEqual(parseAzureSource('https://dev.azure.com/miorg/Mi%20Proyecto/'), { org: 'miorg', project: 'Mi Proyecto', user: '' });
  assert.deepEqual(parseAzureSource('https://miorg.visualstudio.com/DefaultCollection/Proy/_git/r'), { org: 'miorg', project: 'Proy', user: '' });
  assert.deepEqual(parseAzureSource('azure:miorg/Proy'), { org: 'miorg', project: 'Proy', user: '' });
});

test('detectRepoProvider: GitHub por nombre o URL, Azure por URL, resto rechazado', () => {
  assert.equal(parseAzureSource('octocat'), null);
  assert.equal(parseAzureSource('https://github.com/octocat'), null);
  assert.equal(detectRepoProvider('octocat').provider.id, 'github');
  assert.deepEqual(parseGithubSource('https://github.com/octocat/hello'), { owner: 'octocat' });
  assert.equal(detectRepoProvider('https://dev.azure.com/o/p').provider.id, 'azure');
  assert.throws(() => detectRepoProvider('https://gitlab.com/grupo'), /Formato no reconocido/);
});

// Procesos Node: a quién pertenece cada proceso (puertos + grupo de procesos de cada job)
test('parseNetstat: solo puertos en escucha (remoto :0), IPv4 e IPv6, sin depender del idioma', () => {
  const out = [
    '',
    'Conexiones activas',
    '',
    '  Proto  Dirección local          Dirección remota        Estado           PID',
    '  TCP    0.0.0.0:4200           0.0.0.0:0              LISTENING       1200',
    '  TCP    127.0.0.1:4200         127.0.0.1:51000        ESTABLISHED     1200',
    '  TCP    0.0.0.0:5173           0.0.0.0:0              ESCUCHANDO      1300',
    '  TCP    [::]:5173              [::]:0                 LISTENING       1300',
    '  TCP    [::1]:3000             [::]:0                 LISTENING       1200',
    '  UDP    0.0.0.0:5353           *:*                                    1400',
  ].join('\r\n');
  const map = parseNetstat(out);
  assert.deepEqual(map.get(1200), [3000, 4200]);
  assert.deepEqual(map.get(1300), [5173]);
  assert.equal(map.has(1400), false);
});

test('parseLsof: puertos en escucha por PID', () => {
  const out = [
    'COMMAND   PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME',
    'node     4321 dev   23u  IPv4 0x1234      0t0  TCP *:4200 (LISTEN)',
    'node     4321 dev   24u  IPv6 0x1235      0t0  TCP [::1]:4201 (LISTEN)',
    'node     5555 dev   20u  IPv4 0x1236      0t0  TCP 127.0.0.1:3000 (LISTEN)',
  ].join('\n');
  const map = parseLsof(out);
  assert.deepEqual(map.get(4321), [4200, 4201]);
  assert.deepEqual(map.get(5555), [3000]);
});

test('msysGroupWinpids: WINPIDs del grupo del bash; sin datos, solo el propio PID', () => {
  const ps = [
    '      PID    PPID    PGID     WINPID   TTY         UID    STIME COMMAND',
    '      100       1     100       9000  ?         197611 10:00:00 /usr/bin/bash',
    '      101     100     100       9001  ?         197611 10:00:01 /usr/bin/bash',
    '      102     101     100       9002  ?         197611 10:00:02 /c/Program Files/nodejs/node',
    '      200       1     200       9500  cons0     197611 09:00:00 /usr/bin/bash',
  ].join('\n');
  assert.deepEqual([...msysGroupWinpids(ps, 9000)].sort(), [9000, 9001, 9002]);
  assert.deepEqual([...msysGroupWinpids('', 9000)], [9000]);
});

test('attributeProcesses: grupo del job → panel, puerto del job → puerto, ajeno y paneles sin dueño', () => {
  const procs = [
    { pid: 9002, memory: '80 MB' },                      // node de npm, dentro del grupo del job "catalog"
    { pid: 7000, memory: '300 MB' },                     // ng serve (hijo nativo): escucha en el puerto de "catalog"
    { pid: 7100, memory: '120 MB' },                     // iniciado fuera del panel, con puerto propio
    { pid: 7200, memory: '50 MB' },                      // ajeno y sin puerto
    { pid: 8000, memory: '40 MB', self: true },          // este panel
    { pid: 8100, memory: '40 MB', panel: { port: 4778 } }, // otro panel mfs
    { pid: 3000, pgid: 3000, memory: '60 MB' },          // Unix: líder del grupo del job "shell"
  ];
  const out = attributeProcesses(procs, {
    jobs: [{ repo: 'catalog', action: 'run', port: 4200 }, { repo: 'shell', action: 'install', port: null }],
    portsByPid: new Map([[7000, [4200]], [7100, [5173]], [8000, [4777]]]),
    groupOf: new Map([[9000, 'catalog'], [9002, 'catalog'], [3000, 'shell']]),
  });
  const by = new Map(out.map((p) => [p.pid, p]));
  assert.deepEqual(by.get(9002).owner, { repo: 'catalog', action: 'run', via: 'panel' });
  assert.deepEqual(by.get(7000).owner, { repo: 'catalog', action: 'run', via: 'puerto' });
  assert.deepEqual(by.get(7000).ports, [4200]);
  assert.equal(by.get(7100).owner, null);
  assert.deepEqual(by.get(7100).ports, [5173]);
  assert.equal(by.get(7200).owner, null);
  assert.deepEqual(by.get(7200).ports, []);
  assert.equal(by.get(8000).owner, null);
  assert.equal(by.get(8100).owner, null);
  assert.deepEqual(by.get(3000).owner, { repo: 'shell', action: 'install', via: 'panel' });
});
// parse_repo_line (manager_repo.sh): se prueba la función real extraída del script, con Git Bash / bash.
// Se omite si no hay un bash adecuado (en Windows, el bash de System32 es WSL y no sirve).
const BASH_FOR_TESTS = (() => {
  const fs = require('node:fs');
  if (process.env.MFS_BASH && fs.existsSync(process.env.MFS_BASH)) return process.env.MFS_BASH;
  if (process.platform !== 'win32') return '/bin/bash';
  return ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe'].find((p) => fs.existsSync(p)) || null;
})();
function parseRepoLineBash(line) {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  const fn = /^parse_repo_line\(\) \{[\s\S]*?^\}/m.exec(src)[0];
  const out = require('node:child_process').execFileSync(BASH_FOR_TESTS,
    ['-c', `${fn}\nparse_repo_line "$1"; printf '%s\\n%s\\n%s' "$repo_url" "$repo_command" "$repo_flag"`, 'test', line], { encoding: 'utf8' });
  const [url, command, flag] = out.split('\n');
  return { url, command, flag };
}

test('parse_repo_line: conserva comillas y espacios del comando; #NEW y "" al final no son parte de él', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const u = 'https://github.com/org/demo.git';
  assert.deepEqual(parseRepoLineBash(u), { url: u, command: 'npm run start', flag: '' });
  assert.deepEqual(parseRepoLineBash(`  ${u}   npm run dev  `), { url: u, command: 'npm run dev', flag: '' });
  assert.deepEqual(parseRepoLineBash(`${u} npm run dev #NEW`), { url: u, command: 'npm run dev', flag: '#NEW' });
  assert.deepEqual(parseRepoLineBash(`${u} #NEW`), { url: u, command: 'npm run start', flag: '#NEW' });
  assert.deepEqual(parseRepoLineBash(`${u} node -e "console.log('a  b')"`), { url: u, command: `node -e "console.log('a  b')"`, flag: '' });
  assert.deepEqual(parseRepoLineBash(`${u} npm run start -- --port=4300 ""`), { url: u, command: 'npm run start -- --port=4300', flag: '' });
  assert.deepEqual(parseRepoLineBash(`${u}\tnpm run dev\t#NEW`), { url: u, command: 'npm run dev', flag: '#NEW' });
});

test('parseList: el comando del panel coincide con el de bash (comillas y espacios intactos)', () => {
  const [r] = parseList(`https://github.com/org/demo.git node -e "console.log('a  b')" #NEW`);
  assert.equal(r.command, `node -e "console.log('a  b')"`);
  assert.equal(r.isNew, true);
  const [s] = parseList('https://github.com/org/demo.git npm start ""');
  assert.equal(s.command, 'npm start');
  assert.equal(s.isNew, false);
});
test('pausa activa: intervalo fijo desde la última pausa, independiente de la actividad', async () => {
  const { breakDue, breakWait } = await import('../Manager_install/ui/js/idle.js');
  const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
  assert.equal(breakDue(t0 + 10 * 3600000, t0, 0), false); // desactivadas
  assert.equal(breakDue(t0 + 60 * 60000 - 1, t0, 60), false);
  assert.equal(breakDue(t0 + 60 * 60000, t0, 60), true);
  assert.equal(breakDue(t0, NaN, 60), false); // sin marca: aún no
  assert.equal(breakWait(t0, t0, 0), Infinity);
  assert.equal(breakWait(t0 + 15 * 60000, t0, 60), 45 * 60000);
  assert.equal(breakWait(t0 + 90 * 60000, t0, 60), 0); // vencida
  assert.equal(breakWait(t0, NaN, 30), 30 * 60000); // sin marca: cuenta desde ahora
});

test('pausa activa: sugerencias completas y rotación sin repetir', async () => {
  const { BREAK_MESSAGES, pickIdleMessage } = await import('../Manager_install/ui/js/idle.js');
  assert.ok(BREAK_MESSAGES.length >= 4);
  for (const m of BREAK_MESSAGES) for (const k of ['l1', 'big', 'l2', 'l3']) assert.ok(m[k] && m[k].trim(), `falta ${k}`);
  for (let prev = 0; prev < BREAK_MESSAGES.length; prev++) {
    for (const r of [0, 0.3, 0.99]) assert.notEqual(pickIdleMessage(prev, () => r, BREAK_MESSAGES.length), prev);
  }
});
test('terminalCommand: Git Bash en Windows, Terminal en macOS, emulador en Linux', () => {
  const dir = 'C:\\proyectos\\front\\catalog';
  // Windows: git-bash.exe junto al bash del panel (MFS_BASH = …\Git\usr\bin\bash.exe o …\Git\bin\bash.exe)
  const usr = terminalCommand('win32', dir, { bash: 'D:\\Git\\usr\\bin\\bash.exe', exists: (f) => f === 'D:\\Git\\git-bash.exe' });
  assert.deepEqual([usr.cmd, usr.args], ['D:\\Git\\git-bash.exe', [`--cd=${dir}`]]);
  const bin = terminalCommand('win32', dir, { bash: 'D:\\Git\\bin\\bash.exe', exists: (f) => f === 'D:\\Git\\git-bash.exe' });
  assert.equal(bin.cmd, 'D:\\Git\\git-bash.exe');
  // Windows: sin MFS_BASH, la ruta estándar de Git for Windows
  const std = terminalCommand('win32', dir, { bash: 'bash', exists: (f) => f === 'C:\\Program Files\\Git\\git-bash.exe' });
  assert.equal(std.cmd, 'C:\\Program Files\\Git\\git-bash.exe');
  // Windows con mintty (y el icono): mintty directo, con icono de Launch Pad, grupo propio y el entorno de git-bash.exe
  const ico = 'C:\\mfs\\ui\\launchpad.ico';
  const mt = terminalCommand('win32', dir, { bash: 'D:\\Git\\usr\\bin\\bash.exe', icon: ico, exists: (f) => f === 'D:\\Git\\usr\\bin\\mintty.exe' || f === 'D:\\Git\\git-bash.exe' });
  assert.equal(mt.cmd, 'D:\\Git\\usr\\bin\\mintty.exe');
  assert.deepEqual(mt.args, ['-i', ico, '-o', 'AppID=mfs.LaunchPad', '-o', 'AppName=Launch Pad', '/usr/bin/bash', '--login', '-i']);
  assert.deepEqual(mt.opts, { cwd: dir, env: { MSYSTEM: 'MINGW64', CHERE_INVOKING: '1' } });
  const mtStd = terminalCommand('win32', dir, { bash: 'bash', icon: ico, exists: (f) => f === 'C:\\Program Files\\Git\\usr\\bin\\mintty.exe' });
  assert.equal(mtStd.cmd, 'C:\\Program Files\\Git\\usr\\bin\\mintty.exe');
  // Sin icono (o sin mintty): git-bash.exe, como antes
  assert.equal(terminalCommand('win32', dir, { bash: 'D:\\Git\\usr\\bin\\bash.exe', exists: () => true }).cmd, 'D:\\Git\\git-bash.exe');
  // Windows sin Git Bash: cmd en la carpeta
  const cmd = terminalCommand('win32', dir, { bash: 'bash' });
  assert.deepEqual([cmd.cmd, cmd.args], ['cmd', ['/c', 'start', '', '/D', dir, 'cmd']]);
  // macOS
  const mac = terminalCommand('darwin', '/Users/dev/catalog');
  assert.deepEqual([mac.cmd, mac.args], ['open', ['-a', 'Terminal', '/Users/dev/catalog']]);
  // Linux: $TERMINAL si existe; si no, el primero disponible; ninguno → error claro
  const env = terminalCommand('linux', '/home/dev/catalog', { env: { TERMINAL: 'kitty' }, hasCmd: (n) => n === 'kitty' || n === 'xterm' });
  assert.deepEqual([env.cmd, env.opts.cwd], ['kitty', '/home/dev/catalog']);
  const first = terminalCommand('linux', '/home/dev/catalog', { hasCmd: (n) => n === 'gnome-terminal' || n === 'xterm' });
  assert.equal(first.cmd, 'gnome-terminal');
  assert.throws(() => terminalCommand('linux', '/x', { hasCmd: () => false }), /emulador de terminal/);
});

// (No se prueba "sin git" quitándolo del PATH: el lanzador de Git Bash en Windows vuelve a añadir sus carpetas.)
test('mfs doctor: [OK] de bash y git, resumen, y código de salida = hay fallos', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const { spawnSync } = require('node:child_process');
  const script = path.join(__dirname, '../Manager_install/manager_repo.sh');
  const out = spawnSync(BASH_FOR_TESTS, [script, 'doctor'], { encoding: 'utf8' });
  assert.match(out.stdout, /^\[OK\] +bash /m);
  assert.match(out.stdout, /^\[OK\] +git version/m);
  const m = /(\d+) fallo\(s\) · \d+ aviso\(s\)/.exec(out.stdout);
  assert.ok(m, 'falta el resumen');
  assert.equal(out.status, Number(m[1]) > 0 ? 1 : 0);
  assert.doesNotMatch(out.stdout, /MFS_GIT_TOKEN definido.*[A-Za-z0-9]{20,}/); // nunca imprime el token
});
test('parseMemKB: memoria de tasklist en cualquier idioma', () => {
  assert.equal(parseMemKB('45.320 K'), 45320);
  assert.equal(parseMemKB('45,320 K'), 45320);
  assert.equal(parseMemKB('45 320 K'), 45320);
  assert.equal(parseMemKB(''), 0);
  assert.equal(parseMemKB(undefined), 0);
});

test('groupUsage: suma por repo, ordena por memoria y separa paneles y ajenos', () => {
  const u = groupUsage([
    { pid: 1, memKB: 100, ports: [3000], owner: { repo: 'a', action: 'run' } },
    { pid: 2, memKB: 50, ports: [3000, 3001], owner: { repo: 'a', action: 'run' } },
    { pid: 3, memKB: 400, ports: [], owner: { repo: 'b', action: 'install' } },
    { pid: 4, memKB: 30, self: true },
    { pid: 5, memKB: 20, panel: { port: 4778 } },
    { pid: 6, memKB: 7 },
  ]);
  assert.deepEqual(u.repos.map((r) => [r.repo, r.memKB, r.processes]), [['b', 400, 1], ['a', 150, 2]]);
  assert.deepEqual(u.repos[1].ports, [3000, 3001]);
  assert.deepEqual(u.repos[1].pids, [1, 2]);
  assert.equal(u.repos[0].action, 'install');
  assert.deepEqual([u.panels.processes, u.panels.memKB], [2, 50]);
  assert.deepEqual([u.other.processes, u.other.memKB], [1, 7]);
  assert.equal(u.totalKB, 607);
});

test('mfs har: resumen en consola, .md en la carpeta actual y código 1 si hay cambios', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const script = path.join(__dirname, '../Manager_install/manager_repo.sh');
  const fixtures = path.join(__dirname, '../Manager_install/tools/har-compare/tests');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mfs-har-'));
  try {
    const out = spawnSync(BASH_FOR_TESTS, [script, 'har', path.join(fixtures, 'prueba-original.har'), path.join(fixtures, 'prueba-modificado.har'), '--names', 'dev,pp'], { cwd, encoding: 'utf8' });
    assert.equal(out.status, 1, out.stderr);
    assert.match(out.stdout, /endpoint comparado/);
    assert.ok(fs.existsSync(path.join(cwd, 'har-dev-vs-pp.md')), 'falta el reporte .md');
    const missing = spawnSync(BASH_FOR_TESTS, [script, 'har', 'no-existe.har', 'tampoco.har'], { cwd, encoding: 'utf8' });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /no existe/);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('pull sin rama: qué repos cambiarían a main', async () => {
  const { pullBranchSwitches } = await import('../Manager_install/ui/js/repo-filter.js');
  const repos = [
    { name: 'a', cloned: true, branch: 'main' },
    { name: 'b', cloned: true, branch: 'develop' },
    { name: 'c', cloned: false, branch: null },
    { name: 'd', cloned: true, branch: 'HEAD (sin rama)' },
    { name: 'e', cloned: true, branch: 'feature/x' },
  ];
  assert.deepEqual(pullBranchSwitches(repos, ['a', 'b', 'c', 'd'], 'main'), [{ name: 'b', from: 'develop', to: 'main' }]);
  assert.deepEqual(pullBranchSwitches(repos, ['a'], 'main'), []);
  assert.deepEqual(pullBranchSwitches(repos, ['b', 'e'], 'develop'), [{ name: 'e', from: 'feature/x', to: 'develop' }]);
});

test('pull sin rama: cada repo va a su "#> branch:" o a la rama por defecto del remoto', async () => {
  const { pullBranchSwitches, pullTarget } = await import('../Manager_install/ui/js/repo-filter.js');
  const repos = [
    { name: 'a', cloned: true, branch: 'master', defaultBranch: 'master' },        // ya en su rama por defecto
    { name: 'b', cloned: true, branch: 'feature/x', defaultBranch: 'develop' },
    { name: 'c', cloned: true, branch: 'develop', defaultBranch: 'develop', branchPref: 'release/2' },
    { name: 'd', cloned: true, branch: 'feature/y' },                              // sin datos: main
  ];
  assert.equal(pullTarget(repos[2]), 'release/2');
  assert.deepEqual(pullBranchSwitches(repos, ['a', 'b', 'c', 'd']), [
    { name: 'b', from: 'feature/x', to: 'develop' },
    { name: 'c', from: 'develop', to: 'release/2' },
    { name: 'd', from: 'feature/y', to: 'main' },
  ]);
});

test('curl-history: modos de guardado del historial', async () => {
  const { historyEntry, isRedacted, HISTORY_MODES } = await import('../Manager_install/ui/js/curl-history.js');
  const cmd = "curl https://a.dev -H 'Authorization: Bearer abc.def'";
  assert.deepEqual(HISTORY_MODES, ['full', 'redacted', 'off']);
  assert.equal(historyEntry(cmd), cmd); // por defecto, completo (tokens incluidos): lo decide el usuario
  assert.equal(historyEntry(cmd, 'redacted'), "curl https://a.dev -H 'Authorization: ***'");
  assert.equal(historyEntry(cmd, 'off'), null);
  assert.equal(isRedacted(historyEntry(cmd, 'redacted')), true);
  assert.equal(isRedacted(cmd), false);
  assert.equal(isRedacted('curl https://a.dev'), false);
});

test('mfs pull / kill: avisos y confirmación (bash)', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const src = require('node:fs').readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  // pull sin -b solo pregunta si no hay -b ni MFS_KEEP_BRANCH; con KEEP_BRANCH no hace checkout
  assert.match(src, /\[ "\$BRANCH_SET" -eq 1 \] \|\| \[ "\$KEEP_BRANCH" = 1 \] \|\| confirm_pull_default_branch/);
  assert.match(src, /if \[ "\$KEEP_BRANCH" != 1 \]; then\s+target=\$\(target_branch "\$repo_url" \.\)/);
  // kill sin terminal y sin MFS_YES=1 se niega (no termina nada)
  const { spawnSync } = require('node:child_process');
  const out = spawnSync(BASH_FOR_TESTS, [path.join(__dirname, '../Manager_install/manager_repo.sh'), 'kill'], { encoding: 'utf8', input: '' });
  if (/No hay procesos de Node/.test(out.stdout)) return; // nada que matar en este equipo
  assert.match(out.stdout, /MFS_YES=1 mfs kill/);
  assert.equal(out.status, 1);
});
test('mfs ps sin procesos: solo "No hay procesos", sin cabecera', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const dir = path.join(__dirname, '../Manager_install');
  const src = fs.readFileSync(path.join(dir, 'manager_repo.sh'), 'utf8');
  const fn = (name) => new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}`, 'm').exec(src)[0];
  const script = [`source '${path.join(dir, 'manager_logs.sh').replace(/\\/g, '/')}'`, fn('panel_pids'), fn('hub_pid'), fn('list_node_procs'), fn('ps_process'),
    'node_procs() { :; }', 'proc_ports() { echo "no debe llamarse"; }', 'ps_process'].join('\n');
  const out = require('node:child_process').spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8' });
  assert.match(out.stdout, /No hay procesos de Node en ejecución/);
  assert.doesNotMatch(out.stdout, /Procesos de Node en ejecución:|no debe llamarse/); // sin procesos no busca puertos
  assert.equal(out.status, 0);
});
test('node_procs en Git Bash: "ps -W" ve también los node de Windows (el panel que abre Launch Pad)', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const src = fs.readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  const fn = /^node_procs\(\) \{[\s\S]*?^\}/m.exec(src)[0];
  // Salida real de "ps -W" en Git Bash (con las dos formas de STIME y una letra de estado)
  const psW = [
    '      PID    PPID    PGID     WINPID   TTY         UID    STIME COMMAND',
    '  4194308       0       0          4  ?              0   Dec 11 System',
    '  4224132       0       0      29828  ?              0 10:11:36 C:\\Program Files\\nodejs\\node.exe',
    '  4200001       0       0      31000  ?              0   Dec 11 C:\\Program Files\\nodejs\\NODE.EXE',
    '     1195       1    1195      21948  cons0     197611 09:05:28 /usr/bin/bash',
    'I    2300    1195    2300      15000  cons0     197611 09:30:00 /c/Program Files/nodejs/node',
    '  4215000       0       0      15000  ?              0 09:30:00 C:\\Program Files\\nodejs\\node.exe',
    '  4216460       0       0      22156  ?              0 09:05:58 C:\\Users\\x\\node_modules.asar.unpacked\\copilot-runtime.exe',
    '  4216461       0       0      22157  ?              0 09:05:58 C:\\proj\\node_modules\\.bin\\nodemon',
  ].join('\n') + '\n';
  const file = path.join(os.tmpdir(), `mfs-psW-${process.pid}.txt`);
  fs.writeFileSync(file, psW);
  const script = [`ps() { [ "$1" = "-eo" ] && return 1; cat "${file.replace(/\\/g, '/')}"; }`, fn, 'node_procs'].join('\n');
  const out = require('node:child_process').spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8' });
  fs.rmSync(file, { force: true });
  assert.deepEqual(out.stdout.trim().split('\n'), [
    '29828\t29828\tC:\\Program Files\\nodejs\\node.exe',       // el panel del selector: proceso de Windows «puro»
    '31000\t31000\tC:\\Program Files\\nodejs\\NODE.EXE',       // STIME de dos palabras y mayúsculas
    '15000\t15000\t/c/Program Files/nodejs/node',             // lanzado desde bash (con letra de estado), una sola vez
  ]);
});

test('mfs ps: columna PUERTO por PID (de Windows en Git Bash)', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const dir = path.join(__dirname, '../Manager_install');
  const src = fs.readFileSync(path.join(dir, 'manager_repo.sh'), 'utf8');
  const fn = (name) => new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}`, 'm').exec(src)[0];
  const script = [`source '${path.join(dir, 'manager_logs.sh').replace(/\\/g, '/')}'`, fn('panel_pids'), fn('hub_pid'), fn('list_node_procs'), fn('ps_process'),
    `node_procs() { printf '5849\\t1234\\t/c/Program Files/nodejs/node\\n5850\\t1240\\t/c/Program Files/nodejs/node\\n'; }`,
    `proc_ports() { printf '1234\\t4200,4201\\n9999\\t80\\n'; }`, 'ps_process'].join('\n');
  const out = require('node:child_process').spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8' });
  assert.match(out.stdout, /PID +PUERTO +COMANDO/);
  assert.match(out.stdout, /5849 +4200,4201 +\/c\/Program Files\/nodejs\/node/); // se cruza por el PID de Windows (1234)
  assert.match(out.stdout, /5850 +- +\/c\/Program Files\/nodejs\/node/);        // sin puerto en escucha
  assert.equal(out.status, 0);
});
test('proc_ports: netstat en cualquier idioma (escucha = remota :0) y varios puertos por PID', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  const fn = /^proc_ports\(\) \{[\s\S]*?^\}/m.exec(src)[0];
  const netstat = [
    '  Proto  Dirección local    Dirección remota   Estado       PID',
    '  TCP    0.0.0.0:4200       0.0.0.0:0          ESCUCHANDO   1234',
    '  TCP    [::]:4200          [::]:0             ESCUCHANDO   1234',
    '  TCP    127.0.0.1:9229     0.0.0.0:0          LISTENING    1234',
    '  TCP    127.0.0.1:50123    127.0.0.1:4200     ESTABLISHED  1240',
  ].join('\n');
  const script = [`tasklist() { :; }`, `netstat() { cat <<'EOF'\n${netstat}\nEOF\n}`, fn, 'proc_ports'].join('\n');
  const out = require('node:child_process').spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8' });
  assert.equal(out.stdout.trim(), '1234\t4200,9229'); // sin duplicar IPv4/IPv6 ni contar conexiones establecidas
});
test('proc_ports: la unión de puertos por PID es igual con cualquier awk (mawk ponía ",4200")', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const { spawnSync } = require('node:child_process');
  const src = fs.readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  const fn = /^proc_ports\(\) \{[\s\S]*?^\}/m.exec(src)[0];
  const prog = /fi \| awk -F'\\t' '([^']+)'/.exec(fn)[1];
  assert.doesNotMatch(prog, /\(\$1 in p\) \?/); // el patrón que mawk evalúa en otro orden
  // Todos los awk de este equipo (en Linux suele haber mawk; en Git Bash, gawk)
  const awks = spawnSync(BASH_FOR_TESTS, ['-c', 'for a in awk gawk mawk nawk; do command -v $a >/dev/null 2>&1 && echo $a; done'], { encoding: 'utf8' })
    .stdout.split('\n').filter(Boolean);
  assert.ok(awks.length > 0);
  for (const a of awks) {
    const out = spawnSync(BASH_FOR_TESTS, ['-c', `printf '1234\\t4200\\n1234\\t4200\\n1234\\t9229\\n5678\\t80\\n' | ${a} -F'\\t' '${prog}' | sort`], { encoding: 'utf8' });
    assert.equal(out.stdout.trim(), '1234\t4200,9229\n5678\t80', `con ${a}`);
  }
});
test('mfs launcher --reuse: reutiliza el panel vivo de la misma carpeta', () => {
  const { findPanelFor } = require('../Manager_install/ui/server.js');
  const here = path.resolve('.');
  const other = path.resolve('..');
  const alive = (pid) => pid !== 3;
  const panels = [
    null,
    { pid: 1, port: 4777, workDir: other },
    { pid: 3, port: 4778, workDir: here },  // muerto
    { pid: 2, port: 4779, workDir: here + path.sep },
  ];
  assert.equal(findPanelFor(here, panels, alive)?.port, 4779);
  assert.equal(findPanelFor(path.resolve('tests'), panels, alive), null);
  assert.equal(findPanelFor(here, [{ pid: 3, port: 4778, workDir: here }], alive), null);
  if (process.platform === 'win32') assert.equal(findPanelFor(here.toUpperCase(), panels, alive)?.port, 4779); // Windows: sin distinguir mayúsculas
});

test('mfs launcher: registro sin duplicados, --remove borra lo creado, --help y opción desconocida', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const dir = path.join(__dirname, '../Manager_install');
  const src = fs.readFileSync(path.join(dir, 'manager_repo.sh'), 'utf8');
  const fn = (name) => new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}`, 'm').exec(src)[0];
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mfs-launcher-'));
  const toPosix = (p) => p.replace(/\\/g, '/');
  const a = toPosix(path.join(home, 'a.lnk'));
  const b = toPosix(path.join(home, 'b.lnk'));
  fs.writeFileSync(a, ''); fs.writeFileSync(b, '');
  const script = [`source '${toPosix(path.join(dir, 'manager_logs.sh'))}'`, `LAUNCHERS_FILE='${toPosix(home)}/.mfs_ui/launchers.txt'`,
    fn('launcher_remember'), fn('launcher_remove'),
    `launcher_remember '${a}'; launcher_remember '${b}'; launcher_remember '${a}'`,
    'wc -l < "$LAUNCHERS_FILE"', 'launcher_remove', '[ -e "$LAUNCHERS_FILE" ] && echo QUEDA-REGISTRO || true'].join('\n');
  const out = spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8' });
  assert.match(out.stdout, /^\s*2\s*$/m); // a se apuntó una sola vez
  assert.match(out.stdout, /2 acceso\(s\) directo\(s\)/);
  assert.doesNotMatch(out.stdout, /QUEDA-REGISTRO/);
  assert.equal(fs.existsSync(a) || fs.existsSync(b), false);
  fs.rmSync(home, { recursive: true, force: true });

  const sh = path.join(dir, 'manager_repo.sh');
  const help = spawnSync(BASH_FOR_TESTS, [sh, 'launcher', '--help'], { encoding: 'utf8' });
  assert.match(help.stdout, /mfs launcher \[nombre\]/);
  assert.equal(help.status, 0);
  const bad = spawnSync(BASH_FOR_TESTS, [sh, 'launcher', '--nada'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
});

test('Launch Pad: lista de carpetas (sin duplicados, nombre, último uso, quitar)', () => {
  const f = require('../Manager_install/ui/folders.js');
  const win = true;
  let l = f.parseFolders('C:\\a\\tools\tTools\t2026-12-01T10:00:00.000Z\n\n\t\nC:\\b\\apis\t\t\n');
  assert.deepEqual(l.map((x) => [x.name, x.lastUsed]), [['Tools', '2026-12-01T10:00:00.000Z'], ['apis', '']]);
  l = f.upsertFolder(l, 'c:\\A\\TOOLS\\', undefined, win); // misma carpeta (mayúsculas y barra final): no duplica
  assert.equal(l.length, 2);
  l = f.upsertFolder(l, 'C:\\a\\tools', 'Herramientas', win);
  assert.equal(l[0].name, 'Herramientas');
  l = f.upsertFolder(l, 'C:\\c\\nueva', 'Nueva\tcon tab', win);
  assert.equal(l[2].name, 'Nueva con tab'); // sin tabuladores: no rompen el .tsv
  l = f.touchFolder(l, 'C:\\b\\apis', '2026-12-10T00:00:00.000Z', win);
  assert.deepEqual(f.sortByUse(l).map((x) => x.name), ['apis', 'Herramientas', 'Nueva con tab']);
  l = f.renameFolder(l, 'C:\\b\\apis', '', win); // nombre vacío: no cambia
  assert.equal(l[1].name, 'apis');
  l = f.removeFolder(l, 'C:\\c\\nueva', win);
  assert.equal(f.hasFolder(l, 'C:\\c\\nueva', win), false);
  assert.deepEqual(f.parseFolders(f.serializeFolders(l)), l); // ida y vuelta
});

test('Launch Pad: estado de cada carpeta en el selector (abierta, cerrada, ya no existe, PID reutilizado)', async () => {
  const { folderStatus } = require('../Manager_install/ui/hub.js');
  const here = path.resolve('.');
  const gone = path.resolve('no-existe-xyz');
  const reused = path.resolve('docs');
  const list = [
    { dir: here, name: 'aqui', lastUsed: '2026-12-01T00:00:00.000Z' },
    { dir: gone, name: 'borrada', lastUsed: '' },
    { dir: path.resolve('tests'), name: 'tests', lastUsed: '2026-12-11T00:00:00.000Z' },
    { dir: reused, name: 'huerfano', lastUsed: '' },
  ];
  const panels = [
    { pid: 7, port: 4777, workDir: here },
    { pid: 8, port: 4778, workDir: path.resolve('tests') },  // PID muerto
    { pid: 9, port: 4779, workDir: reused },                 // PID vivo… pero de otro programa: no responde
  ];
  const st = await folderStatus(list, panels, { exists: (d) => d !== gone, alive: (pid) => pid === 7 || pid === 9, probe: async (p) => p.pid === 7 });
  assert.deepEqual(st.map((s) => [s.name, s.port, s.exists]), [['tests', null, true], ['aqui', 4777, true], ['borrada', null, false], ['huerfano', null, true]]);
});

test('Launch Pad: un registro con el PID reutilizado por otro programa no bloquea abrir la carpeta', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { livePanelFor } = require('../Manager_install/ui/server.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mfs-panels-'));
  const work = path.resolve('docs');
  const write = (p) => fs.writeFileSync(path.join(dir, `${p.pid}.json`), JSON.stringify(p));
  // Caso real: 6156 vivo (GlideXRemoteService) con registro de la carpeta y puerto 4778 sin panel
  write({ pid: 6156, port: 4778, workDir: work });
  write({ pid: 1111, port: 4777, workDir: work });            // PID muerto
  write({ pid: 2222, port: 4790, workDir: path.resolve('tests') }); // otra carpeta: no se toca
  const alive = (pid) => pid === 6156 || pid === 2222;
  assert.equal(await livePanelFor(work, { dir, alive, probe: async () => false }), null);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['2222.json']);   // los dos huérfanos de esa carpeta, borrados
  // Un panel que responde y es de esa carpeta se reutiliza
  write({ pid: 3333, port: 4781, workDir: work });
  const ok = await livePanelFor(work, { dir, alive: () => true, probe: async (p) => p.pid === 3333 });
  assert.equal(ok.port, 4781);
  // Un panel ocupado (no contesta a tiempo: probe → null) no se da por muerto ni se borra
  write({ pid: 4444, port: 4782, workDir: path.resolve('lib-x') });
  assert.equal((await livePanelFor(path.resolve('lib-x'), { dir, alive: () => true, probe: async () => null })).port, 4782);
  assert.ok(fs.existsSync(path.join(dir, '4444.json')));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Launch Pad: probePanel distingue panel de la carpeta, otra carpeta y puerto sin nadie', async () => {
  const http = require('node:http');
  const { probePanel } = require('../Manager_install/ui/server.js');
  const work = path.resolve('docs');
  const srv = http.createServer((req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ workDir: work })); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  assert.equal(await probePanel({ port, workDir: work }), true);
  assert.equal(await probePanel({ port, workDir: path.resolve('tests') }), false);  // responde, pero es otra carpeta
  await new Promise((r) => srv.close(r));
  assert.equal(await probePanel({ port, workDir: work }), false);                     // ya no hay nadie
});

test('Launch Pad: nombres repetidos se distinguen por la carpeta padre', () => {
  const f = require('../Manager_install/ui/folders.js');
  const R = (...p) => path.resolve('/', ...p);
  const list = [
    { dir: R('work', 'apis'), name: 'apis' },
    { dir: R('clientes', 'apis'), name: 'APIs' },       // sin distinguir mayúsculas
    { dir: R('front'), name: 'front' },
  ];
  assert.deepEqual(f.displayNames(list), ['apis · work', 'APIs · clientes', 'front']);
  // Tres iguales y dos con el mismo padre: se sube otro nivel
  const deep = [
    { dir: R('a', 'work', 'apis'), name: 'apis' },
    { dir: R('b', 'work', 'apis'), name: 'apis' },
    { dir: R('c', 'apis'), name: 'apis' },
  ];
  assert.deepEqual(f.displayNames(deep), ['apis · a/work', 'apis · b/work', 'apis · c']);
  assert.deepEqual(f.displayNames([{ dir: R('x'), name: 'solo' }]), ['solo']);
  // sameNameAs: otra carpeta con ese nombre, nunca la propia
  assert.equal(f.sameNameAs(list, 'apis', R('front'))?.dir, R('work', 'apis'));
  assert.equal(f.sameNameAs(list, 'apis', R('work', 'apis'))?.dir, R('clientes', 'apis'));
  assert.equal(f.sameNameAs(list, 'nuevo', R('front')), null);
});

test('mfs launcher avisa si otra carpeta ya usa el mismo nombre (y la añade igual)', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mfs-nombres-'));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const folders = path.join(__dirname, '../Manager_install/ui/folders.js');
  for (const d of ['work/apis', 'clientes/apis']) fs.mkdirSync(path.join(home, d), { recursive: true });
  spawnSync(process.execPath, [folders, 'add', path.join(home, 'work', 'apis')], { env });
  const out = spawnSync(process.execPath, [folders, 'add', path.join(home, 'clientes', 'apis')], { env, encoding: 'utf8' });
  const [first, second] = out.stdout.trim().split('\n');
  assert.equal(first, 'añadida');
  assert.equal(second, `mismo-nombre\tapis\t${path.join(home, 'work', 'apis')}`);
  assert.equal(require('../Manager_install/ui/folders.js').loadFolders(path.join(home, '.mfs_ui', 'folders.tsv')).length, 2);
  // El aviso de mfs launcher (extraído de launcher_add, sin crear iconos)
  const src = fs.readFileSync(path.join(__dirname, '../Manager_install/manager_repo.sh'), 'utf8');
  const block = /# Otra carpeta con el mismo nombre[\s\S]*?\n    fi\n/.exec(src)[0];
  // La salida de "folders.js add" va por variable de entorno: en la línea de comandos, las \ de la ruta se alteran
  const script = [`source '${path.join(__dirname, '../Manager_install/manager_logs.sh').replace(/\\/g, '/')}'`, 'res="$MFS_TEST_RES"',
    'f() {', block, '}', 'cd /tmp 2>/dev/null || cd ~; f'].join('\n');
  const warn = spawnSync(BASH_FOR_TESTS, ['-c', script], { encoding: 'utf8', env: { ...process.env, MFS_TEST_RES: 'añadida\nmismo-nombre\tapis\tC:\\work\\apis' } });
  assert.match(warn.stdout, /Ya hay otra carpeta llamada «apis» en Launch Pad: C:\\work\\apis/);
  assert.match(warn.stdout, /mfs launcher apis-/);
  assert.doesNotMatch(warn.stdout, /\x07/); // los logs no convierten "\a" de una ruta en un pitido
  fs.rmSync(home, { recursive: true, force: true });
});

test('Launch Pad: log propio por carpeta aunque se llamen igual', () => {
  const { panelLogName } = require('../Manager_install/ui/hub.js');
  const a = panelLogName('apis', path.resolve('a', 'apis'));
  const b = panelLogName('apis', path.resolve('b', 'apis'));
  assert.match(a, /^panel-apis-[0-9a-f]{6}\.log$/);
  assert.notEqual(a, b);                                               // mismo nombre, rutas distintas
  assert.equal(panelLogName('apis', path.resolve('a', 'apis')), a);     // misma ruta: siempre el mismo
  assert.notEqual(panelLogName('mis apis', path.resolve('x')), panelLogName('mis_apis', path.resolve('y'))); // safeName los igualaba
  assert.match(panelLogName('a/b:c*', path.resolve('z')), /^panel-a_b_c_-[0-9a-f]{6}\.log$/);
});

test('Launch Pad: dos aperturas simultáneas de la misma carpeta lanzan un solo panel', async () => {
  const { openOnce } = require('../Manager_install/ui/hub.js');
  let calls = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const fake = async (dir) => { calls++; await gate; return { url: `http://127.0.0.1:4777/#${path.basename(dir)}` }; };
  const dir = path.resolve('carpeta-uno');
  const p1 = openOnce(dir, fake);
  const p2 = openOnce(dir + path.sep, fake);          // la misma carpeta escrita distinto
  const p3 = openOnce(path.resolve('carpeta-dos'), fake);
  release();
  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(calls, 2);                              // una por carpeta, no por petición
  assert.equal(r1.url, r2.url);
  assert.notEqual(r1.url, r3.url);
  await openOnce(dir, async () => { calls++; return {}; }); // terminada la anterior, una nueva vuelve a abrir
  assert.equal(calls, 3);
  // Si falla, las dos reciben el error y la siguiente lo vuelve a intentar
  const boom = async () => { calls++; throw new Error('no arrancó'); };
  await Promise.all([assert.rejects(openOnce(dir, boom), /no arrancó/), assert.rejects(openOnce(dir, boom), /no arrancó/)]);
  assert.equal(calls, 4);
});

test('mfs launcher --list y --forget (lista en un HOME temporal)', { skip: !BASH_FOR_TESTS && 'sin bash' }, () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mfs-hub-'));
  const work = path.join(home, 'trabajo');
  fs.mkdirSync(work);
  // Node lee la carpeta personal de USERPROFILE en Windows y de HOME en el resto
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const folders = path.join(__dirname, '../Manager_install/ui/folders.js');
  spawnSync(process.execPath, [folders, 'add', work, 'Mi trabajo'], { env });
  spawnSync(process.execPath, [folders, 'add', path.join(home, 'ya-no-existe')], { env });
  const sh = path.join(__dirname, '../Manager_install/manager_repo.sh');
  const list = spawnSync(BASH_FOR_TESTS, [sh, 'launcher', '--list'], { encoding: 'utf8', env, cwd: work });
  assert.match(list.stdout, /Mi trabajo/);
  assert.match(list.stdout, /⚠ ya-no-existe +no existe/);
  const forget = spawnSync(BASH_FOR_TESTS, [sh, 'launcher', '--forget'], { encoding: 'utf8', env, cwd: work });
  assert.match(forget.stdout, /Carpeta quitada de Launch Pad/);
  assert.doesNotMatch(fs.readFileSync(path.join(home, '.mfs_ui', 'folders.tsv'), 'utf8'), /Mi trabajo/);
  fs.rmSync(home, { recursive: true, force: true });
});

test('versión nueva: semver numérico y último tag vX.Y.Z publicado', () => {
  assert.equal(isNewer('8.10.0', '8.9.0'), true);   // numérico, no alfabético
  assert.equal(isNewer('8.24.1', '8.24.1'), false);
  assert.equal(isNewer('8.24.0', '8.24.1'), false);
  assert.equal(isNewer('v9.0.0', '8.99.99'), true);
  assert.equal(isNewer('8.24.1', 'desconocida'), false);
  const out = [
    'aaa\trefs/tags/v8.0.2', 'bbb\trefs/tags/v8.10.0', 'ccc\trefs/tags/v8.24.1', 'ddd\trefs/tags/v8.9.0',
    'eee\trefs/tags/li', 'fff\trefs/tags/v9.0.0-beta', 'ggg\trefs/tags/release-1',
  ].join('\n');
  assert.equal(latestTag(out), '8.24.1'); // ignora "li", "-beta" y los que no son vX.Y.Z
  assert.equal(latestTag(''), null);
});
test('browserCommand: ventana app con Chrome, si no Edge, si no pestaña normal', () => {
  const url = 'http://127.0.0.1:4776';
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' };
  const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const only = (...ok) => (p) => ok.includes(p);
  const win = (exists, e = env) => browserCommand(url, { platform: 'win32', env: e, exists });

  assert.deepEqual(win(only(chrome, edge)), [chrome, ['--app=' + url]]);
  assert.deepEqual(win(only(edge)), [edge, ['--app=' + url]]);
  const local = 'C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';
  assert.deepEqual(win(only(local, edge)), [local, ['--app=' + url]]); // Chrome instalado solo para el usuario
  assert.deepEqual(win(only()), ['cmd', ['/c', 'start', '', url]]);
  assert.deepEqual(win(only(chrome), { ...env, MFS_BROWSER: 'tab' }), tabCommand(url, 'win32'));
  assert.deepEqual(win(only(chrome, 'D:\\b.exe'), { ...env, MFS_BROWSER: 'D:\\b.exe' }), ['D:\\b.exe', ['--app=' + url]]);
  assert.deepEqual(win(only(chrome), { ...env, MFS_BROWSER: 'D:\\no.exe' }), [chrome, ['--app=' + url]]); // ruta inexistente: se ignora
});

test('browserCommand: navegador por defecto y elección con bandera', () => {
  const url = 'http://127.0.0.1:4776';
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' };
  const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const brave = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
  const firefox = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe';
  const only = (...ok) => (p) => ok.includes(p);
  const win = (exists, o = {}) => browserCommand(url, { platform: 'win32', env, exists, ...o });
  const app = (exe) => [exe, ['--app=' + url]];

  // Por defecto: el predeterminado; Chromium en ventana app, Firefox en pestaña normal
  assert.deepEqual(win(only(chrome, edge, brave), { defaultExe: brave }), app(brave));
  assert.deepEqual(win(only(chrome, firefox), { defaultExe: firefox }), tabCommand(url, 'win32'));
  assert.deepEqual(win(only(chrome, edge), { defaultExe: () => edge }), app(edge)); // también como función
  assert.deepEqual(win(only(chrome, edge), { defaultExe: brave }), app(chrome)); // detectado pero no existe: Chrome/Edge
  assert.deepEqual(win(only(edge), { defaultExe: null }), app(edge));
  // La elección gana al predeterminado
  assert.deepEqual(win(only(chrome, edge, firefox), { pref: 'chrome', defaultExe: firefox }), app(chrome));
  assert.deepEqual(win(only(chrome, edge), { pref: 'EDGE', defaultExe: chrome }), app(edge));
  assert.deepEqual(win(only(chrome, brave), { pref: 'tab', defaultExe: brave }), tabCommand(url, 'win32'));
  assert.deepEqual(win(only(chrome, brave), { pref: brave, defaultExe: chrome }), app(brave));
  // Elegido pero no instalado: el predeterminado
  assert.deepEqual(win(only(edge, firefox), { pref: 'chrome', defaultExe: firefox }), tabCommand(url, 'win32'));
  assert.deepEqual(win(only(edge, brave), { pref: 'D:\\no.exe', defaultExe: brave }), app(brave));
  // Sin pref explícita se lee MFS_BROWSER
  assert.deepEqual(win(only(chrome, edge), { env: { ...env, MFS_BROWSER: 'edge' }, defaultExe: chrome }), app(edge));
  // No se pregunta al sistema si no hace falta
  win(only(chrome), { pref: 'chrome', defaultExe: () => { throw new Error('no debía llamarse'); } });
});

test('browserPref: bandera, luego MFS_BROWSER, luego default', () => {
  assert.equal(browserPref([], {}), 'default');
  assert.equal(browserPref(['--chrome'], {}), 'chrome');
  assert.equal(browserPref(['lista.txt', '--edge'], {}), 'edge');
  assert.equal(browserPref(['--tab'], {}), 'tab');
  assert.equal(browserPref(['--browser', 'D:\\b.exe'], {}), 'D:\\b.exe');
  assert.equal(browserPref([], { MFS_BROWSER: ' chrome ' }), 'chrome');
  assert.equal(browserPref(['--browser', 'edge'], { MFS_BROWSER: 'tab' }), 'edge'); // la bandera gana
  assert.equal(browserPref(['--browser'], { MFS_BROWSER: 'tab' }), 'tab'); // --browser sin valor: se ignora
  // El valor de --browser no se toma como lista (mfs ui --browser chrome)
  assert.equal(firstPositional(['--browser', 'chrome']), undefined);
  assert.equal(firstPositional(['--port', '5000', '--browser', 'edge', 'otra.txt']), 'otra.txt');
  assert.equal(firstPositional(['--chrome', 'otra.txt']), 'otra.txt');
});

test('isChromium: por el nombre del ejecutable', () => {
  for (const exe of ['C:\\x\\chrome.exe', 'C:\\x\\msedge.exe', 'C:\\x\\brave.exe', 'C:\\x\\vivaldi.exe',
    'C:\\Users\\u\\AppData\\Local\\Programs\\Opera\\launcher.exe', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge-stable', '/usr/bin/brave-browser']) assert.equal(isChromium(exe), true, exe);
  for (const exe of ['C:\\x\\firefox.exe', '/usr/bin/firefox', 'C:\\x\\Other\\launcher.exe', '', null]) assert.equal(isChromium(exe), false, String(exe));
});

test('defaultBrowserExe: Windows (registro) y Linux (xdg-settings)', () => {
  const reg = (answers) => (cmd, argv) => {
    const key = argv[1];
    if (!(key in answers)) throw new Error('clave no encontrada');
    return answers[key];
  };
  const base = 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http';
  const progId = (id) => `\r\n${base}\r\n    ProgId    REG_SZ    ${id}\r\n\r\n`;
  const command = (id, value, type = 'REG_SZ') => ({ [`HKCR\\${id}\\shell\\open\\command`]: `\r\nHKEY_CLASSES_ROOT\\${id}\\shell\\open\\command\r\n    (Predeterminado)    ${type}    ${value}\r\n` });
  const chromeCmd = command('ChromeHTML', '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --single-argument %1');
  const winDefault = (answers, env = {}) => defaultBrowserExe({ platform: 'win32', env, exec: reg(answers) });

  // Windows 11 reciente: UserChoiceLatest\ProgId manda sobre UserChoice
  assert.equal(winDefault({ [base + '\\UserChoiceLatest\\ProgId']: progId('ChromeHTML'), [base + '\\UserChoice']: progId('MSEdgeHTM'), ...chromeCmd }),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
  assert.equal(winDefault({ [base + '\\UserChoice']: progId('ChromeHTML'), ...chromeCmd }), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
  assert.equal(winDefault({ [base + '\\UserChoice']: progId('FirefoxURL-308046B0AF4A39CB'),
    ...command('FirefoxURL-308046B0AF4A39CB', '"%ProgramFiles%\\Mozilla Firefox\\firefox.exe" -osint -url "%1"', 'REG_EXPAND_SZ') },
  { ProgramFiles: 'C:\\Program Files' }), 'C:\\Program Files\\Mozilla Firefox\\firefox.exe');
  assert.equal(winDefault({ [base + '\\UserChoice']: progId('X'), ...command('X', 'C:\\Apps\\nav.exe %1') }), 'C:\\Apps\\nav.exe');
  assert.equal(winDefault({}), null); // reg falla
  assert.equal(winDefault({ [base + '\\UserChoice']: progId('Huerfano') }), null); // ProgId sin comando

  // Linux
  const files = {
    '/home/u/.local/share/applications/brave-browser.desktop': '[Desktop Entry]\nName=Brave\nExec=/opt/brave/brave-browser %U\n',
    '/usr/share/applications/firefox.desktop': '[Desktop Entry]\nExec=firefox %u\n',
  };
  const linux = (desktop) => defaultBrowserExe({
    platform: 'linux', env: { HOME: '/home/u', PATH: '/usr/local/bin:/usr/bin' },
    exec: () => desktop + '\n', read: (p) => files[p], exists: (p) => p in files || p === '/usr/bin/firefox',
  });
  assert.equal(linux('brave-browser.desktop'), '/opt/brave/brave-browser');
  assert.equal(linux('firefox.desktop'), '/usr/bin/firefox');
  assert.equal(linux('nada.desktop'), null);
  assert.equal(defaultBrowserExe({ platform: 'darwin' }), null);
});

test('hubCommand: «Nuevo panel» lanza hub.js con el navegador del panel', () => {
  const hub = path.join(__dirname, '../Manager_install/ui/hub.js');
  assert.deepEqual(hubCommand('default', 'node'), ['node', [hub]]);
  assert.deepEqual(hubCommand('DEFAULT', 'node'), ['node', [hub]]);
  assert.deepEqual(hubCommand('edge', 'node'), ['node', [hub, '--browser', 'edge']]);
  assert.deepEqual(hubCommand('D:\\b.exe', 'node'), ['node', [hub, '--browser', 'D:\\b.exe']]);
  assert.equal(hubCommand()[0], process.execPath);
});

test('browserCommand: macOS y Linux', () => {
  const url = 'http://127.0.0.1:4777';
  assert.deepEqual(browserCommand(url, { platform: 'darwin', env: {}, exists: (p) => p === '/Applications/Google Chrome.app' }),
    ['open', ['-na', 'Google Chrome', '--args', '--app=' + url]]);
  assert.deepEqual(browserCommand(url, { platform: 'darwin', env: {}, exists: () => false }), ['open', [url]]);
  assert.deepEqual(browserCommand(url, { platform: 'linux', env: { PATH: '/usr/local/bin:/usr/bin' }, exists: (p) => p === '/usr/bin/chromium' }),
    ['/usr/bin/chromium', ['--app=' + url]]);
  assert.deepEqual(browserCommand(url, { platform: 'linux', env: { PATH: '/usr/bin' }, exists: () => false }), ['xdg-open', [url]]);
});
