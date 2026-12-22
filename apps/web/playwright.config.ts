import { defineConfig } from '@playwright/test';

// Runs against the production build. `?net=local` connects tabs of one browser, `?fast` drops the waits.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  workers: 3,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
    serviceWorkers: 'block',
  },
  webServer: { command: 'pnpm build && pnpm preview', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
});
