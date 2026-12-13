import { expect, test } from './fixtures.mjs';
import {
  cedulaVirtual,
  preguntasTodosTipos,
  radicado,
} from './backend-simulado.mjs';

test.beforeEach(async ({ page }) => {
  // Evita falsas alertas de pantalla dividida cuando el reloj simulado avanza varios segundos.
  await page.addInitScript(() => {
    Object.defineProperty(window.screen, 'availWidth', {
      configurable: true,
      get: () => window.innerWidth,
    });
  });
});

async function iniciarExamenConPreguntas(page, backend, preguntasLista = preguntasTodosTipos) {
  backend.establecerPreguntas(preguntasLista);
  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(cedulaVirtual);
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

test('Contestar todos los tipos envía el payload exacto en save_progress y submit_exam y el recibo permanece neutral', async ({ page, backend }) => {
  await page.clock.install();
  await iniciarExamenConPreguntas(page, backend);

  // 1. UNICA
  await expect(page.locator('#examQuestionCanvas')).toBeVisible();
  await page.getByRole('radio', { name: 'Marcador de puntaje' }).click();
  await page.locator('#btnNextQuestion').click();

  // 2. VF (opciones barajadas: Falso=opt_2, Verdadero=opt_1)
  await page.getByRole('radio', { name: 'Verdadero' }).click();
  await page.locator('#btnNextQuestion').click();

  // 3. MULTIPLE (marcar dos, luego verificar sin repetidos)
  await page.getByRole('checkbox', { name: 'Cooperación' }).click();
  await page.getByRole('checkbox', { name: 'Narrativa' }).click();
  await page.locator('#btnNextQuestion').click();

  // 4. EMPAREJAR (selectores accesibles)
  await page.getByLabel('Clasificación').selectOption('r1');
  await page.getByLabel('Generación').selectOption('r2');
  await page.locator('#btnNextQuestion').click();

  // 5. ORDENAR (inicial: e2, e3, e1 -> subir e1 dos veces para quedar e1, e2, e3)
  await page.getByRole('button', { name: 'Subir Paso inicial' }).click();
  await page.getByRole('button', { name: 'Subir Paso inicial' }).click();
  await expect(page.locator('.order-text')).toHaveText(['Paso inicial', 'Paso intermedio', 'Paso final']);
  await page.locator('#btnNextQuestion').click();

  // 6. CORTA
  await page.locator('#examTextInput').fill('ML');
  await page.locator('#btnNextQuestion').click();

  // 7. ABIERTA
  await page.locator('#examTextInput').fill('Revisar fuentes con criterio');

  // Esperar autoguardado agrupado (10 s) y verificar payload exacto en save_progress
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);

  const respuestasEsperadas = {
    T_UNICA: 'opt_1',
    T_VF: 'opt_1',
    T_MULT: ['opt_1', 'opt_2'],
    T_EMP: { l1: 'r1', l2: 'r2' },
    T_ORD: ['e1', 'e2', 'e3'],
    T_CORTA: 'ML',
    T_ABIERTA: 'Revisar fuentes con criterio',
  };
  expect(backend.peticionesDe('save_progress')[0].payload.respuestas).toEqual(respuestasEsperadas);

  // Entregar examen y verificar payload exacto en submit_exam
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();
  await expect(page.locator('#recRadicado')).toHaveText(radicado);
  await expect(page.locator('#recPendingManualNote')).toBeVisible();
  // El recibo debe permanecer neutral y no mostrar ninguna calificación numérica
  await expect(page.locator('#view-receipt')).not.toContainText('Nota:');

  expect(backend.peticionesDe('submit_exam')).toHaveLength(1);
  expect(backend.peticionesDe('submit_exam')[0].payload.respuestas).toEqual(respuestasEsperadas);
});

