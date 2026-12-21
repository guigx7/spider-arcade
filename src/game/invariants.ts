import { COLUMN_COUNT, DECK_SIZE, RUN_LENGTH } from './constants.ts'
import type { Card } from './types.ts'
import type { TableState } from './types.ts'

/** Lista o que estiver errado na mesa. Vazia = íntegra. */
export function findViolations(
  table: TableState,
  expected: { readonly columns: number; readonly cards: number } = { columns: COLUMN_COUNT, cards: DECK_SIZE },
  /** Cartas fora da mesa que ainda contam, como a guardada no Armazenamento do Arcade. */
  aside: readonly Card[] = [],
): string[] {
  const problems: string[] = []
  if (table.columns.length !== expected.columns) problems.push('número de colunas')
  const all = [...table.columns.flat(), ...table.stock, ...table.completed.flatMap((r) => r.cards), ...aside]
  if (all.length !== expected.cards) problems.push(`total de cartas: ${all.length}`)
  if (new Set(all.map((c) => c.id)).size !== all.length) problems.push('carta duplicada')
  if (table.stock.length % expected.columns !== 0) problems.push(`monte fora de múltiplo de ${expected.columns}`)
  if (table.stock.some((c) => c.faceUp)) problems.push('carta revelada no baralho')
  table.columns.forEach((column, i) => {
    if (column.length > 0 && !column.at(-1)?.faceUp) problems.push(`topo oculto na coluna ${i}`)
  })
  for (const run of table.completed) {
    const ok = run.cards.length === RUN_LENGTH && run.cards.every((c, i) => c.rank === 13 - i && c.suit === run.suit)
    if (!ok) problems.push('sequência recolhida inválida')
  }
  return problems
}
