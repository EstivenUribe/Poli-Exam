import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

export const cedulaVirtual = '900000001';
export const cedulaPresencial = '900000002';
export const pinFicticio = '0000';
export const radicado = 'RAD-FICTICIO-001';
export const codigoDocenteFicticio = 'docente-ficticio-1';

export const preguntasTodosTipos = [
  {
    index: 0,
    id: 'T_UNICA',
    unidad: 'Unidad 3: Gamificación',
    enunciado: 'Pregunta ficticia de selección única: ¿qué elemento da puntos?',
    tipo: 'UNICA',
    puntos: 1,
    opciones: [
      { id: 'opt_1', texto: 'Marcador de puntaje' },
      { id: 'opt_2', texto: 'Reloj de arena' },
      { id: 'opt_3', texto: 'Mapa mudo' },
    ],
  },
  {
    index: 1,
    id: 'T_VF',
    unidad: 'Unidad 3: Gamificación',
    enunciado: 'Pregunta ficticia V/F: La retroalimentación inmediata apoya el aprendizaje.',
    tipo: 'VF',
    puntos: 1,
    opciones: [
      { id: 'opt_2', texto: 'Falso' },
      { id: 'opt_1', texto: 'Verdadero' },
    ],
  },
  {
    index: 2,
    id: 'T_MULT',
    unidad: 'Unidad 3: Gamificación',
    enunciado: 'Pregunta ficticia múltiple: selecciona las dinámicas válidas.',
    tipo: 'MULTIPLE',
    puntos: 2,
    opciones: [
      { id: 'opt_1', texto: 'Cooperación' },
      { id: 'opt_2', texto: 'Narrativa' },
      { id: 'opt_3', texto: 'Monotonía' },
    ],
  },
  {
    index: 3,
    id: 'T_EMP',
    unidad: 'Unidad 4: Inteligencia Artificial',
    enunciado: 'Pregunta ficticia de emparejar: une cada concepto con su ejemplo.',
    tipo: 'EMPAREJAR',
    puntos: 2,
    opciones: [],
    izquierda: [
      { id: 'l1', texto: 'Clasificación' },
      { id: 'l2', texto: 'Generación' },
    ],
    derecha: [
      { id: 'r3', texto: 'Distractor ficticio' },
      { id: 'r2', texto: 'Redactar un texto nuevo' },
      { id: 'r1', texto: 'Etiquetar correos' },
    ],
  },
  {
    index: 4,
    id: 'T_ORD',
    unidad: 'Unidad 4: Inteligencia Artificial',
    enunciado: 'Pregunta ficticia de ordenar: organiza las etapas del ciclo.',
    tipo: 'ORDENAR',
    puntos: 2,
    opciones: [],
    elementos: [
      { id: 'e2', texto: 'Paso intermedio' },
      { id: 'e3', texto: 'Paso final' },
      { id: 'e1', texto: 'Paso inicial' },
    ],
  },
  {
    index: 5,
    id: 'T_CORTA',
    unidad: 'Unidad 4: Inteligencia Artificial',
    enunciado: 'Pregunta ficticia corta: escribe la sigla del aprendizaje automático en inglés.',
    tipo: 'CORTA',
    puntos: 1,
    opciones: [],
    maxCaracteres: 20,
  },
  {
    index: 6,
    id: 'T_ABIERTA',
    unidad: 'Unidad 4: Inteligencia Artificial',
    enunciado: 'Pregunta ficticia abierta: explica un uso ético en el aula.',
    tipo: 'ABIERTA',
    puntos: 3,
    opciones: [],
    maxCaracteres: 50,
  },
];

export const preguntas = [
  {
    id: 'P1',
    enunciado: '¿Qué figura tiene tres lados?',
    opciones: [
      { id: 'opt_1', texto: 'Triángulo' },
      { id: 'opt_2', texto: 'Cuadrado' },
      { id: 'opt_3', texto: 'Pentágono' },
      { id: 'opt_4', texto: 'Hexágono' },
    ],
  },
  {
    id: 'P2',
    enunciado: '¿Qué figura no tiene vértices?',
    opciones: [
      { id: 'opt_1', texto: 'Círculo' },
      { id: 'opt_2', texto: 'Rectángulo' },
      { id: 'opt_3', texto: 'Rombo' },
      { id: 'opt_4', texto: 'Trapecio' },
    ],
  },
];

function estudiante(cedula) {
  const presencial = cedula === cedulaPresencial;
  return {
    cedula,
    nombre: 'Estudiante Ficticio ' + cedula.slice(-3),
    grupo: presencial ? 'Grupo 5' : 'Grupo 1',
    modalidad: presencial ? 'Presencial' : 'Virtual',
    numPreguntas: preguntas.length,
    minutos: 10,
  };
}

