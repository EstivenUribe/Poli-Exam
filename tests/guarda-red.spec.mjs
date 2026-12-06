import { expect, test } from './fixtures.mjs';

test('Una petición externa se aborta, se anota y hace fallar la verificación de red', async ({
  page, destinosBloqueados,
}) => {
  await page.goto('/');
  const dominio = 'destino-externo.invalid';
  const fallo = await page.evaluate(async destino => {
    try {
      await fetch('https://' + destino);
      return false;
    } catch {
      return true;
    }
  }, dominio);
  expect(fallo).toBe(true);
  expect(destinosBloqueados).toEqual([dominio]);

  // Las aserciones anteriores deben pasar y el afterEach compartido debe fallar.
  test.fail(true, 'La guarda debe rechazar la petición externa registrada');
});
