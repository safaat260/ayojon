import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  // loaded later by the scanner page: prepared at the start, so the page does not reload
  optimizeDeps: { include: ['html5-qrcode', 'jsqr'] },
});
