import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.mjs';
import { cedulaVirtual } from './backend-simulado.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const produccion = html.match(/const URL_PRODUCCION = '([^']+)'/)[1];
const staging = 'https://script.google.com/macros/s/AKfyFICTICIOstaging000000000000/exec';
const alternativa = 'https://script.google.com/macros/s/AKfyFICTICIOotra/exec';
const mensaje = 'STAGING — servidor de pruebas con datos ficticios. Lo que respondas aquí no cuenta.';

async function comprobar(page, backend, destino, ruta = '/') {
  const inicio = backend.registroDe('ping').length;
  await page.goto(ruta);
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  const llamadas = backend.registroDe('ping').slice(inicio);
  expect(llamadas.length).toBeGreaterThan(0);
  for (const llamada of llamadas) expect(llamada.url).toBe(destino);
  const aviso = page.getByText(mensaje, { exact: true });
  if (destino === staging) {
    await expect(aviso).toBeVisible();
    await expect(aviso).toHaveAttribute('role', 'status');
    await expect(aviso).toHaveCSS('position', 'static');
    await expect(page).toHaveTitle(/^\[STAGING\] /);
  } else {
    await expect(aviso).toHaveCount(0);
    await expect(page).not.toHaveTitle(/^\[STAGING\]/);
  }
}

function inyectar(page, valor) {
  return page.addInitScript(url => { window.POLI_EXAM_STAGING_URL = url; }, valor);
}

test('Sin inyección se usa producción', async ({ page, backend }) => {
  await comprobar(page, backend, produccion);
});

test('El acceso conserva staging aunque cambie la variable tras cargar', async ({ page, backend }) => {
  await inyectar(page, staging);
  await comprobar(page, backend, staging);
  await page.evaluate(url => { window.POLI_EXAM_STAGING_URL = url; }, alternativa);
  await page.locator('#inputCedula').fill(cedulaVirtual);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-precheck')).toBeVisible();
  expect(backend.registroDe('check_access').map(p => p.url)).toEqual([staging]);
});

for (const conInyeccion of [false, true]) {
  test(`Se ignoran parámetros ${conInyeccion ? 'con' : 'sin'} inyección`, async ({ page, backend }) => {
    // El servidor estático solo admite la ruta raíz sin parámetros.
    await page.route(url => url.hostname === '127.0.0.1' && url.pathname === '/' && !!url.search,
      ruta => ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    if (conInyeccion) await inyectar(page, staging);
    const destino = conInyeccion ? staging : produccion;
    await comprobar(page, backend, destino, '/?env=staging');
    for (const clave of ['api', 'url', 'webhook', 'servidor']) {
      for (const url of ['https://evil.example/exec', alternativa]) {
        await comprobar(page, backend, destino, `/?${clave}=${url}`);
      }
    }
  });
}

const invalidas = [
  'http://script.google.com/macros/s/AKfyX/exec',
  'https://script.google.com.evil.example/macros/s/AKfyX/exec',
  'https://evil.example/macros/s/AKfyX/exec',
  staging + '?x=1', staging + '#x', ' ' + staging + ' ', staging + '"', staging + '</script>',
  produccion,
];
for (const [i, valor] of invalidas.entries()) {
  test(`Se rechaza la inyección inválida ${i + 1}`, async ({ page, backend }) => {
    await inyectar(page, valor);
    await comprobar(page, backend, produccion);
  });
}

test('Se rechaza un objeto incluso si representa una URL válida', async ({ page, backend }) => {
  await page.addInitScript(url => { window.POLI_EXAM_STAGING_URL = { toString: () => url }; }, staging);
  await comprobar(page, backend, produccion);
});

for (const sitio of ['https://estivenuribe.github.io/Poli-Exam/', 'http://publico.example/', 'https://127.0.0.1/']) {
  test(`Se ignora staging en ${sitio}`, async ({ page, backend }) => {
    await page.route(sitio, ruta => ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await inyectar(page, staging);
    await comprobar(page, backend, produccion, sitio);
  });
}
