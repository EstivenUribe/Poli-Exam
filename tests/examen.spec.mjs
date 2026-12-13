import { expect, test } from './fixtures.mjs';
import { cedulaPresencial, cedulaVirtual, pinFicticio, radicado } from './backend-simulado.mjs';

test.beforeEach(async ({ page }) => {
  // Evita falsas alertas de pantalla dividida cuando el reloj simulado avanza varios segundos.
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'availWidth', {
      configurable: true,
      get: () => window.innerWidth,
    });
  });
});

async function abrirIngreso(pagina) {
  await pagina.goto('/');
  await expect(pagina.locator('#loginServerBadge')).toContainText('Servidor en línea');
}

async function ingresar(pagina, cedula = cedulaVirtual) {
  await abrirIngreso(pagina);
  await pagina.locator('#inputCedula').fill(cedula);
  await pagina.locator('#btnLoginSubmit').click();
}

async function iniciar(pagina) {
  await expect(pagina.locator('#view-precheck')).toBeVisible();
  await expect(pagina.locator('#diagMonBadge')).toHaveText('Monitor único OK');
  await pagina.locator('#chkAcceptRules').check();
  await pagina.locator('#btnStartExam').click();
  await expect(pagina.locator('#view-exam')).toBeVisible();
}

async function prepararEntrega(pagina) {
  await ingresar(pagina);
  await iniciar(pagina);
  await pagina.getByRole('radio', { name: 'Triángulo' }).click();
  await pagina.locator('#btnNextQuestion').click();
  await pagina.getByRole('radio', { name: 'Círculo' }).click();
  await pagina.locator('#btnFinishExam').click();
}

async function confirmarEntrega(pagina) {
  await pagina.getByRole('button', { name: 'Sí, entregar examen' }).click();
}

async function verificarRecibo(pagina) {
  await expect(pagina.locator('#view-receipt')).toBeVisible();
  await expect(pagina.locator('#recRadicado')).toHaveText(radicado);
}

async function verificarRespaldo(pagina) {
  await expect(pagina.locator('#view-offline-fallback')).toBeVisible();
  await expect(pagina.locator('#view-receipt')).toBeHidden();
  const caja = pagina.locator('#offlineCodeBox');
  await expect(caja).toHaveText(/^[A-Za-z0-9+/]+={0,2}\.[a-f0-9]{64}$/);
  const [datos] = (await caja.textContent()).split('.');
  expect(JSON.parse(Buffer.from(datos, 'base64').toString('utf8'))).toMatchObject({
    cedula: cedulaVirtual,
    radicado,
    respuestas: { P1: 'opt_1', P2: 'opt_1' },
    motivo: 'NORMAL',
  });
}

async function avanzarRelojEnPasos(pagina, totalMs, pasoMs = 1000) {
  let restante = totalMs;
  while (restante > 0) {
    const salto = Math.min(pasoMs, restante);
    await pagina.clock.runFor(salto);
    restante -= salto;
  }
}

test('Al cargar consulta el servidor y muestra que está en línea', async ({ page, backend }) => {
  await abrirIngreso(page);
  expect(backend.peticionesDe('ping')).toEqual([{ action: 'ping', payload: {} }]);
});

test('El estudiante virtual pasa los pasos previos e inicia sin PIN', async ({ page, backend }) => {
  await ingresar(page);
  expect(backend.peticionesDe('check_access')[0].payload).toEqual({ cedula: cedulaVirtual });
  await expect(page.locator('#preStudentName')).toHaveText('Estudiante Ficticio 001');
  await expect(page.locator('#btnStartExam')).toBeDisabled();
  await iniciar(page);
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 1 de 2');
  await expect(page.locator('#examOptionsContainer').getByRole('radio')).toHaveText([
    'Triángulo', 'Cuadrado', 'Pentágono', 'Hexágono',
  ]);
  expect(backend.peticionesDe('verify_pin')).toHaveLength(0);
  expect(backend.peticionesDe('start_exam')[0].payload).toMatchObject({ cedula: cedulaVirtual, pin: '' });
});

test('El estudiante presencial ve el error de PIN y puede continuar con el correcto', async ({ page, backend }) => {
  await ingresar(page, cedulaPresencial);
  const campoPin = page.locator('#inputPin');
  await campoPin.fill('0001');
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#loginAlert')).toHaveText('PIN incorrecto.');
  await expect(page.locator('#view-precheck')).toBeHidden();

  await campoPin.fill(pinFicticio);
  await page.locator('#btnLoginSubmit').click();
  await iniciar(page);
  expect(backend.peticionesDe('verify_pin').map(({ payload }) => payload)).toEqual([
    { cedula: cedulaPresencial, pin: '0001' },
    { cedula: cedulaPresencial, pin: pinFicticio },
  ]);
  expect(backend.peticionesDe('start_exam')[0].payload).toMatchObject({
    cedula: cedulaPresencial, pin: pinFicticio,
  });
});

