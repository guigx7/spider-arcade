import { create } from 'zustand'
import { applyMatch, grant, readLedger, totalsOf, withRhythm, type Ledger } from '../modes/ledger.ts'
import { api, ApiFail } from '../services/api.ts'
import type { Me, ServerSave, SyncReply, User } from '../services/protocol.ts'
import {
  adoptGame, forgetGuestGame, gameIdOf, guestGame, importGame, KINDS, onSessionChange, savedGame, setSyncMark, signatureOf, syncMark, type SavedGame,
} from '../services/sessionStorage.ts'
import { forgetOwner, isRecord, load, loadGuest, remove, removeGuest, save, setStorageOwner, storageOwner } from '../services/storage.ts'
import { randomSeed } from '../game/rng.ts'
import { useGame } from './gameStore.ts'
import { acknowledge, isEmptyOutbox, onOutbox, outbox } from './outbox.ts'
import { setLedger, useProgress } from './progressStore.ts'
import type { SessionKind } from './session.ts'
import { useStats } from './statsStore.ts'
import { useUi } from './uiStore.ts'

/** Qual formulário a tela de entrada mostra. */
export type AuthView = 'login' | 'signup' | 'code' | 'forgot' | 'sent' | 'reset'
export type SyncState = 'saved' | 'sending' | 'offline' | 'expired'
export interface Conflict { readonly kind: SessionKind; readonly mine: SavedGame; readonly theirs: ServerSave }

interface AccountStore {
  /** O servidor está de pé e aceita contas. */
  readonly ready: boolean
  readonly google: boolean
  /** Quem está na conta neste aparelho; continua aqui mesmo sem internet. */
  readonly user: User | null
  readonly view: AuthView
  readonly state: SyncState
  readonly syncedAt: number | null
  /** Partidas esperando para enviar. */
  readonly waiting: number
  readonly conflict: Conflict | null
  /** Mostra "Levar seu progresso?" logo depois de entrar. */
  readonly offer: boolean
  /** Segredo do link de nova senha, que veio no endereço. */
  readonly resetToken: string
  show(view: AuthView): void
  setUser(user: User): void
  boot(): Promise<void>
  /** Entrou: passa a usar os dados da conta. */
  enter(user: User): void
  /** Sai deste aparelho e apaga o que era da conta aqui. */
  exit(): Promise<void>
  forget(): void
  sync(leaving?: boolean): Promise<void>
  /** Leva o progresso de antes da conta. */
  bring(): Promise<void>
  skipOffer(): void
  resolve(choice: 'mine' | 'theirs'): void
}

const cached = (): User | null => {
  const raw = load('account')
  return isRecord(raw) && typeof raw['id'] === 'string' && typeof raw['name'] === 'string' ? (raw as unknown as User) : null
}

const guestLedger = (): Ledger => {
  const progress = loadGuest('progress')
  return readLedger({ ...(isRecord(progress) ? progress : {}), stats: loadGuest('stats') })
}
export interface GuestSummary { readonly played: number; readonly won: number; readonly achievements: number; readonly open: readonly SessionKind[] }
/** O que há neste aparelho de antes da conta; nulo se não há nada para levar. */
export function guestSummary(): GuestSummary | null {
  const ledger = guestLedger()
  const { played, won } = totalsOf(ledger)
  const open = KINDS.filter((k) => guestGame(k) !== null)
  const achievements = Object.keys(ledger.achievements).length
  return played + achievements + open.length > 0 ? { played, won, achievements, open } : null
}

/* ---------- Comparar a mesma partida em dois aparelhos ---------- */

const logOf = (game: SavedGame) => (isRecord(game['log']) ? game['log'] : {})
const actionsOf = (game: SavedGame): readonly unknown[] => { const a = logOf(game)['actions']; return Array.isArray(a) ? a : [] }
/** `a` é a continuação de `b`: as mesmas jogadas e mais algumas. */
export function continues(a: SavedGame, b: SavedGame): boolean {
  if (gameIdOf(a) !== gameIdOf(b) || JSON.stringify(a['run']) !== JSON.stringify(b['run'])) return false
  const x = actionsOf(a), y = actionsOf(b)
  // Desfazer também é jogar: quem parou no meio do desfazer não é só um começo do outro.
  return x.length >= y.length && logOf(b)['cursor'] === y.length && JSON.stringify(x.slice(0, y.length)) === JSON.stringify(y)
}

let running: Promise<void> | null = null
let following: Promise<void> | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let retry = 0
/** Marca um envio para daqui a pouco; o mais cedo vence. */
let due = 0
function schedule(ms: number): void {
  const at = Date.now() + ms
  if (timer !== undefined && due <= at) return
  clearTimeout(timer)
  due = at
  timer = setTimeout(() => { timer = undefined; void useAccount.getState().sync() }, ms)
}

