import { expect, test } from './fixtures.mjs';
import { cedulaVirtual, preguntas, radicado } from './backend-simulado.mjs';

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

async function avanzarRelojEnPasos(pagina, totalMs, pasoMs = 1000) {
  let restante = totalMs;
  while (restante > 0) {
    const salto = Math.min(pasoMs, restante);
    await pagina.clock.runFor(salto);
    restante -= salto;
  }
}

test('Varios clics en 10 s generan un solo guardado y el indicador no parpadea en cada clic', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);

  const indicador = page.locator('#examAutosaveStatus');
  const estadoInicial = await indicador.textContent();

  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await page.clock.runFor(2000);
  expect(await indicador.textContent()).toBe(estadoInicial);

  await page.getByRole('radio', { name: 'Cuadrado' }).click();
  await page.clock.runFor(3000);
  expect(await indicador.textContent()).toBe(estadoInicial);

  await page.getByRole('radio', { name: 'Pentágono' }).click();
  await page.clock.runFor(3000);
  expect(await indicador.textContent()).toBe(estadoInicial);
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);

  await page.getByRole('radio', { name: 'Hexágono' }).click();
  await page.clock.runFor(2500);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload.respuestas).toEqual({ P1: 'opt_4' });
  await expect(indicador).toContainText('Guardado');
});

test('Cambios continuos durante 2 minutos generan como máximo un guardado cada 30 s', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);

  const opciones = ['Triángulo', 'Cuadrado', 'Pentágono', 'Hexágono'];
  for (let i = 0; i < 24; i++) {
    await page.getByRole('radio', { name: opciones[i % opciones.length] }).click();
    await page.clock.runFor(5000);
  }

  const guardados = backend.peticionesDe('save_progress');
  expect(guardados.length).toBeGreaterThanOrEqual(1);
  expect(guardados.length).toBeLessThanOrEqual(4);

  for (let i = 1; i < guardados.length; i++) {
    const intervaloMs = guardados[i].payload.clientTimeMs - guardados[i - 1].payload.clientTimeMs;
    expect(intervaloMs).toBeGreaterThanOrEqual(30_000);
  }
});

test('seq crece en cada guardado y se conserva junto con la copia local en localStorage', async ({ page, backend }) => {
  await page.clock.install();
  await ingresar(page);
  await iniciar(page);

  await page.getByRole('radio', { name: 'Triángulo' }).click();
  const copiaAntesDeNube = await page.evaluate(() => JSON.parse(localStorage.getItem('poli_ped1_temp_cache')));
  expect(copiaAntesDeNube).toMatchObject({
    cedula: cedulaVirtual,
    radicado,
    respuestas: { P1: 'opt_1' },
  });

  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  await page.getByRole('radio', { name: 'Cuadrado' }).click();
  await avanzarRelojEnPasos(page, 31_000, 2000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(2);

  await page.getByRole('radio', { name: 'Pentágono' }).click();
  await avanzarRelojEnPasos(page, 31_000, 2000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(3);

  const seqs = backend.peticionesDe('save_progress').map(p => p.payload.seq);
  expect(seqs).toEqual([1, 2, 3]);

  const copiaFinal = await page.evaluate(() => JSON.parse(localStorage.getItem('poli_ped1_temp_cache')));
  expect(copiaFinal).toMatchObject({
    cedula: cedulaVirtual,
    radicado,
    seq: 3,
    respuestas: { P1: 'opt_3' },
  });
});

test('Al reanudar con un seq del servidor mayor que el local, el siguiente guardado usa uno mayor', async ({ page, backend }) => {
  await page.clock.install();
  await page.addInitScript(({ ced, rad }) => {
    localStorage.setItem('poli_ped1_temp_cache', JSON.stringify({
      cedula: ced,
      radicado: rad,
      seq: 3,
      respuestas: { P1: 'opt_1' },
      dirty: false,
      updatedAt: Date.now(),
    }));
  }, { ced: cedulaVirtual, rad: radicado });

  backend.establecerSeq(10);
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
      seq: 10,
      remainingSec: 420,
      respuestas: { P1: 'opt_2' },
      questions: preguntas,
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Círculo' }).click();
  await avanzarRelojEnPasos(page, 10_500, 1000);

  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload.seq).toBe(11);
  expect(backend.peticionesDe('save_progress')[0].payload.respuestas).toEqual({
    P1: 'opt_2',
    P2: 'opt_1',
  });
});

test('Al reanudar con un seq local mayor que el del servidor, el siguiente guardado usa uno mayor', async ({ page, backend }) => {
  await page.clock.install();
  await page.addInitScript(({ ced, rad }) => {
    localStorage.setItem('poli_ped1_temp_cache', JSON.stringify({
      cedula: ced,
      radicado: rad,
      seq: 8,
      respuestas: { P1: 'opt_2' },
      dirty: false,
      updatedAt: Date.now(),
    }));
  }, { ced: cedulaVirtual, rad: radicado });

  backend.establecerSeq(5);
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
      seq: 5,
      remainingSec: 420,
      respuestas: { P1: 'opt_2' },
      questions: preguntas,
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Rectángulo' }).click();
  await avanzarRelojEnPasos(page, 10_500, 1000);

  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload.seq).toBe(9);
});

