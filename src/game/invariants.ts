import { COLUMN_COUNT, DECK_SIZE, RUN_LENGTH } from './constants.ts'
import type { TableState } from './types.ts'

/** Lista o que estiver errado na mesa. Vazia = íntegra. */
export function findViolations(table: TableState): string[] {
  const problems: string[] = []
  if (table.columns.length !== COLUMN_COUNT) problems.push('número de colunas')
  const all = [...table.columns.flat(), ...table.stock, ...table.completed.flatMap((r) => r.cards)]
  if (all.length !== DECK_SIZE) problems.push(`total de cartas: ${all.length}`)
  if (new Set(all.map((c) => c.id)).size !== DECK_SIZE) problems.push('carta duplicada')
  if (table.stock.length % 10 !== 0) problems.push('baralho fora de múltiplo de 10')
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
