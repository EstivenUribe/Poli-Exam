import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures.mjs';
import {
  clonarInformeIntegridadBase,
  codigoDocenteFicticio,
} from './backend-simulado.mjs';

async function abrirPanelDocente(page) {
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();
}

test('Al abrir la pestaña Integridad pide el reporte una sola vez, Actualizar lo pide de nuevo y el tablero no lo pide', async ({ page, backend }) => {
  await abrirPanelDocente(page);

  // El tablero general no debe pedir teacher_integrity_report
  await expect.poll(() => backend.peticionesDe('teacher_get_dashboard').length).toBe(1);
  expect(backend.peticionesDe('teacher_integrity_report')).toHaveLength(0);

  // Abrir la pestaña «7. Integridad» por primera vez
  const tabIntegridad = page.getByRole('tab', { name: /7\. Integridad/i });
  await tabIntegridad.click();
  await expect.poll(() => backend.peticionesDe('teacher_integrity_report').length).toBe(1);
  expect(backend.peticionesDe('teacher_integrity_report')[0].payload).toEqual({
    teacherCode: codigoDocenteFicticio,
  });
  await expect(page.locator('#integrityContent')).toBeVisible();

  // Cambiar a otra pestaña y volver no debe pedirlo otra vez
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();
  await tabIntegridad.click();
  expect(backend.peticionesDe('teacher_integrity_report')).toHaveLength(1);

  // Pulsar «Actualizar» sí debe pedir el reporte de nuevo
  await page.locator('#btnIntegrityRefresh').click();
  await expect.poll(() => backend.peticionesDe('teacher_integrity_report').length).toBe(2);
});

test('El aviso se muestra al cargar, cuando ocurre un error y después de cargar', async ({ page, backend }) => {
  const avisoEsperado = 'Son indicios para revisar, no pruebas.';
  let liberarPrimeraRespuesta;
  const esperaCarga = new Promise(resolve => { liberarPrimeraRespuesta = resolve; });

  backend.configurar(
    'teacher_integrity_report',
    {
      retardoMs: 250,
      json: { ok: false, error: 'Fallo temporal simulado' },
      alRecibir: () => { liberarPrimeraRespuesta(); },
    },
    { json: clonarInformeIntegridadBase() },
  );

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await esperaCarga;

  // 1. Mientras carga: el aviso y el estado de carga están visibles
  const aviso = page.locator('#integrityAvisoBox');
  await expect(aviso).toBeVisible();
  await expect(aviso).toHaveClass(/alert-info/);
  await expect(aviso).toContainText(avisoEsperado);
  await expect(page.locator('#integrityLoadingBox')).toBeVisible();

  // 2. Al fallar la respuesta: el aviso sigue visible junto con el error y «Reintentar»
  await expect(page.locator('#integrityErrorBox')).toBeVisible();
  await expect(page.locator('#integrityErrorBox')).toContainText('Fallo temporal simulado');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText(avisoEsperado);

  // 3. Al reintentar y cargar correctamente: el aviso sigue visible
  await page.locator('#btnIntegrityRetry').click();
  await expect(page.locator('#integrityContent')).toBeVisible();
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText(avisoEsperado);
});

