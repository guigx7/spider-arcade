// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { dealTable } from '../../src/game/deck.ts'
import { solve } from '../../src/game/solver.ts'
import { verifiedSeeds } from '../../src/game/verifiedDeals.ts'
import { applyMatch, emptyLedger, mergeLedgers, readLedger, xpCeiling, type SolitaireMatch } from '../../src/modes/ledger.ts'
import type { SyncReply, TicketReply, User } from '../../src/services/protocol.ts'
import { createApp } from '../app.ts'
import type { Db } from '../db.ts'
import { localDb } from '../local.ts'
import type { Mail } from '../mail.ts'
import { checkPassword, hashPassword } from '../secrets.ts'

const SITE = 'https://jogo.test'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile Safari/604.1'
const PASSWORD = 'teia-de-prata'

let db: Db
let app: (r: Request) => Promise<Response>
const mails: Mail[] = []
let googleClaims: Record<string, unknown> = {}

/** Um navegador de mentira: guarda os cookies entre pedidos. */
function browser(agent = MAC, ip = '1.1.1.1') {
  const jar = new Map<string, string>()
  const go = async (path: string, init: RequestInit = {}) => {
    const reply = await app(new Request(`${SITE}/api/${path}`, {
      ...init, headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'user-agent': agent, 'x-real-ip': ip, origin: SITE, 'content-type': 'application/json', ...init.headers },
    }))
    for (const c of reply.headers.getSetCookie()) {
      const [pair = ''] = c.split(';')
      const i = pair.indexOf('=')
      if (c.includes('Max-Age=0')) jar.delete(pair.slice(0, i))
      else jar.set(pair.slice(0, i), pair.slice(i + 1))
    }
    return reply
  }
  return {
    jar, go,
    async post<T = Record<string, unknown>>(path: string, body: object = {}, headers = {}): Promise<{ status: number; body: T }> {
      const reply = await go(path, { method: 'POST', body: JSON.stringify(body), headers })
      return { status: reply.status, body: (await reply.json()) as T }
    },
    get: async <T,>(path: string) => (await (await go(path)).json()) as T,
  }
}
const lastMail = (to: string) => mails.findLast((m) => m.to === to)
const codeFor = (to: string) => /\d{3} \d{3}/.exec(lastMail(to)?.subject ?? '')?.[0] ?? ''
async function signup(email: string, b = browser()) {
  const t = await b.post<TicketReply>('auth/signup', { email, name: 'Aranha', password: PASSWORD })
  const r = await b.post<{ user: User }>('auth/verify', { ticket: t.body.ticket, code: codeFor(email) })
  expect(r.status).toBe(200)
  return b
}

const KNOWN = { classic: 0, daily: 0, arcade: 0 }
let win: SolitaireMatch
function winningMatch(id: string): SolitaireMatch { return { ...win, id, at: Date.now() } }

beforeAll(async () => {
  db = await localDb()
  app = createApp({
    db, site: SITE, quiet: 0, google: { id: 'cliente', secret: 'segredo' }, mail: (m) => { mails.push(m); return Promise.resolve() },
    fetch: () => Promise.resolve(Response.json({ id_token: `x.${Buffer.from(JSON.stringify(googleClaims)).toString('base64url')}.y` })),
  })
  const seed = verifiedSeeds(1)[0] ?? ''
  const actions = solve(dealTable(seed, 1), { nodes: 2000, keep: 100 })
  if (!actions) throw new Error('sem solução')
  const now = new Date()
  win = {
    kind: 'classic', id: 'v', at: now.getTime(), day: now.toISOString().slice(0, 10), hour: 14, suits: 1, hints: 0, undos: 0,
    result: { won: true, score: 999_999, time: 400_000, moves: 1, runs: 8, splits: [] }, log: { seed, actions, cursor: actions.length },
  }
}, 60_000)