export function crearBackend() {
  const peticiones = [];
  const secuencias = new Map();
  const pasosPermanentes = new Map();
  const enVuelo = new Map();
  const maxEnVuelo = new Map();
  let servidorViejo = false;
  let progreso = {};
  let ultimoSeq = 0;
  let reciboFinal = null;
  let listaPreguntas = preguntas;

  let bancoDocente = [
    {
      id: 'Q-FICT-01',
      unidad: 'Unidad 3: Gamificación',
      activa: 'SI',
      dificultad: 'Media',
      enunciado: 'Pregunta clásica ficticia de selección única.',
      opcion1: 'Opción A',
      opcion2: 'Opción B',
      opcion3: 'Opción C',
      opcion4: 'Opción D',
      respuestaCorrecta: 1,
      explicacion: 'Explicación ficticia.',
      subtema: 'Mecánicas',
      autor: 'Docente Ficticio',
      tipo: 'UNICA',
      datos: null,
      puntos: 1,
    },
    {
      id: 'Q-FICT-ERR',
      unidad: 'Unidad 4: Inteligencia Artificial',
      activa: 'SI',
      dificultad: 'Alta',
      enunciado: 'Pregunta ficticia con error de formato en hoja.',
      tipo: 'ORDENAR',
      datos: null,
      puntos: 2,
      errorFormato: 'Datos_JSON vacío para tipo ORDENAR',
    },
  ];

  const estudiantesDocente = [
    {
      cedula: cedulaVirtual,
      nombre: 'Estudiante Ficticio 001',
      grupo: 'Grupo 1',
      modalidad: 'VIRTUAL',
      numPreguntas: 2,
      minutos: 90,
      pinIndividual: '',
      activo: 'SI',
    },
    {
      cedula: cedulaPresencial,
      nombre: 'Estudiante Ficticio 002',
      grupo: 'Grupo 5',
      modalidad: 'PRESENCIAL',
      numPreguntas: 2,
      minutos: 60,
      pinIndividual: '',
      activo: 'SI',
    },
  ];

  const detallesDocente = new Map([
    [
      cedulaVirtual,
      {
        cedula: cedulaVirtual,
        nombre: 'Estudiante Ficticio 001',
        grupo: 'Grupo 1',
        modalidad: 'VIRTUAL',
        radicado: 'RAD-FICTICIO-OPEN-01',
        inicioServidor: '2026-12-06 10:00:00',
        entregaServidor: '2026-12-06 10:25:00',
        estado: 'FINALIZADO',
        nota: 2.5,
        aciertos: 1,
        total: 2,
        pctU3: 100,
        pctU4: 0,
        tiempoUsadoSeg: 1500,
        alertasTotales: 0,
        pendientesManual: 1,
        notaProvisional: true,
        incidentes: [],
        items: [
          {
            numero: 1,
            id: 'Q-FICT-01',
            unidad: 'Unidad 3: Gamificación',
            tipo: 'UNICA',
            puntos: 1,
            enunciado: 'Pregunta clásica ficticia de selección única.',
            opcionElegida: 'Opción A',
            opcionCorrecta: 'Opción A',
            esCorrecta: true,
            puntaje: 1,
            respuesta: 'opt_1',
            segundos: 45,
            alertaTiempo: '',
          },
          {
            numero: 2,
            id: 'Q-FICT-OPEN',
            unidad: 'Unidad 4: Inteligencia Artificial',
            tipo: 'ABIERTA',
            puntos: 1,
            enunciado: 'Explica cómo fomentar la autonomía con apoyo tecnológico.',
            opcionElegida: '',
            opcionCorrecta: '',
            esCorrecta: false,
            puntaje: null,
            respuesta: 'Usando rúbricas claras y reflexión guiada sobre los borradores.',
            rubrica: 'Evalúa claridad conceptual (2.5 pts) y pertinencia pedagógica (2.5 pts).',
            segundos: 120,
            alertaTiempo: '',
          },
        ],
      },
    ],
  ]);

  const resultadosDocente = [
    {
      cedula: cedulaVirtual,
      nombre: 'Estudiante Ficticio 001',
      grupo: 'Grupo 1',
      modalidad: 'VIRTUAL',
      estado: 'FINALIZADO',
      nota: 2.5,
      aciertos: 1,
      total: 2,
      pctU3: 100,
      pctU4: 0,
      alertasTotales: 0,
      radicado: 'RAD-FICTICIO-OPEN-01',
      pendientesManual: 1,
      notaProvisional: true,
    },
  ];

  const conCamposServidor = objeto => {
    if (servidorViejo || !objeto || typeof objeto !== 'object') return objeto;
    return { serverMs: 15, ...objeto };
  };

  const respuestas = {
    ping: () => conCamposServidor({ ok: true, nombre_examen: 'Examen ficticio', serverTimeMs: Date.now() }),
    check_access: ({ cedula }) => {
      if (cedula === codigoDocenteFicticio) return conCamposServidor({ ok: true, role: 'TEACHER' });
      return conCamposServidor({
        ok: true,
        role: 'STUDENT',
        status: 'NOT_STARTED',
        student: { ...estudiante(cedula), numPreguntas: listaPreguntas.length },
        requiresPin: cedula === cedulaPresencial,
      });
    },
    verify_pin: ({ pin }) => conCamposServidor(
      pin === pinFicticio
        ? { ok: true }
        : { ok: false, code: 'INVALID_PIN', message: 'PIN incorrecto.' },
    ),
    start_exam: () => conCamposServidor({
      ok: true,
      radicado,
      questions: listaPreguntas,
      remainingSec: 600,
      ...progreso,
      ...(servidorViejo ? {} : { seq: ultimoSeq }),
    }),
    save_progress: ({ respuestas: resp, tiempos, seq }) => {
      if (reciboFinal) {
        return conCamposServidor({ ok: false, code: 'ALREADY_COMPLETED', receipt: reciboFinal });
      }
      if (!servidorViejo && Number.isSafeInteger(seq) && seq >= 0) {
        if (seq <= ultimoSeq) {
          return conCamposServidor({ ok: true, stale: true, seq: ultimoSeq });
        }
        ultimoSeq = seq;
      }
      progreso = { respuestas: resp, tiempos };
      return conCamposServidor(servidorViejo ? { ok: true } : { ok: true, seq: ultimoSeq });
    },
    submit_exam: ({ cedula, respuestas: resp }) => {
      if (reciboFinal) {
        return conCamposServidor(
          servidorViejo
            ? { ok: true, receipt: reciboFinal }
            : { ok: true, alreadySubmitted: true, receipt: reciboFinal },
        );
      }
      const { nombre, grupo, modalidad } = estudiante(cedula);
      const abiertasPend = listaPreguntas.filter(q => String(q.tipo || '').toUpperCase() === 'ABIERTA').length;
      reciboFinal = {
        radicado,
        cedula,
        nombre,
        grupo,
        modalidad,
        totalRespondidas: Object.keys(resp || {}).length,
        totalPreguntas: listaPreguntas.length,
        ...(abiertasPend > 0 ? { notaProvisional: true, pendientesManual: abiertasPend } : {}),
      };
      return conCamposServidor({ ok: true, receipt: reciboFinal });
    },
    teacher_get_dashboard: ({ teacherCode }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      return conCamposServidor({
        ok: true,
        serverTimeISO: '2026-12-06 10:30:00',
        config: {
          pin_presencial: pinFicticio,
          acceso_virtual_activo: 'SI',
          acceso_presencial_activo: 'SI',
          navegacion_sin_retroceso: 'SI',
          strikes_maximos: '3',
          nombre_examen: 'Examen ficticio',
        },
        students: estudiantesDocente,
        results: resultadosDocente,
        bank: bancoDocente,
        auditRecent: [],
      });
    },
    teacher_get_student_detail: ({ teacherCode, cedula }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      const detail = detallesDocente.get(cedula);
      if (!detail) return { ok: false, error: 'Detalle no encontrado' };
      return conCamposServidor({ ok: true, detail: structuredClone(detail) });
    },
    teacher_save_question: ({ teacherCode, question }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      const id = question.id || ('Q-FICT-' + String(bancoDocente.length + 1).padStart(2, '0'));
      const saved = { ...question, id };
      const idx = bancoDocente.findIndex(q => q.id === id);
      if (idx !== -1) bancoDocente[idx] = saved;
      else bancoDocente.push(saved);
      return conCamposServidor({ ok: true, id, bank: structuredClone(bancoDocente) });
    },
    teacher_bulk_import_questions: ({ teacherCode, questions }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      const rechazadas = [];
      let imported = 0;
      (questions || []).forEach((q, idx) => {
        const fila = idx + 1;
        if (!q || !String(q.enunciado || '').trim()) {
          rechazadas.push({ fila, motivo: 'Falta el enunciado obligatorio.' });
          return;
        }
        const tipo = String(q.tipo || 'UNICA').toUpperCase();
        if (tipo === 'ABIERTA' && (!q.datos || !String(q.datos.rubrica || '').trim())) {
          rechazadas.push({ fila, motivo: 'Pregunta ABIERTA sin rúbrica.' });
          return;
        }
        if (tipo === 'VF' && (!q.datos || typeof q.datos.correcta !== 'boolean')) {
          rechazadas.push({ fila, motivo: 'Pregunta VF requiere datos.correcta booleano.' });
          return;
        }
        const id = q.id || ('Q-IMP-' + fila);
        bancoDocente.push({ ...q, id, tipo, puntos: q.puntos ?? 1, activa: q.activa || 'SI' });
        imported++;
      });
      return conCamposServidor({
        ok: true,
        imported,
        rechazadas,
        bank: structuredClone(bancoDocente),
      });
    },
    teacher_grade_open: ({ teacherCode, cedula, radicado: rad, preguntaId, nota }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      if (typeof nota !== 'number' || !Number.isFinite(nota) || nota < 0 || nota > 5) {
        return { ok: false, error: 'Nota fuera de rango (0 a 5).' };
      }
      const detail = detallesDocente.get(cedula);
      if (!detail || detail.radicado !== rad) return { ok: false, error: 'Intento no encontrado.' };
      const item = detail.items.find(it => it.id === preguntaId && it.tipo === 'ABIERTA');
      if (!item) return { ok: false, error: 'Pregunta abierta no encontrada.' };

      item.puntaje = Math.round((nota / 5) * 10000) / 10000;
      item.esCorrecta = item.puntaje >= 0.6;
      const pendientes = detail.items.filter(it => it.tipo === 'ABIERTA' && it.puntaje === null).length;
      detail.pendientesManual = pendientes;
      detail.notaProvisional = pendientes > 0;
      const totalPts = detail.items.reduce((acc, it) => acc + (Number(it.puntos) || 1), 0);
      const earnedPts = detail.items.reduce((acc, it) => acc + ((typeof it.puntaje === 'number' ? it.puntaje : 0) * (Number(it.puntos) || 1)), 0);
      detail.nota = Math.round((earnedPts / totalPts) * 5 * 100) / 100;

      const row = resultadosDocente.find(r => r.cedula === cedula);
      if (row) {
        row.nota = detail.nota;
        row.pendientesManual = detail.pendientesManual;
        row.notaProvisional = detail.notaProvisional;
      }
      return conCamposServidor({ ok: true, detail: structuredClone(detail) });
    },
  };

  return {
    usarServidorViejo(activo = true) {
      servidorViejo = Boolean(activo);
    },
    establecerPreguntas(nuevas) {
      listaPreguntas = nuevas;
    },
    establecerSeq(valor) {
      ultimoSeq = valor;
    },
    configurar(accion, ...pasos) {
      secuencias.set(accion, pasos);
    },
    configurarSiempre(accion, paso) {
      if (paso) pasosPermanentes.set(accion, paso);
      else pasosPermanentes.delete(accion);
    },
    peticionesDe(accion) {
      return peticiones
        .filter(peticion => peticion.action === accion)
        .map(({ action, payload }) => ({ action, payload }));
    },
    registroDe(accion) {
      return peticiones.filter(peticion => peticion.action === accion);
    },
    enVueloDe(accion) {
      return enVuelo.get(accion) ?? 0;
    },
    maxEnVueloDe(accion) {
      return maxEnVuelo.get(accion) ?? 0;
    },
    async responder(ruta) {
      const peticion = ruta.request();
      assert.equal(peticion.method(), 'POST');
      assert.equal(peticion.headers()['content-type'], 'text/plain;charset=utf-8');
      const { action, payload } = JSON.parse(peticion.postData());
      peticiones.push({ action, payload, recibidaEnMs: Date.now() });

      const actual = (enVuelo.get(action) ?? 0) + 1;
      enVuelo.set(action, actual);
      maxEnVuelo.set(action, Math.max(maxEnVuelo.get(action) ?? 0, actual));

      try {
        const paso = secuencias.get(action)?.shift() ?? pasosPermanentes.get(action) ?? {};
        if (paso.alRecibir) paso.alRecibir(payload);
        if (paso.retener) {
          await paso.retener;
          try { await ruta.abort('timedout'); } catch {}
          return;
        }
        if (paso.retardoMs) await setTimeout(paso.retardoMs);
        if (paso.redCaida) return ruta.abort('failed');

        const status = paso.estadoHttp ?? 200;
        const datosJson = typeof paso.json === 'function'
          ? paso.json(payload)
          : (paso.json ?? (status === 200 ? respuestas[action]?.(payload) : { ok: false })
            ?? { ok: false, error: 'Acción sin simular' });
        const body = paso.texto ?? JSON.stringify(datosJson);
        await ruta.fulfill({
          status,
          contentType: paso.tipoContenido ?? 'application/json; charset=utf-8',
          headers: { 'access-control-allow-origin': '*' },
          body,
        });
      } finally {
        enVuelo.set(action, Math.max(0, (enVuelo.get(action) ?? 1) - 1));
      }
    },
  };
}
