import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const examen = await readFile(new URL('../index.html', import.meta.url));

createServer((peticion, respuesta) => {
  if (peticion.url !== '/') {
    respuesta.writeHead(404).end();
    return;
  }

  respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(examen);
}).listen(4173, '127.0.0.1');
