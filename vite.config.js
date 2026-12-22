import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // The preview proxy uses changing host names; this only affects the local dev server.
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 6500, rolldownOptions: { output: { codeSplitting: false } } },
  test: { include: ['tests/unit/**/*.test.js'] },
});
