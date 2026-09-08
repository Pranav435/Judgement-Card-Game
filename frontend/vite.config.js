import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API = process.env.VITE_API || 'http://localhost:5001'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/socket.io': { target: API, ws: true, changeOrigin: true },
      '/api': { target: API, changeOrigin: true },
    },
  },
  build: { outDir: '../backend/static', emptyOutDir: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    // e2e/ belongs to Playwright, which has its own runner.
    include: ['src/**/*.test.{js,jsx}'],
  },
})
