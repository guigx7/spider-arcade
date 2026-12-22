import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { guestSummary, useAccount, type Conflict } from '../../store/accountStore'
import { gameIdOf, readSavedGame, type SavedGame } from '../../services/sessionStorage'
import { isRecord } from '../../services/storage'
import { snapshotOf, type SessionKind } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatAgo, formatNumber, formatTime } from '../../utils/format'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { FormError } from './AuthScreen'
import { useSend } from './hooks'
import { Tally } from './parts'

const MODE: Record<SessionKind, string> = { classic: 'Clássico', daily: 'Desafio diário', arcade: 'Arcade' }

/** Perguntas da conta que aparecem por cima de qualquer tela: levar o progresso e escolher a partida. */
export function AccountLayer() {
  const { offer, conflict } = useAccount()
  const curtain = useUi((s) => s.curtain)
  return (
    <AnimatePresence>
      {offer && curtain === 'idle' && <Bring key="levar" />}
      {conflict && !offer && <Choose key="escolher" conflict={conflict} />}
    </AnimatePresence>
  )
}

function Bring() {
  const [found] = useState(guestSummary)
  const { busy, run, error } = useSend()
  const { bring, skipOffer } = useAccount.getState()
  if (!found) return null
  return (
    <Dialog title="Levar seu progresso?" tone="reward" className="bring-dialog">
      <p>Este aparelho já tem partidas suas.</p>
      <Tally rows={[
        ['Partidas', formatNumber(found.played)], ['Vitórias', formatNumber(found.won)], ['Conquistas', formatNumber(found.achievements)],
        ...(found.open.length > 0 ? [[found.open.length === 1 ? 'Partida aberta' : 'Partidas abertas', found.open.map((k) => MODE[k]).join(', ')] as const] : []),
      ]} />
      <FormError text={error?.text} />
      <div className="stack">
        <Button tone="primary" data-autofocus disabled={busy} onClick={() => { void run(async () => { await bring(); useUi.getState().notify('Progresso na sua conta', 'good') }) }}>{busy ? 'Levando' : 'Levar para a conta'}</Button>
        <Button disabled={busy} onClick={skipOffer}>Começar do zero</Button>
      </div>
      <p className="fine">Se começar do zero, o progresso fica guardado aqui.</p>
    </Dialog>
  )
}

/** Lê o que interessa de uma partida salva, sem abri-la. */
function facts(kind: SessionKind, game: SavedGame): { runs: number; score: string; time: string; line: string; at: number } {
  const at = typeof game['savedAt'] === 'number' ? game['savedAt'] : Date.now()
  const saved = readSavedGame(kind, game)
  if (!saved) return { runs: 0, score: '', time: '', line: isRecord(game['run']) ? `Loja da rodada ${String(game['run']['round'])}` : '', at }
  const { session, elapsed } = saved
  const { table, score } = snapshotOf(session)
  return { runs: table.completed.length, score: formatNumber(score), time: formatTime(elapsed), line: session.kind === 'arcade' ? `Rodada ${session.run.round}` : `${table.completed.length} de 8`, at }
}

function Choose({ conflict }: { conflict: Conflict }) {
  const { kind, mine, theirs } = conflict
  const resolve = useAccount((s) => s.resolve)
  const other = theirs.game ?? {}
  const same = gameIdOf(mine) === gameIdOf(other)
  const a = facts(kind, mine), b = facts(kind, other)
  const mineFirst = a.at >= b.at
  const cards = [
    { id: 'mine' as const, icon: innerWidth < 700 ? 'phone' as const : 'desktop' as const, name: 'Este aparelho', f: a, best: mineFirst },
    { id: 'theirs' as const, icon: theirs.device.kind === 'cel' ? 'phone' as const : 'desktop' as const, name: theirs.device.name, f: b, best: !mineFirst },
  ].toSorted((x, y) => Number(y.best) - Number(x.best))
  return (
    <Dialog title="Qual partida continua?" className="choose-dialog">
      <p>{same ? `Você jogou a mesma partida (${MODE[kind]}) em dois aparelhos sem internet.` : `Há uma partida aberta (${MODE[kind]}) em cada aparelho. A outra é descartada.`}</p>
      {cards.map(({ id, icon, name, f, best }) => (
        <div key={id} className="save-card" data-best={best || undefined}>
          <div className="save-head"><PixelIcon name={icon} /><p><b>{name}</b><small>{formatAgo(f.at)}</small></p></div>
          <div className="seq-bar" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} data-on={n < f.runs || undefined} />)}</div>
          <div className="save-facts"><span>{f.line}</span><span>{f.time}</span><b>{f.score}</b></div>
          <Button tone={best ? 'primary' : 'quiet'} className="wide" data-autofocus={best || undefined} onClick={() => { resolve(id) }}>{best ? 'Continuar esta' : 'Usar esta'}</Button>
        </div>
      ))}
    </Dialog>
  )
}
