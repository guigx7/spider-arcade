import { dealRow, isCleared, moveCards } from './rules.ts'
import type { Card, CoreAction, TableState } from './types.ts'

/**
 * Solucionador do Spider com informação completa: ele vê as ocultas e o monte,
 * e devolve o caminho inteiro até limpar a mesa. Serve para só entregar mesa
 * com solução; nunca joga pelo jogador nem aparece nas dicas.
 *
 * A busca vai por etapas, uma por distribuição. Em cada etapa expande primeiro
 * as mesas mais promissoras e leva só as melhores para a distribuição seguinte.
 * Não achar caminho não prova que a mesa é impossível: ela só não é entregue.
 */

export interface SolveOptions {
  /** Mesas que cada etapa pode expandir. */
  readonly nodes: number
  /** Mesas que passam de uma distribuição para a outra. */
  readonly keep: number
  /** Coluna presa até a primeira sequência (Carcereiro). */
  readonly blocked?: number | null
}

/** Coluna imutável: cartas em código (naipe × 13 + valor − 1), quantas estão ocultas, hash e nota. */
interface Pile { readonly cards: readonly number[]; readonly down: number; readonly hash: number; readonly cost: number; readonly run: number }

interface Node {
  readonly piles: readonly Pile[]
  readonly done: number
  readonly cost: number
  readonly parent: Node | null
  readonly action: CoreAction | null
}

const SUIT_CODE = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 } as const
const codeOf = (card: Card): number => SUIT_CODE[card.suit] * 13 + card.rank - 1
const links = (upper: number, lower: number): boolean => upper === lower + 1 && upper % 13 !== 0

/**
 * Pesos da nota (menor é melhor), calibrados por busca aleatória. O que mais conta
 * é não empilhar naipes diferentes: carta em ordem mas de outro naipe trava o grupo.
 */
const COST = { hidden: 4, buried: 0.35, clash: 5, stacked: 8, empty: -4, done: -60, king: -5 } as const

function pile(cards: readonly number[], down: number): Pile {
  let hash = 17 + down
  for (const c of cards) hash = Math.imul(hash ^ (c + 1), 0x01000193) ^ (hash >>> 13)
  let run = cards.length
  if (run > down) {
    run--
    while (run > down && links(cards[run - 1] as number, cards[run] as number)) run--
  }
  let cost = cards.length === 0 ? COST.empty : down * COST.hidden
  for (let i = Math.max(1, down); i < cards.length; i++) {
    const upper = cards[i - 1] as number, lower = cards[i] as number
    if (i > down && links(upper, lower)) continue
    // Rei solto no meio só sai para coluna vazia; valor em ordem com outro naipe ainda se move por partes.
    const ordered = i > down && upper % 13 === (lower % 13) + 1
    cost += ordered ? COST.stacked : COST.clash
    if (!ordered) cost += Math.min(8, cards.length - i) * COST.buried
  }
  if (down === 0 && cards.length > 0 && (cards[0] as number) % 13 === 12) cost += COST.king
  return { cards, down, hash, cost, run }
}

/** Tira a sequência fechada e abre o topo, como o motor faz. */
function settlePile(cards: readonly number[], down: number): { pile: Pile; closed: boolean } {
  let next = pile(cards, down)
  let closed = false
  const start = cards.length - 13
  if (start >= down && (cards.at(-1) as number) % 13 === 0 && next.run <= start) {
    closed = true
    next = pile(cards.slice(0, start), down)
  }
  const top = next.cards.length
  return { pile: top > 0 && next.down === top ? pile(next.cards, top - 1) : next, closed }
}

const costOf = (piles: readonly Pile[], done: number): number => {
  let sum = done * COST.done
  for (const p of piles) sum += p.cost
  return sum
}

function keyOf(piles: readonly Pile[]): number {
  let a = 0, b = 7
  for (const [i, p] of piles.entries()) {
    a = Math.imul(a ^ p.hash, 0x9e3779b1) ^ (a >>> 15)
    b = Math.imul(b + p.hash + i, 0x85ebca6b) ^ (b >>> 13)
  }
  return (a >>> 0) * 2097152 + (b >>> 11)
}

function moveNode(node: Node, from: number, index: number, to: number): Node {
  const source = node.piles[from] as Pile, target = node.piles[to] as Pile
  const landed = settlePile([...target.cards, ...source.cards.slice(index)], target.down)
  const left = settlePile(source.cards.slice(0, index), source.down)
  const piles = node.piles.slice()
  piles[to] = landed.pile
  piles[from] = left.pile
  const done = node.done + (landed.closed ? 1 : 0) + (left.closed ? 1 : 0)
  return { piles, done, cost: costOf(piles, done), parent: node, action: { t: 'move', from, index, to } }
}

