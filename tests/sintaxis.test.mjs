import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import './guarda-red.test.mjs';

test('El script embebido del examen tiene sintaxis válida', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script\s*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1, 'Se esperaba un único script embebido');

  const proceso = spawn(process.execPath, ['--check'], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  proceso.stdin.end(scripts[0][1]);
  const [estado] = await once(proceso, 'close');
  assert.equal(estado, 0, 'El script embebido no pasó node --check');
});
