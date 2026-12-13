import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures.mjs';
import {
  cedulaVirtual,
  codigoDocenteFicticio,
  preguntasTodosTipos,
} from './backend-simulado.mjs';

async function abrirPanelDocente(page) {
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();
}

test('El banco muestra alertas de errorFormato y el editor crea preguntas válidas de los 7 tipos con vista previa', async ({ page, backend }) => {
  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();

  // Debe mostrar la alerta de errorFormato para Q-FICT-ERR
  await expect(page.locator('#bankFormatErrorBanner')).toBeVisible();
  await expect(page.locator('#bankTableBody')).toContainText('Datos_JSON vacío para tipo ORDENAR');

  // 1. Crear UNICA (con 3 opciones y vista previa)
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('UNICA');
  await page.locator('#qPuntos').fill('1.5');
  await page.locator('#qEnunciado').fill('Enunciado ficticio UNICA');
  // Quitar la 4ta opción para probar 3 opciones (rango válido 2..6)
  await page.locator('.q-unica-rm').nth(3).click();
  await page.locator('.q-unica-opt').nth(0).fill('Alfa');
  await page.locator('.q-unica-opt').nth(1).fill('Beta');
  await page.locator('.q-unica-opt').nth(2).fill('Gamma');
  await page.locator('#qUnicaCorrecta').selectOption('2');
  // Probar vista previa del estudiante
  await page.locator('#btnPreviewCanvas').click();
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await expect(page.locator('#modalBody')).toContainText('Beta');
  await page.getByRole('button', { name: 'Cerrar vista previa' }).click();
  await page.locator('#btnSaveQuestion').click();

  // 2. Crear MULTIPLE
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('MULTIPLE');
  await page.locator('#qPuntos').fill('2');
  await page.locator('#qEnunciado').fill('Enunciado ficticio MULTIPLE');
  await page.locator('.q-mult-opt').nth(0).fill('M1');
  await page.locator('.q-mult-opt').nth(1).fill('M2');
  await page.locator('.q-mult-opt').nth(2).fill('M3');
  await page.locator('.q-mult-rm').nth(3).click();
  await page.locator('.q-mult-chk').nth(0).check();
  await page.locator('.q-mult-chk').nth(2).check();
  await page.locator('#qMultParcial').check();
  await page.locator('#btnSaveQuestion').click();

  // 3. Crear VF
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('VF');
  await page.locator('#qPuntos').fill('1');
  await page.locator('#qEnunciado').fill('Enunciado ficticio VF');
  await page.locator('#qVfCorrecta').selectOption('false');
  await page.locator('#btnSaveQuestion').click();

  // 4. Crear EMPAREJAR
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('EMPAREJAR');
  await page.locator('#qPuntos').fill('2');
  await page.locator('#qEnunciado').fill('Enunciado ficticio EMPAREJAR');
  await page.locator('.q-match-left').nth(0).fill('Izq 1');
  await page.locator('.q-match-right').nth(0).fill('Der 1');
  await page.locator('.q-match-left').nth(1).fill('Izq 2');
  await page.locator('.q-match-right').nth(1).fill('Der 2');
  await page.locator('#btnAddMatchDistractor').click();
  await page.locator('.q-match-distractor').nth(0).fill('Distractor 1');
  await page.locator('#btnSaveQuestion').click();

  // 5. Crear ORDENAR
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('ORDENAR');
  await page.locator('#qPuntos').fill('2');
  await page.locator('#qEnunciado').fill('Enunciado ficticio ORDENAR');
  await page.locator('.q-order-elem').nth(0).fill('Primero');
  await page.locator('.q-order-elem').nth(1).fill('Segundo');
  await page.locator('.q-order-elem').nth(2).fill('Tercero');
  await page.locator('#btnSaveQuestion').click();

  // 6. Crear CORTA
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('CORTA');
  await page.locator('#qPuntos').fill('1');
  await page.locator('#qEnunciado').fill('Enunciado ficticio CORTA');
  await page.locator('.q-corta-ans').nth(0).fill('respuesta uno');
  await page.locator('#btnAddCortaAns').click();
  await page.locator('.q-corta-ans').nth(1).fill('respuesta dos');
  await page.locator('#qCortaNormalizar').check();
  await page.locator('#btnSaveQuestion').click();

  // 7. Crear ABIERTA
  await page.locator('#btnNewQuestion').click();
  await page.locator('#qTipo').selectOption('ABIERTA');
  await page.locator('#qPuntos').fill('3');
  await page.locator('#qEnunciado').fill('Enunciado ficticio ABIERTA');
  await page.locator('#qAbiertaRubrica').fill('Rúbrica ficticia detallada');
  await page.locator('#qAbiertaMaxCar').fill('350');
  await page.locator('#btnSaveQuestion').click();

  const guardadas = backend.peticionesDe('teacher_save_question');
  expect(guardadas).toHaveLength(7);

  expect(guardadas[0].payload.question).toMatchObject({
    tipo: 'UNICA',
    puntos: 1.5,
    datos: { opciones: ['Alfa', 'Beta', 'Gamma'], correcta: 2 },
  });
  expect(guardadas[1].payload.question).toMatchObject({
    tipo: 'MULTIPLE',
    puntos: 2,
    datos: { opciones: ['M1', 'M2', 'M3'], correctas: [1, 3], parcial: true },
  });
  expect(guardadas[2].payload.question).toMatchObject({
    tipo: 'VF',
    puntos: 1,
    datos: { correcta: false },
  });
  expect(guardadas[3].payload.question).toMatchObject({
    tipo: 'EMPAREJAR',
    puntos: 2,
    datos: { pares: [['Izq 1', 'Der 1'], ['Izq 2', 'Der 2']], distractores: ['Distractor 1'] },
  });
  expect(guardadas[4].payload.question).toMatchObject({
    tipo: 'ORDENAR',
    puntos: 2,
    datos: { elementos: ['Primero', 'Segundo', 'Tercero'] },
  });
  expect(guardadas[5].payload.question).toMatchObject({
    tipo: 'CORTA',
    puntos: 1,
    datos: { aceptadas: ['respuesta uno', 'respuesta dos'], normalizar: true },
  });
  expect(guardadas[6].payload.question).toMatchObject({
    tipo: 'ABIERTA',
    puntos: 3,
    datos: { rubrica: 'Rúbrica ficticia detallada', maxCaracteres: 350 },
  });
});

