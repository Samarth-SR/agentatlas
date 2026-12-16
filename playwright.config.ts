import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 200_000,
  workers: 1,
  use: { baseURL: 'http://localhost:3100', browserName: 'chromium' },
  webServer: {
    command: 'node apps/server/dist/server.js',
    url: 'http://localhost:3100/healthz',
    reuseExistingServer: false,
    env: { PORT: '3100', LLM_PROVIDER: 'template', RATE_LIMIT_PER_HOUR: '1000' },
  },
});
