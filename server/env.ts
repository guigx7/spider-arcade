import { createApp } from './app.ts'
import { connect } from './db.ts'
import { resendMailer } from './mail.ts'

/** Monta o servidor com as variáveis de ambiente. Faltando o essencial, devolve null e o jogo segue sem contas. */
export function appFromEnv(env: NodeJS.ProcessEnv): ((request: Request) => Promise<Response>) | null {
  const { DATABASE_URL, DATABASE_CA, RESEND_API_KEY, MAIL_FROM, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env
  // Aceita o endereço com ou sem "https://"; em branco, vale o domínio de produção da Vercel.
  const host = (env['APP_URL'] || env['VERCEL_PROJECT_PRODUCTION_URL'] || '').trim().replace(/\/+$/, '')
  const site = !host || /^https?:\/\//.test(host) ? host : `https://${host}`
  if (!DATABASE_URL || !RESEND_API_KEY || !MAIL_FROM || !site) return null
  return createApp({
    db: connect(DATABASE_URL, DATABASE_CA?.replaceAll('\\n', '\n')), mail: resendMailer(RESEND_API_KEY, MAIL_FROM), site,
    google: GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET ? { id: GOOGLE_CLIENT_ID, secret: GOOGLE_CLIENT_SECRET } : null,
  })
}

/** Resposta de quando as contas ainda não estão configuradas. */
export const offline = (request: Request): Response => (new URL(request.url).pathname.endsWith('/me')
  ? Response.json({ ready: false, google: false, user: null })
  : Response.json({ error: 'As contas ainda não estão ligadas.' }, { status: 503 }))
