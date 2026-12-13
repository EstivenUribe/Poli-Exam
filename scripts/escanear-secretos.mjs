import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, relative, resolve } from 'node:path';

const reglas = [
  ['R1', /(?<![\w$])(?:["'](?:TEACHER_CODE|teacherCode)["']|(?:TEACHER_CODE|teacherCode)\b)\s*(?:=(?!=|>)|:)\s*(?:"(?:\\.|[^"\\\r\n])+"|'(?:\\.|[^'\\\r\n])+'|`(?:\\.|\$(?!\{)|[^`\\$\r\n])+`)/g],
  ['R2', /(?<![\w$])(?:(?:["'][\w$-]*pin[\w$-]*["']|[\w$]*pin[\w$]*\b)\s*(?:=(?!=|>)|:)\s*|\[\s*["'][\w$-]*pin[\w$-]*["']\s*,\s*)(?:"\d{4,8}"|'\d{4,8}'|`\d{4,8}`|\d{4,8}(?![\w$.]))/gi],
  ['R3', /(?<![\p{L}\p{N}])\d{7,10}(?![\p{L}\p{N}])/gu],
  ['R4', /\b(?:refresh_token|client_secret)\b|["']type["']\s*:\s*["']authorized_user["']|\bya29\.[\w.-]+|(?<!\w)1\/\/0[\w.-]+|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/g],
  ['R5', /["']scriptId["']\s*:|(?<![\w-])1[\w-]{55,60}(?![\w-])/g],
  ['R6', /\b(?:SpreadsheetApp|LockService|PropertiesService)\b|\bfunction\s+doPost\s*\(/g],
];
const camposBanco = /\b(?:respuesta_?correcta|aceptadas)\b|["']correctas?["']|(?:^|[,;\t])\s*correctas?\s*(?=[,;\t\r\n]|$)/gim;
const archivoDatos = /\.(?:json|csv|tsv|xlsx|ods)$/i;
const secuenciasSinteticas = ['0123456789', '1234567890', '9876543210'];
const errorRutaProtegida = new Error();

function numeroSintetico(valor) {
  return /^(?:900000\d{3}|(\d)\1+|10+)$/.test(valor)
    || secuenciasSinteticas.some(secuencia => secuencia.includes(valor));
}

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    maxBuffer: 64 * 1024 * 1024,
  }).toString('utf8');
}

function opciones(args) {
  const resultado = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--ref' || arg === '--valores-prohibidos') {
      const clave = arg === '--ref' ? 'ref' : 'archivoValores';
      const valor = args[++i];
      if (!valor || valor.startsWith('-') || resultado[clave]) throw new Error();
      resultado[clave] = valor;
    } else {
      if (arg.startsWith('-') || resultado.repo) throw new Error();
      resultado.repo = arg;
    }
  }
  if (!resultado.repo) throw new Error();
  return resultado;
}

function leerVersionados(repo, ref) {
  if (ref) {
    const commit = git(repo, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
    return git(repo, 'ls-tree', '-rz', commit).split('\0').filter(Boolean).flatMap(entrada => {
      const tab = entrada.indexOf('\t');
      const [, tipo, objeto] = entrada.slice(0, tab).split(' ');
      return tipo === 'blob'
        ? [{ ruta: entrada.slice(tab + 1), leer: () => git(repo, 'cat-file', 'blob', objeto) }]
        : [];
    });
  }

  const rutas = new Set(git(repo, 'ls-files', '-z', '--').split('\0').filter(Boolean));
  return [...rutas].flatMap(ruta => {
    const archivo = resolve(repo, ruta);
    const estado = lstatSync(archivo, { throwIfNoEntry: false });
    if (!estado || estado.isDirectory()) return [];
    if (estado.isSymbolicLink()) return [{ ruta, leer: () => readlinkSync(archivo) }];
    if (!estado.isFile() || realpathSync(archivo) !== archivo) throw new Error();
    return [{ ruta, leer: () => readFileSync(archivo, 'utf8') }];
  });
}

function excepciones(contenido) {
  const rutas = [];
  const huellas = new Map();
  for (const linea of contenido.split(/\r?\n/)) {
    const texto = linea.trim();
    if (!texto || texto.startsWith('#')) continue;
    const fina = /^(R[1-8])\s+sha256:([0-9a-fA-F]{64})\s+#\s*\S/.exec(texto);
    if (fina) {
      const [, regla, huella] = fina;
      if (!huellas.has(regla)) huellas.set(regla, new Set());
      huellas.get(regla).add(huella.toLowerCase());
      continue;
    }
    const [, patron] = /^(\S+)\s+#\s*\S/.exec(texto) ?? [];
    if (!patron) throw new Error();
    const partes = patron.replace(/^\.\//, '').match(/\*\*\/?|\*|\?|[^*?]+/g);
    if (!partes) throw new Error();
    const expresion = partes.map(parte => {
      if (parte === '**/') return '(?:[\\s\\S]*/)?';
      if (parte === '**') return '[\\s\\S]*';
      if (parte === '*') return '[^/]*';
      if (parte === '?') return '[^/]';
      return parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    const ruta = new RegExp('^' + expresion + '$');
    if (ruta.test('index.html')) throw errorRutaProtegida;
    rutas.push(ruta);
  }
  return { rutas, huellas };
}

function permitido(huellas, regla, valor) {
  return huellas.get(regla)?.has(createHash('sha256').update(valor).digest('hex'));
}

function hallazgos(contenido, patrones, valores, huellas) {
  const encontrados = [];
  for (const [regla, patron] of patrones) {
    for (const coincidencia of contenido.matchAll(patron)) {
      const valor = coincidencia[0];
      if (regla === 'R3' && numeroSintetico(valor)) continue;
      if (permitido(huellas, regla, valor)) continue;
      encontrados.push({ regla, indice: coincidencia.index, mascara: '[enmascarado]' });
    }
  }
  for (const [i, valor] of valores.entries()) {
    if (permitido(huellas, 'R8', valor)) continue;
    let indice = contenido.indexOf(valor);
    while (indice !== -1) {
      encontrados.push({ regla: 'R8', indice, mascara: 'valor prohibido #' + (i + 1) });
      indice = contenido.indexOf(valor, indice + valor.length);
    }
  }
  return encontrados.sort((a, b) => a.indice - b.indice);
}

function escanear(args) {
  const { repo, ref, archivoValores } = opciones(args);
  const raiz = realpathSync(git(repo, 'rev-parse', '--show-toplevel').trimEnd());
  let valores = [];
  if (archivoValores) {
    const archivo = realpathSync(archivoValores);
    const desdeRepo = relative(raiz, archivo);
    if (!isAbsolute(desdeRepo) && desdeRepo !== '..' && !desdeRepo.startsWith('../')) throw new Error();
    valores = readFileSync(archivo, 'utf8').split(/\r?\n/)
      .map(linea => linea.trim()).filter(linea => linea && !linea.startsWith('#'));
  }

  const archivos = leerVersionados(raiz, ref);
  const { rutas, huellas } = excepciones(archivos.find(({ ruta }) => ruta === '.escaner-permitidos')?.leer() ?? '');
  let hayHallazgos = false;
  for (const { ruta, leer } of archivos) {
    if (rutas.some(patron => patron.test(ruta))) continue;
    const datos = archivoDatos.test(ruta);
    const patrones = datos ? [...reglas, ['R7', camposBanco]] : reglas;
    const porNombre = hallazgos(ruta, reglas, valores, huellas);
    const ocultarRuta = porNombre.length > 0;
    const nombre = basename(ruta);
    const marcarArchivo = regla => {
      if (!permitido(huellas, regla, nombre)) porNombre.push({ regla, mascara: '[enmascarado]' });
    };
    if (nombre === '.clasprc.json') marcarArchivo('R4');
    if (nombre === '.clasp.json') marcarArchivo('R5');
    if (/\.gs$/i.test(nombre)) marcarArchivo('R6');
    // Las hojas comprimidas se bloquean por precaución si no se pueden inspeccionar como texto.
    const contenido = leer();
    if (datos && (/^banco/i.test(nombre) || (/\.(?:xlsx|ods)$/i.test(nombre) && contenido.startsWith('PK')))) {
      marcarArchivo('R7');
    }

    const rutaVisible = ocultarRuta ? '[ruta enmascarada]' : JSON.stringify(ruta).slice(1, -1);
    for (const { regla, mascara } of porNombre) {
      console.log(`${rutaVisible}:1 — ${regla} — ${mascara}`);
      hayHallazgos = true;
    }
    const saltos = contenido.matchAll(/\n/g);
    let salto = saltos.next();
    let linea = 1;
    for (const { regla, indice, mascara } of hallazgos(contenido, patrones, valores, huellas)) {
      while (!salto.done && salto.value.index < indice) {
        linea++;
        salto = saltos.next();
      }
      console.log(`${rutaVisible}:${linea} — ${regla} — ${mascara}`);
      hayHallazgos = true;
    }
  }
  return hayHallazgos ? 1 : 0;
}

try {
  process.exitCode = escanear(process.argv.slice(2));
} catch (error) {
  if (error === errorRutaProtegida) {
    console.error('Error en .escaner-permitidos: ningún patrón de ruta puede excluir index.html.');
  } else {
    console.error('Error del escáner. Revisa los argumentos, las excepciones y el acceso a los archivos.');
    console.error('Uso: node escanear-secretos.mjs [--ref <commit>] [--valores-prohibidos <archivo>] <ruta-del-repo>');
  }
  process.exitCode = 2;
}
