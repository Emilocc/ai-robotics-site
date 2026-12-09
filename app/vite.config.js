import { defineConfig } from 'vite';

// base './' — собранный dist работает из любой папки и любого статического сервера
export default defineConfig({
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: 8192,
    chunkSizeWarningLimit: 1200
  },
  server: { port: 5173, open: false }
});