/** Põe na mesa a versão que veio do servidor, se ela estiver aberta agora. */
function refreshOpenGame(kind: SessionKind, over: boolean, from: string): void {
  const game = useGame.getState()
  if (game.session?.kind !== kind || game.outcome !== null) return
  const { screen, navigate, notify } = useUi.getState()
  if (screen !== 'game') { useGame.setState({ session: null }); return }
  if (!over && game.resume(kind)) { notify(`Partida atualizada com as jogadas de ${from}`, 'info'); return }
  // Sai sem gravar: gravar traria de volta a partida que já acabou.
  useGame.setState({ session: null, outcome: null })
  navigate('menu', () => { notify('Essa partida já terminou em outro aparelho', 'info') })
}

function receive(s: ServerSave, sent: string): Conflict | null {
  const { kind, rev, game } = s
  const mark = syncMark(kind)
  const mine = savedGame(kind)
  if (s.accepted) {
    const same = signatureOf(mine) === sent
    setSyncMark(kind, same ? { rev, dirty: false } : { ...mark, rev, dirty: true })
    return null
  }
  const from = s.device.mine ? null : s.device
  const adopt = () => {
    adoptGame(kind, game, rev, from)
    refreshOpenGame(kind, game === null, s.device.name)
    return null
  }
  const keepMine = () => { setSyncMark(kind, { ...mark, rev, dirty: true }); schedule(0); return null }
  if (!mark.dirty || mine === null) {
    // Nada a perder aqui. Se a de lá é a mesma que esta, só anota a revisão.
    if (signatureOf(mine) === signatureOf(game)) { setSyncMark(kind, { ...mark, rev, dirty: false }); return null }
    return adopt()
  }
  if (game === null) return s.gameId === gameIdOf(mine) ? adopt() : keepMine()
  if (continues(mine, game)) return keepMine()
  if (continues(game, mine)) return adopt()
  return { kind, mine, theirs: s }
}

const countWaiting = () => outbox().matches.length

