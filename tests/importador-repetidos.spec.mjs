import { expect, test } from './fixtures.mjs';
import { codigoDocenteFicticio } from './backend-simulado.mjs';

// El banco simulado del panel trae Q-FICT-01 («Pregunta clásica ficticia de selección única.») y Q-FICT-ERR.

async function abrirImportador(page) {
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(codigoDocenteFicticio);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-teacher')).toBeVisible();
  await page.getByRole('tab', { name: /Banco de Preguntas/i }).click();
  await page.locator('#btnOpenBulkImport').click();
}

function vf(enunciado, extra = {}) {
  return { unidad: 'Unidad 3: Gamificación', tipo: 'VF', puntos: 1, enunciado, datos: { correcta: true }, ...extra };
}

async function analizar(page, texto) {
  await page.locator('#bulkTextInput').fill(texto);
  await page.locator('#btnParseBulk').click();
  await expect(page.locator('#bulkPreviewArea')).toBeVisible();
  return page.locator('#bulkPreviewBody tr').evaluateAll(filas => filas.map(fila => {
    const celdas = fila.querySelectorAll('td');
    return [celdas[1].textContent.trim(), celdas[6].textContent.trim()];
  }));
}

test('La vista previa marca como rechazadas las preguntas repetidas, con su motivo, y el servidor las vuelve a rechazar', async ({ page, backend }) => {
  await abrirImportador(page);
  const lote = [
    vf('Consigna ficticia que reutiliza un ID del banco.', { id: 'Q-FICT-01' }),
    vf('Consigna ficticia nueva con ID propio.', { id: 'Q-NUEVA-1' }),
    vf('Otra consigna ficticia con el mismo ID propio.', { id: 'Q-NUEVA-1' }),
    vf('  PREGUNTA clasica ficticia   de seleccion única. '),
    vf('Consigna ficticia nueva sin ID.'),
    vf('consigna ficticia   nueva sin id.'),
    vf('', { id: 'Q-FICT-01' }),
  ];

  expect(await analizar(page, JSON.stringify(lote))).toEqual([
    ['Rechazada', 'El ID Q-FICT-01 ya existe en el banco.'],
    ['Válida', ''],
    ['Rechazada', 'El ID Q-NUEVA-1 se repite en esta importación.'],
    ['Rechazada', 'Ya existe una pregunta con el mismo enunciado. Si es distinta, créala desde el editor o dale un ID propio.'],
    ['Válida', ''],
    ['Rechazada', 'Ya existe una pregunta con el mismo enunciado. Si es distinta, créala desde el editor o dale un ID propio.'],
    ['Error', 'Falta enunciado'],
  ]);
  await expect(page.locator('#bulkValidationSummary'))
    .toContainText('Analizadas 7 filas JSON: 2 válidas, 1 con errores y 4 repetidas.');

  // En JSON se envían todas las filas: el servidor vuelve a validar y devuelve el informe oficial.
  await page.locator('#btnConfirmBulkImport').click();
  const informe = page.locator('#bulkRejectedReport');
  await expect(informe).toContainText('Importadas: 2');
  await expect(informe).toContainText('Rechazadas: 5');
  await expect(informe).toContainText('El ID Q-NUEVA-1 se repite en esta importación.');
  expect(backend.peticionesDe('teacher_bulk_import_questions')[0].payload.questions).toHaveLength(7);
});

test('Reimportar preguntas que ya están en el banco no agrega ninguna: 0 importadas y todas rechazadas', async ({ page, backend }) => {
  await abrirImportador(page);
  const repetidas = [
    { id: 'Q-FICT-01', unidad: 'Unidad 3: Gamificación', activa: 'SI', dificultad: 'Media',
      enunciado: 'Pregunta clásica ficticia de selección única.', opcion1: 'Uno', opcion2: 'Dos',
      opcion3: 'Tres', opcion4: 'Cuatro', respuestaCorrecta: '1', explicacion: '', subtema: '', autor: 'Docente Ficticio' },
    vf('Pregunta ficticia con error de formato en hoja.', { id: 'Q-FICT-ERR' }),
  ];

  expect(await analizar(page, JSON.stringify(repetidas))).toEqual([
    ['Rechazada', 'El ID Q-FICT-01 ya existe en el banco.'],
    ['Rechazada', 'El ID Q-FICT-ERR ya existe en el banco.'],
  ]);

  await page.locator('#btnConfirmBulkImport').click();
  const informe = page.locator('#bulkRejectedReport');
  await expect(informe).toContainText('Importadas: 0');
  await expect(informe).toContainText('Rechazadas: 2');
  await expect(page.getByText('Se importaron 0 preguntas; 2 fila(s) rechazadas.')).toBeVisible();
  expect(backend.peticionesDe('teacher_bulk_import_questions')).toHaveLength(1);
});

test('En CSV, una fila cuyo enunciado ya existe se marca como rechazada y no se envía', async ({ page, backend }) => {
  await abrirImportador(page);
  const csv = [
    'unidad,activa,dificultad,enunciado,opcion1,opcion2,opcion3,opcion4,respuestaCorrecta,explicacion,subtema,autor',
    'Unidad 3: Gamificación,SI,Media,Pregunta clásica FICTICIA de selección única.,Uno,Dos,Tres,Cuatro,1,,,Docente Ficticio',
    'Unidad 4: Inteligencia Artificial,SI,Media,Consigna ficticia nueva desde CSV.,Uno,Dos,Tres,Cuatro,2,,,Docente Ficticio',
  ].join('\n');

  expect(await analizar(page, csv)).toEqual([
    ['Rechazada', 'Ya existe una pregunta con el mismo enunciado. Si es distinta, créala desde el editor o dale un ID propio.'],
    ['Válida', ''],
  ]);
  await expect(page.locator('#bulkValidationSummary'))
    .toContainText('Analizadas 2 filas CSV: 1 válidas listas para importar, 0 con errores y 1 repetidas (se omitirán).');

  await page.locator('#btnConfirmBulkImport').click();
  await expect.poll(() => backend.peticionesDe('teacher_bulk_import_questions').length).toBe(1);
  const enviadas = backend.peticionesDe('teacher_bulk_import_questions')[0].payload.questions;
  expect(enviadas.map(q => q.enunciado)).toEqual(['Consigna ficticia nueva desde CSV.']);
});