test('Emparejar y ordenar funcionan completamente solo con teclado y botones subir/bajar', async ({ page, backend }) => {
  const soloEmpYOrd = [preguntasTodosTipos[3], preguntasTodosTipos[4]];
  await iniciarExamenConPreguntas(page, backend, soloEmpYOrd);

  // EMPAREJAR solo con teclado sobre los selectores
  const sel1 = page.getByLabel('Clasificación');
  await sel1.focus();
  await expect(sel1).toBeFocused();
  // Opciones: '' (0), r3 (1), r2 (2), r1 (3) -> bajar 3 veces llega a r1
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(sel1).toHaveValue('r1');

  await page.keyboard.press('Tab');
  const sel2 = page.getByLabel('Generación');
  await expect(sel2).toBeFocused();
  // Opciones: '' (0), r3 (1), r2 (2) -> bajar 2 veces llega a r2
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(sel2).toHaveValue('r2');

  await page.locator('#btnNextQuestion').click();

  // ORDENAR solo con teclado usando los botones Subir y Bajar
  // Orden inicial: ['Paso intermedio' (e2), 'Paso final' (e3), 'Paso inicial' (e1)]
  const btnSubirInicial = page.getByRole('button', { name: 'Subir Paso inicial' });
  await btnSubirInicial.focus();
  await expect(btnSubirInicial).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.order-text')).toHaveText(['Paso intermedio', 'Paso inicial', 'Paso final']);

  // El foco permanece en el botón Subir del elemento movido
  await expect(page.getByRole('button', { name: 'Subir Paso inicial' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.order-text')).toHaveText(['Paso inicial', 'Paso intermedio', 'Paso final']);

  // Bajar "Paso intermedio" para probar el botón Bajar con teclado
  const btnBajarIntermedio = page.getByRole('button', { name: 'Bajar Paso intermedio' });
  await btnBajarIntermedio.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.order-text')).toHaveText(['Paso inicial', 'Paso final', 'Paso intermedio']);

  // Volver a subir "Paso intermedio" para dejar e1, e2, e3
  const btnSubirIntermedio = page.getByRole('button', { name: 'Subir Paso intermedio' });
  await btnSubirIntermedio.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.order-text')).toHaveText(['Paso inicial', 'Paso intermedio', 'Paso final']);

  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();
  expect(backend.peticionesDe('submit_exam')[0].payload.respuestas).toEqual({
    T_EMP: { l1: 'r1', l2: 'r2' },
    T_ORD: ['e1', 'e2', 'e3'],
  });
});

test('Corta y abierta muestran contador, respetan maxCaracteres y bloquean pegar registrando PEGAR_BLOQUEADO sin strike', async ({ page, backend }) => {
  const cortaYAbierta = [preguntasTodosTipos[5], preguntasTodosTipos[6]];
  await iniciarExamenConPreguntas(page, backend, cortaYAbierta);

  // CORTA (maxCaracteres: 20)
  const campoCorta = page.locator('#examTextInput');
  const contador = page.locator('#examCharCounter');
  await expect(contador).toHaveText('0 / 20 caracteres');

  await campoCorta.click();
  await campoCorta.pressSequentially('1234567890123456789012345');
  await expect(campoCorta).toHaveValue('12345678901234567890');
  await expect(contador).toHaveText('20 / 20 caracteres');

  // Intentar pegar mediante evento paste
  await campoCorta.evaluate(el => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'TEXTO_PEGADO');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(campoCorta).toHaveValue('12345678901234567890');
  await expect(page.locator('#examPasteNotice')).toBeVisible();
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');
  await expect(page.locator('#appModal')).not.toHaveClass(/open/);

  // Avanzar a ABIERTA (maxCaracteres: 50)
  await page.locator('#btnNextQuestion').click();
  const campoAbierta = page.locator('#examTextInput');
  await expect(page.locator('#examCharCounter')).toHaveText('0 / 50 caracteres');
  await campoAbierta.fill('Texto inicial');
  await expect(page.locator('#examCharCounter')).toHaveText('13 / 50 caracteres');

  // Probar Ctrl+V en campo abierta: no genera strike ni cambia el texto
  await campoAbierta.click();
  await page.keyboard.press('Control+v');
  await expect(campoAbierta).toHaveValue('Texto inicial');
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');
  await expect(page.locator('#appModal')).not.toHaveClass(/open/);

  // También probar evento paste directo con contenido en ABIERTA
  await campoAbierta.evaluate(el => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'COPIA_EXTERNA');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(campoAbierta).toHaveValue('Texto inicial');
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');

  // Entregar y verificar incidentes PEGAR_BLOQUEADO y strikes = 0
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();

  const entrega = backend.peticionesDe('submit_exam')[0].payload;
  expect(entrega.strikes).toBe(0);
  const pegados = entrega.incidentes.filter(inc => inc.tipo === 'PEGAR_BLOQUEADO');
  expect(pegados).toHaveLength(2);
  const incCorta = pegados.find(i => i.pregunta === 'T_CORTA');
  const incAbierta = pegados.find(i => i.pregunta === 'T_ABIERTA');
  expect(incCorta.detalle).toMatch(/^Intentos de pegar bloqueados: 1 \(último \d{2}:\d{2}:\d{2}\)$/);
  expect(incAbierta.detalle).toMatch(/^Intentos de pegar bloqueados: 2 \(último \d{2}:\d{2}:\d{2}\)$/);
  expect(entrega.incidentes.some(inc => inc.tipo === 'ATAJO_BLOQUEADO')).toBe(false);
});

test('500 intentos de pegar (paste, Ctrl+V y tecla sostenida) en dos preguntas generan 2 incidentes con N exacto, 0 strikes y pasan validación del servidor', async ({ page, backend }) => {
  await page.clock.install();
  const cortaYAbierta = [preguntasTodosTipos[5], preguntasTodosTipos[6]];
  await iniciarExamenConPreguntas(page, backend, cortaYAbierta);

  // Pregunta 1 (T_CORTA): 100 paste + 50 Ctrl+V + 100 tecla sostenida + 1 acción combinada keydown+paste = 251 intentos
  const campoCorta = page.locator('#examTextInput');
  await campoCorta.fill('ML');
  await campoCorta.click();
  await campoCorta.evaluate(el => {
    for (let i = 0; i < 100; i++) {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'PEGADO_' + i);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
    for (let i = 0; i < 100; i++) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, repeat: true, bubbles: true, cancelable: true }));
    }
    // Una acción que dispara keydown Ctrl+V y paste a la vez debe contar solo 1 vez
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true }));
    const dtCombo = new DataTransfer();
    dtCombo.setData('text/plain', 'COMBO');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dtCombo, bubbles: true, cancelable: true }));
  });
  for (let i = 0; i < 50; i++) {
    await page.keyboard.press('Control+v');
  }
  await expect(campoCorta).toHaveValue('ML');
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');

  // Avanzar a pregunta 2 (T_ABIERTA): 100 paste + 149 tecla sostenida = 249 intentos (total 500)
  await page.locator('#btnNextQuestion').click();
  const campoAbierta = page.locator('#examTextInput');
  await campoAbierta.fill('Respuesta propia');
  await campoAbierta.click();
  await campoAbierta.evaluate(el => {
    for (let i = 0; i < 100; i++) {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'COPIA_' + i);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
    for (let i = 0; i < 149; i++) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, repeat: true, bubbles: true, cancelable: true }));
    }
  });
  await expect(campoAbierta).toHaveValue('Respuesta propia');
  await expect(page.locator('#examStrikesBadge')).toHaveText('Alertas: 0 / 3');

  // Esperar autoguardado agrupado y verificar aceptación del simulado
  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  const guardado = backend.peticionesDe('save_progress')[0].payload;
  expect(guardado.strikes).toBe(0);
  expect(guardado.incidentes).toHaveLength(2);
  expect(guardado.incidentes[0]).toMatchObject({ tipo: 'PEGAR_BLOQUEADO', pregunta: 'T_CORTA' });
  expect(guardado.incidentes[0].detalle).toMatch(/^Intentos de pegar bloqueados: 251 \(último \d{2}:\d{2}:\d{2}\)$/);
  expect(guardado.incidentes[1]).toMatchObject({ tipo: 'PEGAR_BLOQUEADO', pregunta: 'T_ABIERTA' });
  expect(guardado.incidentes[1].detalle).toMatch(/^Intentos de pegar bloqueados: 249 \(último \d{2}:\d{2}:\d{2}\)$/);
  for (const inc of guardado.incidentes) {
    expect(JSON.stringify(inc).length).toBeLessThanOrEqual(300);
  }
  await expect(page.locator('#examAutosaveStatus')).toContainText('Guardado (');

  // Entregar y verificar aceptación de submit_exam por el simulado
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();
  const entrega = backend.peticionesDe('submit_exam')[0].payload;
  expect(entrega.strikes).toBe(0);
  expect(entrega.incidentes).toHaveLength(2);
  expect(entrega.incidentes[0].detalle).toContain('Intentos de pegar bloqueados: 251');
  expect(entrega.incidentes[1].detalle).toContain('Intentos de pegar bloqueados: 249');
});