export const useAccount = create<AccountStore>()((set, get) => {
  /** Troca de quem são os dados lidos e gravados. */
  const switchTo = (id: string) => {
    useGame.getState().leave()
    setStorageOwner(id)
    useStats.getState().reload()
    useProgress.getState().reload()
  }

  const send = async (leaving: boolean): Promise<void> => {
    const owner = storageOwner()
    if (!owner || get().state === 'expired') return
    useGame.getState().persist()
    const box = outbox()
    const { conflict } = get()
    const uploads = KINDS.filter((k) => k !== conflict?.kind && syncMark(k).dirty).map((kind) => ({ kind, game: savedGame(kind), mark: syncMark(kind) }))
    const sent = new Map(uploads.map((u) => [u.kind, signatureOf(u.game)]))
    set({ state: 'sending' })
    try {
      const reply = await api<SyncReply>('sync', {
        matches: box.matches.slice(0, 40), claims: box.claims.slice(0, 40), rhythm: box.rhythm,
        saves: uploads.map(({ kind, game, mark }) => ({
          kind, base: mark.rev, gameId: game ? gameIdOf(game) : (mark.gone ?? ''), game, at: game && typeof game['savedAt'] === 'number' ? game['savedAt'] : Date.now(),
        })),
        known: Object.fromEntries(KINDS.map((k) => [k, syncMark(k).rev])),
      }, leaving)
      // Trocou de conta enquanto a resposta vinha: não é mais daqui.
      if (storageOwner() !== owner) return
      acknowledge({ ...box, matches: box.matches.slice(0, 40), claims: box.claims.slice(0, 40) })
      // O que foi jogado durante o envio entra por cima do que o servidor somou.
      const rest = outbox()
      let ledger = readLedger(reply.ledger)
      for (const m of rest.matches) ledger = applyMatch(ledger, m).ledger
      for (const c of rest.claims) ledger = grant(ledger, [c.id], c.at).ledger
      setLedger(withRhythm(ledger, rest.rhythm))
      for (const s of reply.saves) {
        if (s.kind === get().conflict?.kind) continue
        const clash = receive(s, sent.get(s.kind) ?? '')
        if (clash) set({ conflict: clash })
      }
      save('account', reply.user)
      retry = 0
      set({ user: reply.user, state: 'saved', syncedAt: Date.now(), waiting: countWaiting() })
      if (!isEmptyOutbox(rest)) schedule(500)
    } catch (e) {
      if (storageOwner() !== owner) return
      if (e instanceof ApiFail && e.status === 401) { set({ state: 'expired', waiting: countWaiting() }); return }
      set({ state: 'offline', waiting: countWaiting() })
      retry = Math.min(retry + 1, 6)
      schedule(5000 * 2 ** retry)
    }
  }

  return {
    ready: false, google: false, user: cached(), view: 'login', state: 'saved', syncedAt: null, waiting: countWaiting(), conflict: null, offer: false, resetToken: '',
    show(view) { set({ view }) },
    setUser(user) { save('account', user); set({ user }) },

    async boot() {
      const params = new URLSearchParams(location.search)
      const link = params.get('conta')
      const { navigate, notify } = useUi.getState()
      if (link !== null) {
        if (link === 'senha') set({ resetToken: location.hash.slice(1) })
        history.replaceState(history.state, '', location.pathname)
      }
      let me: Me
      try {
        me = await api<Me>('me')
      } catch (e) {
        // Sem internet, quem já tem conta continua jogando nela.
        if (e instanceof ApiFail && e.status === 0 && get().user) { set({ ready: true, state: 'offline' }); schedule(15_000) }
        return
      }
      set({ ready: me.ready, google: me.google })
      if (!me.ready) return
      const { user } = get()
      if (me.user && me.user.id === user?.id) { get().setUser(me.user); void get().sync() }
      else if (me.user) get().enter(me.user)
      else if (user) set({ state: 'expired' })

      if (link === 'senha') { set({ view: 'reset' }); navigate('auth') }
      else if (link === 'recuperar') { set({ view: 'forgot' }); navigate('auth') }
      else if (link === 'entrar' && !me.user) { set({ view: 'login' }); navigate('auth') }
      else if (link === 'erro-google') notify('O Google não confirmou a entrada. Tente de novo.', 'bad')
      else if (link === 'google-em-uso') notify('Esse Google já está ligado a outra conta', 'bad')
      else if (link === 'google-ligado') { notify('Google ligado à sua conta', 'good'); navigate('account') }
      else if (link === 'nova' && me.user) notify(`Conta criada. Boa sorte, ${me.user.name}!`, 'good')
    },

    enter(user) {
      const same = storageOwner() === user.id
      // Os dados da conta de antes saem daqui, menos se ainda houver partida por enviar.
      const before = storageOwner()
      const pending = !isEmptyOutbox(outbox())
      if (!same) { switchTo(user.id); if (!pending) forgetOwner(before) }
      save('account', user)
      set({ user, state: 'saved', conflict: null, waiting: countWaiting(), offer: load('asked') !== true && guestSummary() !== null })
      void get().sync()
    },

    async exit() {
      // Últimas jogadas antes de sair.
      await get().sync()
      await api('auth/logout', {})
      get().forget()
    },
    forget() {
      const id = storageOwner()
      switchTo('')
      forgetOwner(id)
      remove('account')
      clearTimeout(timer)
      timer = undefined
      set({ user: null, state: 'saved', syncedAt: null, waiting: 0, conflict: null, offer: false, view: 'login' })
    },

    sync(leaving = false) {
      // Um envio por vez. Quem pede no meio de um espera o seguinte, que já leva o que mudou.
      if (running) {
        following ??= running.then(() => { following = null; return get().sync(leaving) })
        return following
      }
      running = send(leaving).finally(() => { running = null })
      return running
    },

    async bring() {
      const stored = loadGuest('import-id')
      const id = typeof stored === 'string' ? stored : `${randomSeed(12)}-${Date.now()}`
      // Guarda o número antes: se a resposta se perder, tentar de novo não soma em dobro.
      try { localStorage.setItem('spidercade:import-id', JSON.stringify(id)) } catch { /* Sem espaço, segue assim mesmo. */ }
      await get().sync()
      await api('import', { id, ledger: guestLedger() })
      for (const kind of KINDS) {
        const game = guestGame(kind)
        if (game && !savedGame(kind)) importGame(kind, game)
        forgetGuestGame(kind)
      }
      for (const key of ['stats', 'progress', 'import-id']) removeGuest(key)
      get().skipOffer()
      await get().sync()
    },
    skipOffer() { save('asked', true); set({ offer: false }) },

    resolve(choice) {
      const { conflict } = get()
      if (!conflict) return
      const { kind, theirs } = conflict
      set({ conflict: null })
      if (choice === 'mine') setSyncMark(kind, { ...syncMark(kind), rev: theirs.rev, dirty: true })
      else {
        adoptGame(kind, theirs.game, theirs.rev, theirs.device.mine ? null : theirs.device)
        refreshOpenGame(kind, theirs.game === null, theirs.device.name)
      }
      schedule(0)
    },
  }
})

/** Liga os envios automáticos. Devolve como desligar. */
export function startSync(): () => void {
  void useAccount.getState().boot()
  const active = () => storageOwner() !== ''
  const stops = [
    onOutbox(() => { useAccount.setState({ waiting: countWaiting() }); schedule(800) }),
    onSessionChange(() => { schedule(4000) }),
  ]
  const onVisible = () => { if (active()) void useAccount.getState().sync(document.hidden) }
  const onLine = () => { retry = 0; if (active()) schedule(300) }
  document.addEventListener('visibilitychange', onVisible)
  addEventListener('online', onLine)
  return () => {
    stops.forEach((stop) => { stop() })
    document.removeEventListener('visibilitychange', onVisible)
    removeEventListener('online', onLine)
  }
}

