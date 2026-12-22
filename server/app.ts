import { emptyLedger, readLedger } from '../src/modes/ledger.ts'
import { avatarOpen, isAvatar, titlesOpen, type AvatarId } from '../src/modes/prizes.ts'
import { levelOf } from '../src/modes/progress.ts'
import { NAME_MAX, PASSWORD_MAX, PASSWORD_MIN, type DeviceInfo, type Me, type TicketReply, type User } from '../src/services/protocol.ts'
import type { Db, Sql } from './db.ts'
import { importProgress, sync, type Player } from './game.ts'
import { cookie, deviceOf, json, Oops, readBody, readCookies, text } from './http.ts'
import { changedMail, codeMail, deviceMail, movedMail, resetMail, welcomeMail, type Mail, type Mailer } from './mail.ts'
import { checkPassword, codeDigest, digest, hashPassword, newCode, newToken, same } from './secrets.ts'

export interface Google { readonly id: string; readonly secret: string }
export interface Env {
  readonly db: Db
  readonly mail: Mailer
  /** Endereço público do jogo, sem barra no fim. Nunca sai do pedido: links de e-mail dependem dele. */
  readonly site: string
  readonly google: Google | null
  readonly fetch?: typeof fetch
  /** Tempo mínimo de resposta de "Esqueci minha senha", para a demora não contar quem tem conta. */
  readonly quiet?: number
}

interface UserRow {
  readonly id: string; readonly email: string; readonly name: string; readonly password_hash: string | null; readonly password_at: Date | null
  readonly google_sub: string | null; readonly avatar: string; readonly title: string | null; readonly created_at: Date
}
interface SessionRow { readonly id: string; readonly user_id: string; readonly device_id: string; readonly device_name: string; readonly device_kind: 'pc' | 'cel'; readonly seen_at: Date }
interface TicketRow { readonly id: string; readonly purpose: string; readonly user_id: string | null; readonly email: string; readonly code_hash: string | null; readonly payload: Record<string, unknown>; readonly attempts: number; readonly sent_at: Date }

const DAY = 86_400
const SESSION_DAYS = 90
const CODE_MINUTES = 15
const RESET_MINUTES = 30
const RESEND_WAIT = 60
const MAX_TRIES = 5

const publicUser = (u: UserRow): User => ({
  id: u.id, name: u.name, email: u.email, avatar: isAvatar(u.avatar) ? u.avatar : 'ametista', title: u.title, google: u.google_sub !== null,
  password: u.password_hash !== null, passwordAt: u.password_at ? new Date(u.password_at).getTime() : null, createdAt: new Date(u.created_at).getTime(),
})

function readEmail(v: unknown): string {
  const email = text(v).trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) throw new Oops(400, 'Confira o e-mail: falta alguma coisa.', { field: 'email' })
  return email
}
const cleanName = (v: unknown): string => text(v).normalize('NFC').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()
function readName(v: unknown): string {
  const name = cleanName(v)
  if (name.length === 0) throw new Oops(400, 'Escolha um nome.', { field: 'name' })
  if ([...name].length > NAME_MAX) throw new Oops(400, `O nome vai até ${NAME_MAX} letras.`, { field: 'name' })
  return name
}
function readPassword(v: unknown): string {
  const password = text(v)
  if (password.length < PASSWORD_MIN) throw new Oops(400, `Use ${PASSWORD_MIN} caracteres ou mais.`, { field: 'password' })
  if (password.length > PASSWORD_MAX) throw new Oops(400, `A senha vai até ${PASSWORD_MAX} caracteres.`, { field: 'password' })
  return password
}
/** Erro do Postgres por valor repetido. */
const isTaken = (e: unknown): boolean => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '23505'

