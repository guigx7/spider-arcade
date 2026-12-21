import { isLocked } from '../animation/timeline.ts'
import { RANK_NAME, SUIT_NAME } from '../game/constants.ts'
import { bestTarget, getHints, isStuck } from '../game/hints.ts'
import { canPickUp, movableStart, validTargets } from '../game/rules.ts'
import type { Card, RuleError } from '../game/types.ts'
import { BOSSES, CONSUMABLES } from '../modes/arcade/content.ts'
import { canUse, coinsNow, tollFor, targetsFor } from '../modes/arcade/round.ts'
import { heldNow } from '../modes/arcade/run.ts'
import type { UseAction } from '../modes/arcade/types.ts'
import { emit } from '../services/bus.ts'
import { useBoard } from './boardStore.ts'
import { useGame } from './gameStore.ts'
import { arcadeSnapshotOf, snapshotOf } from './session.ts'
import { useUi } from './uiStore.ts'

/** Intenções do jogador, iguais para mouse, toque e teclado. */

const MESSAGES: Record<RuleError, string> = {
  'invalid-source': 'Essa carta ainda está oculta',
  'not-a-run': 'Só grupos em ordem e do mesmo naipe andam juntos',
  'rank-mismatch': 'O destino precisa ser um valor acima',
  'same-column': 'Escolha outra coluna',
  'stock-empty': 'Não há mais cartas para distribuir',
  'empty-column': 'Preencha todas as colunas antes de distribuir',
  finished: 'A partida terminou',
  'not-available': 'Isso não está disponível agora',
}

/** Alvo especial da mira: a carta guardada pelo Armazenamento. */
export const STASH = 'stash'

export const cardName = (card: Card): string => `${RANK_NAME[card.rank]} de ${SUIT_NAME[card.suit]}`

const board = () => useBoard.getState()
const ui = () => useUi.getState()
function current() {
  const { session } = useGame.getState()
  return session?.status === 'playing' ? { session, table: snapshotOf(session).table } : null
}

/** Teleporte ativo: o próximo movimento ignora a regra de valor. */
export function isWild(): boolean {
  const { session } = useGame.getState()
  return session?.kind === 'arcade' && arcadeSnapshotOf(session).round.teleport
}

function refuse(error: RuleError, ids: readonly number[]): void {
  board().reject(ids)
  ui().notify(MESSAGES[error], 'bad')
  emit({ type: 'invalid' })
}

export function pickTargets(column: number, index: number): number[] {
  const now = current()
  return now ? validTargets(now.table, column, index, { ignoreRank: isWild() }) : []
}

export function moveTo(from: number, index: number, to: number): boolean {
  const now = current()
  if (!now || isLocked()) return false
  const cards = now.table.columns[from]?.slice(index) ?? []
  const error = useGame.getState().dispatch({ t: 'move', from, index, to })
  if (error) {
    refuse(error, cards.map((c) => c.id))
    return false
  }
  const first = cards[0]
  if (first) ui().announce(`${cardName(first)} para a coluna ${to + 1}`)
  return true
}

/** Toque em uma carta ou coluna: seleciona, solta, ou aciona o poder que mira colunas. */
export function tap(column: number, index: number | null): void {
  const now = current()
  if (!now || isLocked()) return
  const { selection, targeting } = board()

  if (targeting === STASH) {
    unstash(column)
    return
  }
  if (targeting) {
    castPower(targeting, column)
    return
  }
  if (selection) {
    if (selection.column === column) {
      // Segundo toque na mesma seleção: vai sozinha para o melhor destino.
      if (index === selection.index) {
        const to = bestTarget(now.table, column, selection.index)
        if (to !== null) moveTo(column, selection.index, to)
        else {
          board().patch({ selection: null })
          ui().announce('Seleção cancelada')
        }
        return
      }
    } else {
      const valid = pickTargets(selection.column, selection.index).includes(column)
      // Destino inválido com carta: o jogador mudou de ideia, então troca a seleção.
      if (valid || index === null) {
        if (!moveTo(selection.column, selection.index, column)) board().patch({ selection: null })
        return
      }
    }
  }
  if (index === null) {
    board().patch({ selection: null })
    return
  }
  select(column, index)
}

export function select(column: number, index: number): boolean {
  const now = current()
  const cards = now?.table.columns[column]
  const card = cards?.[index]
  if (!cards || !card) return false
  if (!canPickUp(cards, index)) {
    board().patch({ selection: null })
    refuse(card.faceUp ? 'not-a-run' : 'invalid-source', [card.id])
    return false
  }
  board().patch({ selection: { column, index }, hint: null })
  emit({ type: 'select' })
  const size = cards.length - index
  const targets = pickTargets(column, index)
  ui().announce(
    `${cardName(card)} selecionado${size > 1 ? `, grupo de ${size}` : ''}. `
    + (targets.length > 0 ? `Destinos: ${targets.map((t) => t + 1).join(', ')}` : 'Sem destino agora'),
  )
  return true
}

export function cancel(): boolean {
  const { selection, targeting, hint } = board()
  if (!selection && !targeting && !hint) return false
  board().patch({ selection: null, targeting: null, hint: null })
  return true
}