test('Los clics en opciones marcan cambios locales y envían un guardado agrupado', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);
  const guardados = () => backend.peticionesDe('save_progress');

  const radio1 = page.getByRole('radio', { name: 'Triángulo' });
  await radio1.click();
  await expect(radio1).toHaveAttribute('aria-checked', 'true');
  expect(guardados()).toHaveLength(0);

  const radio2 = page.getByRole('radio', { name: 'Cuadrado' });
  await radio2.click();
  await expect(radio2).toHaveAttribute('aria-checked', 'true');
  expect(guardados()).toHaveLength(0);

  await page.clock.runFor(10_000);
  await expect.poll(() => guardados().length).toBe(1);
  expect(guardados()[0].payload).toMatchObject({
    cedula: cedulaVirtual,
    radicado,
    respuestas: { P1: 'opt_2' },
    seq: 1,
  });
});

test('Tres clics en una pregunta y avanzar no generan guardados repetidos', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);
  const opcion = page.getByRole('radio', { name: 'Triángulo' });
  for (let clic = 1; clic <= 3; clic++) {
    await opcion.click();
  }
  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);

  await page.clock.runFor(10_000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload.respuestas).toEqual({ P1: 'opt_1' });

  await page.clock.runFor(25_000);
  expect(backend.peticionesDe('save_progress')).toHaveLength(1);
});

test('Sin cambios no envía autoguardado periódico', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);
  await avanzarRelojEnPasos(page, 180_000, 15_000);
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);
});

test('La entrega normal muestra un recibo con el radicado', async ({ page, backend }) => {
  await prepararEntrega(page);
  await confirmarEntrega(page);
  await verificarRecibo(page);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
  expect(backend.peticionesDe('submit_exam')[0].payload).toMatchObject({
    cedula: cedulaVirtual, radicado, respuestas: { P1: 'opt_1', P2: 'opt_1' }, motivo: 'NORMAL',
  });
});

const ocupado = { json: { ok: false, code: 'SERVER_BUSY', retryAfterMs: 2000, error: 'Servidor ocupado' } };
const redCaida = { redCaida: true };

test('Dos respuestas SERVER_BUSY seguidas de éxito muestran el recibo', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('submit_exam', ocupado, ocupado);
  await prepararEntrega(page);
  await confirmarEntrega(page);

  await expect.poll(() => backend.peticionesDe('submit_exam').length).toBe(1);
  await avanzarRelojEnPasos(page, 10_000, 1000);
  await verificarRecibo(page);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(3);
});

for (const { titulo, pasoFallo } of [
  { titulo: 'Fallo continuo SERVER_BUSY muestra la pantalla ámbar solo después de unos 90 segundos', pasoFallo: ocupado },
  { titulo: 'Abortos continuos de red muestran la pantalla ámbar solo después de unos 90 segundos', pasoFallo: redCaida },
]) {
  test(titulo, async ({ page, backend }) => {
    await page.clock.install();
    backend.configurarSiempre('submit_exam', pasoFallo);
    await prepararEntrega(page);
    await confirmarEntrega(page);

    await expect.poll(() => backend.peticionesDe('submit_exam').length).toBe(1);
    await avanzarRelojEnPasos(page, 85_000, 5000);
    await expect(page.locator('#view-offline-fallback')).toBeHidden();

    await avanzarRelojEnPasos(page, 15_000, 2000);
    await verificarRespaldo(page);
    expect(backend.peticionesDe('submit_exam').length).toBeGreaterThanOrEqual(4);
  });
}

test('Un intento IN_PROGRESS retoma la primera pregunta sin responder', async ({ page, backend }) => {
  backend.configurar('check_access', {
    json: {
      ok: true,
      role: 'STUDENT',
      status: 'IN_PROGRESS',
      remainingSec: 420,
      student: {
        cedula: cedulaVirtual,
        nombre: 'Estudiante Ficticio 001',
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        numPreguntas: 2,
        minutos: 10,
      },
    },
  });
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      resumed: true,
      seq: 2,
      remainingSec: 420,
      respuestas: { P1: 'opt_2' },
      questions: [
        { id: 'P1', enunciado: '¿Qué figura tiene cuatro lados?', opciones: [{ id: 'opt_2', texto: 'Cuadrado' }] },
        { id: 'P2', enunciado: '¿Qué figura no tiene vértices?', opciones: [{ id: 'opt_1', texto: 'Círculo' }] },
      ],
    },
  });
  await ingresar(page);
  await expect(page.locator('#btnStartExamLabel')).toHaveText('Retomar Examen Parcial');
  await expect(page.locator('#preRuleTime')).toHaveText('07:00 restantes');
  await iniciar(page);
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  await expect(page.getByRole('radio', { name: 'Círculo' })).toBeVisible();
  await expect(page.locator('#examRadicadoLabel')).toHaveText(radicado);
});
