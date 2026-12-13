import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures.mjs';
import { codigoDocenteFicticio } from './backend-simulado.mjs';

async function abrirPanelDocenteHoy(page, backend) {
  backend.usarServidorDeHoy(true);
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();
}

test('COMPAT: tablero, resultados sin provisional, detalles de cada estado, banco, CSV y editor funcionan sin errores de consola', async ({ page, backend }) => {
  const erroresConsola = [];
  const excepciones = [];
  page.on('console', msg => {
    if (msg.type() === 'error') erroresConsola.push(msg.text());
  });
  page.on('pageerror', err => excepciones.push(err.message));

  await abrirPanelDocenteHoy(page, backend);

  // 1. Tabla de resultados: 4 estados presentes, ninguno marcado como Provisional
  await page.getByRole('tab', { name: /Resultados en Vivo/i }).click();
  const tablaRes = page.locator('#resultsTableBody');
  await expect(tablaRes).toContainText('FINALIZADO');
  await expect(tablaRes).toContainText('FINALIZADO_TIEMPO');
  await expect(tablaRes).toContainText('CIERRE_FORZADO_SEGURIDAD');
  await expect(tablaRes).toContainText('EN_CURSO');
  await expect(tablaRes).not.toContainText('Provisional');
  await expect(tablaRes.locator('tr[data-cedula="900000014"]')).toContainText('—');

  // 2. Exportación CSV de resultados
  const [descargaCsv] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnExportResultsCsv').click(),
  ]);
  const contenidoCsv = await readFile(await descargaCsv.path(), 'utf8');
  expect(contenidoCsv).toContain('Estudiante Ficticio 011');
  expect(contenidoCsv).toContain('Estudiante Ficticio 014');

  // 3. Detalle de cada estado
  const areaDetalle = page.locator('#detailContentArea');

  // FINALIZADO (con pregunta eliminada del banco y sin responder)
  await tablaRes.locator('tr[data-cedula="900000011"] .btn-view-det').click();
  await expect(areaDetalle).toContainText('Selección única');
  await expect(areaDetalle).toContainText('(Pregunta eliminada del banco)');
  await expect(areaDetalle).toContainText('(Sin responder)');
  await expect(areaDetalle).toContainText('Alternativa 2');
  await expect(areaDetalle).toContainText('Correcta');
  await expect(areaDetalle).toContainText('Incorrecta');

  // FINALIZADO_TIEMPO (con incidente PERDIDA_FOCO)
  await page.locator('#detailStudentSelect').selectOption('900000012');
  await page.locator('#btnLoadDetail').click();
  await expect(areaDetalle).toContainText('Bitácora de incidentes de seguridad');
  await expect(areaDetalle).toContainText('PERDIDA_FOCO');

  // CIERRE_FORZADO_SEGURIDAD (con 3 alertas)
  await page.locator('#detailStudentSelect').selectOption('900000013');
  await page.locator('#btnLoadDetail').click();
  await expect(areaDetalle).toContainText('CAMBIO_PESTANA');
  await expect(areaDetalle).toContainText('ATAJO_BLOQUEADO');

  // EN_CURSO (nota vacía -> '—', sin NaN)
  await page.locator('#detailStudentSelect').selectOption('900000014');
  await page.locator('#btnLoadDetail').click();
  await expect(areaDetalle).toContainText('EN_CURSO');
  await expect(areaDetalle).not.toContainText('NaN');

  // 4. Tabla del banco y apertura de pregunta vieja en el editor
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();
  await expect(page.locator('#bankFormatErrorBanner')).toBeHidden();
  await expect(page.locator('#bankTableBody')).toContainText('Q-HOY-01');
  await page.locator('#bankTableBody .q-edit-btn').first().click();
  await expect(page.locator('#questionEditorCard')).toBeVisible();
  await expect(page.locator('#qTipo')).toHaveValue('UNICA');
  await expect(page.locator('#qEnunciado')).toHaveValue('Pregunta clásica ficticia del servidor de hoy.');
  await expect(page.locator('.q-unica-opt').nth(0)).toHaveValue('Alternativa 1');
  await expect(page.locator('.q-unica-opt').nth(1)).toHaveValue('Alternativa 2');
  await expect(page.locator('.q-unica-opt').nth(2)).toHaveValue('Alternativa 3');
  await expect(page.locator('.q-unica-opt').nth(3)).toHaveValue('Alternativa 4');
  await expect(page.locator('#qUnicaCorrecta')).toHaveValue('2');

  expect(erroresConsola).toEqual([]);
  expect(excepciones).toEqual([]);
});