export function deal(): void {
  const now = current()
  if (!now || isLocked()) return
  const error = useGame.getState().dispatch({ t: 'deal' })
  const size = now.table.columns.length
  if (error) refuse(error, [])
  else ui().announce(`${size} cartas distribuídas. Restam ${(now.table.stock.length - size) / size} distribuições`)
}

export function hint(): void {
  const now = current()
  if (!now || isLocked()) return
  const hints = getHints(now.table)
  const { hintStep } = board()
  const next = hints[hintStep % hints.length]
  if (!next) return
  board().patch({ hint: next, hintStep: hintStep + 1, selection: null, targeting: null })
  useGame.getState().countHint()
  emit({ type: 'hint' })
  if (next.kind === 'none') ui().notify('Nenhuma jogada possível. Desfaça ou recomece', 'bad')
  else if (next.kind === 'deal') ui().notify(`Distribua mais ${now.table.columns.length} cartas`, 'info')
  else {
    const card = now.table.columns[next.move.from]?.[next.move.index]
    if (card) ui().notify(`${cardName(card)} para a coluna ${next.move.to + 1}`, 'info')
  }
}

export function undoMove(): void {
  const { session } = useGame.getState()
  if (isLocked()) return
  if (useGame.getState().undo()) ui().announce('Movimento desfeito')
  else if (session?.kind === 'arcade' && session.history.cursor > 0) ui().notify('Acabaram os desfazeres desta rodada', 'bad')
}

export function redoMove(): void {
  if (!isLocked() && useGame.getState().redo()) ui().announce('Movimento refeito')
}

/**
 * Usa o poder de chave `key`. Os que miram colunas entram em modo de mira no
 * primeiro toque; o segundo toque, numa coluna, aplica.
 */
export function castPower(key: string, column?: number): void {
  const { session } = useGame.getState()
  if (session?.kind !== 'arcade' || session.status !== 'playing' || session.run.phase !== 'round' || isLocked()) return
  const state = arcadeSnapshotOf(session)
  const held = heldNow(state, session.spent).find((h) => h.key === key)
  if (!held) return
  const info = CONSUMABLES[held.id]
  if (info.info && session.config.rules.includes('fog')) {
    ui().notify(`${BOSSES.fog.name}: poderes de informação não funcionam nesta rodada`, 'bad')
    emit({ type: 'invalid' })
    return
  }
  const toll = tollFor(session.config, state.round, held.id)
  if (toll > coinsNow(session.config, state.round)) {
    ui().notify(`${BOSSES.tollkeeper.name}: faltam moedas para o pedágio de ${toll}`, 'bad')
    emit({ type: 'invalid' })
    return
  }
  if (info.targeted && column === undefined) {
    if (board().targeting === key) {
      board().patch({ targeting: null })
      return
    }
    if (targetsFor(session.config, state, held).length === 0) {
      refuse('not-available', [])
      return
    }
    board().patch({ targeting: key, selection: null, hint: null })
    ui().notify(`${info.name}: escolha uma coluna`, 'info')
    emit({ type: 'select' })
    return
  }
  const action: UseAction = { t: 'use', key, ...(column === undefined ? {} : { column }) }
  if (!canUse(session.config, state, action)) {
    refuse('not-available', [])
    return
  }
  useGame.getState().dispatch(action)
  ui().announce(`${info.name} usado`)
}

/** Toque na carta guardada: mira as colunas onde ela cabe. */
export function pickStash(): void {
  const { session } = useGame.getState()
  if (session?.kind !== 'arcade' || session.status !== 'playing' || isLocked()) return
  if (!arcadeSnapshotOf(session).round.stash) return
  board().patch({ targeting: board().targeting === STASH ? null : STASH, selection: null, hint: null })
  emit({ type: 'select' })
}

export function unstash(to: number): void {
  board().patch({ targeting: null })
  const error = useGame.getState().dispatch({ t: 'unstash', to })
  if (error) refuse(error, [])
}

/** Cursor do teclado: ←→ trocam de coluna, ↑↓ andam nas cartas reveladas. */
export function moveFocus(dx: number, dy: number): void {
  const now = current()
  if (!now) return
  const { focus, focusVisible } = board()
  const { columns } = now.table
  const count = columns.length
  const column = focusVisible ? (focus.column + dx + count) % count : focus.column
  const cards = columns[column] ?? []
  const last = Math.max(0, cards.length - 1)
  const firstOpen = Math.max(0, cards.findIndex((c) => c.faceUp))
  const from = dx !== 0 || !focusVisible ? last : Math.min(focus.index, last)
  const index = Math.min(last, Math.max(firstOpen, from + (focusVisible ? dy : 0)))
  board().patch({ focus: { column, index }, focusVisible: true })
  const card = cards[index]
  const group = last - movableStart(cards) + 1
  ui().announce(card
    ? `Coluna ${column + 1}: ${cardName(card)}${index === last && group > 1 ? `, grupo móvel de ${group}` : ''}`
    : `Coluna ${column + 1}: vazia`)
}

export function activateFocus(): void {
  const now = current()
  if (!now) return
  const { focus, focusVisible } = board()
  if (!focusVisible) {
    moveFocus(0, 0)
    return
  }
  const size = now.table.columns[focus.column]?.length ?? 0
  tap(focus.column, size === 0 ? null : Math.min(focus.index, size - 1))
}

export const stuckNow = (): boolean => {
  const now = current()
  return now !== null && isStuck(now.table)
}
