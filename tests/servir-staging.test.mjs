import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { test } from 'node:test';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const produccion = html.match(/const URL_PRODUCCION = '([^']+)'/)[1];
const staging = 'https://script.google.com/macros/s/AKfyFICTICIOstaging123456/exec';
const script = 'scripts/servir-staging.mjs';

// Se conserva la ruta literal, incluso cuando contiene segmentos «..».
function pedir(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const peticion = request({ host: '127.0.0.1', port, path, method }, respuesta => {
      let cuerpo = '';
      respuesta.setEncoding('utf8');
      respuesta.on('data', texto => { cuerpo += texto; });
      respuesta.on('end', () => resolve({ estado: respuesta.statusCode, cabeceras: respuesta.headers, cuerpo }));
    });
    peticion.on('error', reject);
    peticion.end();
  });
}

test('El servidor solo entrega el examen con la inyección al inicio del head', async t => {
  const hijo = spawn(process.execPath, [script], {
    env: { PUERTO: '0', POLI_EXAM_STAGING_URL: staging },
    timeout: 10000,
  });
  const cierre = once(hijo, 'close');
  t.after(async () => {
    hijo.kill();
    await cierre;
  });
  const salida = await Promise.race([
    once(hijo.stdout, 'data').then(([datos]) => datos.toString().trim()),
    cierre.then(() => 'Servidor cerrado'),
  ]);
  const puerto = Number(salida.match(/127\.0\.0\.1:(\d+)/)?.[1]);
  assert.ok(puerto > 0);
  assert.equal(salida, `Examen servido en http://127.0.0.1:${puerto}/ contra STAGING (…123456)`);
  const inyeccion = `<script>window.POLI_EXAM_STAGING_URL = "${staging}";</script>`;
  const raiz = await pedir(puerto, '/');
  assert.equal(raiz.estado, 200);
  assert.equal(raiz.cabeceras['cache-control'], 'no-store');
  assert.equal(raiz.cabeceras['content-type'], 'text/html; charset=utf-8');
  assert.ok(raiz.cuerpo === html.replace('<head>', '<head>\n  ' + inyeccion));
  assert.ok(raiz.cuerpo.indexOf(inyeccion) < raiz.cuerpo.indexOf('<script>\n    (function'));
  assert.ok((await pedir(puerto, '/index.html?env=x')).cuerpo === raiz.cuerpo);
  for (const ruta of ['/?x', '/index.html']) {
    const respuesta = await pedir(puerto, ruta, 'HEAD');
    assert.equal(respuesta.estado, 200);
    assert.equal(respuesta.cuerpo, '');
  }
  for (const ruta of ['/package.json', '/tests/fixtures.mjs', '/../package.json',
    '/%2e%2e/package.json', '/scripts/servir-staging.mjs', '//etc/passwd', '/../index.html']) {
    assert.equal((await pedir(puerto, ruta)).estado, 404, ruta);
  }
  assert.equal((await pedir(puerto, '/', 'POST')).estado, 405);
});

test('Se rechazan configuraciones inválidas sin revelar la URL', () => {
  for (const valor of [
    undefined, 'http://script.google.com/macros/s/AKfyX/exec',
    'https://script.google.com.evil.example/macros/s/AKfyX/exec',
    'https://evil.example/macros/s/AKfyX/exec',
    staging + '?x=1', staging + '#x', ' ' + staging + ' ', staging + '"', staging + '</script>',
    produccion,
  ]) {
    const env = { PUERTO: '0', POLI_EXAM_STAGING_URL: valor };
    const resultado = spawnSync(process.execPath, [script], { env, encoding: 'utf8', timeout: 3000 });
    assert.equal(resultado.status, 1);
    assert.ok(resultado.stderr.trim());
    if (valor) assert.ok(!(resultado.stdout + resultado.stderr).includes(valor.trim()));
  }
});
