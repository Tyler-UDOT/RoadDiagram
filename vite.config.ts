import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      html2canvas: fileURLToPath(new URL('./src/utils/emptyStub.ts', import.meta.url)),
    },
  },
});
