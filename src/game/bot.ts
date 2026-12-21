import { rateMove } from './hints.ts'
import { legalMoves, validateDeal } from './rules.ts'
import type { CoreAction, MoveAction, TableState } from './types.ts'

/**
 * Jogador automático guloso com memória. Serve para testes e balanceamento,
 * nunca entra na partida.
 */
export function createBot(allow: (move: MoveAction, table: TableState) => boolean = () => true): (table: TableState) => CoreAction | null {
  const seen = new Set<string>()
  const keyOf = (t: TableState) => t.columns.map((c) => c.map((k) => k.id).join(',')).join('|')
  return (table) => {
    seen.add(keyOf(table))
    const options = legalMoves(table)
      .filter((move) => allow(move, table))
      .map((move) => ({ move, value: rateMove(table, move) }))
      .filter(({ move }) => {
        const source = table.columns[move.from] ?? []
        const moving = source.slice(move.index)
        const columns = table.columns.map((c, i) =>
          i === move.from ? source.slice(0, move.index) : i === move.to ? [...c, ...moving] : c)
        return !seen.has(keyOf({ ...table, columns }))
      })
      .sort((a, b) => b.value - a.value)
    const canDeal = validateDeal(table) === null
    const best = options[0]
    if (best && (best.value > 0 || !canDeal)) return best.move
    return canDeal ? { t: 'deal' } : null
  }
}
