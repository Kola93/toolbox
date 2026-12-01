import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// Served from https://kola93.github.io/toolbox/
export default defineConfig({
  base: '/toolbox/',
  plugins: [react()],
  build: {
    rollupOptions: {
      // Booth Scout is also published on its own at /toolbox/scout/ for sharing.
      input: { main: 'index.html', scout: 'scout/index.html' },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(`${pkg.version} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`),
  },
  test: {
    environment: 'node',
  },
});
