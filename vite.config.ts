import type { IncomingMessage, ServerResponse } from 'node:http'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import type * as DevServer from './server/dev.ts'
import type * as NodeServer from './server/node.ts'
import { appVersion } from './scripts/version.ts'

/** Serve /api no servidor local, com um banco só desta máquina. */
const api = (): Plugin => ({
  name: 'spdr-api',
  apply: 'serve',
  configureServer(server) {
    // O banco local abre uma vez só: guarda entre recargas do código.
    let ready: Promise<(req: IncomingMessage, res: ServerResponse) => Promise<void>> | null = null
    server.middlewares.use((req, res, next) => {
      if (!/^\/api(\/|$|\?)/.test(req.url ?? '')) { next(); return }
      ready ??= (async () => {
        const { devApp } = (await server.ssrLoadModule('/server/dev.ts')) as typeof DevServer
        const { toNode } = (await server.ssrLoadModule('/server/node.ts')) as typeof NodeServer
        return toNode(await devApp(`http://${req.headers.host ?? 'localhost'}`, { ...loadEnv('development', process.cwd(), ''), ...process.env }))
      })()
      ready.then((handle) => handle(req, res)).catch(next)
    })
  },
})

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'app-version',
      transformIndexHtml: async () => {
        const version = await appVersion()
        return version ? [{ tag: 'meta', attrs: { name: 'app-version', content: version }, injectTo: 'head' as const }] : []
      },
    },
    api(),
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
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg,ico,txt}'], globIgnores: ['email/**'], navigateFallbackDenylist: [/^\/api\//], cleanupOutdatedCaches: true },
    }),
  ],
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'] },
})
