import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../../server/app.ts'
import type { Mail } from '../../../server/mail.ts'
import { localDb } from '../../../server/local.ts'
import { createBot } from '../../game/bot'
import { api } from '../../services/api'
import type { TicketReply, User } from '../../services/protocol'
import { loadSession, syncMark } from '../../services/sessionStorage'
import { load, setStorageOwner } from '../../services/storage'
import { continues, guestSummary, useAccount } from '../accountStore'
import { useGame } from '../gameStore'
import { outbox } from '../outbox'
import { useProgress } from '../progressStore'
import { snapshotOf } from '../session'
import { useStats } from '../statsStore'

/** Dois aparelhos num teste só: cada um tem seu armazenamento e seus cookies. */
type Device = { store: Record<string, string>; jar: Map<string, string>; agent: string }
const make = (agent: string): Device => ({ store: {}, jar: new Map(), agent })
let device: Device
let online = true
const mails: Mail[] = []
let app: (r: Request) => Promise<Response>
const account = () => useAccount.getState()
const game = () => useGame.getState()

/** Fecha o jogo num aparelho e abre no outro. */
async function use(next: Device): Promise<void> {
  game().leave()
  if (device) device.store = Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k) ?? '']))
  localStorage.clear()
  for (const [k, v] of Object.entries(next.store)) localStorage.setItem(k, v)
  device = next
  const user = load('account') as User | null
  setStorageOwner(user?.id ?? '')
  useStats.getState().reload()
  useProgress.getState().reload()
  useAccount.setState({ user, state: 'saved', conflict: null, offer: false, waiting: outbox().matches.length })
  await account().boot()
  await account().sync()
}
function play(n: number): void {
  game().beginRound()
  const bot = createBot()
  for (let i = 0; i < n; i++) {
    const { session } = game()
    if (session?.status !== 'playing') return
    const action = bot(snapshotOf(session).table)
    if (!action || game().dispatch(action) !== null) return
  }
}
const seed = () => (load('session:classic') as { config: { seed: string } } | null)?.config.seed
const steps = () => loadSession('classic')?.session.history.cursor

beforeAll(async () => {
  app = createApp({ db: await localDb(), site: location.origin, google: null, quiet: 0, mail: (m) => { mails.push(m); return Promise.resolve() } })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (!online) throw new TypeError('sem rede')
    const headers = { ...(init.headers as Record<string, string>), cookie: [...device.jar].map(([k, v]) => `${k}=${v}`).join('; '), 'user-agent': device.agent, origin: location.origin }
    // O Request do jsdom esconde cookie e origem: vai um pedido com o mínimo que o servidor lê.
    const reply = await app({ url, method: init.method ?? 'GET', headers: new Map(Object.entries(headers)), text: () => Promise.resolve(init.body) } as unknown as Request)
    for (const c of reply.headers.getSetCookie()) {
      const [pair = ''] = c.split(';')
      const i = pair.indexOf('=')
      device.jar.set(pair.slice(0, i), pair.slice(i + 1))
    }
    return reply
  })
}, 60_000)
beforeEach(() => { online = true })

const pc = make('Mozilla/5.0 (Macintosh) Chrome/140')
const phone = make('Mozilla/5.0 (iPhone) Version/19 Safari/604')

describe('conta em dois aparelhos', () => {
  it('leva o progresso de visitante para a conta nova', async () => {
    await use(pc)
    game().startClassic(1, 'VISITA')
    play(30)
    game().startClassic(1, 'ABERTA')
    play(12)
    game().leave()
    expect(guestSummary()).toMatchObject({ played: 1, open: ['classic'] })
    const xp = useProgress.getState().xp

    const t = await api<TicketReply>('auth/signup', { email: 'nina@teste.com', name: 'Nina', password: 'teia-de-prata' })
    const code = /\d{3} \d{3}/.exec(mails.at(-1)?.subject ?? '')?.[0]
    account().enter((await api<{ user: User }>('auth/verify', { ticket: t.ticket, code })).user)
    expect(account().offer).toBe(true)
    expect(useStats.getState().classic[1].played).toBe(0)
    await account().bring()
    expect(useStats.getState().classic[1].played).toBe(1)
    expect(useProgress.getState().xp).toBe(xp)
    expect(steps()).toBeGreaterThan(5)
    expect(guestSummary()).toBeNull()
  })

  it('continua no celular a partida do computador e ganha a conquista', async () => {
    const before = steps()
    await use(phone)
    account().enter((await api<{ user: User }>('auth/login', { email: 'nina@teste.com', password: 'teia-de-prata' })).user)
    await account().sync()
    expect(steps()).toBe(before)
    expect(game().resume('classic')).toBe(true)
    expect(useProgress.getState().achievements).toHaveProperty('two-devices')
    play(5)
    const after = game().session?.history.cursor
    await account().sync()
    await use(pc)
    expect(steps()).toBe(after)
    expect(syncMark('classic').from?.kind).toBe('cel')
  })

  it('joga sem internet, guarda e envia depois', async () => {
    online = false
    game().startClassic(2, 'AVIAO')
    play(8)
    game().startClassic(2, 'AVIAO2')
    play(3)
    await account().sync()
    expect(account()).toMatchObject({ state: 'offline', waiting: 2 })
    online = true
    await account().sync()
    expect(account()).toMatchObject({ state: 'saved', waiting: 0 })
    const played = useStats.getState().classic[2].played
    await use(phone)
    expect(useStats.getState().classic[2].played).toBe(played)
    expect(seed()).toBe('AVIAO2')
  })

  it('pergunta qual partida continua quando as duas andaram', async () => {
    online = false
    game().resume('classic')
    play(4)
    game().leave()
    await use(pc)
    game().resume('classic')
    game().undo()
    game().undo()
    game().dispatch({ t: 'deal' })
    game().leave()
    online = true
    await account().sync()
    const mine = steps()
    await use(phone)
    expect(account().conflict).toMatchObject({ kind: 'classic' })
    const here = steps()
    expect(here).not.toBe(mine)
    account().resolve('theirs')
    expect(steps()).toBe(mine)
    await account().sync()
    expect(account().conflict).toBeNull()
  })

  it('partida que acabou num aparelho some do outro', async () => {
    game().resume('classic')
    game().startClassic(4, 'NOVA')
    game().leave()
    await account().sync()
    await use(pc)
    expect(seed()).toBe('NOVA')
  })

  it('sair apaga a conta deste aparelho e volta ao visitante', async () => {
    await account().exit()
    expect(account().user).toBeNull()
    expect(Object.keys(localStorage).filter((k) => k.includes(':u:'))).toEqual([])
    expect(useProgress.getState().xp).toBe(0)
  })
})

it('reconhece quando uma partida é a continuação da outra', () => {
  const g = (actions: unknown[], cursor = actions.length, id = 'x') => ({ log: { id, actions, cursor } })
  expect(continues(g([1, 2, 3]), g([1, 2]))).toBe(true)
  expect(continues(g([1, 2]), g([1, 2, 3]))).toBe(false)
  expect(continues(g([1, 9, 3]), g([1, 2]))).toBe(false)
  expect(continues(g([1, 2, 3]), g([1, 2], 1))).toBe(false)
  expect(continues(g([1, 2, 3], 3, 'y'), g([1, 2]))).toBe(false)
})
