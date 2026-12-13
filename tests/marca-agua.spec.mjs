import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from './fixtures.mjs';
import {
  codigoDocenteFicticio,
  preguntasTodosTipos,
  radicado,
} from './backend-simulado.mjs';

const cedulaPrueba = '900000123';
const nombreEsperado = 'Estudiante Ficticio 123';
const sufijoCedulaEsperado = '…0123';
const carpetaCapturas = path.join('test-results', 'marca-agua');

test.beforeEach(async ({ page }) => {
  // Evita falsas alertas de pantalla dividida en viewports variados y reloj simulado.
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'availWidth', {
      configurable: true,
      get: () => window.innerWidth,
    });
  });
});

async function instalarEspiaFillText(page) {
  await page.addInitScript(() => {
    window.__capturasFillText = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      window.__capturasFillText.push({
        text: String(text),
        canvasId: this.canvas && this.canvas.id ? this.canvas.id : '',
        font: this.font,
        fillStyle: String(this.fillStyle),
      });
      if (arguments.length >= 4) {
        return original.call(this, text, x, y, maxWidth);
      }
      return original.call(this, text, x, y);
    };
  });
}

async function iniciarExamenConPreguntas(page, backend, preguntasLista = preguntasTodosTipos, cedula = cedulaPrueba) {
  backend.establecerPreguntas(preguntasLista);
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(cedula);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-precheck')).toBeVisible();
  await expect(page.locator('#diagMonBadge')).toHaveText('Monitor único OK');
  await page.locator('#chkAcceptRules').check();
  await page.locator('#btnStartExam').click();
  await expect(page.locator('#view-exam')).toBeVisible();
}

async function avanzarRelojEnPasos(pagina, totalMs, pasoMs = 1000) {
  let restante = totalMs;
  while (restante > 0) {
    const salto = Math.min(pasoMs, restante);
    await pagina.clock.runFor(salto);
    restante -= salto;
  }
}

function extraerDataUrlDeCss(valorCss) {
  const coincidencia = String(valorCss || '').match(/url\(["']?(data:image\/[^"')]+)["']?\)/);
  return coincidencia ? coincidencia[1] : '';
}

