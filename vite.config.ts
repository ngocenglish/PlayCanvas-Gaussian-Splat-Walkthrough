import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      'playcanvas': path.resolve(__dirname, 'node_modules/playcanvas/build/playcanvas.js'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          playcanvas: ['playcanvas'],
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['playcanvas'],
  },
});
