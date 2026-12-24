import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Standalone single-bundle build config used by `npm run build:standalone`.
 * Emits a single IIFE JS bundle and single CSS file into `dist-standalone/`
 * so `scripts/build-standalone.mjs` can inline them into a double-clickable
 * `RoadCraft-TTC-Studio.html` that works directly over `file://` with no server.
 */
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      html2canvas: fileURLToPath(new URL('./src/utils/emptyStub.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'bundle.js',
        assetFileNames: 'bundle.[ext]',
      },
    },
  },
});
