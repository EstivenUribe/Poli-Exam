import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    serviceWorkers: 'block',
    // Si falta una ruta, Chromium solo puede intentar conectarse a este proxy local.
    proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'node tests/servidor-estatico.mjs',
    url: baseURL,
    reuseExistingServer: false,
  },
});
