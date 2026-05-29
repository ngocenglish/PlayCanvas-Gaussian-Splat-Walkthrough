import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    mimeTypes: {
      '.sog': 'application/octet-stream',
    },
  },
  build: {
    target: 'es2022',
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    rollupOptions: {
      output: {
        manualChunks: {
          playcanvas: ['playcanvas'],
        },
      },
    },
  },
  optimizeDeps: {
    include: ['playcanvas'],
  },
});
