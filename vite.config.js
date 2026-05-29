import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  assetsInclude: ['**/*.sog', '**/*.ply'],
  server: {
    port: 5173,
    host: true
  },
  build: {
    target: 'esnext'
  }
});
