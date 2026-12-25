import { defineConfig } from 'vite';
import { attachRooms } from './server/rooms.js';

/** The dev server also runs the room server, on the same address, so online duels work without a second program. */
const rooms = { name: 'webnite-rooms', configureServer(server) { if (!server.httpServer) return; const open = attachRooms(server.httpServer, { shared: true, gatherMs: Number(process.env.GATHER_MS) || 6000 }); server.httpServer.on('close', () => open.close()); } };

export default defineConfig({
  base: './',
  plugins: [rooms],
  // The preview proxy uses changing host names; this only affects the local dev server.
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
  // The CSS minifier folds `font-stretch: 84%` into `font`, which browsers reject, and the whole page loses its typeface.
  build: { target: 'es2022', cssMinify: false, chunkSizeWarningLimit: 6500, rolldownOptions: { output: { codeSplitting: false } } },
  test: { include: ['tests/unit/**/*.test.js'], testTimeout: 30000, hookTimeout: 30000 },
});
