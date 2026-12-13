import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

export const cedulaVirtual = '900000001';
export const cedulaPresencial = '900000002';
export const pinFicticio = '0000';
export const radicado = 'RAD-FICTICIO-001';
const codigoDocenteFicticio = 'docente-ficticio-1';

const preguntas = [
  {
    id: 'P1',
    enunciado: '¿Qué figura tiene tres lados?',
    opciones: [{ id: 'A', texto: 'Triángulo' }, { id: 'B', texto: 'Cuadrado' }],
  },
  {
    id: 'P2',
    enunciado: '¿Qué figura no tiene vértices?',
    opciones: [{ id: 'A', texto: 'Círculo' }, { id: 'B', texto: 'Rectángulo' }],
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
  let progreso = {};
  const respuestas = {
    ping: () => ({ ok: true, nombre_examen: 'Examen ficticio' }),
    check_access: ({ cedula }) => {
      if (cedula === codigoDocenteFicticio) return { ok: true, role: 'TEACHER' };
      return {
        ok: true,
        role: 'STUDENT',
        status: 'NOT_STARTED',
        student: estudiante(cedula),
        requiresPin: cedula === cedulaPresencial,
      };
    },
    verify_pin: ({ pin }) => pin === pinFicticio
      ? { ok: true }
      : { ok: false, message: 'PIN incorrecto.' },
    start_exam: () => ({ ok: true, radicado, questions: preguntas, remainingSec: 600, ...progreso }),
    save_progress: ({ respuestas, tiempos }) => {
      progreso = { respuestas, tiempos };
      return { ok: true };
    },
    submit_exam: ({ cedula, respuestas }) => {
      const { nombre, grupo, modalidad } = estudiante(cedula);
      return {
        ok: true,
        receipt: {
          radicado, cedula, nombre, grupo, modalidad,
          totalRespondidas: Object.keys(respuestas).length,
          totalPreguntas: preguntas.length,
        },
      };
    },
  };

  return {
    configurar(accion, ...pasos) {
      secuencias.set(accion, pasos);
    },
    peticionesDe(accion) {
      return peticiones.filter(peticion => peticion.action === accion);
    },
    async responder(ruta) {
      const peticion = ruta.request();
      assert.equal(peticion.method(), 'POST');
      assert.equal(peticion.headers()['content-type'], 'text/plain;charset=utf-8');
      const { action, payload } = JSON.parse(peticion.postData());
      peticiones.push({ action, payload });
      const paso = secuencias.get(action)?.shift() ?? {};
      if (paso.retardoMs) await setTimeout(paso.retardoMs);
      if (paso.redCaida) return ruta.abort('failed');

      const status = paso.estadoHttp ?? 200;
      const body = paso.texto ?? JSON.stringify(
        paso.json ?? (status === 200 ? respuestas[action]?.(payload) : { ok: false })
          ?? { ok: false, error: 'Acción sin simular' },
      );
      await ruta.fulfill({
        status,
        contentType: 'application/json; charset=utf-8',
        headers: { 'access-control-allow-origin': '*' },
        body,
      });
    },
  };
}
