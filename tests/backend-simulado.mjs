import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

export const cedulaVirtual = '900000001';
export const cedulaPresencial = '900000002';
export const pinFicticio = '0000';
export const radicado = 'RAD-FICTICIO-001';
const codigoDocenteFicticio = 'docente-ficticio-1';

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
        student: estudiante(cedula),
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
      questions: preguntas,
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
      reciboFinal = {
        radicado,
        cedula,
        nombre,
        grupo,
        modalidad,
        totalRespondidas: Object.keys(resp || {}).length,
        totalPreguntas: preguntas.length,
      };
      return conCamposServidor({ ok: true, receipt: reciboFinal });
    },
  };

  return {
    usarServidorViejo(activo = true) {
      servidorViejo = Boolean(activo);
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