function parsearColorRgb(valorCss) {
  const m = String(valorCss || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) throw new Error('No se pudo parsear color RGB: ' + valorCss);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function mezclarSobreFondo(colorMarcaRgb, opacidad, fondoRgb) {
  return [
    opacidad * colorMarcaRgb[0] + (1 - opacidad) * fondoRgb[0],
    opacidad * colorMarcaRgb[1] + (1 - opacidad) * fondoRgb[1],
    opacidad * colorMarcaRgb[2] + (1 - opacidad) * fondoRgb[2],
  ];
}

function luminanciaRelativa(rgb) {
  const canales = rgb.map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
}

function razonContraste(rgb1, rgb2) {
  const l1 = luminanciaRelativa(rgb1);
  const l2 = luminanciaRelativa(rgb2);
  const mayor = Math.max(l1, l2);
  const menor = Math.min(l1, l2);
  return (mayor + 0.05) / (menor + 0.05);
}

test('Los 7 tipos pintan la marca en canvas y en el fondo de respuestas sin exponer la cédula completa', async ({ page, backend }) => {
  await instalarEspiaFillText(page);
  await iniciarExamenConPreguntas(page, backend, preguntasTodosTipos, cedulaPrueba);

  const pasos = [
    {
      tipo: 'UNICA',
      selector: '#examOptionsContainer .option-card',
      verificarExtra: async () => {
        const primera = page.locator('#examOptionsContainer .option-card').first();
        await primera.click();
        await expect(primera).toHaveClass(/selected/);
        const bgSel = await primera.evaluate(el => getComputedStyle(el).backgroundImage);
        const varVigente = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
        expect(bgSel).not.toBe('none');
        expect(extraerDataUrlDeCss(bgSel)).toBe(extraerDataUrlDeCss(varVigente));
      },
    },
    {
      tipo: 'VF',
      selector: '#examOptionsContainer .option-card',
      verificarExtra: async () => {
        await page.getByRole('radio', { name: 'Verdadero' }).click();
      },
    },
    {
      tipo: 'MULTIPLE',
      selector: '#examOptionsContainer .option-card',
      verificarExtra: async () => {
        await page.getByRole('checkbox', { name: 'Cooperación' }).click();
      },
    },
    {
      tipo: 'EMPAREJAR',
      selector: '#examOptionsContainer .match-row',
      verificarExtra: async () => {
        await page.getByLabel('Clasificación').selectOption('r1');
        await page.getByLabel('Generación').selectOption('r2');
      },
    },
    {
      tipo: 'ORDENAR',
      selector: '#examOptionsContainer .order-item',
      verificarExtra: async () => {
        // Simula estado drag-over y verifica que conserva la imagen de fondo
        const primerItem = page.locator('#examOptionsContainer .order-item').first();
        await primerItem.evaluate(el => el.classList.add('drag-over'));
        const bgDrag = await primerItem.evaluate(el => getComputedStyle(el).backgroundImage);
        const varVigente = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
        expect(bgDrag).not.toBe('none');
        expect(extraerDataUrlDeCss(bgDrag)).toBe(extraerDataUrlDeCss(varVigente));
        await primerItem.evaluate(el => el.classList.remove('drag-over'));
        await page.getByRole('button', { name: 'Subir Paso inicial' }).click();
      },
    },
    {
      tipo: 'CORTA',
      selector: '#examTextInput',
      verificarExtra: async () => {
        await page.locator('#examTextInput').fill('ML');
      },
    },
    {
      tipo: 'ABIERTA',
      selector: '#examTextInput',
      verificarExtra: async () => {
        await page.locator('#examTextInput').fill('Reflexión ética ficticia.');
      },
    },
  ];

  for (let i = 0; i < pasos.length; i++) {
    const paso = pasos[i];
    await expect(page.locator('#examProgressBadge')).toHaveText(`Pregunta ${i + 1} de ${pasos.length}`);
    await expect(page.locator('#examQuestionCanvas')).toBeVisible();

    // Espera a que el canvas haya pintado la sesión forense de esta pregunta
    await expect.poll(async () => {
      return page.evaluate(() => window.__capturasFillText.some(c => c.canvasId === 'examQuestionCanvas' && c.text.includes('Sesión forense:')));
    }).toBe(true);

    // Verifica variable CSS y background-image vigente en todos los elementos de respuesta
    const varVigente = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
    const dataUrlVigente = extraerDataUrlDeCss(varVigente);
    expect(dataUrlVigente, `Tipo ${paso.tipo}: debe definir baldosa PNG en --wm-tile-image`).toMatch(/^data:image\/png;base64,/);

    const elementos = page.locator(paso.selector);
    const cantidad = await elementos.count();
    expect(cantidad, `Tipo ${paso.tipo}: debe existir al menos un elemento de respuesta`).toBeGreaterThan(0);

    for (let j = 0; j < cantidad; j++) {
      const bgImg = await elementos.nth(j).evaluate(el => getComputedStyle(el).backgroundImage);
      expect(bgImg, `Tipo ${paso.tipo} elemento ${j}: background-image distinto de none`).not.toBe('none');
      expect(extraerDataUrlDeCss(bgImg), `Tipo ${paso.tipo} elemento ${j}: usa la baldosa vigente`).toBe(dataUrlVigente);
    }

    // Verifica textos capturados en fillText para este paso
    const capturas = await page.evaluate(() => window.__capturasFillText.slice());
    const textos = capturas.map(c => c.text);
    const unido = textos.join('\n');

    expect(unido, `Tipo ${paso.tipo}: no debe exponer la cédula completa`).not.toContain(cedulaPrueba);
    expect(unido, `Tipo ${paso.tipo}: debe incluir los últimos 4 dígitos con puntos suspensivos`).toContain(sufijoCedulaEsperado);
    expect(unido, `Tipo ${paso.tipo}: debe incluir el radicado`).toContain(radicado);
    expect(unido, `Tipo ${paso.tipo}: debe incluir el nombre`).toContain(nombreEsperado);
    expect(unido, `Tipo ${paso.tipo}: debe incluir hora hh:mm:ss`).toMatch(/\b\d{2}:\d{2}:\d{2}\b/);

    // Verifica que las llamadas de la baldosa usan negrita y tamaño >= 13px
    const llamadasBaldosa = capturas.filter(c => c.canvasId === '');
    expect(llamadasBaldosa.length, `Tipo ${paso.tipo}: la baldosa debe pintarse vía fillText`).toBeGreaterThan(0);
    for (const llamada of llamadasBaldosa) {
      expect(llamada.font).toMatch(/\b(700|bold)\b/i);
      const tam = llamada.font.match(/(\d+(?:\.\d+)?)px/);
      expect(tam && Number(tam[1])).toBeGreaterThanOrEqual(13);
    }

    await paso.verificarExtra();

    if (i < pasos.length - 1) {
      await page.evaluate(() => { window.__capturasFillText = []; });
      await page.locator('#btnNextQuestion').click();
    }
  }
});

test('La hora de la marca usa America/Bogota con serverOffsetMs, cambia al avanzar el reloj y persiste al congelar', async ({ page, backend }) => {
  await instalarEspiaFillText(page);
  // 2026-06-15T15:10:00Z corresponde a 10:10:00 en America/Bogota (UTC-5)
  const baseUtcMs = Date.parse('2026-06-15T15:10:00.000Z');
  const offsetServidorMs = 120_000; // +2 min -> 10:12:00 en Bogotá
  await page.clock.install({ time: new Date(baseUtcMs) });
  await page.clock.pauseAt(baseUtcMs);

  const pingConHora = {
    json: {
      ok: true,
      nombre_examen: 'Examen ficticio',
      serverTimeMs: baseUtcMs + offsetServidorMs,
    },
  };
  // Dos pings: ingreso inicial y diagnóstico en sala previa
  backend.configurar('ping', pingConHora, pingConHora);
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      remainingSec: 12,
      seq: 0,
      serverTimeMs: baseUtcMs + offsetServidorMs,
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: true, marca_agua: true },
      questions: [preguntasTodosTipos[0]],
    },
  });

  await iniciarExamenConPreguntas(page, backend, [preguntasTodosTipos[0]], cedulaPrueba);

  await expect.poll(async () => {
    return page.evaluate(() => window.__capturasFillText.some(c => c.text.includes('10:12:00')));
  }).toBe(true);

  const baldosaInicial = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
  const bgInicial = await page.locator('#examOptionsContainer .option-card').first().evaluate(el => getComputedStyle(el).backgroundImage);
  expect(extraerDataUrlDeCss(bgInicial)).toBe(extraerDataUrlDeCss(baldosaInicial));

  // Deja correr un ciclo breve de animación inicial, limpia capturas y adelanta 6 s
  await page.clock.runFor(100);
  await page.evaluate(() => { window.__capturasFillText = []; });
  await avanzarRelojEnPasos(page, 6000, 1000);

  await expect.poll(async () => {
    return page.evaluate(() => window.__capturasFillText.some(c => /10:12:0[56]/.test(c.text)));
  }).toBe(true);

  const capturasTrasAvance = await page.evaluate(() => window.__capturasFillText.map(c => c.text).join('\n'));
  expect(capturasTrasAvance).not.toContain('10:12:00');
  expect(capturasTrasAvance).toMatch(/10:12:0[56]/);
  expect(capturasTrasAvance).not.toContain(cedulaPrueba);

  const baldosaActualizada = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
  const bgActualizado = await page.locator('#examOptionsContainer .option-card').first().evaluate(el => getComputedStyle(el).backgroundImage);
  expect(baldosaActualizada).not.toBe(baldosaInicial);
  expect(extraerDataUrlDeCss(bgActualizado)).toBe(extraerDataUrlDeCss(baldosaActualizada));

  // Adelanta hasta agotar el tiempo (quedan ~6 s) para congelar el examen y verificar que la marca se queda
  await avanzarRelojEnPasos(page, 7000, 1000);
  await expect(page.locator('#view-exam')).toHaveClass(/exam-frozen/);
  const bgCongelado = await page.locator('#examOptionsContainer .option-card').first().evaluate(el => getComputedStyle(el).backgroundImage);
  expect(bgCongelado).not.toBe('none');
  expect(extraerDataUrlDeCss(bgCongelado)).toMatch(/^data:image\/png;base64,/);
});