test('Muestra los 15 estudiantes del ejemplo, sus señales con detalle visible, distribuciones y secciones complementarias', async ({ page }) => {
  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityContent')).toBeVisible();

  // Resumen corto
  await expect(page.locator('#intKpiGenerado')).toHaveText('2026-12-06 10:00:00');
  await expect(page.locator('#intKpiAnalizados')).toHaveText('15');
  await expect(page.locator('#intKpiAnulados')).toHaveText('1');
  await expect(page.locator('#intKpiEnCurso')).toHaveText('0');

  // 15 estudiantes en la tabla
  const filas = page.locator('#integrityStudentsBody tr');
  await expect(filas).toHaveCount(15);

  // RAD-FICTICIO-007: dos señales con detalle visible como texto
  const fila007 = page.locator('#integrityStudentsBody tr[data-radicado="RAD-FICTICIO-007"]');
  await expect(fila007).toContainText('Tiempos largos y parejos');
  await expect(fila007).toContainText('Mediana de 95 s por pregunta (P75 de VIRTUAL: 40 s) y dispersión de 0,01 (P25 de VIRTUAL: 0,63).');
  await expect(fila007).toContainText('Sin alertas, con tiempos de consulta');
  await expect(fila007).toContainText('0 alertas y 10 de 10 respuestas por encima del P75 de tiempo de su pregunta.');

  // RAD-FICTICIO-008: señal DIFICULTAD_INVERTIDA con su nombre en pantalla y detalle visible
  const fila008 = page.locator('#integrityStudentsBody tr[data-radicado="RAD-FICTICIO-008"]');
  await expect(fila008).toContainText('Acierta más las difíciles que las fáciles');
  await expect(fila008).toContainText('Acertó 3 de 3 Alta (100 %) y 1 de 3 Baja (33,33 %).');
  await expect(fila008).toContainText('CAMBIO_PESTANA: 1');

  // RAD-FICTICIO-009: etiqueta neutra «Datos insuficientes»
  const fila009 = page.locator('#integrityStudentsBody tr[data-radicado="RAD-FICTICIO-009"]');
  await expect(fila009).toContainText('Datos insuficientes');

  // Distribuciones por grupo y modalidad (5 cohortes con histograma y tiempo total en minutos)
  const cohortes = page.locator('#integrityCohortesGrid .integrity-cohort-card');
  await expect(cohortes).toHaveCount(5);
  await expect(page.locator('#integrityCohortesGrid')).toContainText('40 min');
  const barraConDatos = cohortes.first().locator('.integrity-hist-row').nth(3);
  await expect(barraConDatos).toContainText('3–4');
  await expect(barraConDatos).toContainText('6');
  await expect(barraConDatos.locator('.integrity-hist-bar')).toBeVisible();

  // Tiempos por dificultad y nota de calibración
  await expect(page.locator('#tab-integrity')).toContainText('Sirve para calibrar un tiempo límite por pregunta');
  await expect(page.locator('#integrityDiffTimesBody tr')).toHaveCount(8);

  // Por pregunta: dentro de <details> cerrado por defecto
  const detailsPreguntas = page.locator('#integrityQuestionsDetails');
  await expect(detailsPreguntas).not.toHaveAttribute('open', '');
  await detailsPreguntas.locator('summary').click();
  await expect(detailsPreguntas).toHaveAttribute('open', '');
  await expect(page.locator('#integrityQuestionsBody tr')).toHaveCount(20);
});

test('Muestra la nota «sin detalle por pregunta» para TIEMPOS_JSON y códigos de señal desconocidos tal cual', async ({ page, backend }) => {
  const variante = clonarInformeIntegridadBase();
  variante.estudiantes[0].fuente = 'TIEMPOS_JSON';
  variante.estudiantes[0].senales = [
    { codigo: 'SENAL_EXPERIMENTAL_X', detalle: 'Detalle ficticio de prueba.' },
  ];
  variante.estudiantes[0].dificultad.Alta.aciertos = null;
  backend.establecerInformeIntegridad(variante);

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityContent')).toBeVisible();

  const fila001 = page.locator('#integrityStudentsBody tr[data-radicado="RAD-FICTICIO-001"]');
  await expect(fila001).toContainText('sin detalle por pregunta');
  await expect(fila001).toContainText('SENAL_EXPERIMENTAL_X');
  await expect(fila001).toContainText('Detalle ficticio de prueba.');
  await expect(fila001).toContainText('—');
});

test('Los filtros de grupo, modalidad, solo con señales y búsqueda filtran sin volver a pedir el reporte', async ({ page, backend }) => {
  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(15);

  // Filtrar por grupo
  await page.locator('#intFilterGroup').selectOption('Grupo 5');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(6);

  // Restablecer grupo y filtrar por modalidad
  await page.locator('#intFilterGroup').selectOption('ALL');
  await page.locator('#intFilterModality').selectOption('VIRTUAL');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(9);

  // Activar «Solo con señales» (en el ejemplo solo 007 y 008 tienen señales)
  await page.locator('#intFilterOnlySignals').check();
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(2);

  // Filtrar además por búsqueda por cédula
  await page.locator('#intSearch').fill('900000008');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(1);
  await expect(page.locator('#integrityStudentsBody tr').first()).toHaveAttribute('data-radicado', 'RAD-FICTICIO-008');

  // Filtrar por nombre quitando «Solo con señales» y modalidad
  await page.locator('#intFilterOnlySignals').uncheck();
  await page.locator('#intFilterModality').selectOption('ALL');
  await page.locator('#intSearch').fill('Estudiante Ficticio 015');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(1);
  await expect(page.locator('#integrityStudentsBody tr').first()).toHaveAttribute('data-radicado', 'RAD-FICTICIO-015');

  // Ningún filtro volvió a pedir el reporte al servidor
  expect(backend.peticionesDe('teacher_integrity_report')).toHaveLength(1);
});

