import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

const url = process.env.POLI_EXAM_STAGING_URL;
if (process.argv.length > 2) salir('No se admiten argumentos. Usa las variables de entorno.');
if (!url) salir('Falta POLI_EXAM_STAGING_URL.');
const id = url.match(/^https:\/\/script\.google\.com\/macros\/s\/(AKfy[A-Za-z0-9_-]+)\/exec$/)?.[1];
if (!id) salir('La URL de staging tiene un formato inválido.');
const puerto = process.env.PUERTO ?? '8090';
if (!/^\d+$/.test(puerto) || Number(puerto) > 65535) salir('Puerto inválido.');

const archivo = new URL('../index.html', import.meta.url);
const inyeccion = `<script>window.POLI_EXAM_STAGING_URL = ${JSON.stringify(url).replaceAll('<', '\\u003c')};</script>`;

async function prepararExamen() {
  const html = await readFile(archivo, 'utf8');
  const produccion = html.match(/const URL_PRODUCCION = '([^']+)';/)?.[1];
  if (!produccion || !html.includes('<head>')) throw new Error('Examen inválido');
  if (produccion === url) throw new Error('Producción');
  return html.replace('<head>', `<head>\n  ${inyeccion}`);
}

try {
  await prepararExamen();
} catch {
  salir('No se pudo validar index.html o la URL corresponde a producción.');
}

const servidor = createServer(async (peticion, respuesta) => {
  if (!['GET', 'HEAD'].includes(peticion.method)) {
    respuesta.writeHead(405, { Allow: 'GET, HEAD' });
    return respuesta.end();
  }
  const ruta = peticion.url.split('?', 1)[0];
  if (ruta !== '/' && ruta !== '/index.html') {
    respuesta.writeHead(404);
    return respuesta.end();
  }
  try {
    const html = await prepararExamen();
    respuesta.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    respuesta.end(html);
  } catch {
    respuesta.writeHead(500);
    respuesta.end('No se pudo preparar el examen de staging.');
  }
});

servidor.on('error', () => salir('No se pudo iniciar el servidor local.'));
servidor.listen(Number(puerto), '127.0.0.1', () => {
  console.log(`Examen servido en http://127.0.0.1:${servidor.address().port}/ contra STAGING (…${id.slice(-6)})`);
});