test('Reanudar un examen muestra la marca de agua actualizada en el canvas y las respuestas', async ({ page, backend }) => {
  await instalarEspiaFillText(page);
  backend.configurar('check_access', {
    json: {
      ok: true,
      role: 'STUDENT',
      status: 'IN_PROGRESS',
      remainingSec: 420,
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: false },
      student: {
        cedula: cedulaPrueba,
        nombre: nombreEsperado,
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
      seq: 3,
      remainingSec: 420,
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: false },
      questions: [preguntasTodosTipos[0], preguntasTodosTipos[3]],
      respuestas: { T_UNICA: 'opt_1' },
    },
  });

  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(cedulaPrueba);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-precheck')).toBeVisible();
  await page.locator('#chkAcceptRules').check();
  await page.locator('#btnStartExam').click();
  await expect(page.locator('#view-exam')).toBeVisible();

  // Retoma en pregunta 2 (EMPAREJAR)
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  const fila = page.locator('#examOptionsContainer .match-row').first();
  const bgFila = await fila.evaluate(el => getComputedStyle(el).backgroundImage);
  const varVigente = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
  expect(bgFila).not.toBe('none');
  expect(extraerDataUrlDeCss(bgFila)).toBe(extraerDataUrlDeCss(varVigente));

  const unido = await page.evaluate(() => window.__capturasFillText.map(c => c.text).join('\n'));
  expect(unido).toContain(sufijoCedulaEsperado);
  expect(unido).toContain(radicado);
  expect(unido).not.toContain(cedulaPrueba);
});