test('El backend simulado rechaza con INVALID_PAYLOAD incidentes > 200, incidente > 300 chars, diagnostico > 5000, payload > 40000 y respuestas fuera de formato', async ({ page, backend }) => {
  await iniciarExamenConPreguntas(page, backend, [preguntasTodosTipos[4]]); // ORDENAR

  const resultados = await page.evaluate(async () => {
    const url = 'https://script.google.com/macros/s/ficticio/exec';
    async function enviar(action, payload) {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload }),
      });
      return r.json();
    }
    const muchosInc = Array.from({ length: 201 }, (_, i) => ({ hora: '10:00:00', tipo: 'PEGAR_BLOQUEADO', detalle: 'x' + i, pregunta: 'P1' }));
    const incLargo = [{ hora: '10:00:00', tipo: 'PEGAR_BLOQUEADO', detalle: 'a'.repeat(300), pregunta: 'P1' }];
    const diagLargo = { nota: 'd'.repeat(5100) };
    const payloadGigante = { cedula: '900000001', radicado: 'RAD-FICTICIO-001', extra: 'z'.repeat(40100), respuestas: {} };
    const ordenIncompleto = { cedula: '900000001', radicado: 'RAD-FICTICIO-001', respuestas: { T_ORD: ['e1', 'e2'] } };

    return {
      r201: await enviar('save_progress', { cedula: '900000001', radicado: 'RAD-FICTICIO-001', incidentes: muchosInc, respuestas: {} }),
      r301: await enviar('save_progress', { cedula: '900000001', radicado: 'RAD-FICTICIO-001', incidentes: incLargo, respuestas: {} }),
      rDiag: await enviar('submit_exam', { cedula: '900000001', radicado: 'RAD-FICTICIO-001', diagnostico: diagLargo, respuestas: {} }),
      r40k: await enviar('save_progress', payloadGigante),
      rOrd: await enviar('save_progress', ordenIncompleto),
    };
  });

  for (const res of Object.values(resultados)) {
    expect(res.ok).toBe(false);
    expect(res.error).toBe('INVALID_PAYLOAD');
  }
});