test('Exportar reporte .CSV incluye BOM, título, aviso, todos los estudiantes pese a filtros y neutraliza fórmulas', async ({ page, backend }) => {
  const variante = clonarInformeIntegridadBase();
  variante.estudiantes[0].nombre = '=SUMA(A1)';
  variante.estudiantes[0].incidentes = {
    total: 1,
    porTipo: { '+cmd': 1 },
  };
  backend.establecerInformeIntegridad(variante);

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(15);

  // Aplicar un filtro restrictivo (solo 1 estudiante visible en pantalla)
  await page.locator('#intSearch').fill('900000010');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(1);

  // Descargar CSV
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnIntegrityExportCsv').click(),
  ]);
  expect(descarga.suggestedFilename()).toBe('reporte_integridad_2026-12-06.csv');

  const contenido = await readFile(await descarga.path(), 'utf8');

  // Empieza con BOM, título (con nombre de examen) y aviso
  expect(contenido.startsWith('\uFEFF')).toBe(true);
  const lineas = contenido.slice(1).split('\n');
  expect(lineas[0]).toContain('Reporte de integridad');
  expect(lineas[0]).toContain('Examen ficticio');
  expect(lineas[1]).toContain('2026-12-06 10:00:00');
  expect(lineas[2]).toContain('Son indicios para revisar, no pruebas.');

  // Trae los 15 estudiantes aunque hubiera filtro activo
  for (let i = 1; i <= 15; i++) {
    const rad = 'RAD-FICTICIO-' + String(i).padStart(3, '0');
    expect(contenido).toContain(rad);
  }

  // Neutralización de fórmulas en nombre (=SUMA(A1)) e incidente (+cmd)
  expect(contenido).toContain('"\'=SUMA(A1)"');
  expect(contenido).toContain('"\'+cmd: 1"');

  // Incluye distribuciones por grupo/modalidad y tabla por pregunta
  expect(contenido).toContain('Distribuciones por grupo y modalidad');
  expect(contenido).toContain('Por pregunta');
  expect(contenido).toContain('STG-U3-001');
});

test('Seguridad: nombre e incidente con HTML hostil se muestran como texto sin crear etiquetas img ni b', async ({ page, backend }) => {
  const variante = clonarInformeIntegridadBase();
  variante.estudiantes[0].nombre = '<img src=x onerror=alert(1)>';
  variante.estudiantes[0].incidentes = {
    total: 1,
    porTipo: { '<b>x</b>': 1 },
  };
  backend.establecerInformeIntegridad(variante);

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityContent')).toBeVisible();

  const fila001 = page.locator('#integrityStudentsBody tr[data-radicado="RAD-FICTICIO-001"]');
  await expect(fila001).toContainText('<img src=x onerror=alert(1)>');
  await expect(fila001).toContainText('<b>x</b>: 1');

  // No debe haberse creado ningún <img> ni <b> dentro de la pestaña Integridad
  await expect(page.locator('#tab-integrity img')).toHaveCount(0);
  await expect(page.locator('#tab-integrity b')).toHaveCount(0);
});

test('Un error del servidor (ok: false) muestra el mensaje y el botón Reintentar sin romper el panel', async ({ page, backend }) => {
  backend.configurar(
    'teacher_integrity_report',
    { json: { ok: false, error: 'Servicio de integridad temporalmente no disponible.' } },
    { json: clonarInformeIntegridadBase() },
  );

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();

  await expect(page.locator('#integrityErrorBox')).toBeVisible();
  await expect(page.locator('#integrityErrorBox')).toContainText('Servicio de integridad temporalmente no disponible.');
  await expect(page.locator('#btnIntegrityRetry')).toBeVisible();

  // Las demás pestañas siguen funcionando con normalidad
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();
  await expect(page.locator('#tab-results')).toBeVisible();

  // Volver a Integridad y pulsar Reintentar recupera el informe
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await page.locator('#btnIntegrityRetry').click();
  await expect(page.locator('#integrityContent')).toBeVisible();
  await expect(page.locator('#integrityErrorBox')).toBeHidden();
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(15);
});

