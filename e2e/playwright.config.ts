import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html']] : 'html',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:3000',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node --import ./e2e/fake-upstream.mts server.ts',
      cwd: '../server',
      url: 'http://127.0.0.1:3001/api/mensa',
      env: {
        CACHE_DISABLE: 'true',
        SKED_USER: 'e2e',
        SKED_PASSWORD: 'e2e',
        TZ: 'Europe/Berlin',
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run preview',
      cwd: '../web',
      url: 'http://localhost:3000',
      env: { API_URL: 'http://127.0.0.1:3001' },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
