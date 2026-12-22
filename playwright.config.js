import { defineConfig } from '@playwright/test';

// CHROMIUM_PATH points at an existing browser when `npx playwright install chromium` is not possible.
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 90_000,
  expect: { timeout: 20_000 }, // Software rendering is slow.
  workers: 1,
  use: { viewport: { width: 640, height: 400 },
    baseURL: 'http://localhost:5173',
    viewport: { width: 640, height: 400 },
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--headless=shell', '--no-sandbox', '--no-zygote', '--in-process-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
