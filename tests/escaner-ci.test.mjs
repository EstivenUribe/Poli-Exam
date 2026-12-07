import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const flujo = readFileSync(new URL('../.github/workflows/escaner.yml', import.meta.url), 'utf8');
const escaner = 'scripts/escanear-secretos.mjs';

function paso(nombre) {
  const bloque = flujo.split(`      - name: ${nombre}\n`)[1].split('\n      - ')[0];
  return bloque.split('        run: |\n')[1].replace(/^ {10}/gm, '');
}

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
}

function preparar(t) {
  const repo = mkdtempSync(join(tmpdir(), 'escaner-ci-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  git(repo, 'init', '-q', '-b', 'principal', '--template=');
  git(repo, 'config', 'user.name', 'Docente ficticio');
  git(repo, 'config', 'user.email', 'docente@example.invalid');
  git(repo, 'config', 'commit.gpgsign', 'false');
  mkdirSync(join(repo, 'scripts'));
  copyFileSync(new URL(`../${escaner}`, import.meta.url), join(repo, escaner));
  writeFileSync(join(repo, '.escaner-permitidos'), `${escaner} # Código del escáner verificado por huella.\n`);
  writeFileSync(join(repo, 'index.html'), '<p>Examen ficticio</p>\n');
  guardar(repo);
  return repo;
}

function guardar(repo) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'Cambio ficticio');
  return git(repo, 'rev-parse', 'HEAD');
}

function escanear(repo) {
  return spawnSync(process.execPath, [escaner, '.'], { cwd: repo, encoding: 'utf8' });
}

function ejecutarPaso(repo, nombre, variables = {}) {
  return spawnSync('bash', ['-eo', 'pipefail', '-c', paso(nombre)], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, ...variables },
  });
}

function escribirPin(repo) {
  const valorFicticio = '246' + '8';
  writeFileSync(join(repo, 'configuracion.js'), `const pin = "${valorFicticio}";\n`);
}

function comprobar(resultado, codigo) {
  assert.equal(resultado.status, codigo, resultado.stderr || resultado.stdout);
}

test('un repositorio limpio sale con 0', t => {
  const repo = preparar(t);
  comprobar(escanear(repo), 0);
});

test('un PIN ficticio en un archivo nuevo sale con 1', t => {
  const repo = preparar(t);
  escribirPin(repo);
  git(repo, 'add', 'configuracion.js');
  const resultado = escanear(repo);
  comprobar(resultado, 1);
  assert.match(resultado.stdout, /configuracion\.js:1 — R2/);
});

test('el recorrido detecta un PIN borrado del árbol final', t => {
  const repo = preparar(t);
  const inicio = git(repo, 'rev-parse', 'HEAD');
  escribirPin(repo);
  const intermedio = guardar(repo);
  rmSync(join(repo, 'configuracion.js'));
  const fin = guardar(repo);
  comprobar(escanear(repo), 0);

  const resultado = ejecutarPaso(repo, 'Escanear la copia de trabajo y los commits nuevos', {
    INICIO: inicio,
    FIN: fin,
  });
  comprobar(resultado, 1);
  assert.match(resultado.stdout, /configuracion\.js:1 — R2/);
  for (const sha of [intermedio, fin]) {
    assert.ok(resultado.stdout.includes(`Escaneando commit ${sha}`));
  }
});

test('una rama nueva excluye solo los commits alcanzables desde otras ramas remotas', t => {
  const repo = preparar(t);
  const base = git(repo, 'rev-parse', 'HEAD');
  escribirPin(repo);
  const intermedio = guardar(repo);
  rmSync(join(repo, 'configuracion.js'));
  const fin = guardar(repo);
  git(repo, 'update-ref', 'refs/remotes/origin/principal', base);
  git(repo, 'update-ref', 'refs/remotes/origin/nueva', fin);

  const resultado = ejecutarPaso(repo, 'Escanear la copia de trabajo y los commits nuevos', {
    INICIO: '0'.repeat(40),
    FIN: fin,
    REFERENCIA: 'refs/heads/nueva',
  });
  comprobar(resultado, 1);
  const revisados = resultado.stdout.match(/^Escaneando commit .*$/gm);
  assert.deepEqual(revisados, [fin, intermedio].map(sha => `Escaneando commit ${sha}`));
});

test('la comprobación de huella falla si se altera el escáner', t => {
  const repo = preparar(t);
  const nombre = 'Verificar la huella del escáner';
  comprobar(ejecutarPaso(repo, nombre), 0);
  appendFileSync(join(repo, escaner), '\n// Alteración ficticia.\n');
  comprobar(ejecutarPaso(repo, nombre), 1);
});

test('intentar excluir index.html por ruta sale con 2', t => {
  const repo = preparar(t);
  appendFileSync(join(repo, '.escaner-permitidos'), 'index.html # Exclusión ficticia.\n');
  comprobar(escanear(repo), 2);
});