describe('conta por e-mail', () => {
  it('só nasce depois do código e abre a sessão', async () => {
    const b = browser()
    const t = await b.post<TicketReply>('auth/signup', { email: ' Ana@Teste.com ', name: '  Ana   Teia ', password: PASSWORD })
    expect(t.status).toBe(200)
    expect(await db.query("select 1 from spdr_users where email = 'ana@teste.com'")).toHaveLength(0)
    const [ticket] = await db.query<{ row: string }>("select row_to_json(t)::text as row from spdr_tickets t where email = 'ana@teste.com'")
    expect(ticket?.row).not.toContain(codeFor('ana@teste.com').replace(' ', ''))
    expect(ticket?.row).not.toContain(PASSWORD)

    expect((await b.post('auth/verify', { ticket: t.body.ticket, code: '000000x' })).status).toBe(400)
    const ok = await b.post<{ user: User }>('auth/verify', { ticket: t.body.ticket, code: codeFor('ana@teste.com') })
    expect(ok.body.user).toMatchObject({ name: 'Ana Teia', email: 'ana@teste.com', avatar: 'ametista' })
    expect(await b.get('me')).toMatchObject({ ready: true, google: true, user: { name: 'Ana Teia' } })
    expect(lastMail('ana@teste.com')?.subject).toBe('Sua teia começa aqui')
    const [session] = await db.query<{ token_hash: string }>('select token_hash from spdr_sessions')
    expect(session?.token_hash).not.toBe(b.jar.get('__Host-spdr'))
    expect((await b.post('auth/signup', { email: 'ana@teste.com', name: 'Outra', password: PASSWORD })).status).toBe(409)
  })

  it('trava o código depois de cinco erros', async () => {
    const b = browser()
    const t = await b.post<TicketReply>('auth/signup', { email: 'erro@teste.com', name: 'Erro', password: PASSWORD })
    const good = codeFor('erro@teste.com')
    const bad = good === '111 111' ? '222222' : '111111'
    for (let i = 0; i < 5; i++) expect((await b.post('auth/verify', { ticket: t.body.ticket, code: bad })).status).toBe(400)
    expect((await b.post('auth/verify', { ticket: t.body.ticket, code: good })).status).toBe(410)
  })

  it('segura quem pede outro código cedo demais', async () => {
    const b = browser()
    const t = await b.post<TicketReply>('auth/signup', { email: 'pressa@teste.com', name: 'Pressa', password: PASSWORD })
    expect((await b.post('auth/resend', { ticket: t.body.ticket })).status).toBe(429)
    await db.query("update spdr_tickets set sent_at = now() - interval '2 minutes' where email = 'pressa@teste.com'")
    const old = codeFor('pressa@teste.com')
    expect((await b.post('auth/resend', { ticket: t.body.ticket })).status).toBe(200)
    if (old !== codeFor('pressa@teste.com')) expect((await b.post('auth/verify', { ticket: t.body.ticket, code: old })).status).toBe(400)
  })

  it('entra, avisa de aparelho novo e não conta quem tem conta', async () => {
    await signup('bia@teste.com')
    const phone = browser(PHONE, '2.2.2.2')
    const wrong = await phone.post('auth/login', { email: 'bia@teste.com', password: 'senha-errada' })
    const nobody = await phone.post('auth/login', { email: 'ninguem@teste.com', password: 'senha-errada' })
    expect(wrong).toEqual(nobody)
    expect((await phone.post('auth/login', { email: 'bia@teste.com', password: PASSWORD })).status).toBe(200)
    expect(lastMail('bia@teste.com')?.subject).toBe('Entraram na sua conta em outro aparelho')
    expect(lastMail('bia@teste.com')?.text).toContain('Safari no iPhone')
    const count = mails.length
    await phone.post('auth/logout')
    await phone.post('auth/login', { email: 'bia@teste.com', password: PASSWORD })
    expect(mails).toHaveLength(count)
    const { devices } = await phone.get<{ devices: { here: boolean; kind: string }[] }>('account/devices')
    expect(devices.map((d) => [d.here, d.kind])).toEqual([[true, 'cel'], [false, 'pc']])
  })

  it('freia tentativas de senha', async () => {
    await signup('forca@teste.com')
    const b = browser(MAC, '3.3.3.3')
    let status = 0
    for (let i = 0; i < 11; i++) status = (await b.post('auth/login', { email: 'forca@teste.com', password: 'nada-disso' })).status
    expect(status).toBe(429)
  }, 20_000)

  it('troca a senha pelo link uma vez só e tira os outros aparelhos', async () => {
    const pc = await signup('caio@teste.com')
    const other = browser(PHONE, '4.4.4.4')
    const before = mails.length
    expect((await other.post('auth/forgot', { email: 'ninguem@teste.com' })).body).toEqual({ ok: true })
    expect(mails).toHaveLength(before)
    await other.post('auth/forgot', { email: 'caio@teste.com' })
    const token = /#([\w-]{43})/.exec(lastMail('caio@teste.com')?.text ?? '')?.[1]
    expect((await other.post('auth/reset', { token, password: 'outra-senha-boa' })).status).toBe(200)
    expect(await pc.get('me')).toMatchObject({ user: null })
    expect((await other.post('auth/reset', { token, password: 'mais-uma-senha' })).status).toBe(410)
    expect((await pc.post('auth/login', { email: 'caio@teste.com', password: PASSWORD })).status).toBe(401)
    expect((await pc.post('auth/login', { email: 'caio@teste.com', password: 'outra-senha-boa' })).status).toBe(200)
  })

  it('troca o e-mail com código, avisa o antigo e exclui a conta inteira', async () => {
    const b = await signup('dani@teste.com')
    const t = await b.post<TicketReply>('account/email', { email: 'nova@teste.com', password: PASSWORD })
    expect((await b.post('account/email/confirm', { ticket: t.body.ticket, code: codeFor('nova@teste.com') })).body).toMatchObject({ user: { email: 'nova@teste.com' } })
    expect(lastMail('dani@teste.com')?.subject).toBe('O e-mail da sua conta mudou')
    const d = await b.post<TicketReply>('account/delete/start')
    // O código de uma pessoa não serve para outra.
    const stranger = await signup('intruso@teste.com')
    expect((await stranger.post('account/delete', { ticket: d.body.ticket, code: codeFor('nova@teste.com') })).status).toBe(410)
    expect((await b.post('account/delete', { ticket: d.body.ticket, code: codeFor('nova@teste.com') })).status).toBe(200)
    expect(await db.query("select 1 from spdr_users where email = 'nova@teste.com'")).toHaveLength(0)
    expect(await b.get('me')).toMatchObject({ user: null })
  })

  it('recusa outra origem, pedido sem sessão e corpo estranho', async () => {
    const b = await signup('elo@teste.com')
    expect((await b.post('account/delete/start', {}, { origin: 'https://golpe.test' })).status).toBe(403)
    expect((await b.go('auth/logout', { method: 'POST', body: '{}', headers: { origin: '' } })).status).toBe(403)
    expect((await browser().post('sync', {})).status).toBe(401)
    expect((await b.go('auth/login', { method: 'POST', body: 'oi' })).status).toBe(400)
    expect((await b.go('constructor')).status).toBe(404)
    expect((await b.post('account/profile', { name: 'Elo', avatar: 'ambar', title: null })).status).toBe(400)
    expect((await b.post('account/profile', { name: 'Elo Novo', avatar: 'ametista', title: 'Filhote' })).body).toMatchObject({ user: { name: 'Elo Novo' } })
  })
})

