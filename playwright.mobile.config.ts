import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/mobile',
  testMatch: '*.spec.ts',
  timeout: 30_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5178',
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    screenshot: 'only-on-failure',
  },
  outputDir: 'test-results/mobile',
  webServer: {
    command:
      'pnpm exec vite tests/mobile --config tests/mobile/vite.config.ts --host 127.0.0.1 --port 5178 --strictPort',
    url: 'http://127.0.0.1:5178',
    reuseExistingServer: false,
  },
});