export function createApp(env: Env): (request: Request) => Promise<Response> {
  const { db, site } = env
  const secure = site.startsWith('https:')
  const [SESSION, DEVICE, OAUTH] = secure ? ['__Host-spdr', '__Host-spdr-aparelho', '__Host-spdr-google'] : ['spdr', 'spdr-aparelho', 'spdr-google']
  const send = (mail: Omit<Mail, 'key'>, key: string) => env.mail({ ...mail, key })
  /** Aviso que não pode impedir a ação que já aconteceu. */
  const sendQuietly = async (mail: Omit<Mail, 'key'>, key: string) => {
    try { await send(mail, key) } catch (e) { console.error('E-mail não enviado:', e instanceof Error ? e.message : e) }
  }

  /* ---------- Freios ---------- */

  const limit = async (key: string, max: number, seconds: number): Promise<void> => {
    const [row] = await db.query<{ hits: number; left: number }>(
      `insert into spdr_limits (key, hits, reset_at) values ($1, 1, now() + make_interval(secs => $2))
       on conflict (key) do update set hits = case when spdr_limits.reset_at < now() then 1 else spdr_limits.hits + 1 end,
         reset_at = case when spdr_limits.reset_at < now() then excluded.reset_at else spdr_limits.reset_at end
       returning hits, ceil(extract(epoch from reset_at - now()))::int as left`,
      [digest(key), seconds],
    )
    if (row && row.hits > max) {
      const minutes = Math.max(1, Math.ceil(row.left / 60))
      throw new Oops(429, `Muitas tentativas. Espere ${minutes === 1 ? '1 minuto' : `${minutes} minutos`} e tente de novo.`, { wait: row.left })
    }
  }
  const ipOf = (request: Request) => request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'

  /* ---------- Sessão ---------- */

  const current = async (request: Request): Promise<{ user: UserRow; session: SessionRow } | null> => {
    const token = readCookies(request).get(SESSION)
    if (!token) return null
    const [session] = await db.query<SessionRow>('select * from spdr_sessions where token_hash = $1 and revoked_at is null and expires_at > now()', [digest(token)])
    if (!session) return null
    const [user] = await db.query<UserRow>('select * from spdr_users where id = $1', [session.user_id])
    if (!user) return null
    if (Date.now() - new Date(session.seen_at).getTime() > 60_000) await db.query('update spdr_sessions set seen_at = now() where id = $1', [session.id])
    return { user, session }
  }
  const need = async (request: Request) => {
    const found = await current(request)
    if (!found) throw new Oops(401, 'Entre na sua conta de novo.')
    return found
  }

  /** Abre a sessão neste aparelho e devolve os cookies. */
  const enter = async (request: Request, user: UserRow, headers: Headers, fresh = false): Promise<void> => {
    const device = deviceOf(request.headers.get('user-agent') ?? '')
    const known = readCookies(request).get(DEVICE)
    const deviceId = known && /^[\w-]{43}$/.test(known) ? known : newToken()
    const token = newToken()
    const id = digest(deviceId)
    const seen = await db.query('select 1 from spdr_sessions where user_id = $1 and device_id = $2 limit 1', [user.id, id])
    // Entrar de novo no mesmo aparelho troca a sessão antiga, não soma outra.
    await db.query('update spdr_sessions set revoked_at = now() where user_id = $1 and device_id = $2 and revoked_at is null', [user.id, id])
    await db.query(
      `insert into spdr_sessions (user_id, token_hash, device_id, device_name, device_kind, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(days => ${SESSION_DAYS}))`,
      [user.id, digest(token), id, device.name, device.kind],
    )
    headers.append('set-cookie', cookie(SESSION, token, SESSION_DAYS * DAY, secure))
    headers.append('set-cookie', cookie(DEVICE, deviceId, 400 * DAY, secure))
    if (!fresh && seen.length === 0) await sendQuietly(deviceMail(site, user.email, device.name, new Date()), `aparelho-${digest(token)}`)
  }
  const revokeAll = (sql: Sql, userId: string, except: string | null) =>
    sql.query('update spdr_sessions set revoked_at = now() where user_id = $1 and revoked_at is null and ($2::uuid is null or id <> $2::uuid)', [userId, except])

  const createUser = async (sql: Sql, u: { email: string; name: string; passwordHash: string | null; googleSub: string | null }): Promise<UserRow> => {
    const [user] = await sql.query<UserRow>(
      'insert into spdr_users (email, name, password_hash, password_at, google_sub) values ($1, $2, $3, case when $3::text is null then null else now() end, $4) returning *',
      [u.email, u.name, u.passwordHash, u.googleSub],
    )
    if (!user) throw new Error('usuário não criado')
    await sql.query('insert into spdr_progress (user_id, ledger) values ($1, $2::jsonb)', [user.id, JSON.stringify(emptyLedger())])
    return user
  }

  /* ---------- Códigos ---------- */

  const openTicket = async (purpose: 'signup' | 'email' | 'delete', t: { userId: string | null; email: string; name: string; payload?: object }): Promise<TicketReply> => {
    const ticket = newToken()
    const code = newCode()
    // Códigos e freios vencidos saem no caminho.
    await db.query("delete from spdr_tickets where expires_at < now() - interval '1 day'")
    await db.query("delete from spdr_limits where reset_at < now() - interval '1 day'")
    await db.query(
      `insert into spdr_tickets (purpose, user_id, email, ticket_hash, code_hash, payload, expires_at) values ($1, $2, $3, $4, $5, $6::jsonb, now() + make_interval(mins => ${CODE_MINUTES}))`,
      [purpose, t.userId, t.email, digest(ticket), codeDigest(ticket, code), JSON.stringify({ ...t.payload, name: t.name })],
    )
    await mailCode(purpose, t.email, t.name, ticket, code)
    return { ticket, email: t.email, wait: RESEND_WAIT }
  }
  const mailCode = async (purpose: 'signup' | 'email' | 'delete', email: string, name: string, ticket: string, code: string) => {
    try {
      await send(codeMail(site, email, name, code, purpose), `codigo-${codeDigest(ticket, code)}`)
    } catch (e) {
      console.error('Código não enviado:', e instanceof Error ? e.message : e)
      throw new Oops(502, 'O e-mail não saiu agora. Tente de novo em um minuto.')
    }
  }
  /** Confere o código e gasta o pedido. Cinco erros e ele não vale mais. */
  const redeem = async (purpose: string, body: Record<string, unknown>, userId: string | null): Promise<TicketRow> => {
    const ticket = text(body['ticket'])
    const code = text(body['code']).replace(/\D/g, '')
    const [row] = await db.query<TicketRow>(
      `update spdr_tickets set attempts = attempts + 1 where ticket_hash = $1 and purpose = $2 and expires_at > now() and attempts < ${MAX_TRIES}
       and user_id is not distinct from $3::uuid returning *`,
      [digest(ticket), purpose, userId],
    )
    if (!row) throw new Oops(410, 'Esse código não vale mais. Peça outro.', { field: 'expired' })
    if (!same(row.code_hash ?? '', codeDigest(ticket, code))) {
      const left = MAX_TRIES - row.attempts
      throw new Oops(400, left > 0 ? 'O código não confere. Veja o e-mail mais recente.' : 'O código não confere e as tentativas acabaram. Peça outro.', { field: left > 0 ? 'code' : 'expired' })
    }
    const used = await db.query('delete from spdr_tickets where id = $1 returning id', [row.id])
    if (used.length === 0) throw new Oops(410, 'Esse código já foi usado.', { field: 'expired' })
    return row
  }

  /* ---------- Google ---------- */

  const googleStart = async (request: Request): Promise<Response> => {
    if (!env.google) throw new Oops(503, 'A entrada com o Google ainda não está ligada.')
    const link = new URL(request.url).searchParams.get('ligar') === '1'
    // O Google devolve sempre para o endereço principal: quem começou em outro vai para lá antes, senão o cookie não volta junto.
    const host = request.headers.get('host')
    if (host && host !== new URL(site).host) return new Response(null, { status: 302, headers: { location: `${site}/api/auth/google${link ? '?ligar=1' : ''}`, 'cache-control': 'no-store' } })
    const [state, verifier, nonce] = [newToken(), newToken(), newToken()]
    const to = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    to.search = new URLSearchParams({
      client_id: env.google.id, redirect_uri: `${site}/api/auth/google/callback`, response_type: 'code', scope: 'openid email profile',
      state, nonce, code_challenge: digest(verifier), code_challenge_method: 'S256', prompt: 'select_account',
    }).toString()
    return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store', 'set-cookie': cookie(OAUTH, [state, verifier, nonce, link ? '1' : '0'].join('.'), 600, secure) } })
  }

  const googleBack = async (request: Request): Promise<Response> => {
    const headers = new Headers({ 'cache-control': 'no-store' })
    headers.append('set-cookie', cookie(OAUTH, '', 0, secure))
    const go = (where: string) => { headers.set('location', `${site}/?conta=${where}`); return new Response(null, { status: 302, headers }) }
    const url = new URL(request.url)
    const [state, verifier, nonce, link] = (readCookies(request).get(OAUTH) ?? '').split('.')
    const code = url.searchParams.get('code')
    if (!env.google || !state || !verifier || !nonce || !code || !same(state, url.searchParams.get('state') ?? '')) return go(url.searchParams.get('error') === 'access_denied' ? 'entrar' : 'erro-google')
    try {
      const reply = await (env.fetch ?? fetch)('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
        body: new URLSearchParams({ client_id: env.google.id, client_secret: env.google.secret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: `${site}/api/auth/google/callback` }),
      })
      const { id_token: idToken } = (await reply.json()) as { id_token?: string }
      // O token veio direto do Google por TLS: basta conferir para quem e para quando ele é.
      const claims = JSON.parse(Buffer.from(idToken?.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>
      const good = ['https://accounts.google.com', 'accounts.google.com'].includes(text(claims['iss'])) && claims['aud'] === env.google.id
        && Number(claims['exp']) * 1000 > Date.now() && same(text(claims['nonce']), nonce) && claims['email_verified'] === true
      const sub = text(claims['sub'])
      if (!good || !sub) return go('erro-google')
      const email = readEmail(claims['email'])

      if (link === '1') {
        const me = await current(request)
        if (!me) return go('entrar')
        try {
          await db.query('update spdr_users set google_sub = $2 where id = $1', [me.user.id, sub])
        } catch (e) {
          if (isTaken(e)) return go('google-em-uso')
          throw e
        }
        return go('google-ligado')
      }

      const [bySub] = await db.query<UserRow>('select * from spdr_users where google_sub = $1', [sub])
      if (bySub) { await enter(request, bySub, headers); return go('entrou') }
      // Mesmo e-mail, já confirmado dos dois lados: é a mesma pessoa.
      const [byEmail] = await db.query<UserRow>('update spdr_users set google_sub = $2 where email = $1 and google_sub is null returning *', [email, sub])
      if (byEmail) { await enter(request, byEmail, headers); return go('entrou') }
      const [other] = await db.query('select 1 from spdr_users where email = $1', [email])
      if (other) return go('google-em-uso')
      const name = [...cleanName(claims['given_name'] ?? claims['name'])].slice(0, NAME_MAX).join('') || 'Jogador'
      const user = await db.tx((sql) => createUser(sql, { email, name, passwordHash: null, googleSub: sub }))
      await enter(request, user, headers, true)
      await sendQuietly(welcomeMail(site, email, name), `boas-vindas-${user.id}`)
      return go('nova')
    } catch (e) {
      console.error('Google:', e instanceof Error ? e.message : e)
      return go('erro-google')
    }
  }

  /* ---------- Rotas ---------- */

  type Handler = (request: Request, body: Record<string, unknown>, headers: Headers) => Promise<unknown>
  const post: Record<string, Handler> = {
    async 'auth/signup'(request, body) {
      const email = readEmail(body['email'])
      const name = readName(body['name'])
      const password = readPassword(body['password'])
      await limit(`signup:ip:${ipOf(request)}`, 20, 3600)
      await limit(`signup:${email}`, 6, 3600)
      const taken = await db.query('select 1 from spdr_users where email = $1', [email])
      if (taken.length > 0) throw new Oops(409, 'Este e-mail já tem conta. Entre com ele ou crie outra senha.', { field: 'email' })
      // A conta só nasce quando o código confere: ninguém reserva o e-mail de outra pessoa.
      return openTicket('signup', { userId: null, email, name, payload: { password: await hashPassword(password) } })
    },
    async 'auth/verify'(request, body, headers) {
      const row = await redeem('signup', body, null)
      try {
        const user = await db.tx((sql) => createUser(sql, { email: row.email, name: text(row.payload['name']), passwordHash: text(row.payload['password']), googleSub: null }))
        await enter(request, user, headers, true)
        await sendQuietly(welcomeMail(site, user.email, user.name), `boas-vindas-${user.id}`)
        return { user: publicUser(user) }
      } catch (e) {
        if (isTaken(e)) throw new Oops(409, 'Este e-mail já tem conta. Entre com ele.', { field: 'expired' })
        throw e
      }
    },
    /** Manda outro código para o mesmo pedido; o anterior deixa de valer. */
    async 'auth/resend'(request, body) {
      await limit(`resend:ip:${ipOf(request)}`, 20, 3600)
      const ticket = text(body['ticket'])
      const [row] = await db.query<TicketRow>("select * from spdr_tickets where ticket_hash = $1 and purpose <> 'reset' and expires_at > now() - interval '1 hour'", [digest(ticket)])
      if (!row) throw new Oops(410, 'Esse pedido venceu. Comece de novo.', { field: 'gone' })
      const wait = RESEND_WAIT - Math.floor((Date.now() - new Date(row.sent_at).getTime()) / 1000)
      if (wait > 0) throw new Oops(429, `Dá para pedir outro em ${wait} segundos.`, { wait })
      await limit(`resend:${row.email}`, 6, 3600)
      const code = newCode()
      await db.query(`update spdr_tickets set code_hash = $2, attempts = 0, sent_at = now(), expires_at = now() + make_interval(mins => ${CODE_MINUTES}) where id = $1`, [row.id, codeDigest(ticket, code)])
      await mailCode(row.purpose as 'signup', row.email, text(row.payload['name']), ticket, code)
      return { ticket, email: row.email, wait: RESEND_WAIT } satisfies TicketReply
    },
    async 'auth/login'(request, body, headers) {
      const email = readEmail(body['email'])
      const password = text(body['password']).slice(0, PASSWORD_MAX)
      await limit(`login:ip:${ipOf(request)}`, 40, 900)
      await limit(`login:${email}`, 10, 900)
      const [user] = await db.query<UserRow>('select * from spdr_users where email = $1', [email])
      if (!(await checkPassword(password, user?.password_hash ?? null)) || !user) throw new Oops(401, 'E-mail ou senha não conferem.', { field: 'password' })
      await enter(request, user, headers)
      return { user: publicUser(user) }
    },
    async 'auth/forgot'(request, body) {
      const email = readEmail(body['email'])
      await limit(`forgot:ip:${ipOf(request)}`, 15, 3600)
      await limit(`forgot:${email}`, 4, 3600)
      const work = async () => {
        const [user] = await db.query<UserRow>('select * from spdr_users where email = $1', [email])
        if (!user) return
        const token = newToken()
        await db.query("delete from spdr_tickets where user_id = $1 and purpose = 'reset'", [user.id])
        await db.query(`insert into spdr_tickets (purpose, user_id, email, ticket_hash, expires_at) values ('reset', $1, $2, $3, now() + make_interval(mins => ${RESET_MINUTES}))`, [user.id, email, digest(token)])
        await sendQuietly(resetMail(site, email, token), `senha-${digest(token)}`)
      }
      await Promise.all([work(), new Promise((r) => setTimeout(r, env.quiet ?? 1200))])
      return { ok: true }
    },
    async 'auth/reset'(request, body, headers) {
      await limit(`reset:ip:${ipOf(request)}`, 20, 3600)
      const hash = await hashPassword(readPassword(body['password']))
      const user = await db.tx(async (sql) => {
        const [ticket] = await sql.query<TicketRow>("delete from spdr_tickets where ticket_hash = $1 and purpose = 'reset' and expires_at > now() returning *", [digest(text(body['token']))])
        if (!ticket) throw new Oops(410, 'Esse link venceu ou já foi usado. Peça outro.', { field: 'expired' })
        const [row] = await sql.query<UserRow>('update spdr_users set password_hash = $2, password_at = now() where id = $1 returning *', [ticket.user_id, hash])
        if (!row) throw new Oops(410, 'Essa conta não existe mais.', { field: 'expired' })
        await revokeAll(sql, row.id, null)
        return row
      })
      await enter(request, user, headers, true)
      await sendQuietly(changedMail(site, user.email, deviceOf(request.headers.get('user-agent') ?? '').name, new Date()), `trocada-${digest(text(body['token']))}`)
      return { user: publicUser(user) }
    },
    async 'auth/logout'(request, _body, headers) {
      const token = readCookies(request).get(SESSION)
      if (token) await db.query('update spdr_sessions set revoked_at = now() where token_hash = $1', [digest(token)])
      headers.append('set-cookie', cookie(SESSION, '', 0, secure))
      return { ok: true }
    },

    async 'account/profile'(request, body) {
      const { user } = await need(request)
      const name = readName(body['name'])
      const [row] = await db.query<{ ledger: unknown }>('select ledger from spdr_progress where user_id = $1', [user.id])
      const ledger = readLedger(row?.ledger)
      const { level } = levelOf(ledger.xp)
      const avatar = body['avatar'] as AvatarId
      if (!isAvatar(avatar) || !avatarOpen(avatar, level, ledger.bosses)) throw new Oops(400, 'Esse avatar ainda está bloqueado.')
      const title = body['title'] === null ? null : text(body['title'])
      if (title !== null && !titlesOpen(level).includes(title)) throw new Oops(400, 'Esse título ainda está bloqueado.')
      const [saved] = await db.query<UserRow>('update spdr_users set name = $2, avatar = $3, title = $4 where id = $1 returning *', [user.id, name, avatar, title])
      return { user: publicUser(saved ?? user) }
    },
    async 'account/password'(request, body) {
      const { user, session } = await need(request)
      await limit(`password:${user.id}`, 10, 900)
      if (!user.password_hash) throw new Oops(400, 'Sua conta ainda não tem senha. Peça o link por e-mail.')
      if (!(await checkPassword(text(body['current']).slice(0, PASSWORD_MAX), user.password_hash))) throw new Oops(400, 'A senha atual não confere.', { field: 'current' })
      const hash = await hashPassword(readPassword(body['password']))
      const saved = await db.tx(async (sql) => {
        const [row] = await sql.query<UserRow>('update spdr_users set password_hash = $2, password_at = now() where id = $1 returning *', [user.id, hash])
        await revokeAll(sql, user.id, session.id)
        await sql.query("delete from spdr_tickets where user_id = $1 and purpose = 'reset'", [user.id])
        return row ?? user
      })
      await sendQuietly(changedMail(site, user.email, session.device_name, new Date()), `trocada-${digest(hash)}`)
      return { user: publicUser(saved) }
    },
    async 'account/email'(request, body) {
      const { user } = await need(request)
      await limit(`email:${user.id}`, 6, 3600)
      const email = readEmail(body['email'])
      if (email === user.email) throw new Oops(400, 'Este já é o e-mail da sua conta.', { field: 'email' })
      if (!user.password_hash) throw new Oops(400, 'Crie uma senha antes de trocar o e-mail.', { field: 'password' })
      if (!(await checkPassword(text(body['password']).slice(0, PASSWORD_MAX), user.password_hash))) throw new Oops(400, 'A senha não confere.', { field: 'password' })
      const taken = await db.query('select 1 from spdr_users where email = $1', [email])
      if (taken.length > 0) throw new Oops(409, 'Este e-mail já é de outra conta.', { field: 'email' })
      return openTicket('email', { userId: user.id, email, name: user.name })
    },
    async 'account/email/confirm'(request, body) {
      const { user } = await need(request)
      const row = await redeem('email', body, user.id)
      try {
        const [saved] = await db.query<UserRow>('update spdr_users set email = $2 where id = $1 returning *', [user.id, row.email])
        await db.query("delete from spdr_tickets where user_id = $1 and purpose = 'reset'", [user.id])
        await sendQuietly(movedMail(site, user.email, row.email), `mudou-${row.id}`)
        return { user: publicUser(saved ?? user) }
      } catch (e) {
        if (isTaken(e)) throw new Oops(409, 'Este e-mail já é de outra conta.', { field: 'expired' })
        throw e
      }
    },
    async 'account/google/unlink'(request) {
      const { user } = await need(request)
      if (!user.password_hash) throw new Oops(400, 'Crie uma senha antes de desligar o Google: sem ela você não entra mais.')
      const [saved] = await db.query<UserRow>('update spdr_users set google_sub = null where id = $1 returning *', [user.id])
      return { user: publicUser(saved ?? user) }
    },
    async 'account/devices/remove'(request, body) {
      const { user } = await need(request)
      const id = text(body['id'])
      if (/^[\da-f-]{36}$/i.test(id)) await db.query('update spdr_sessions set revoked_at = now() where user_id = $1 and id = $2::uuid', [user.id, id])
      return { ok: true }
    },
    async 'account/delete/start'(request) {
      const { user } = await need(request)
      await limit(`delete:${user.id}`, 5, 3600)
      return openTicket('delete', { userId: user.id, email: user.email, name: user.name })
    },
    async 'account/delete'(request, body, headers) {
      const { user } = await need(request)
      await redeem('delete', body, user.id)
      // Tudo que é da conta vai junto, pelas chaves do banco.
      await db.query('delete from spdr_users where id = $1', [user.id])
      headers.append('set-cookie', cookie(SESSION, '', 0, secure))
      return { ok: true }
    },

    async 'sync'(request, body) {
      const { user, session } = await need(request)
      await limit(`sync:${user.id}`, 240, 600)
      return { ...await db.tx((sql) => sync(sql, playerOf(user, session), body, Date.now())), user: publicUser(user) }
    },
    async 'import'(request, body) {
      const { user } = await need(request)
      await limit(`import:${user.id}`, 10, 3600)
      const id = text(body['id'])
      if (!/^[\w-]{8,64}$/.test(id)) throw new Oops(400, 'Pedido em formato inválido.')
      return { ledger: await db.tx((sql) => importProgress(sql, user.id, id, body['ledger'])) }
    },
  }
  const playerOf = (user: UserRow, session: SessionRow): Player => ({ userId: user.id, device: { id: session.device_id, name: session.device_name, kind: session.device_kind } })

  const get: Record<string, (request: Request) => Promise<Response>> = {
    async 'me'(request) {
      const found = await current(request)
      return json({ ready: true, google: env.google !== null, user: found ? publicUser(found.user) : null } satisfies Me)
    },
    'auth/google': googleStart,
    'auth/google/callback': googleBack,
    async 'account/devices'(request) {
      const { user, session } = await need(request)
      const rows = await db.query<SessionRow>('select * from spdr_sessions where user_id = $1 and revoked_at is null and expires_at > now() order by seen_at desc limit 20', [user.id])
      const devices = rows.map((s): DeviceInfo => ({ id: s.id, name: s.device_name, kind: s.device_kind, here: s.id === session.id, seenAt: new Date(s.seen_at).getTime() }))
      return json({ devices: devices.toSorted((a, b) => Number(b.here) - Number(a.here)) })
    },
    async 'account/export'(request) {
      const { user } = await need(request)
      const [[progress], matches, achievements, saves, devices] = await Promise.all([
        db.query<{ ledger: unknown }>('select ledger from spdr_progress where user_id = $1', [user.id]),
        db.query('select id, kind, won, score, time_ms, xp, detail, played_at from spdr_matches where user_id = $1 order by played_at', [user.id]),
        db.query('select id, won_at from spdr_achievements where user_id = $1 order by won_at', [user.id]),
        db.query('select kind, payload, saved_at from spdr_saves where user_id = $1', [user.id]),
        db.query('select device_name, created_at, seen_at from spdr_sessions where user_id = $1 order by created_at', [user.id]),
      ])
      const reply = json({ conta: publicUser(user), progresso: progress?.ledger ?? null, conquistas: achievements, partidas: matches, abertas: saves, aparelhos: devices })
      reply.headers.set('content-disposition', 'attachment; filename="spiderarcade-meus-dados.json"')
      return reply
    },
  }

  return async (request) => {
    const headers = new Headers()
    try {
      const path = new URL(request.url).pathname.replace(/^\/api\/?/, '').replace(/\/$/, '')
      if (request.method === 'GET') {
        const handler = Object.hasOwn(get, path) ? get[path] : undefined
        if (!handler) throw new Oops(404, 'Isso não existe.')
        return await handler(request)
      }
      const handler = request.method === 'POST' && Object.hasOwn(post, path) ? post[path] : undefined
      if (!handler) throw new Oops(404, 'Isso não existe.')
      // Só o próprio jogo pode mandar: outra página não consegue forjar a origem.
      const origin = request.headers.get('origin')
      if (origin !== new URL(site).origin && origin !== `https://${request.headers.get('host') ?? ''}`) throw new Oops(403, 'Pedido recusado.')
      return json(await handler(request, await readBody(request), headers), 200, headers)
    } catch (e) {
      if (e instanceof Oops) return json({ error: e.message, ...e.extra }, e.status, headers)
      console.error('Servidor:', e instanceof Error ? e.message : e)
      return json({ error: 'Algo falhou do nosso lado. Tente de novo em instantes.' }, 500)
    }
  }
}