test('El contraste del enunciado y las opciones (normal y seleccionada) sobre la marca cumple al menos 4,5:1', async ({ page, backend }) => {
  await iniciarExamenConPreguntas(page, backend, [preguntasTodosTipos[0]], cedulaPrueba);

  const marca = await page.evaluate(() => window.MARCA_AGUA);
  expect(marca).toBeTruthy();
  expect(marca.opacidad).toBeGreaterThanOrEqual(0.10);
  expect(marca.opacidad).toBeLessThanOrEqual(0.20);
  expect(marca.tamanoPx).toBeGreaterThanOrEqual(13);
  expect(marca.peso).toBeGreaterThanOrEqual(700);
  expect(marca.anguloGrados).toBeLessThanOrEqual(-15);
  expect(marca.anguloGrados).toBeGreaterThanOrEqual(-25);
  expect(marca.baldosaAnchoPx).toBeLessThanOrEqual(360);
  expect(marca.baldosaAltoPx).toBeLessThanOrEqual(160);

  const primeraOpcion = page.locator('#examOptionsContainer .option-card').first();
  const estilosNormal = await primeraOpcion.evaluate(el => {
    const cs = getComputedStyle(el);
    return { color: cs.color, bg: cs.backgroundColor };
  });

  await primeraOpcion.click();
  await expect(primeraOpcion).toHaveClass(/selected/);

  const estilosSeleccionada = await primeraOpcion.evaluate(el => {
    const cs = getComputedStyle(el);
    return { color: cs.color, bg: cs.backgroundColor };
  });

  const fondoCanvasRgb = [255, 255, 255];
  const textoEnunciadoRgb = [15, 23, 42]; // #0F172A usado en renderProtectedCanvas
  const textoNormalRgb = parsearColorRgb(estilosNormal.color);
  const fondoNormalRgb = parsearColorRgb(estilosNormal.bg);
  const textoSelRgb = parsearColorRgb(estilosSeleccionada.color);
  const fondoSelRgb = parsearColorRgb(estilosSeleccionada.bg);

  const contrasteEnunciado = razonContraste(
    textoEnunciadoRgb,
    mezclarSobreFondo(marca.colorRgb, marca.opacidad, fondoCanvasRgb),
  );
  const contrasteOpcionNormal = razonContraste(
    textoNormalRgb,
    mezclarSobreFondo(marca.colorRgb, marca.opacidad, fondoNormalRgb),
  );
  const contrasteOpcionSeleccionada = razonContraste(
    textoSelRgb,
    mezclarSobreFondo(marca.colorRgb, marca.opacidad, fondoSelRgb),
  );

  expect(contrasteEnunciado, `Contraste enunciado (${contrasteEnunciado.toFixed(2)}:1)`).toBeGreaterThanOrEqual(4.5);
  expect(contrasteOpcionNormal, `Contraste opción normal (${contrasteOpcionNormal.toFixed(2)}:1)`).toBeGreaterThanOrEqual(4.5);
  expect(contrasteOpcionSeleccionada, `Contraste opción seleccionada (${contrasteOpcionSeleccionada.toFixed(2)}:1)`).toBeGreaterThanOrEqual(4.5);
});

