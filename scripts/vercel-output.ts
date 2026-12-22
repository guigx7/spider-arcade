import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { build } from 'vite'

/**
 * Monta a saída da Vercel (Build Output API): o jogo pronto em static/ e o
 * servidor das contas numa função só, já empacotado. Fora da Vercel, não roda.
 */
if (!process.env['VERCEL']) process.exit(0)
const out = '.vercel/output'
const fn = `${out}/functions/api.func`
await rm(out, { recursive: true, force: true })
await mkdir(fn, { recursive: true })
await cp('dist', `${out}/static`, { recursive: true })
await build({
  configFile: false, logLevel: 'warn', publicDir: false,
  ssr: { noExternal: true, target: 'node' },
  build: { ssr: 'server/index.ts', outDir: fn, emptyOutDir: true, target: 'node22', minify: false, rolldownOptions: { external: ['pg-native', 'cloudflare:sockets'], output: { entryFileNames: 'index.mjs' } } },
})
await writeFile(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }))
await writeFile(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/api/(.*)$', dest: '/api?rota=$1' },
    { handle: 'filesystem' },
  ],
}))
console.log('Saída da Vercel pronta.')