test('Criterios usados y avisosConfig: se ocultan si están vacíos y aparecen en pantalla y CSV cuando traen datos', async ({ page, backend }) => {
  // 1. Con el ejemplo tal cual (criterios vacío y avisosConfig vacío), no deben aparecer
  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityContent')).toBeVisible();
  await expect(page.locator('#tab-integrity')).not.toContainText('Criterios usados');
  await expect(page.locator('#integrityConfigWarnBox')).toBeHidden();

  // 2. Con una variante con criterios inventados y un texto en avisosConfig
  const variante = clonarInformeIntegridadBase();
  variante.criterios = {
    minPreguntasConTiempo: 6,
    umbralDispersionP25: 0.25,
  };
  variante.avisosConfig = [
    'integridad_min_preguntas fuera de rango; se usó el valor por defecto.',
  ];
  backend.configurar('teacher_integrity_report', { json: variante });

  await page.locator('#btnIntegrityRefresh').click();

  const warnBox = page.locator('#integrityConfigWarnBox');
  await expect(warnBox).toBeVisible();
  await expect(warnBox).toContainText('Ajustes de Config que no se aplicaron');
  await expect(warnBox).toContainText('integridad_min_preguntas fuera de rango; se usó el valor por defecto.');

  const detailsCriterios = page.locator('#integrityCriteriaDetails');
  await expect(detailsCriterios).toBeVisible();
  await expect(detailsCriterios).not.toHaveAttribute('open', '');
  await detailsCriterios.locator('summary').click();
  await expect(detailsCriterios).toContainText('minPreguntasConTiempo: 6');
  await expect(detailsCriterios).toContainText('umbralDispersionP25: 0.25');

  // Verificar que criterios (clave=valor) y avisosConfig van en el CSV
  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnIntegrityExportCsv').click(),
  ]);
  const contenido = await readFile(await descarga.path(), 'utf8');
  expect(contenido).toContain('minPreguntasConTiempo=6');
  expect(contenido).toContain('umbralDispersionP25=0.25');
  expect(contenido).toContain('integridad_min_preguntas fuera de rango; se usó el valor por defecto.');
});

test('Las opciones de filtro de grupo y modalidad salen dinámicamente de los datos del reporte', async ({ page, backend }) => {
  const variante = clonarInformeIntegridadBase();
  variante.estudiantes[0].grupo = 'Cohorte Ficticia Z';
  variante.estudiantes[0].modalidad = 'HIBRIDA';
  backend.establecerInformeIntegridad(variante);

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /7\. Integridad/i }).click();
  await expect(page.locator('#integrityContent')).toBeVisible();

  await expect(page.locator('#intFilterGroup option', { hasText: 'Cohorte Ficticia Z' })).toHaveCount(1);
  await expect(page.locator('#intFilterModality option', { hasText: 'HIBRIDA' })).toHaveCount(1);

  await page.locator('#intFilterGroup').selectOption('Cohorte Ficticia Z');
  await expect(page.locator('#integrityStudentsBody tr')).toHaveCount(1);
  await expect(page.locator('#integrityStudentsBody tr').first()).toHaveAttribute('data-radicado', 'RAD-FICTICIO-001');
});

// HALLAZGO: csvSafe en la exportación de resultados existente no neutraliza fórmulas (=, +, -, @, \t, \r).
test('HALLAZGO: la exportación CSV existente de Resultados en Vivo usa csvSafe sin neutralizar fórmulas', async ({ page, backend }) => {
  backend.configurar('teacher_get_dashboard', {
    json: {
      ok: true,
      serverTimeISO: '2026-12-06 10:30:00',
      config: { nombre_examen: 'Examen ficticio' },
      students: [
        {
          cedula: '900000099',
          nombre: '=SUMA(A1)',
          grupo: 'Grupo 1',
          modalidad: 'VIRTUAL',
          numPreguntas: 2,
          minutos: 90,
          pinIndividual: '',
          activo: 'SI',
        },
      ],
      results: [],
      bank: [],
      auditRecent: [],
    },
  });

  await abrirPanelDocente(page);
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();

  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnExportResultsCsv').click(),
  ]);
  const contenido = await readFile(await descarga.path(), 'utf8');
  expect(contenido).toContain('"=SUMA(A1)"');
  expect(contenido).not.toContain('"\'=SUMA(A1)"');
});