test('Varias teclas seguidas en un texto generan como máximo un guardado agrupado con WP3', async ({ page, backend }) => {
  await page.clock.install();
  await iniciarExamenConPreguntas(page, backend, [preguntasTodosTipos[6]]);

  const campo = page.locator('#examTextInput');
  await campo.click();
  const frase = 'Respuesta redactada tecla por tecla';
  for (const ch of frase) {
    await campo.press(ch === ' ' ? 'Space' : ch);
    await page.clock.runFor(150);
  }
  // Antes de 10 s no debe haber salido ningún guardado
  expect(backend.peticionesDe('save_progress')).toHaveLength(0);

  await avanzarRelojEnPasos(page, 10_500, 1000);
  await expect.poll(() => backend.peticionesDe('save_progress').length).toBe(1);
  expect(backend.peticionesDe('save_progress')[0].payload.respuestas).toEqual({
    T_ABIERTA: frase,
  });

  // Sin más cambios, no se envían guardados adicionales
  await avanzarRelojEnPasos(page, 25_000, 5000);
  expect(backend.peticionesDe('save_progress')).toHaveLength(1);
});

test('Reanudar con respuestas guardadas de todos los tipos muestra cada una como estaba', async ({ page, backend }) => {
  backend.configurar('check_access', {
    json: {
      ok: true,
      role: 'STUDENT',
      status: 'IN_PROGRESS',
      remainingSec: 480,
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: false },
      student: {
        cedula: cedulaVirtual,
        nombre: 'Estudiante Ficticio 001',
        grupo: 'Grupo 1',
        modalidad: 'Virtual',
        numPreguntas: preguntasTodosTipos.length,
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
      remainingSec: 480,
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: false },
      questions: preguntasTodosTipos,
      respuestas: {
        T_UNICA: 'opt_2',
        T_VF: 'opt_2',
        T_MULT: ['opt_1', 'opt_3'],
        T_EMP: { l1: 'r2', l2: 'r1' },
        T_ORD: ['e3', 'e1', 'e2'],
        T_CORTA: 'ML',
        T_ABIERTA: 'Borrador guardado en servidor',
      },
    },
  });

  await page.goto('/');
  await expect(page.locator('#loginServerBadge')).toContainText('Servidor en línea');
  await page.locator('#inputCedula').fill(cedulaVirtual);
  await page.locator('#btnLoginSubmit').click();
  await expect(page.locator('#view-precheck')).toBeVisible();
  await expect(page.locator('#diagMonBadge')).toHaveText('Monitor único OK');
  await page.locator('#chkAcceptRules').check();
  await page.locator('#btnStartExam').click();
  await expect(page.locator('#view-exam')).toBeVisible();

  // Al estar todas respondidas, cae en la última (7: ABIERTA)
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 7 de 7');
  await expect(page.locator('#examTextInput')).toHaveValue('Borrador guardado en servidor');

  // Retroceder para comprobar las demás 6 preguntas (navegacion_sin_retroceso: false)
  await page.locator('#btnPrevQuestion').click(); // 6: CORTA
  await expect(page.locator('#examTextInput')).toHaveValue('ML');

  await page.locator('#btnPrevQuestion').click(); // 5: ORDENAR
  await expect(page.locator('.order-text')).toHaveText(['Paso final', 'Paso inicial', 'Paso intermedio']);

  await page.locator('#btnPrevQuestion').click(); // 4: EMPAREJAR
  await expect(page.getByLabel('Clasificación')).toHaveValue('r2');
  await expect(page.getByLabel('Generación')).toHaveValue('r1');

  await page.locator('#btnPrevQuestion').click(); // 3: MULTIPLE
  await expect(page.getByRole('checkbox', { name: 'Cooperación' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('checkbox', { name: 'Narrativa' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('checkbox', { name: 'Monotonía' })).toHaveAttribute('aria-checked', 'true');

  await page.locator('#btnPrevQuestion').click(); // 2: VF
  await expect(page.getByRole('radio', { name: 'Falso' })).toHaveAttribute('aria-checked', 'true');

  await page.locator('#btnPrevQuestion').click(); // 1: UNICA
  await expect(page.getByRole('radio', { name: 'Reloj de arena' })).toHaveAttribute('aria-checked', 'true');
});

test('Navegación sin retroceso muestra advertencia con emparejar incompleto, ordenar sin tocar y texto vacío', async ({ page, backend }) => {
  const parciales = [
    preguntasTodosTipos[3], // EMPAREJAR
    preguntasTodosTipos[4], // ORDENAR
    preguntasTodosTipos[5], // CORTA
    preguntasTodosTipos[6], // ABIERTA
  ];
  await iniciarExamenConPreguntas(page, backend, parciales);

  // 1. EMPAREJAR incompleto (solo 1 de 2 pares)
  await page.getByLabel('Clasificación').selectOption('r1');
  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await expect(page.locator('#modalTitle')).toHaveText('Respuesta incompleta');
  await expect(page.locator('#modalBody')).toContainText('no podrás regresar');
  await page.getByRole('button', { name: 'Avanzar incompleta' }).click();

  // 2. ORDENAR sin tocar
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 4');
  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await expect(page.locator('#modalTitle')).toHaveText('Orden sin confirmar');
  await page.getByRole('button', { name: 'Avanzar sin responder' }).click();

  // 3. CORTA con solo espacios (texto vacío)
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 3 de 4');
  await page.locator('#examTextInput').fill('   ');
  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#appModal')).toHaveClass(/open/);
  await expect(page.locator('#modalTitle')).toHaveText('Respuesta vacía');
  await page.getByRole('button', { name: 'Avanzar sin responder' }).click();

  // 4. ABIERTA vacía al finalizar muestra advertencia en confirmación
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 4 de 4');
  await page.locator('#btnFinishExam').click();
  await expect(page.locator('#modalBody')).toContainText('La pregunta actual está sin completar');
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();
  await expect(page.locator('#view-receipt')).toBeVisible();

  // Verificar que nunca se envió una permutación parcial para ORDENAR
  const respFinal = backend.peticionesDe('submit_exam')[0].payload.respuestas;
  expect(respFinal.T_EMP).toEqual({ l1: 'r1' });
  expect(respFinal.T_ORD).toBeUndefined();
});

test('Una pregunta no disponible con opciones vacías no rompe el examen y permite continuar', async ({ page, backend }) => {
  const conNoDisponible = [
    {
      index: 0,
      id: 'P_ROTA',
      unidad: 'Unidad 3: Gamificación',
      enunciado: '(Pregunta no disponible)',
      tipo: 'EMPAREJAR',
      puntos: 1,
      opciones: [],
    },
    preguntasTodosTipos[0],
  ];
  await iniciarExamenConPreguntas(page, backend, conNoDisponible);

  await expect(page.locator('#examOptionsContainer')).toContainText('(Pregunta no disponible)');
  // Avanzar directamente sin bloquear el examen
  await page.locator('#btnNextQuestion').click();
  await expect(page.locator('#examProgressBadge')).toHaveText('Pregunta 2 de 2');
  await page.getByRole('radio', { name: 'Marcador de puntaje' }).click();
  await page.locator('#btnFinishExam').click();
  await page.getByRole('button', { name: 'Sí, entregar examen' }).click();

  await expect(page.locator('#view-receipt')).toBeVisible();
  expect(backend.peticionesDe('submit_exam')[0].payload.respuestas).toEqual({ T_UNICA: 'opt_1' });
});