test('La importación masiva de JSON muestra el informe de filas rechazadas devuelto por el servidor', async ({ page, backend }) => {
  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();
  await page.locator('#btnOpenBulkImport').click();

  const loteJson = [
    {
      unidad: 'Unidad 3: Gamificación',
      tipo: 'VF',
      puntos: 1,
      enunciado: 'Pregunta ficticia importada válida.',
      datos: { correcta: true },
    },
    {
      unidad: 'Unidad 4: Inteligencia Artificial',
      tipo: 'ABIERTA',
      puntos: 2,
      enunciado: 'Pregunta abierta sin rúbrica para rechazo.',
      datos: { rubrica: '', maxCaracteres: 400 },
    },
    {
      unidad: 'Unidad 3: Gamificación',
      tipo: 'VF',
      puntos: 1,
      enunciado: '',
      datos: { correcta: false },
    },
  ];

  await page.locator('#bulkTextInput').fill(JSON.stringify(loteJson));
  await page.locator('#btnParseBulk').click();
  await expect(page.locator('#bulkPreviewArea')).toBeVisible();
  await expect(page.locator('#btnConfirmBulkImport')).toBeEnabled();

  await page.locator('#btnConfirmBulkImport').click();

  const peticiones = backend.peticionesDe('teacher_bulk_import_questions');
  expect(peticiones).toHaveLength(1);
  expect(peticiones[0].payload.questions).toHaveLength(3);

  const informe = page.locator('#bulkRejectedReport');
  await expect(informe).toBeVisible();
  await expect(informe).toContainText('Importadas: 1');
  await expect(informe).toContainText('Rechazadas: 2');
  await expect(informe).toContainText('Fila 2');
  await expect(informe).toContainText('Pregunta ABIERTA sin rúbrica.');
  await expect(informe).toContainText('Fila 3');
  await expect(informe).toContainText('Falta el enunciado obligatorio.');
});