test('Responder con clic y con teclado sigue funcionando en los 7 tipos con la marca activa', async ({ page, backend }) => {
  await iniciarExamenConPreguntas(page, backend, preguntasTodosTipos, cedulaPrueba);

  // 1. UNICA con clic y cambio por teclado
  const radio1 = page.getByRole('radio', { name: 'Marcador de puntaje' });
  await radio1.click();
  await expect(radio1).toHaveAttribute('aria-checked', 'true');
  await radio1.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Reloj de arena' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(radio1).toHaveAttribute('aria-checked', 'true');
  await page.locator('#btnNextQuestion').click();

  // 2. VF con teclado
  const radioVerdadero = page.getByRole('radio', { name: 'Verdadero' });
  await radioVerdadero.focus();
  await page.keyboard.press('Space');
  await expect(radioVerdadero).toHaveAttribute('aria-checked', 'true');
  await page.locator('#btnNextQuestion').click();

  // 3. MULTIPLE con clic y teclado
  await page.getByRole('checkbox', { name: 'Cooperación' }).click();
  const chkNarrativa = page.getByRole('checkbox', { name: 'Narrativa' });
  await chkNarrativa.focus();
  await page.keyboard.press('Enter');
  await expect(chkNarrativa).toHaveAttribute('aria-checked', 'true');
  await page.locator('#btnNextQuestion').click();

  // 4. EMPAREJAR con selectores
  await page.getByLabel('Clasificación').selectOption('r1');
  await page.getByLabel('Generación').selectOption('r2');
  await page.locator('#btnNextQuestion').click();

  // 5. ORDENAR con botones Subir/Bajar
  await page.getByRole('button', { name: 'Subir Paso inicial' }).click();
  await page.getByRole('button', { name: 'Subir Paso inicial' }).click();
  await expect(page.locator('.order-text')).toHaveText(['Paso inicial', 'Paso intermedio', 'Paso final']);
  await page.locator('#btnNextQuestion').click();

  // 6. CORTA escribiendo
  await page.locator('#examTextInput').fill('ML');
  await page.locator('#btnNextQuestion').click();

  // 7. ABIERTA escribiendo
  await page.locator('#examTextInput').fill('Uso responsable en clase');

  // Entrega final
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);

  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
  expect(backend.peticionesDe('submit_exam')[0].payload.respuestas).toEqual({
    T_UNICA: 'opt_1',
    T_VF: 'opt_1',
    T_MULT: ['opt_1', 'opt_2'],
    T_EMP: { l1: 'r1', l2: 'r2' },
    T_ORD: ['e1', 'e2', 'e3'],
    T_CORTA: 'ML',
    T_ABIERTA: 'Uso responsable en clase',
  });
});

test('La vista previa docente muestra VISTA PREVIA DOCENTE y la hora sin datos de estudiante', async ({ page }) => {
  await instalarEspiaFillText(page);
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();

  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('UNICA');
  await page.locator('#qEnunciado').fill('Pregunta ficticia para vista previa docente.');
  await page.locator('.q-unica-opt').nth(0).fill('Opción uno');
  await page.locator('.q-unica-opt').nth(1).fill('Opción dos');
  await page.locator('.q-unica-opt').nth(2).fill('Opción tres');
  await page.locator('.q-unica-opt').nth(3).fill('Opción cuatro');

  await page.evaluate(() => { window.__capturasFillText = []; });
  await page.locator('#btnPreviewCanvas').click();
  await expect(page.locator('#appModal')).toHaveClass(/open/);

  await expect.poll(async () => {
    return page.evaluate(() => window.__capturasFillText.some(c => c.canvasId === 'previewCanvasEl' && c.text.includes('Sesión forense:')));
  }).toBe(true);

  const capturas = await page.evaluate(() => window.__capturasFillText.map(c => c.text).join('\n'));
  expect(capturas).toContain('VISTA PREVIA DOCENTE');
  expect(capturas).toMatch(/\b\d{2}:\d{2}:\d{2}\b/);
  expect(capturas).not.toContain('ESTUDIANTE EJEMPLO');
  expect(capturas).not.toContain('1000000000');
  expect(capturas).not.toContain('C.C.');
  expect(capturas).not.toContain('900000');

  const opcionPrevia = page.locator('#previewStudentBox .option-card').first();
  const bgPrevia = await opcionPrevia.evaluate(el => getComputedStyle(el).backgroundImage);
  const varPrevia = await page.locator('#previewStudentBox').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
  expect(bgPrevia).not.toBe('none');
  expect(extraerDataUrlDeCss(bgPrevia)).toBe(extraerDataUrlDeCss(varPrevia));

  await page.getByRole('button', { name: 'Cerrar vista previa' }).click();
});