test('Con dos SERVER_BUSY y luego éxito en save_progress se respeta retryAfterMs, sin guardados paralelos y con el estado más reciente', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar(
    'save_progress',
    { json: { ok: false, code: 'SERVER_BUSY', retryAfterMs: 3000, error: 'Ocupado 1' } },
    { json: { ok: false, code: 'SERVER_BUSY', retryAfterMs: 4000, error: 'Ocupado 2' } },
  );

  await ingresar(page);
  await iniciar(page);

  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await avanzarRelojEnPasos(page, 10_000, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  await expect(page.locator('#examAutosaveStatus')).toHaveText('Guardando…');

  // Durante la espera de retryAfterMs=3000 el estudiante cambia de opción (total 2500 ms < 3000 ms)
  await page.clock.runFor(1000);
  await page.getByRole('radio', { name: 'Cuadrado' }).click();
  await page.clock.runFor(1500);
  expect(backend.peticionesDe('save_progress')).toHaveLength(1);

  await page.clock.runFor(1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(2);

  // Durante la espera de retryAfterMs=4000 el estudiante avanza y responde la pregunta 2 (total 3000 ms < 4000 ms)
  await page.clock.runFor(1000);
  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Círculo' }).click();
  await page.clock.runFor(2000);
  expect(backend.peticionesDe('save_progress')).toHaveLength(2);

  await avanzarRelojEnPasos(page, 2500, 500);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(3);

  const guardados = backend.peticionesDe('save_progress');
  expect(backend.maxEnVueloDe('save_progress')).toBe(1);
  expect(guardados[1].payload.clientTimeMs - guardados[0].payload.clientTimeMs).toBeGreaterThanOrEqual(3000);
  expect(guardados[2].payload.clientTimeMs - guardados[1].payload.clientTimeMs).toBeGreaterThanOrEqual(4000);
  expect(guardados[2].payload.respuestas).toEqual({ P1: 'opt_2', P2: 'opt_1' });
  await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado (');
});

test('Red caída durante el examen muestra Sin conexión y al volver la red guarda y muestra Guardado', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('save_progress', { redCaida: true }, { redCaida: true });

  await ingresar(page);
  await iniciar(page);

  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  await expect(page.locator('#examAutosaveStatus')).toHaveText(
    'Sin conexión, tus respuestas están a salvo en este equipo',
  );

  await avanzarRelojEnPasos(page, 1500, 500);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(2);
  await expect(page.locator('#examAutosaveStatus')).toHaveText(
    'Sin conexión, tus respuestas están a salvo en este equipo',
  );

  await avanzarRelojEnPasos(page, 3500, 500);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(3);
  await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado (');
});

test('Ninguna respuesta se pierde tras SERVER_BUSY y cortes de red durante el examen y la entrega', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar(
    'save_progress',
    { json: { ok: false, code: 'SERVER_BUSY', retryAfterMs: 1500 } },
    { redCaida: true },
  );
  backend.configurar(
    'submit_exam',
    { redCaida: true },
    { json: { ok: false, code: 'SERVER_BUSY', retryAfterMs: 2000 } },
  );

  await ingresar(page);
  await iniciar(page);

  await page.getByRole('radio', { name: 'Cuadrado' }).click();
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Rombo' }).click();
  await avanzarRelojEnPasos(page, 6000, 1000);

  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await avanzarRelojEnPasos(page, 10_000, 1000);

  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
  const entregas = backend.peticionesDe('submit_exam');
  expect(entregas.length).toBe(3);
  expect(entregas[entregas.length - 1].payload.respuestas).toEqual({
    P1: 'opt_2',
    P2: 'opt_3',
  });
});

test('El botón Reintentar de la pantalla ámbar permite completar la entrega cuando vuelve el servidor', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurarSiempre('submit_exam', { redCaida: true });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Círculo' }).click();
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();

  await avanzarRelojEnPasos(page, 100_000, 5000);
  await expect(page.locator('#view-offline-fallback')).toBeVisible();

  backend.configurarSiempre('submit_exam', null);
  await page.locator('#btnRetrySubmit').click();
  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
});

