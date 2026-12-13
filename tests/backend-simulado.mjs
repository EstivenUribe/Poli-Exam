import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const informeIntegridadBase = JSON.parse(
  readFileSync(new URL('./datos/informe-integridad-ficticio.json', import.meta.url), 'utf8'),
);

export function clonarInformeIntegridadBase() {
  return structuredClone(informeIntegridadBase);
}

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
  let servidorDeHoy = false;
  let progreso = {};
  let ultimoSeq = 0;
  let reciboFinal = null;
  let listaPreguntas = preguntas;
  let preguntasActivas = preguntas;
  let informeIntegridad = null;

  const estudiantesDeHoy = [
    { cedula: '900000011', nombre: 'Estudiante Ficticio 011', grupo: 'Grupo 1', modalidad: 'VIRTUAL', numPreguntas: 2, minutos: 90, pinIndividual: '', activo: 'SI' },
    { cedula: '900000012', nombre: 'Estudiante Ficticio 012', grupo: 'Grupo 1', modalidad: 'VIRTUAL', numPreguntas: 2, minutos: 90, pinIndividual: '', activo: 'SI' },
    { cedula: '900000013', nombre: 'Estudiante Ficticio 013', grupo: 'Grupo 5', modalidad: 'PRESENCIAL', numPreguntas: 2, minutos: 60, pinIndividual: '', activo: 'SI' },
    { cedula: '900000014', nombre: 'Estudiante Ficticio 014', grupo: 'Grupo 2', modalidad: 'VIRTUAL', numPreguntas: 2, minutos: 90, pinIndividual: '', activo: 'SI' },
  ];

  const resultadosDeHoy = [
    {
      inicioServidor: '2026-12-06 08:00:00',
      entregaServidor: '2026-12-06 08:35:00',
      radicado: 'RAD-HOY-011',
      cedula: '900000011',
      nombre: 'Estudiante Ficticio 011',
      grupo: 'Grupo 1',
      modalidad: 'VIRTUAL',
      estado: 'FINALIZADO',
      nota: 4.0,
      aciertos: 2,
      total: 3,
      pctU3: 100,
      pctU4: 50,
      tiempoUsadoSeg: 2100,
      alertasTotales: 0,
    },
    {
      inicioServidor: '2026-12-06 08:05:00',
      entregaServidor: '2026-12-06 09:05:00',
      radicado: 'RAD-HOY-012',
      cedula: '900000012',
      nombre: 'Estudiante Ficticio 012',
      grupo: 'Grupo 1',
      modalidad: 'VIRTUAL',
      estado: 'FINALIZADO_TIEMPO',
      nota: 2.5,
      aciertos: 1,
      total: 2,
      pctU3: 100,
      pctU4: 0,
      tiempoUsadoSeg: 3600,
      alertasTotales: 1,
    },
    {
      inicioServidor: '2026-12-06 08:10:00',
      entregaServidor: '2026-12-06 08:22:00',
      radicado: 'RAD-HOY-013',
      cedula: '900000013',
      nombre: 'Estudiante Ficticio 013',
      grupo: 'Grupo 5',
      modalidad: 'PRESENCIAL',
      estado: 'CIERRE_FORZADO_SEGURIDAD',
      nota: 1.0,
      aciertos: 0,
      total: 2,
      pctU3: 0,
      pctU4: 0,
      tiempoUsadoSeg: 720,
      alertasTotales: 3,
    },
    {
      inicioServidor: '2026-12-06 08:15:00',
      entregaServidor: '',
      radicado: 'RAD-HOY-014',
      cedula: '900000014',
      nombre: 'Estudiante Ficticio 014',
      grupo: 'Grupo 2',
      modalidad: 'VIRTUAL',
      estado: 'EN_CURSO',
      nota: '',
      aciertos: '',
      total: 2,
      pctU3: '',
      pctU4: '',
      tiempoUsadoSeg: 300,
      alertasTotales: 0,
    },
  ];

  const bancoDeHoy = [
    {
      id: 'Q-HOY-01',
      unidad: 'Unidad 3: Gamificación',
      activa: 'SI',
      dificultad: 'Media',
      enunciado: 'Pregunta clásica ficticia del servidor de hoy.',
      opcion1: 'Alternativa 1',
      opcion2: 'Alternativa 2',
      opcion3: 'Alternativa 3',
      opcion4: 'Alternativa 4',
      respuestaCorrecta: 2,
      explicacion: 'Justificación clásica ficticia.',
      subtema: 'Mecánicas',
      autor: 'Docente Ficticio',
      fechaActualizacion: '2026-12-05 18:00:00',
    },
  ];

  const detallesDeHoy = new Map([
    [
      '900000011',
      {
        ...resultadosDeHoy[0],
        incidentes: [],
        diagnostico: { latencyMs: 120, monitorDetail: 'Pantalla única verificada' },
        items: [
          {
            numero: 1,
            id: 'Q-HOY-01',
            unidad: 'Unidad 3: Gamificación',
            dificultad: 'Media',
            enunciado: 'Pregunta clásica ficticia del servidor de hoy.',
            opcionElegida: 'Alternativa 2',
            opcionCorrecta: 'Alternativa 2',
            esCorrecta: true,
            explicacion: 'Justificación clásica ficticia.',
            segundos: 35,
            alertaTiempo: '',
          },
          {
            numero: 2,
            id: 'Q-HOY-BORRADA',
            unidad: 'Unidad 4: Inteligencia Artificial',
            dificultad: 'Media',
            enunciado: '(Pregunta eliminada del banco)',
            opcionElegida: 'Opción histórica',
            opcionCorrecta: 'Opción histórica',
            esCorrecta: true,
            explicacion: '',
            segundos: 22,
            alertaTiempo: '',
          },
          {
            numero: 3,
            id: 'Q-HOY-03',
            unidad: 'Unidad 4: Inteligencia Artificial',
            dificultad: 'Alta',
            enunciado: 'Pregunta ficticia sin responder.',
            opcionElegida: '(Sin responder)',
            opcionCorrecta: 'Respuesta esperada',
            esCorrecta: false,
            explicacion: 'Explicación ficticia 3.',
            segundos: 40,
            alertaTiempo: '',
          },
        ],
      },
    ],
    [
      '900000012',
      {
        ...resultadosDeHoy[1],
        incidentes: [
          { hora: '08:40:10', tipo: 'PERDIDA_FOCO', detalle: 'La ventana del examen perdió el foco.', pregunta: 'Q-HOY-01' },
        ],
        diagnostico: { latencyMs: 180, monitorDetail: 'Pantalla única verificada' },
        items: [
          {
            numero: 1,
            id: 'Q-HOY-01',
            unidad: 'Unidad 3: Gamificación',
            dificultad: 'Media',
            enunciado: 'Pregunta clásica ficticia del servidor de hoy.',
            opcionElegida: 'Alternativa 2',
            opcionCorrecta: 'Alternativa 2',
            esCorrecta: true,
            explicacion: 'Justificación clásica ficticia.',
            segundos: 50,
            alertaTiempo: '',
          },
          {
            numero: 2,
            id: 'Q-HOY-02',
            unidad: 'Unidad 4: Inteligencia Artificial',
            dificultad: 'Básica',
            enunciado: 'Otra pregunta ficticia.',
            opcionElegida: '(Sin responder)',
            opcionCorrecta: 'Alternativa 1',
            esCorrecta: false,
            explicacion: '',
            segundos: 12,
            alertaTiempo: '',
          },
        ],
      },
    ],
    [
      '900000013',
      {
        ...resultadosDeHoy[2],
        incidentes: [
          { hora: '08:12:00', tipo: 'CAMBIO_PESTANA', detalle: 'El estudiante salió de la pestaña del examen.', pregunta: 'Q-HOY-01' },
          { hora: '08:15:30', tipo: 'ATAJO_BLOQUEADO', detalle: 'Intento de usar atajo restringido (F12).', pregunta: 'Q-HOY-01' },
          { hora: '08:21:45', tipo: 'CAMBIO_PESTANA', detalle: 'El estudiante salió de la pestaña del examen.', pregunta: 'Q-HOY-02' },
        ],
        diagnostico: { latencyMs: 90, monitorDetail: 'Pantalla única verificada' },
        items: [
          {
            numero: 1,
            id: 'Q-HOY-01',
            unidad: 'Unidad 3: Gamificación',
            dificultad: 'Media',
            enunciado: 'Pregunta clásica ficticia del servidor de hoy.',
            opcionElegida: 'Alternativa 1',
            opcionCorrecta: 'Alternativa 2',
            esCorrecta: false,
            explicacion: 'Justificación clásica ficticia.',
            segundos: 15,
            alertaTiempo: 'Rápida',
          },
        ],
      },
    ],
    [
      '900000014',
      {
        ...resultadosDeHoy[3],
        incidentes: [],
        diagnostico: { latencyMs: 110, monitorDetail: 'Pantalla única verificada' },
        items: [
          {
            numero: 1,
            id: 'Q-HOY-01',
            unidad: 'Unidad 3: Gamificación',
            dificultad: 'Media',
            enunciado: 'Pregunta clásica ficticia del servidor de hoy.',
            opcionElegida: '(Sin responder)',
            opcionCorrecta: 'Alternativa 2',
            esCorrecta: false,
            explicacion: '',
            segundos: 10,
            alertaTiempo: '',
          },
        ],
      },
    ],
  ]);

  function validarPayloadExamen(payload) {
    if (!payload || typeof payload !== 'object') return false;
    if (JSON.stringify(payload).length > 40000) return false;
    if (payload.diagnostico !== undefined && JSON.stringify(payload.diagnostico).length > 5000) return false;
    if (payload.incidentes !== undefined) {
      if (!Array.isArray(payload.incidentes) || payload.incidentes.length > 200) return false;
      for (const inc of payload.incidentes) {
        if (!inc || typeof inc !== 'object' || JSON.stringify(inc).length > 300) return false;
      }
    }
    if (payload.respuestas !== undefined) {
      if (!payload.respuestas || typeof payload.respuestas !== 'object' || Array.isArray(payload.respuestas)) return false;
      const mapaPreguntas = new Map((preguntasActivas || []).map(q => [q.id, q]));
      for (const [qId, val] of Object.entries(payload.respuestas)) {
        const q = mapaPreguntas.get(qId);
        if (!q) continue;
        const tipo = String(q.tipo || 'UNICA').trim().toUpperCase();
        if (tipo === 'UNICA' || tipo === 'VF') {
          const validIds = (q.opciones || []).map(o => o.id);
          if (typeof val !== 'string' || (val !== '' && !validIds.includes(val))) return false;
        } else if (tipo === 'MULTIPLE') {
          const validIds = (q.opciones || []).map(o => o.id);
          if (!Array.isArray(val) || new Set(val).size !== val.length) return false;
          if (val.some(id => typeof id !== 'string' || !validIds.includes(id))) return false;
        } else if (tipo === 'EMPAREJAR') {
          const validIzq = (q.izquierda || []).map(x => x.id);
          const validDer = (q.derecha || []).map(x => x.id);
          if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
          for (const [k, v] of Object.entries(val)) {
            if (!validIzq.includes(k) || typeof v !== 'string' || !validDer.includes(v)) return false;
          }
        } else if (tipo === 'ORDENAR') {
          const validElems = (q.elementos || []).map(x => x.id);
          if (!Array.isArray(val)) return false;
          if (val.length !== 0) {
            if (val.length !== validElems.length || new Set(val).size !== validElems.length) return false;
            if (val.some(id => typeof id !== 'string' || !validElems.includes(id))) return false;
          }
        } else if (tipo === 'CORTA' || tipo === 'ABIERTA') {
          const maxCar = Number(q.maxCaracteres) || 800;
          if (typeof val !== 'string' || val.length > maxCar) return false;
        }
      }
    }
    return true;
  }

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
        configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: true, marca_agua: true },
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
      configPublic: { strikes_maximos: 3, navegacion_sin_retroceso: true, marca_agua: true },
      questions: listaPreguntas,
      remainingSec: 600,
      ...progreso,
      ...(servidorViejo ? {} : { seq: ultimoSeq }),
    }),
    save_progress: payload => {
      if (!validarPayloadExamen(payload)) {
        return conCamposServidor({ ok: false, code: 'INVALID_PAYLOAD', error: 'INVALID_PAYLOAD' });
      }
      const { respuestas: resp, tiempos, seq } = payload;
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
    submit_exam: payload => {
      if (!validarPayloadExamen(payload)) {
        return conCamposServidor({ ok: false, code: 'INVALID_PAYLOAD', error: 'INVALID_PAYLOAD' });
      }
      const { cedula, respuestas: resp, strikes = 0, incidentes = [], tiempos = {}, diagnostico = {} } = payload;
      if (reciboFinal) {
        return conCamposServidor(
          servidorViejo
            ? { ok: true, receipt: reciboFinal }
            : { ok: true, alreadySubmitted: true, receipt: reciboFinal },
        );
      }
      const { nombre, grupo, modalidad } = estudiante(cedula);
      const abiertasPend = preguntasActivas.filter(q => String(q.tipo || '').toUpperCase() === 'ABIERTA').length;
      reciboFinal = {
        radicado,
        cedula,
        nombre,
        grupo,
        modalidad,
        totalRespondidas: Object.keys(resp || {}).length,
        totalPreguntas: preguntasActivas.length,
        ...(abiertasPend > 0 ? { notaProvisional: true, pendientesManual: abiertasPend } : {}),
      };

      // Registrar entrega en los datos del panel docente para pruebas extremo a extremo
      const itemsDetalle = preguntasActivas.map((q, idx) => {
        const tipo = String(q.tipo || 'UNICA').toUpperCase();
        const rawResp = resp ? resp[q.id] : undefined;
        return {
          numero: idx + 1,
          id: q.id,
          unidad: q.unidad || 'Evaluación',
          tipo,
          puntos: q.puntos ?? 1,
          enunciado: q.enunciado || '',
          opcionElegida: typeof rawResp === 'string' ? rawResp : '',
          opcionCorrecta: '',
          esCorrecta: Boolean(rawResp),
          puntaje: tipo === 'ABIERTA' ? null : (rawResp ? 1 : 0),
          respuesta: rawResp ?? '',
          ...(tipo === 'ABIERTA' ? { rubrica: 'Rúbrica ficticia.' } : {}),
          segundos: Number(tiempos[q.id]) || 0,
          alertaTiempo: '',
        };
      });
      const detailObj = {
        cedula,
        nombre,
        grupo,
        modalidad,
        radicado,
        inicioServidor: '2026-12-06 10:00:00',
        entregaServidor: '2026-12-06 10:15:00',
        estado: 'FINALIZADO',
        nota: 5.0,
        aciertos: Object.keys(resp || {}).length,
        total: preguntasActivas.length,
        pctU3: 100,
        pctU4: 100,
        tiempoUsadoSeg: 900,
        alertasTotales: strikes,
        pendientesManual: abiertasPend,
        notaProvisional: abiertasPend > 0,
        incidentes: structuredClone(incidentes),
        diagnostico: structuredClone(diagnostico),
        items: itemsDetalle,
      };
      detallesDocente.set(cedula, detailObj);
      const existingResIdx = resultadosDocente.findIndex(r => r.cedula === cedula);
      const summaryRow = {
        cedula,
        nombre,
        grupo,
        modalidad,
        estado: 'FINALIZADO',
        nota: detailObj.nota,
        aciertos: detailObj.aciertos,
        total: detailObj.total,
        pctU3: detailObj.pctU3,
        pctU4: detailObj.pctU4,
        alertasTotales: strikes,
        radicado,
        pendientesManual: abiertasPend,
        notaProvisional: abiertasPend > 0,
      };
      if (existingResIdx !== -1) resultadosDocente[existingResIdx] = summaryRow;
      else resultadosDocente.push(summaryRow);

      return conCamposServidor({ ok: true, receipt: reciboFinal });
    },
    teacher_get_dashboard: ({ teacherCode }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      if (servidorDeHoy) {
        return {
          ok: true,
          serverTimeMs: Date.now(),
          serverTimeISO: '2026-12-06 10:30:00',
          config: {
            pin_presencial: pinFicticio,
            acceso_virtual_activo: 'SI',
            acceso_presencial_activo: 'SI',
            navegacion_sin_retroceso: 'SI',
            strikes_maximos: '3',
            nombre_examen: 'Examen ficticio',
          },
          students: structuredClone(estudiantesDeHoy),
          results: structuredClone(resultadosDeHoy),
          bank: structuredClone(bancoDeHoy),
          auditRecent: [],
        };
      }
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
      if (servidorDeHoy) {
        const detail = detallesDeHoy.get(cedula);
        if (!detail) return { ok: false, error: 'Detalle no encontrado' };
        return { ok: true, detail: structuredClone(detail) };
      }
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
      if (servidorDeHoy) {
        let imported = 0;
        (questions || []).forEach((q, idx) => {
          const id = 'Q-HOY-IMP-' + (bancoDeHoy.length + idx + 1);
          bancoDeHoy.push({
            id,
            unidad: String(q.unidad || 'Unidad 3: Gamificación'),
            activa: String(q.activa || 'SI'),
            dificultad: String(q.dificultad || 'Media'),
            enunciado: String(q.enunciado || ''),
            opcion1: String(q.opcion1 || ''),
            opcion2: String(q.opcion2 || ''),
            opcion3: String(q.opcion3 || ''),
            opcion4: String(q.opcion4 || ''),
            respuestaCorrecta: Number(q.respuestaCorrecta) || 1,
            explicacion: String(q.explicacion || ''),
            subtema: String(q.subtema || ''),
            autor: String(q.autor || 'Docente Ficticio'),
            fechaActualizacion: '2026-12-06 10:35:00',
          });
          imported++;
        });
        return {
          ok: true,
          imported,
          bank: structuredClone(bancoDeHoy),
        };
      }
      const rechazadas = [];
      let imported = 0;
      // Igual que el servidor: rechaza un ID que ya existe o se repite y, sin ID, un enunciado que ya existe.
      const normal = texto => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().trim().replace(/\s+/g, ' ');
      const idsUsados = new Set(bancoDocente.map(q => String(q.id || '').trim()).filter(Boolean));
      const idsDelBanco = new Set(idsUsados);
      const enunciadosUsados = new Set(bancoDocente.map(q => normal(q.enunciado)).filter(Boolean));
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
        const idPropio = String(q.id || '').trim();
        if (idPropio && idsUsados.has(idPropio)) {
          rechazadas.push({ fila, motivo: 'El ID ' + idPropio + (idsDelBanco.has(idPropio) ? ' ya existe en el banco.' : ' se repite en esta importación.') });
          return;
        }
        if (!idPropio && enunciadosUsados.has(normal(q.enunciado))) {
          rechazadas.push({ fila, motivo: 'Ya existe una pregunta con el mismo enunciado. Si es distinta, créala desde el editor o dale un ID propio.' });
          return;
        }
        if (idPropio) idsUsados.add(idPropio);
        enunciadosUsados.add(normal(q.enunciado));
        const id = q.id || ('Q-IMP-' + fila);
        bancoDocente.push({ ...q, id, tipo, puntos: q.puntos ?? 1, activa: q.activa || 'SI' });
        imported++;
      });
      if (imported === 0) {
        const repetida = r => /^El ID .* (ya existe en el banco|se repite en esta importación)\.$|^Ya existe una pregunta con el mismo enunciado/.test(r.motivo);
        const error = rechazadas.some(repetida)
          ? 'Ninguna fila se importó. Revisa el motivo de cada fila rechazada.'
          : 'Ninguna fila cumplió los campos mínimos obligatorios.';
        return conCamposServidor({ ok: false, error, rechazadas });
      }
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
    teacher_integrity_report: ({ teacherCode }) => {
      if (teacherCode !== codigoDocenteFicticio) return { ok: false, error: 'No autorizado' };
      const base = informeIntegridad ? structuredClone(informeIntegridad) : structuredClone(informeIntegridadBase);
      return conCamposServidor(base);
    },
  };

  return {
    usarServidorViejo(activo = true) {
      servidorViejo = Boolean(activo);
    },
    usarServidorDeHoy(activo = true) {
      servidorDeHoy = Boolean(activo);
    },
    establecerPreguntas(nuevas) {
      listaPreguntas = nuevas;
      preguntasActivas = nuevas;
    },
    establecerSeq(valor) {
      ultimoSeq = valor;
    },
    establecerInformeIntegridad(informe) {
      informeIntegridad = informe ? structuredClone(informe) : null;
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
      peticiones.push({ action, payload, url: peticion.url(), recibidaEnMs: Date.now() });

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
        if (action === 'start_exam' && datosJson && datosJson.ok && Array.isArray(datosJson.questions)) {
          preguntasActivas = datosJson.questions;
        }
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