test('Genera capturas de selección única y emparejar en escritorio (1280x800) y celular (390x844)', async ({ page, backend }) => {
  await mkdir(carpetaCapturas, { recursive: true });
  const seleccionYEmparejar = [preguntasTodosTipos[0], preguntasTodosTipos[3]];

  // Escritorio 1280 x 800
  await page.setViewportSize({ width: 1280, height: 800 });
  await iniciarExamenConPreguntas(page, backend, seleccionYEmparejar, cedulaPrueba);
  await page.getByRole('radio', { name: 'Marcador de puntaje' }).click();
  await expect(page.locator('#examQuestionCanvas')).toBeVisible();
  await page.screenshot({
    path: path.join(carpetaCapturas, 'unica-escritorio-1280x800.png'),
    fullPage: true,
  });

  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  await page.getByLabel('Clasificación').selectOption('r1');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(carpetaCapturas, 'emparejar-escritorio-1280x800.png'),
    fullPage: true,
  });

  // Celular 390 x 844
  await page.setViewportSize({ width: 390, height: 844 });
  await iniciarExamenConPreguntas(page, backend, seleccionYEmparejar, cedulaPrueba);
  await page.getByRole('radio', { name: 'Marcador de puntaje' }).click();
  await expect(page.locator('#examQuestionCanvas')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(carpetaCapturas, 'unica-celular-390x844.png'),
    fullPage: true,
  });

  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  await page.getByLabel('Clasificación').selectOption('r1');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(carpetaCapturas, 'emparejar-celular-390x844.png'),
    fullPage: true,
  });
});

test('Con configPublic.marca_agua en false ningún tipo pinta mosaico en respuestas y el lienzo usa el formato nuevo sin cédula completa', async ({ page, backend }) => {
  await instalarEspiaFillText(page);
  const configApagada = { strikes_maximos: 3, navegacion_sin_retroceso: true, marca_agua: false };
  backend.configurar('check_access', {
    json: {
      ok: true,
      role: 'STUDENT',
      status: 'NOT_STARTED',
      configPublic: configApagada,
      student: {
        cedula: cedulaPrueba,
        nombre: nombreEsperado,
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        numPreguntas: preguntasTodosTipos.length,
        minutos: 10,
      },
      requiresPin: false,
    },
  });
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      seq: 0,
      remainingSec: 600,
      configPublic: configApagada,
      questions: preguntasTodosTipos,
    },
  });

  await iniciarExamenConPreguntas(page, backend, preguntasTodosTipos, cedulaPrueba);

  const pasos = [
    { tipo: 'UNICA', selector: '#examOptionsContainer .option-card', responder: async () => page.getByRole('radio', { name: 'Marcador de puntaje' }).click() },
    { tipo: 'VF', selector: '#examOptionsContainer .option-card', responder: async () => page.getByRole('radio', { name: 'Verdadero' }).click() },
    { tipo: 'MULTIPLE', selector: '#examOptionsContainer .option-card', responder: async () => page.getByRole('checkbox', { name: 'Cooperación' }).click() },
    {
      tipo: 'EMPAREJAR',
      selector: '#examOptionsContainer .match-row',
      responder: async () => {
        await page.getByLabel('Clasificación').selectOption('r1');
        await page.getByLabel('Generación').selectOption('r2');
      },
    },
    { tipo: 'ORDENAR', selector: '#examOptionsContainer .order-item', responder: async () => page.getByRole('button', { name: 'Subir Paso inicial' }).click() },
    { tipo: 'CORTA', selector: '#examTextInput', responder: async () => page.locator('#examTextInput').fill('ML') },
    { tipo: 'ABIERTA', selector: '#examTextInput', responder: async () => page.locator('#examTextInput').fill('Texto breve ficticio.') },
  ];

  for (let i = 0; i < pasos.length; i++) {
    const paso = pasos[i];
    await expect(page.locator('#examProgressBadge')).toHaveText(`Pregunta ${i + 1} de ${pasos.length}`);
    await expect.poll(async () => {
      return page.evaluate(() => window.__capturasFillText.some(c => c.canvasId === 'examQuestionCanvas' && c.text.includes('Sesión forense:')));
    }).toBe(true);

    // La variable CSS no está activa y ningún elemento de respuesta tiene mosaico
    const varCss = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
    expect(varCss, `Tipo ${paso.tipo}: no debe publicar --wm-tile-image`).toBe('');

    const elementos = page.locator(paso.selector);
    const cantidad = await elementos.count();
    expect(cantidad).toBeGreaterThan(0);
    for (let j = 0; j < cantidad; j++) {
      const bgImg = await elementos.nth(j).evaluate(el => getComputedStyle(el).backgroundImage);
      expect(bgImg, `Tipo ${paso.tipo} elemento ${j}: background-image debe ser none`).toBe('none');
    }

    // El lienzo dibuja la marca discreta y el pie con el formato nuevo sin cédula completa
    const capturasLienzo = await page.evaluate(() => window.__capturasFillText.filter(c => c.canvasId === 'examQuestionCanvas'));
    const unido = capturasLienzo.map(c => c.text).join('\n');
    expect(unido, `Tipo ${paso.tipo}: no debe exponer cédula completa`).not.toContain(cedulaPrueba);
    expect(unido, `Tipo ${paso.tipo}: debe incluir …0123`).toContain(sufijoCedulaEsperado);
    expect(unido, `Tipo ${paso.tipo}: debe incluir radicado`).toContain(radicado);
    expect(unido, `Tipo ${paso.tipo}: debe incluir hora hh:mm:ss`).toMatch(/\b\d{2}:\d{2}:\d{2}\b/);

    // No se creó ninguna baldosa fuera de pantalla
    const llamadasBaldosa = await page.evaluate(() => window.__capturasFillText.filter(c => c.canvasId === '').length);
    expect(llamadasBaldosa, `Tipo ${paso.tipo}: no debe generar baldosa de mosaico`).toBe(0);

    await paso.responder();
    if (i < pasos.length - 1) {
      await page.evaluate(() => { window.__capturasFillText = []; });
      await page.locator('#btnNextQuestion').click();
    }
  }
});