test('Cierre por tiempo congela la interfaz, impide cambiar respuestas y envía entre 0 y 20 s con motivo TIEMPO', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      seq: 0,
      remainingSec: 5,
      questions: preguntas,
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Triángulo' }).click();

  // Fijar Math.random a 0.5 justo antes del cierre para validar la espera de ~10 s dentro de 0–20 s
  await page.evaluate(() => { Math.random = () => 0.5; });
  await avanzarRelojEnPasos(page, 5000, 1000);

  await expect(page.locator('#examTimerDisplay')).toHaveText('00:00');
  await expect(page.locator('#examTimeUpBanner')).toBeVisible();
  await expect(page.locator('#examTimeUpBanner')).toContainText('Tiempo agotado');
  await expect(page.locator('#btnNextQuestion')).toBeDisabled();
  expect(backend.peticionesDe('submit_exam')).toHaveLength(0);

  // Intentar cambiar la respuesta después del 0 (incluso con clic forzado) no tiene efecto
  await page.getByRole('radio', { name: 'Cuadrado' }).click({ force: true });
  await expect(page.getByRole('radio', { name: 'Triángulo' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Cuadrado' })).toHaveAttribute('aria-checked', 'false');

  // A los 8 s todavía no salió; al superar los 10 s (dentro de 0–20 s) se envía con motivo TIEMPO
  await avanzarRelojEnPasos(page, 8000, 1000);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(0);

  await avanzarRelojEnPasos(page, 3000, 1000);
  await expect(page.locator('#view-receipt')).toBeVisible();
  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
  expect(backend.peticionesDe('submit_exam')[0].payload).toMatchObject({
    radicado,
    motivo: 'TIEMPO',
    respuestas: { P1: 'opt_1' },
  });
});

test('Cierre por tiempo con espera aleatoria real envía dentro de la ventana de 0 a 20 s', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      seq: 0,
      remainingSec: 3,
      questions: preguntas,
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.evaluate(() => {
    window.__tiempoCongeladoMs = null;
    const banner = document.getElementById('examTimeUpBanner');
    const obs = new MutationObserver(() => {
      if (!banner.classList.contains('hidden') && window.__tiempoCongeladoMs === null) {
        window.__tiempoCongeladoMs = Date.now();
        obs.disconnect();
      }
    });
    obs.observe(banner, { attributes: true, attributeFilter: ['class'] });
  });
  await page.getByRole('radio', { name: 'Cuadrado' }).click();

  await avanzarRelojEnPasos(page, 25_000, 1000);
  await expect(page.locator('#view-receipt')).toBeVisible();

  const tiempoCongeladoMs = await page.evaluate(() => window.__tiempoCongeladoMs);
  expect(tiempoCongeladoMs).not.toBeNull();

  const entregas = backend.peticionesDe('submit_exam');
  expect(entregas).toHaveLength(1);
  expect(entregas[0].payload.motivo).toBe('TIEMPO');
  expect(entregas[0].payload.respuestas).toEqual({ P1: 'opt_2' });
  const demoraMs = entregas[0].payload.clientTimeMs - tiempoCongeladoMs;
  expect(demoraMs).toBeGreaterThanOrEqual(0);
  expect(demoraMs).toBeLessThanOrEqual(20_000);
});

test('INVALID_PAYLOAD en save_progress no se reintenta, registra error en consola y conserva copia local', async ({ page, backend }) => {
  await page.clock.install();
  const erroresConsola = [];
  page.on('console', msg => {
    if (msg.type() === 'error') erroresConsola.push(msg.text());
  });

  backend.configurar('save_progress', {
    json: { ok: false, code: 'INVALID_PAYLOAD', error: 'Formato de respuestas inválido' },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Triángulo' }).click();

  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  // Avanzar más de un minuto: no debe haber reintentos
  await avanzarRelojEnPasos(page, 90_000, 5000);
  expect(backend.peticionesDe('save_progress')).toHaveLength(1);
  expect(erroresConsola.some(texto => texto.includes('INVALID_PAYLOAD'))).toBe(true);

  const copiaLocal = await page.evaluate(() => JSON.parse(localStorage.getItem('poli_ped1_temp_cache')));
  expect(copiaLocal).toMatchObject({
    cedula: cedulaVirtual,
    radicado,
    respuestas: { P1: 'opt_1' },
  });
});

test('NOT_FOUND en start_exam e INVALID_PAYLOAD en submit_exam no se reintentan', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('start_exam', {
    json: { ok: false, code: 'NOT_FOUND', message: 'Cédula no registrada en el intento.' },
  });

  await ingresar(page);
  await expect(page.locator('#view-precheck')).toBeVisible();
  await expect(page.locator('#diagMonBadge')).toHaveText('Monitor único OK');
  await page.locator('#chkAcceptRules').check();
  await page.locator('#btnStartExam').click();

  await expect(page.locator('#preAlert')).toHaveText('Cédula no registrada en el intento.');
  await avanzarRelojEnPasos(page, 10_000, 2000);
  expect(backend.peticionesDe('start_exam')).toHaveLength(1);

  // Ahora iniciar normalmente y probar INVALID_PAYLOAD en submit_exam
  await page.locator('#btnStartExam').click();
  await expect(page.locator('#view-exam')).toBeVisible();
  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Círculo' }).click();

  backend.configurar('submit_exam', {
    json: { ok: false, code: 'INVALID_PAYLOAD', error: 'Payload fuera de límites' },
  });
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();

  await expect(page.locator('#view-offline-fallback')).toBeVisible();
  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
});

test('Timeout de 30 s con AbortController y respuesta no JSON se reintentan correctamente', async ({ page, backend }) => {
  await page.clock.install();
  let liberarColgada;
  const promesaColgada = new Promise(resolve => { liberarColgada = resolve; });

  backend.configurar(
    'save_progress',
    { retener: promesaColgada },
    { texto: '<html><body>Error temporal de Apps Script</body></html>', tipoContenido: 'text/html' },
  );

  try {
    await ingresar(page);
    await iniciar(page);
    await page.getByRole('radio', { name: 'Triángulo' }).click();

    await avanzarRelojEnPasos(page, 10_500, 1000);
    await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

    // Antes de 30 s aún sigue esperando la primera petición
    await avanzarRelojEnPasos(page, 28_000, 4000);
    expect(backend.peticionesDe('save_progress')).toHaveLength(1);

    // Al superar 30 s se dispara AbortController y luego reintenta tras backoff (~1 s)
    await avanzarRelojEnPasos(page, 4000, 500);
    await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(2);
    await expect(page.locator('#examAutosaveStatus')).toHaveText(
      'Sin conexión, tus respuestas están a salvo en este equipo',
    );

    // La segunda devolvió HTML (no JSON), así que reintenta tras backoff (~2 s) y tiene éxito
    await avanzarRelojEnPasos(page, 3500, 500);
    await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(3);
    await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado (');
  } finally {
    liberarColgada();
  }
});

test('ALREADY_COMPLETED en save_progress muestra el recibo sin reintentos', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('save_progress', {
    json: {
      ok: false,
      code: 'ALREADY_COMPLETED',
      receipt: {
        radicado,
        cedula: cedulaVirtual,
        nombre: 'Estudiante Ficticio 001',
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        totalRespondidas: 1,
        totalPreguntas: 2,
      },
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await avanzarRelojEnPasos(page, 10_000, 1000);

  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
  expect(backend.peticionesDe('save_progress')).toHaveLength(1);
});

test('Una entrega repetida con alreadySubmitted muestra el mismo recibo', async ({ page, backend }) => {
  await page.clock.install();
  backend.configurar('submit_exam', {
    json: {
      ok: true,
      alreadySubmitted: true,
      serverMs: 15,
      receipt: {
        radicado,
        cedula: cedulaVirtual,
        nombre: 'Estudiante Ficticio 001',
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        totalRespondidas: 2,
        totalPreguntas: 2,
      },
    },
  });

  await ingresar(page);
  await iniciar(page);
  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Círculo' }).click();
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();

  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
});

test('Compatibilidad con servidor viejo sin seq, serverMs ni retryAfterMs', async ({ page, backend }) => {
  await page.clock.install();
  backend.usarServidorViejo(true);
  backend.configurar('save_progress', { json: { ok: false, code: 'SERVER_BUSY', error: 'Ocupado' } });
  backend.configurar('submit_exam', { json: { ok: false, code: 'SERVER_BUSY', error: 'Ocupado' } });

  await ingresar(page);
  await iniciar(page);

  await page.getByRole('radio', { name: 'Triángulo' }).click();
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  await avanzarRelojEnPasos(page, 2000, 500);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(2);
  await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado (');

  await page.locator('#btnNextQuestion').click();
  await page.getByRole('radio', { name: 'Círculo' }).click();
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();

  await avanzarRelojEnPasos(page, 3000, 500);
  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
  expect(backend.peticionesDe('submit_exam')).toHaveLength(2);
  expect(backend.peticionesDe('submit_exam')[1].payload.respuestas).toEqual({
    P1: 'opt_1',
    P2: 'opt_1',
  });
});

test('serverMs no altera serverOffsetMs y la hora de un incidente usa serverTimeMs (reloj falso + 2 min)', async ({ page, backend }) => {
  const tiempoBaseMs = Date.parse('2026-12-06T12:34:00.000Z');
  const desfaseMs = 120_000;
  await page.clock.install({ time: new Date(tiempoBaseMs) });
  await page.clock.pauseAt(tiempoBaseMs);

  const pingConHora = {
    json: {
      ok: true,
      nombre_examen: 'Examen ficticio',
      serverMs: 15,
      serverTimeMs: tiempoBaseMs + desfaseMs,
    },
  };
  // Dos pings: ingreso inicial y diagnóstico en sala previa
  backend.configurar('ping', pingConHora, pingConHora);
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      seq: 0,
      remainingSec: 600,
      serverMs: 15,
      serverTimeMs: tiempoBaseMs + desfaseMs,
      questions: preguntas,
    },
  });
  // save_progress devuelve serverMs: 15 sin serverTimeMs; no debe sobreescribir serverOffsetMs
  backend.configurar('save_progress', {
    json: { ok: true, seq: 1, serverMs: 15 },
  });

  await ingresar(page);
  await iniciar(page);

  // Disparar un incidente real de seguridad (F12 -> ATAJO_BLOQUEADO; visibilitychange está bloqueado por fixtures.mjs)
  const { horaEsperada1, horaEpoca1970 } = await page.evaluate(desfase => ({
    horaEsperada1: new Date(Date.now() + desfase).toTimeString().slice(0, 8),
    horaEpoca1970: new Date(15).toTimeString().slice(0, 8),
  }), desfaseMs);

  await page.keyboard.press('F12');
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await page.getByRole('button', { name: 'Entendido, continuar examen' }).click();

  await avanzarRelojEnPasos(page, 10_000, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  const primerIncidente = backend.peticionesDe('save_progress')[0].payload.incidentes[0];
  expect(primerIncidente).toMatchObject({ tipo: 'ATAJO_BLOQUEADO' });
  expect(primerIncidente.hora).toBe(horaEsperada1);
  expect(primerIncidente.hora).not.toBe(horaEpoca1970);

  // Tras recibir save_progress con serverMs: 15, un segundo incidente debe conservar el desfase de +2 min
  await page.clock.runFor(3000);
  const horaEsperada2 = await page.evaluate(
    desfase => new Date(Date.now() + desfase).toTimeString().slice(0, 8),
    desfaseMs,
  );
  await page.keyboard.press('F12');
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await page.getByRole('button', { name: 'Entendido, continuar examen' }).click();

  const copiaLocal = await page.evaluate(() => JSON.parse(localStorage.getItem('poli_ped1_temp_cache')));
  expect(copiaLocal.incidentes).toHaveLength(2);
  expect(copiaLocal.incidentes[1].hora).toBe(horaEsperada2);
  expect(copiaLocal.incidentes[1].hora).not.toBe(horaEpoca1970);
});

test('Al reanudar con copia local seq 5 (dirty false) y servidor en seq 4, se muestran las respuestas locales y el siguiente guardado sube seq 6', async ({ page, backend }) => {
  await page.clock.install();
  await page.addInitScript(({ ced, rad }) => {
    localStorage.setItem('poli_ped1_temp_cache', JSON.stringify({
      cedula: ced,
      radicado: rad,
      seq: 5,
      respuestas: { P1: 'opt_1', P2: 'opt_3' },
      dirty: false,
      updatedAt: Date.now(),
    }));
  }, { ced: cedulaVirtual, rad: radicado });

  backend.establecerSeq(4);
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
      seq: 4,
      remainingSec: 420,
      respuestas: { P1: 'opt_1' },
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: false },
      questions: preguntas,
    },
  });

  await ingresar(page);
  await iniciar(page);

  // Se ven las respuestas locales (incluida la respuesta extra en P2 y la de P1)
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  await expect(page.getByRole('radio', { name: 'Rombo' })).toHaveAttribute('aria-checked', 'true');
  await page.locator('#btnPrevQuestion').click();
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 1 de 2');
  await expect(page.getByRole('radio', { name: 'Triángulo' })).toHaveAttribute('aria-checked', 'true');

  // Sin hacer nuevos clics de respuesta, el guardado pendiente sube seq 6 con las respuestas locales
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload).toMatchObject({
    radicado,
    seq: 6,
    respuestas: { P1: 'opt_1', P2: 'opt_3' },
  });
});