function movesOf(node: Node, blocked: number | null, visit: (next: Node) => void): void {
  const { piles } = node
  const stuck = node.done === 0 ? blocked : null
  for (let from = 0; from < piles.length; from++) {
    const source = piles[from] as Pile
    if (from === stuck) continue
    for (let index = source.run; index < source.cards.length; index++) {
      const rank = (source.cards[index] as number) % 13
      let emptied = index === 0
      for (let to = 0; to < piles.length; to++) {
        if (to === from || to === stuck) continue
        const top = (piles[to] as Pile).cards.at(-1)
        if (top === undefined) {
          // Colunas vazias são iguais entre si: basta uma. Levar a coluna inteira não muda nada.
          if (emptied) continue
          emptied = true
        } else if (top % 13 !== rank + 1) continue
        visit(moveNode(node, from, index, to))
      }
    }
  }
}

/** Preenche as colunas vazias, que travam a distribuição, com a jogada que menos custa. */
function fillEmpty(node: Node, blocked: number | null): Node | null {
  let now = node
  for (let i = 0; i < 12 && now.piles.some((p) => p.cards.length === 0); i++) {
    const empties = now.piles.filter((p) => p.cards.length === 0).length
    let best: Node | null = null
    movesOf(now, blocked, (next) => {
      const left = next.piles.filter((p) => p.cards.length === 0).length
      if (left < empties && (!best || next.cost < (best as Node).cost)) best = next
    })
    if (!best) return null
    now = best
  }
  return now
}

function deal(node: Node, row: readonly number[]): Node {
  let done = node.done
  const piles = node.piles.map((p, i) => {
    const next = settlePile([...p.cards, row[i] as number], p.down)
    if (next.closed) done++
    return next.pile
  })
  return { piles, done, cost: costOf(piles, done), parent: node, action: { t: 'deal' } }
}

/** Fila de prioridade: heap binário pela nota. */
class Heap {
  private readonly items: Node[] = []
  get size(): number { return this.items.length }
  push(node: Node): void {
    const { items } = this
    let i = items.push(node) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if ((items[up] as Node).cost <= node.cost) break
      items[i] = items[up] as Node
      i = up
    }
    items[i] = node
  }
  pop(): Node | undefined {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (!last || items.length === 0) return top
    let i = 0
    for (;;) {
      let child = i * 2 + 1
      if (child >= items.length) break
      if (child + 1 < items.length && (items[child + 1] as Node).cost < (items[child] as Node).cost) child++
      if ((items[child] as Node).cost >= last.cost) break
      items[i] = items[child] as Node
      i = child
    }
    items[i] = last
    return top
  }
}

function pathOf(node: Node): CoreAction[] {
  const path: CoreAction[] = []
  for (let n: Node | null = node; n?.action; n = n.parent) path.push(n.action)
  return path.reverse()
}

/** Caminho que limpa a mesa inteira, ou null se a busca não achou um. */
export function solve(table: TableState, options: SolveOptions): CoreAction[] | null {
  const blocked = options.blocked ?? null
  const columns = table.columns.length
  const goal = table.completed.length + (table.stock.length + table.columns.reduce((n, c) => n + c.length, 0)) / 13
  const rows: number[][] = []
  for (let end = table.stock.length; end >= columns; end -= columns) rows.push(table.stock.slice(end - columns, end).reverse().map(codeOf))

  const piles = table.columns.map((c) => pile(c.map(codeOf), c.filter((k) => !k.faceUp).length))
  let roots: Node[] = [{ piles, done: table.completed.length, cost: costOf(piles, table.completed.length), parent: null, action: null }]

  for (let stage = 0; stage <= rows.length; stage++) {
    const seen = new Set<number>()
    const heap = new Heap()
    for (const root of roots) {
      const key = keyOf(root.piles)
      if (seen.has(key)) continue
      seen.add(key)
      heap.push(root)
    }
    const expanded: Node[] = []
    while (heap.size > 0 && expanded.length < options.nodes) {
      const node = heap.pop() as Node
      if (node.done === goal) return pathOf(node)
      expanded.push(node)
      movesOf(node, blocked, (next) => {
        const key = keyOf(next.piles)
        if (seen.has(key)) return
        seen.add(key)
        heap.push(next)
      })
    }
    const row = rows[stage]
    if (!row) return null
    expanded.sort((a, b) => a.cost - b.cost)
    const next: Node[] = []
    for (const node of expanded) {
      if (next.length >= options.keep) break
      const ready = fillEmpty(node, blocked)
      if (ready) next.push(deal(ready, row))
    }
    roots = next
  }
  return null
}

/** Confere o caminho nas regras de verdade: cada jogada tem de ser aceita e a mesa, terminar limpa. */
export function provesClear(table: TableState, path: readonly CoreAction[]): boolean {
  let now = table
  for (const action of path) {
    const result = action.t === 'move' ? moveCards(now, action) : dealRow(now)
    if (!result.ok) return false
    now = result.state
  }
  return isCleared(now)
}
