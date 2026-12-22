import { mkdir } from 'node:fs/promises'
import { createApp } from './app.ts'
import { appFromEnv } from './env.ts'
import { fileMailer, localDb } from './local.ts'

/** Servidor de desenvolvimento: banco e e-mails em .data/. O banco real só entra com SPDR_DEV_DB=real. */
export async function devApp(site: string, env: NodeJS.ProcessEnv): Promise<(request: Request) => Promise<Response>> {
  if (env['SPDR_DEV_DB'] === 'real') {
    const app = appFromEnv({ ...env, APP_URL: site })
    if (!app) throw new Error('SPDR_DEV_DB=real pede DATABASE_URL, RESEND_API_KEY e MAIL_FROM no .env.local')
    return app
  }
  await mkdir('.data/db', { recursive: true })
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = env
  return createApp({ db: await localDb('.data/db'), mail: fileMailer('.data/mail'), site, google: id && secret ? { id, secret } : null })
}