test('COMPAT: importador masivo con plantilla CSV (con BOM), separador ";", encabezados alternativos y JSON viejo envía el formato exacto de hoy', async ({ page, backend }) => {
  await abrirPanelDocenteHoy(page, backend);
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();

  // 1. Descargar plantilla .CSV oficial (con BOM) e importarla tal cual
  const [descargaPlantilla] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnDownloadCsvTemplate').click(),
  ]);
  const rutaPlantilla = await descargaPlantilla.path();
  const textoPlantilla = await readFile(rutaPlantilla, 'utf8');
  expect(textoPlantilla.startsWith('\uFEFF')).toBe(true);

  await page.locator('#btnOpenBulkImport').click();
  await page.locator('#bulkFileInput').setInputFiles(rutaPlantilla);
  await expect(page.locator('#bulkPreviewArea')).toBeVisible();
  await page.locator('#btnConfirmBulkImport').click();
  await expect.poll(() => backend.peticionesDe('teacher_bulk_import_questions').length).toBe(1);

  const lote1 = backend.peticionesDe('teacher_bulk_import_questions')[0].payload.questions;
  expect(lote1).toHaveLength(2);
  const clavesExactas = [
    'unidad', 'activa', 'dificultad', 'enunciado',
    'opcion1', 'opcion2', 'opcion3', 'opcion4',
    'respuestaCorrecta', 'explicacion', 'subtema', 'autor',
  ];
  for (const fila of lote1) {
    expect(Object.keys(fila).sort()).toEqual([...clavesExactas].sort());
    for (const val of Object.values(fila)) {
      expect(typeof val).toBe('string');
    }
    expect(fila).not.toHaveProperty('tipo');
    expect(fila).not.toHaveProperty('datos');
    expect(fila).not.toHaveProperty('puntos');
  }
  expect(lote1[0].respuestaCorrecta).toBe('1');
  expect(lote1[1].respuestaCorrecta).toBe('2');

  // 2. Repetir con separador ';' y encabezados alternativos (pregunta, opcion1, b, c, d, correcta, explicacion, subtema)
  const csvAlt = [
    '\uFEFFunidad;activa;dificultad;pregunta;opcion1;b;c;d;correcta;explicacion;subtema;autor',
    'Unidad 3: Gamificación;SI;Básica;Enunciado alternativo ficticio;Uno;Dos;Tres;Cuatro;3;Explicación alt;Dinámicas;Docente Ficticio',
  ].join('\n');

  await page.locator('#btnOpenBulkImport').click();
  await page.locator('#bulkTextInput').fill(csvAlt);
  await page.locator('#btnParseBulk').click();
  await page.locator('#btnConfirmBulkImport').click();
  await expect.poll(() => backend.peticionesDe('teacher_bulk_import_questions').length).toBe(2);

  const lote2 = backend.peticionesDe('teacher_bulk_import_questions')[1].payload.questions;
  expect(lote2).toEqual([
    {
      unidad: 'Unidad 3: Gamificación',
      activa: 'SI',
      dificultad: 'Básica',
      enunciado: 'Enunciado alternativo ficticio',
      opcion1: 'Uno',
      opcion2: 'Dos',
      opcion3: 'Tres',
      opcion4: 'Cuatro',
      respuestaCorrecta: '3',
      explicacion: 'Explicación alt',
      subtema: 'Dinámicas',
      autor: 'Docente Ficticio',
    },
  ]);

  // 3. Repetir con JSON del formato viejo (respuestaCorrecta numérica, sin tipo/datos/puntos)
  const jsonViejo = [
    {
      unidad: 'Unidad 4: Inteligencia Artificial',
      activa: 'SI',
      dificultad: 'Media',
      enunciado: 'Pregunta JSON formato viejo ficticia',
      opcion1: 'A1',
      opcion2: 'A2',
      opcion3: 'A3',
      opcion4: 'A4',
      respuestaCorrecta: 2,
      explicacion: 'Exp JSON viejo',
      subtema: 'IA',
      autor: 'Docente Ficticio',
    },
  ];
  await page.locator('#btnOpenBulkImport').click();
  await page.locator('#bulkTextInput').fill(JSON.stringify(jsonViejo));
  await page.locator('#btnParseBulk').click();
  await page.locator('#btnConfirmBulkImport').click();
  await expect.poll(() => backend.peticionesDe('teacher_bulk_import_questions').length).toBe(3);

  const lote3 = backend.peticionesDe('teacher_bulk_import_questions')[2].payload.questions;
  expect(lote3).toEqual(jsonViejo);
  expect(typeof lote3[0].respuestaCorrecta).toBe('number');
  expect(lote3[0]).not.toHaveProperty('tipo');
  expect(lote3[0]).not.toHaveProperty('datos');
  expect(lote3[0]).not.toHaveProperty('puntos');
});

test('COMPAT: filas viejas inválidas (sin opción 4 o con correcta 5) se marcan con Error en la vista previa', async ({ page, backend }) => {
  await abrirPanelDocenteHoy(page, backend);
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();
  await page.locator('#btnOpenBulkImport').click();

  const csvInvalido = [
    'Unidad,Enunciado,Opcion_1,Opcion_2,Opcion_3,Opcion_4,Respuesta_Correcta',
    '"Unidad 3: Gamificación","Sin opción cuatro","O1","O2","O3","","1"',
    '"Unidad 3: Gamificación","Correcta fuera de rango","O1","O2","O3","O4","5"',
  ].join('\n');

  await page.locator('#bulkTextInput').fill(csvInvalido);
  await page.locator('#btnParseBulk').click();
  await expect(page.locator('#bulkPreviewArea')).toBeVisible();

  const filas = page.locator('#bulkPreviewBody tr');
  await expect(filas).toHaveCount(2);
  await expect(filas.nth(0).locator('.badge-danger')).toHaveText('Error');
  await expect(filas.nth(0)).toContainText('Faltan opciones');
  await expect(filas.nth(1).locator('.badge-danger')).toHaveText('Error');
  await expect(filas.nth(1)).toContainText('respuestaCorrecta debe ser 1..4');
  await expect(page.locator('#btnConfirmBulkImport')).toBeDisabled();
});
