import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

test('La guarda de red verifica el segundo archivo de pruebas en el mismo worker', async () => {
  const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  const { stdout } = await promisify(execFile)(process.execPath, [
    cli, 'test', 'tests/examen.spec.mjs', 'tests/guarda-red.spec.mjs',
    '--workers=1', '--retries=0', '--reporter=json',
    '--grep', 'Al cargar|Una petición externa',
  ], { timeout: 60_000 });

  const informe = JSON.parse(stdout);
  const archivos = informe.suites;
  assert.deepEqual(archivos.map(({ file }) => file), ['examen.spec.mjs', 'guarda-red.spec.mjs']);
  assert.equal(informe.stats.expected, 2);

  const [arranque] = archivos[0].specs[0].tests[0].results;
  const [guarda] = archivos[1].specs[0].tests[0].results;
  assert.equal(guarda.workerIndex, arranque.workerIndex);
  assert.equal(guarda.status, 'failed');
  assert.match(guarda.errors[0]?.message ?? '', /La guarda detectó destinos externos bloqueados/);
});
