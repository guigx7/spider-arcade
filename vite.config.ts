import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { appVersion } from './scripts/version.ts'

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'app-version',
      transformIndexHtml: () => {
        const version = appVersion()
        return version ? [{ tag: 'meta', attrs: { name: 'app-version', content: version }, injectTo: 'head' as const }] : []
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'favicon.svg', 'icons/*.png', 'licenses/*.txt'],
      manifest: {
        id: './',
        name: 'SpiderArcade: Paciência Spider',
        short_name: 'SpiderArcade',
        description: 'Paciência Spider retrô arcade. Clássico, desafio diário e Arcade, tudo offline.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#151329',
        theme_color: '#151329',
        categories: ['games', 'entertainment'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg,ico,txt}'], cleanupOutdatedCaches: true },
    }),
  ],
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
})