describe('Google', () => {
  const start = async (b: ReturnType<typeof browser>, claims: Record<string, unknown>, path = 'auth/google') => {
    const to = new URL((await b.go(path)).headers.get('location') ?? '')
    googleClaims = { iss: 'https://accounts.google.com', aud: 'cliente', exp: Date.now() / 1000 + 600, nonce: to.searchParams.get('nonce'), email_verified: true, ...claims }
    return to.searchParams.get('state') ?? ''
  }
  const back = async (b: ReturnType<typeof browser>, state: string) => (await b.go(`auth/google/callback?code=abc&state=${state}`)).headers.get('location')

  it('quem começa por outro endereço vai primeiro para o principal', async () => {
    const reply = await browser().go('auth/google', { headers: { host: 'antigo.test' } })
    expect(reply.headers.get('location')).toBe(`${SITE}/api/auth/google`)
    expect(reply.headers.getSetCookie()).toHaveLength(0)
  })

  it('cria conta, entra de novo e junta com a do mesmo e-mail', async () => {
    const b = browser()
    expect(await back(b, await start(b, { sub: 'g1', email: 'gil@teste.com', given_name: 'Gil' }))).toBe(`${SITE}/?conta=nova`)
    expect(await b.get('me')).toMatchObject({ user: { name: 'Gil', google: true, password: false } })
    expect((await b.post('account/google/unlink')).status).toBe(400)
    expect(await back(b, await start(b, { sub: 'g1', email: 'gil@teste.com' }))).toBe(`${SITE}/?conta=entrou`)
    await signup('hugo@teste.com')
    const c = browser()
    expect(await back(c, await start(c, { sub: 'g2', email: 'hugo@teste.com' }))).toBe(`${SITE}/?conta=entrou`)
    expect(await c.get('me')).toMatchObject({ user: { email: 'hugo@teste.com', google: true, password: true } })
  })

  it.each([
    ['outro cliente', { aud: 'alheio' }], ['vencido', { exp: 1 }], ['nonce trocado', { nonce: 'x' }], ['e-mail não confirmado', { email_verified: false }],
  ])('recusa token de %s', async (_n, claims) => {
    const b = browser()
    expect(await back(b, await start(b, { sub: 'g9', email: 'mal@teste.com', ...claims }))).toBe(`${SITE}/?conta=erro-google`)
    expect(await b.get('me')).toMatchObject({ user: null })
  })
  it('recusa state trocado', async () => {
    const b = browser()
    await start(b, { sub: 'g9', email: 'mal@teste.com' })
    expect(await back(b, 'outro')).toBe(`${SITE}/?conta=erro-google`)
  })
})