test('Con configPublic sin el campo marca_agua (ausente) la marca visible aparece por defecto', async ({ page, backend }) => {
  await instalarEspiaFillText(page);
  const configSinCampo = { strikes_maximos: 3, navegacion_sin_retroceso: true };
  backend.configurar('check_access', {
    json: {
      ok: true,
      role: 'STUDENT',
      status: 'NOT_STARTED',
      configPublic: configSinCampo,
      student: {
        cedula: cedulaPrueba,
        nombre: nombreEsperado,
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        numPreguntas: 1,
        minutos: 10,
      },
      requiresPin: false,
    },
  });
  backend.configurar('start_exam', {
    json: {
      ok: true,
      radicado,
      seq: 0,
      remainingSec: 600,
      configPublic: configSinCampo,
      questions: [preguntasTodosTipos[0]],
    },
  });

  await iniciarExamenConPreguntas(page, backend, [preguntasTodosTipos[0]], cedulaPrueba);

  await expect.poll(async () => {
    return page.evaluate(() => window.__capturasFillText.some(c => c.canvasId === 'examQuestionCanvas' && c.text.includes('Sesión forense:')));
  }).toBe(true);

  const varVigente = await page.locator('#view-exam').evaluate(el => getComputedStyle(el).getPropertyValue('--wm-tile-image').trim());
  expect(extraerDataUrlDeCss(varVigente)).toMatch(/^data:image\/png;base64,/);

  const opcion = page.locator('#examOptionsContainer .option-card').first();
  const bgOpcion = await opcion.evaluate(el => getComputedStyle(el).backgroundImage);
  expect(bgOpcion).not.toBe('none');
  expect(extraerDataUrlDeCss(bgOpcion)).toBe(extraerDataUrlDeCss(varVigente));

  const unido = await page.evaluate(() => window.__capturasFillText.map(c => c.text).join('\n'));
  expect(unido).toContain(sufijoCedulaEsperado);
  expect(unido).toContain(radicado);
  expect(unido).not.toContain(cedulaPrueba);
});
