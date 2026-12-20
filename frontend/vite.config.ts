import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pdfiumTransfer } from './scripts/pdfium-transfer.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [pdfiumTransfer(), react(), tailwindcss()],
  optimizeDeps: { exclude: ['@embedpdf/engines', '@embedpdf/engines/pdfium-worker-engine'] },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
})
