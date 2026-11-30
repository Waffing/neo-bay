import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// NEO BAY · 暮光新湾 — Vite config
// `base: './'` keeps the build relocatable (GitHub Pages serves from /neo-bay/).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // scripts/ + shots/ are written by the Playwright check harness at runtime;
    // watching them makes Vite crash with EBUSY on Windows.
    watch: {
      ignored: ['**/scripts/**', '**/shots/**', '**/.tmp/**', '**/dist/**', '**/.npm-cache/**'],
    },
    port: 5173,
    host: true,
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2200,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: ['@react-three/fiber', '@react-three/drei'],
        },
      },
    },
  },
})
