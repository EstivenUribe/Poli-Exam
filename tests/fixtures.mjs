import { test as base, expect } from '@playwright/test';
import { crearBackend } from './backend-simulado.mjs';

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  'base64',
);

export const test = base.extend({
  backend: async ({}, usar) => {
    await usar(crearBackend());
  },
  destinosBloqueados: async ({}, usar) => {
    await usar([]);
  },
  guardaDeRed: [async ({ context, backend, destinosBloqueados }, usar) => {
    await context.route('**/*', async ruta => {
      const { hostname, protocol } = new URL(ruta.request().url());
      if (['http:', 'https:'].includes(protocol) && ['localhost', '127.0.0.1'].includes(hostname)) {
        return ruta.continue();
      }
      if (['script.google.com', 'script.googleusercontent.com'].includes(hostname)) {
        return backend.responder(ruta);
      }
      if (hostname === 'i.imgur.com') {
        return ruta.fulfill({ contentType: 'image/png', body: pixel });
      }
      destinosBloqueados.push(hostname);
      return ruta.abort('blockedbyclient');
    });

    await context.addInitScript(() => {
      // Evita cambios de foco y de pantalla causados por el entorno de pruebas.
      Element.prototype.requestFullscreen = async () => {};
      window.addEventListener('blur', evento => evento.stopImmediatePropagation(), true);
      document.addEventListener('visibilitychange', evento => evento.stopImmediatePropagation(), true);
    });
    await usar();
  }, { auto: true }],
});

test.afterEach(({ destinosBloqueados }) => {
  expect(destinosBloqueados, 'La guarda detectó destinos externos bloqueados').toEqual([]);
});

export { expect };
