import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const API = process.env.VITE_API || 'http://localhost:5001'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // We decide when a waiting update takes over - never mid-hand.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/*.png', 'sounds/*.mp3', 'sounds/CREDITS.txt'],
      manifest: {
        id: '/',
        name: 'Kachuful Judgement',
        short_name: 'Kachuful',
        description:
          'The Indian trick-taking card game. Bid exactly the tricks you will take, '
          + 'play with friends online, or fill the table with card-counting bots.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0d3b32',
        background_color: '#06251f',
        categories: ['games', 'entertainment'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png',
            purpose: 'maskable' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png',
            purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,mp3,svg,woff2}'],
        // The shell is cached so the app opens offline and can say so; the API
        // and the socket must always go to the network, never to a cache.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
        cleanupOutdatedCaches: true,
        clientsClaim: false,       // a new worker waits until we let it through
        skipWaiting: false,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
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