describe('partidas entre aparelhos', () => {
  const game = (id: string, n = 1) => ({ v: 1, kind: 'classic', savedAt: 1, config: { seed: 'a', suits: 1 }, log: { id, actions: Array(n).fill({ t: 'deal' }), cursor: n, elapsed: 5 } })
  const save = (id: string, base: number, n = 1) => ({ kind: 'classic', base, gameId: id, game: game(id, n), at: Date.now() })

  it('refaz a partida, ignora pontos inventados e não conta duas vezes', async () => {
    const b = await signup('iris@teste.com')
    const body = { matches: [winningMatch('m1')], claims: [{ id: 'trance', at: Date.now() }, { id: 'hundred', at: 1 }], rhythm: 16, saves: [], known: KNOWN }
    const first = (await b.post<SyncReply>('sync', body)).body
    expect(first.ledger.stats.classic[1]).toMatchObject({ played: 1, won: 1 })
    expect(first.ledger.stats.classic[1].bestScore).toBeLessThan(20_000)
    expect(first.ledger.achievements).toHaveProperty('first-win')
    expect(first.ledger.achievements).toHaveProperty('trance')
    expect(first.ledger.achievements).not.toHaveProperty('hundred')
    const again = (await b.post<SyncReply>('sync', body)).body
    expect(again.ledger).toEqual(first.ledger)
    expect(await db.query('select 1 from spdr_achievements a join spdr_users u on u.id = a.user_id where u.email = $1', ['iris@teste.com'])).toHaveLength(Object.keys(first.ledger.achievements).length)
  })

  it('descarta vitória sem jogadas que a provem', async () => {
    const b = await signup('joca@teste.com')
    const fake = { ...winningMatch('m2'), log: { ...win.log, actions: win.log.actions.slice(0, 5) } }
    const illegal = { ...winningMatch('m3'), log: { ...win.log, actions: [{ t: 'move', from: 0, index: 0, to: 1 }] } }
    const arcade = { kind: 'arcade', id: 'a1', at: Date.now(), day: win.day, hour: 1, seed: 's', deck: 'classic', difficulty: 'normal', won: true, round: 9, roundsWon: 9, score: 9, sequences: 1, bestSequence: 1, bestCascade: 1, time: 10, build: [] }
    const { ledger } = (await b.post<SyncReply>('sync', { matches: [fake, illegal, arcade, null, 7], claims: [], rhythm: 0, saves: [], known: KNOWN })).body
    expect(ledger.stats.classic[1]).toMatchObject({ played: 1, won: 0 })
    expect(ledger.stats.arcade.played).toBe(0)
  })

  it('leva a partida aberta para outro aparelho e aponta conflito', async () => {
    const pc = await signup('kika@teste.com')
    const phone = browser(PHONE, '5.5.5.5')
    await phone.post('auth/login', { email: 'kika@teste.com', password: PASSWORD })
    const sync = async (b: typeof pc, saves: object[], known = KNOWN, matches: object[] = []) =>
      (await b.post<SyncReply>('sync', { matches, claims: [], rhythm: 0, saves, known })).body.saves[0]

    expect(await sync(pc, [save('p1', 0)])).toMatchObject({ rev: 1, accepted: true })
    expect(await sync(phone, [])).toMatchObject({ rev: 1, gameId: 'p1', device: { kind: 'pc', mine: false } })
    expect(await sync(phone, [], { ...KNOWN, classic: 1 })).toBeUndefined()
    expect(await sync(phone, [save('p1', 1, 5)])).toMatchObject({ rev: 2, accepted: true })
    // O computador não viu a jogada do celular: recebe a de lá, sem apagar nada.
    expect(await sync(pc, [save('p1', 1, 2)])).toMatchObject({ rev: 2, accepted: false, device: { mine: false, name: 'Safari no iPhone' } })
    expect(await sync(pc, [save('p1', 2, 2)])).toMatchObject({ rev: 3, accepted: true })

    // Acabou no celular: some do computador, mesmo que ele mande de novo.
    const done = { ...winningMatch('p1') }
    expect(await sync(phone, [], KNOWN, [done])).toMatchObject({ game: null })
    expect(await sync(pc, [save('p1', 3, 3)])).toMatchObject({ game: null, accepted: false })
  })

  it('importa o progresso do visitante uma vez, com teto', async () => {
    const b = await signup('leo@teste.com')
    const guest = applyMatch(emptyLedger(), winningMatch('v1')).ledger
    const cheat = { ...guest, xp: 9_000_000 }
    const one = (await b.post<{ ledger: { xp: number } }>('import', { id: 'pacote-123', ledger: cheat })).body.ledger
    expect(one.xp).toBe(xpCeiling(guest))
    expect((await b.post<{ ledger: { xp: number } }>('import', { id: 'pacote-123', ledger: cheat })).body.ledger.xp).toBe(one.xp)
  })
})

describe('peças', () => {
  it('confere senha só com a certa', async () => {
    const hash = await hashPassword('aranha-çã')
    expect(await checkPassword('aranha-çã', hash)).toBe(true)
    expect(await checkPassword('aranha', hash)).toBe(false)
    expect(await checkPassword('aranha', null)).toBe(false)
  })
  it('junta duas cadernetas sem pagar conquista em dobro e sobrevive à gravação', () => {
    const a = applyMatch(emptyLedger(), winningMatch('x')).ledger
    const b = applyMatch(emptyLedger(), winningMatch('y')).ledger
    const both = mergeLedgers(a, b)
    expect(both.stats.classic[1].won).toBe(2)
    expect(both.xp).toBeLessThan(a.xp + b.xp)
    expect(readLedger(JSON.parse(JSON.stringify(both)))).toEqual(both)
  })
  it('escapa o nome nos e-mails', async () => {
    await browser(MAC, '6.6.6.6').post('auth/signup', { email: 'mel@teste.com', name: '<b>Mel</b>', password: PASSWORD })
    expect(lastMail('mel@teste.com')?.html).not.toContain('<b>Mel')
  })
})
