import { expect, test } from './fixtures.mjs';
import { cedulaPresencial, cedulaVirtual, pinFicticio, radicado } from './backend-simulado.mjs';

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
    respuestas: { P1: 'A', P2: 'A' },
    motivo: 'NORMAL',
  });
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
    'Triángulo', 'Cuadrado',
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

test('Cada clic en una opción envía la respuesta seleccionada', async ({ page, backend }) => {
  await ingresar(page);
  await iniciar(page);
  const guardados = () => backend.peticionesDe('save_progress');

  for (const [indice, opcion] of ['Triángulo', 'Cuadrado'].entries()) {
    const radio = page.getByRole('radio', { name: opcion });
    await radio.click();
    await expect(radio).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => guardados().length).toBe(indice + 1);
    expect(guardados()[indice].payload).toMatchObject({
      cedula: cedulaVirtual,
      radicado,
      respuestas: { P1: indice === 0 ? 'A' : 'B' },
    });
  }
});

test('Avanzar después de tres clics en una misma pregunta genera otro guardado', async ({ page, backend }) => {
  // HALLAZGO: el umbral para guardar al avanzar cuenta clics, aunque sean sobre la misma opción.
  await ingresar(page);
  await iniciar(page);
  const opcion = page.getByRole('radio', { name: 'Triángulo' });
  for (let clic = 1; clic <= 3; clic++) {
    await opcion.click();
    await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(clic);
  }
  await page.locator('#btnNextQuestion').click();
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(4);
  expect(backend.peticionesDe('save_progress')[3].payload.respuestas).toEqual({ P1: 'A' });
});

test('Guarda el progreso a los 60 segundos sin seleccionar opciones', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);
  await page.clock.fastForward(60_000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload).toMatchObject({
    radicado, respuestas: {}, tiempos: { P1: expect.any(Number) },
  });
  await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado en nube');
});

test('La entrega normal muestra un recibo con el radicado', async ({ page, backend }) => {
  await prepararEntrega(page);
  await confirmarEntrega(page);
  await verificarRecibo(page);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
  expect(backend.peticionesDe('submit_exam')[0].payload).toMatchObject({
    cedula: cedulaVirtual, radicado, respuestas: { P1: 'A', P2: 'A' }, motivo: 'NORMAL',
  });
});

const ocupado = { json: { ok: false, code: 'SERVER_BUSY', error: 'Servidor ocupado' } };
const redCaida = { redCaida: true };

for (const { titulo, pasos, hayRecibo } of [
  { titulo: 'Dos respuestas SERVER_BUSY seguidas de éxito muestran el recibo', pasos: [ocupado, ocupado], hayRecibo: true },
  { titulo: 'Tres respuestas SERVER_BUSY muestran la pantalla ámbar', pasos: [ocupado, ocupado, ocupado], hayRecibo: false },
  { titulo: 'Tres abortos de red muestran la pantalla ámbar', pasos: [redCaida, redCaida, redCaida], hayRecibo: false },
]) {
  test(titulo, async ({ page, backend }) => {
    backend.configurar('submit_exam', ...pasos);
    await prepararEntrega(page);
    await confirmarEntrega(page);

    await expect(page.getByText('Reintento 2 de 3 de envío a la nube...')).toBeVisible();
    expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
    await expect(page.getByText('Reintento 3 de 3 de envío a la nube...')).toBeVisible();
    expect(backend.peticionesDe('submit_exam')).toHaveLength(2);

    if (hayRecibo) await verificarRecibo(page);
    else await verificarRespaldo(page);
    expect(backend.peticionesDe('submit_exam')).toHaveLength(3);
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
      remainingSec: 420,
      respuestas: { P1: 'B' },
      questions: [
        { id: 'P1', enunciado: '¿Qué figura tiene cuatro lados?', opciones: [{ id: 'B', texto: 'Cuadrado' }] },
        { id: 'P2', enunciado: '¿Qué figura no tiene vértices?', opciones: [{ id: 'A', texto: 'Círculo' }] },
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