test('Calificar una pregunta abierta envía el payload exacto, muestra nota recalculada y quita Provisional en Resultados', async ({ page, backend }) => {
  await abrirPanelDocente(page);

  // Primero comprobar que Resultados en Vivo marca la nota como Provisional
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();
  const filaResultado = page.locator('#resultsTableBody tr[data-cedula="' + cedulaVirtual + '"]');
  await expect(filaResultado).toContainText('2.50');
  await expect(filaResultado).toContainText('Provisional');

  // Ir a la pestaña «Calificar abiertas»
  const tabCalificar = page.getByRole('tab', { name: /Calificar abiertas/i });
  await expect(tabCalificar).toContainText('1');
  await tabCalificar.click();

  await page.locator('#gradeOpenStudentsBody tr[data-cedula="' + cedulaVirtual + '"] button').click();

  // Debe mostrar la respuesta del estudiante y la rúbrica
  const ws = page.locator('#gradeOpenWorkspace');
  await expect(ws).toContainText('Usando rúbricas claras y reflexión guiada sobre los borradores.');
  await expect(ws).toContainText('Evalúa claridad conceptual (2.5 pts) y pertinencia pedagógica (2.5 pts).');

  // Primero calificar con 0: debe quedar calificada con cero (no pendiente)
  await page.locator('#gradeOpenInput_0').fill('0');
  await page.getByRole('button', { name: 'Guardar nota' }).click();
  await expect.poll(() => backend.peticionesDe('teacher_grade_open').length).toBe(1);
  expect(backend.peticionesDe('teacher_grade_open')[0].payload).toEqual({
    teacherCode: codigoDocenteFicticio,
    cedula: cedulaVirtual,
    radicado: 'RAD-FICTICIO-OPEN-01',
    preguntaId: 'Q-FICT-OPEN',
    nota: 0,
  });
  await expect(ws).toContainText('Calificada (0.00 / 5.00)');

  // Ahora actualizar la nota a 4.50 y guardar
  await page.locator('#gradeOpenInput_0').fill('4.5');
  await page.getByRole('button', { name: 'Guardar nota' }).click();

  // Verificar payload exacto enviado a teacher_grade_open
  await expect.poll(() => backend.peticionesDe('teacher_grade_open').length).toBe(2);
  expect(backend.peticionesDe('teacher_grade_open')[1].payload).toEqual({
    teacherCode: codigoDocenteFicticio,
    cedula: cedulaVirtual,
    radicado: 'RAD-FICTICIO-OPEN-01',
    preguntaId: 'Q-FICT-OPEN',
    nota: 4.5,
  });

  // Nota recalculada: (1.0 * 1 + 0.9 * 1) / 2 * 5 = 4.75, ya Definitiva
  await expect(page.locator('#gradeOpenRecalcNota')).toHaveText('4.75');
  await expect(page.locator('#gradeOpenProvStatus')).toHaveText('Definitiva');

  // Volver a Resultados en Vivo y verificar que desapareció «Provisional» y se actualizó la nota
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();
  await expect(filaResultado).toContainText('4.75');
  await expect(filaResultado).not.toContainText('Provisional');
});

test('Extremo a extremo: estudiante pega en CORTA y entrega; docente ve recuadro neutro con pregunta y N, reporte TXT lo incluye y Alertas Seguridad queda en 0', async ({ page, backend }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'availWidth', {
      configurable: true,
      get: () => window.innerWidth,
    });
  });

  // 1. El estudiante inicia examen con una pregunta CORTA, intenta pegar 3 veces y entrega
  backend.establecerPreguntas([preguntasTodosTipos[5]]);
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(cedulaVirtual);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-precheck')).toBeVisible();
  await expect(page.locator('#diagMonBadge')).toHaveText('Monitor único OK');
  await page.locator('#chkAcceptRules').check();
  await page.locator('#btnStartExam').click();
  await expect(page.locator('#view-exam')).toBeVisible();

  const campo = page.locator('#examTextInput');
  await campo.fill('ML');
  await campo.click();
  await page.keyboard.press('Control+v');
  await campo.evaluate(el => {
    for (let i = 0; i < 2; i++) {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'COPIA_' + i);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
  });
  await expect(campo).toHaveValue('ML');
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');

  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();

  // 2. El docente inicia sesión y abre el detalle del estudiante
  await page.locator('#btnReceiptExit').click();
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();

  await page.getByRole('tab', { name: /Detalle por Estudiante/i }).click();
  await page.locator('#detailStudentSelect').selectOption(cedulaVirtual);
  await page.locator('#btnLoadDetail').click();

  const detalle = page.locator('#detailContentArea');
  // KPI Alertas Seguridad debe quedar en 0
  const kpiAlertas = detalle.locator('.kpi-card', { hasText: 'Alertas Seguridad' }).locator('.kpi-value');
  await expect(kpiAlertas).toHaveText('0');

  // No debe aparecer el recuadro rojo de incidentes de seguridad
  await expect(detalle.locator('[data-box="incidentes-seguridad"]')).toHaveCount(0);

  // Debe aparecer el recuadro neutro con la pregunta y N = 3
  const recuadroPegar = detalle.locator('[data-box="intentos-pegar"]');
  await expect(recuadroPegar).toBeVisible();
  await expect(recuadroPegar).toHaveClass(/alert-neutral/);
  await expect(recuadroPegar).toContainText('Intentos de pegar (no cuentan como alerta de seguridad)');
  await expect(recuadroPegar).toContainText('T_CORTA');
  await expect(recuadroPegar).toContainText('3 intentos');

  // 3. Descargar el reporte .TXT y verificar que incluye la sección de intentos de pegar
  const [descargaTxt] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnDownloadTxtReport').click(),
  ]);
  const contenidoTxt = await readFile(await descargaTxt.path(), 'utf8');
  expect(contenidoTxt).toContain('INCIDENTES DE SEGURIDAD:\nNinguno.');
  expect(contenidoTxt).toContain('INTENTOS DE PEGAR (NO CUENTAN COMO ALERTA DE SEGURIDAD):');
  expect(contenidoTxt).toContain('Pregunta T_CORTA: 3 intento(s)');
});
