import { describe, expect, it } from 'vitest'
import { createHistory, present, push, replay, undo } from '../../../game/history'
import { findViolations } from '../../../game/invariants'
import { table } from '../../../game/__tests__/helpers'
import { DECK_IDS, DECKS, ENDLESS_GROWTH, MAIN_ROUNDS, ROUNDS } from '../balance'
import { buildTable, selectSets } from '../board'
import { createRng } from '../../../game/rng'
import { resolve, scoreSequence } from '../scoring'
import { canUse, initRound, isEligible, roundMode, roundStuck } from '../round'
import {
  buy, canBuy, chooseReward, continueEndless, finishRound, leaveShop, prepareRound, proveRound, reroll, rerollPrice, resolveEncounter, roundConfig,
  sell, specFor, startRun, stopRun,
} from '../run'
import type { ArcadeRun, ArtifactId, ArtifactInstance, RoundAction, RoundConfig, RoundSnapshot } from '../types'
import type { SequenceContext } from '../artifacts'

const inst = (ids: ArtifactId[]): ArtifactInstance[] => ids.map((id, i) => ({ uid: i + 1, id, paid: 6, level: 1 }))

const baseConfig: RoundConfig = {
  runSeed: 't', index: 1, act: 1, boss: null, rules: [], columns: 10, deck: DECKS.classic.sets, sets: [0, 1, 2, 3, 4, 5, 6, 7], deals: 5,
  candidate: 0, target: 100000, minSequences: 1, objective: null, artifacts: [], consumables: [], consumableSlots: 3, enchants: {},
  runSequences: 0, coins: 0, blocked: null, bossCursed: [], innatePeek: 0,
}
const cfg = (over: Partial<RoundConfig> = {}): RoundConfig => ({ ...baseConfig, ...over })
const snap = (columns: string[], config = baseConfig, stock = ''): RoundSnapshot => {
  const s = initRound(config)
  return { ...s, table: table(columns, stock), round: { ...s.round, known: [] } }
}
const act = (config: RoundConfig, state: RoundSnapshot, action: RoundAction): RoundSnapshot => {
  const r = roundMode.apply(config, state, action)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const run13 = 'K Q J 10 9 8 7 6 5 4 3 2'.split(' ').map((r) => `${r}s`).join(' ')
const ctx = (over: Partial<SequenceContext> = {}): SequenceContext => ({
  suit: 'spades', cardIds: [], cascade: 1, inRound: 1, runBefore: 0, emptyColumns: 0, revealsOnRemoval: false, deals: 0,
  consumablesUsed: 0, modified: false, enchants: [], once: [], ...over,
})

describe('arcade v2: mesa da rodada', () => {
  it('conserva as cartas, sem ID repetido, com monte múltiplo das colunas', () => {
    for (const [i, spec] of ROUNDS.entries()) {
      const sets = selectSets(DECKS.classic.sets, spec.sets, spec.suits, {}, createRng(`s:${i}`))
      expect(sets).toHaveLength(spec.sets)
      const t = buildTable({ runSeed: 'conserva', index: i + 1, columns: spec.columns, sets, deals: spec.deals }, DECKS.classic.sets, 0)
      expect(findViolations(t, { columns: spec.columns, cards: spec.sets * 13 })).toEqual([])
      expect(t.stock).toHaveLength(spec.deals * spec.columns)
      expect(new Set(sets.map((s) => DECKS.classic.sets[s])).size).toBeLessThanOrEqual(spec.suits)
    }
  })

  it('a mesma seed dá a mesma mesa; outra seed, outra mesa', () => {
    const shape = { runSeed: 'a', index: 4, columns: 8, sets: [0, 1, 4, 5], deals: 3 }
    expect(buildTable(shape, DECKS.classic.sets, 0)).toEqual(buildTable(shape, DECKS.classic.sets, 0))
    expect(buildTable(shape, DECKS.classic.sets, 0)).not.toEqual(buildTable({ ...shape, runSeed: 'b' }, DECKS.classic.sets, 0))
  })

  it('conjuntos com carta encantada entram primeiro', () => {
    const sets = selectSets(DECKS.classic.sets, 3, 1, { [7 * 13 + 4]: { id: 'gilded', uses: 0 } }, createRng('x'))
    expect(sets).toContain(7)
  })

  it.each(DECK_IDS)('toda rodada do baralho %s, do começo ao infinito, sai com solução e meta alcançável', (deck) => {
    for (let round = 1; round <= 12; round++) {
      const start = startRun(`solve-${round}`, deck, ((round % 4) + 1) as 1 | 2 | 3 | 4, 'x')
      const artifacts = inst(round % 2 ? [] : ['golden-core', 'glass-eye', 'dark-mirror'])
      const enchants = { [round]: { id: 'chameleon', uses: 0 }, [round + 60]: { id: 'cursed', uses: 0 } } as const
      const config = roundConfig(prepareRound({ ...start, round, artifacts, enchants }))
      const score = proveRound(config)
      expect(score, `rodada ${round}`).not.toBeNull()
      expect(config.target).toBeLessThanOrEqual(score as number)
      expect(config.target).toBeGreaterThan(0)
    }
  }, 60_000)
})

describe('arcade v2: Carcereiro', () => {
  it('a mesa entregue tem prova de jogo com a mesma coluna que o jogo prende', () => {
    let checked = 0
    for (let i = 0; i < 400 && checked < 3; i++) {
      const base = startRun(`carc-${i}`, 'classic', 1, 'x')
      const round = [3, 6].find((r) => roundConfig({ ...base, round: r }).rules.includes('warden'))
      if (round === undefined) continue
      const config = roundConfig(prepareRound({ ...base, round }))
      expect(config.blocked).not.toBeNull()
      expect(proveRound(config)).not.toBeNull()
      checked++
    }
    expect(checked).toBe(3)
  }, 60_000)
})

describe('arcade v2: pontuação', () => {
  it('fórmula: o exemplo de 1.320 confere com o detalhamento', () => {
    const b = resolve('x', 'sequence', 100, [
      { source: 'a', op: 'flat', value: 60 }, { source: 'b', op: 'flat', value: 60 },
      { source: 'c', op: 'final', value: 2 }, { source: 'd', op: 'final', value: 3 },
    ])
    expect(b.total).toBe(1320)
    expect([b.flat, b.add, b.final]).toEqual([220, 1, 6])
  })

  it('aditivo soma, final multiplica, arredonda uma vez e nunca fica negativo', () => {
    expect(resolve('x', 'sequence', 100, [{ source: 'a', op: 'add', value: 0.5 }, { source: 'b', op: 'add', value: 0.2 }]).total).toBe(170)
    expect(resolve('x', 'sequence', 100, [{ source: 'a', op: 'flat', value: -500 }]).total).toBe(0)
    expect(resolve('x', 'sequence', 100, [{ source: 'a', op: 'final', value: 2 }, { source: 'b', op: 'final', value: 2, blocked: true }]).total).toBe(200)
  })

  it('build Cascata da especificação: 100, 160, 440, 560, 680 = 1.940', () => {
    const artifacts = inst(['domino', 'dark-mirror', 'overload'])
    const totals = [1, 2, 3, 4, 5].map((n) => scoreSequence('s', 100, {
      ctx: ctx({ cascade: n, inRound: n }), artifacts, filter: { rules: [], sequencesBefore: n - 1, reveals: 0 }, cards: [], cursesOnBoard: 0, kingCurse: false,
    }).total)
    expect(totals).toEqual([100, 160, 440, 560, 680])
    expect(totals.reduce((a, b) => a + b)).toBe(1940)
  })

  it('espelho copia o primeiro que valeu, e dois espelhos não copiam um ao outro', () => {
    const one = (ids: ArtifactId[]) => scoreSequence('s', 100, {
      ctx: ctx({ cascade: 2 }), artifacts: inst(ids), filter: { rules: [], sequencesBefore: 1, reveals: 0 }, cards: [], cursesOnBoard: 0, kingCurse: false,
    })
    expect(one(['dark-mirror', 'dark-mirror']).total).toBe(100)
    expect(one(['dark-mirror', 'dark-mirror', 'copper-web']).total).toBe(145)
    // A ordem importa: o espelho copia o Dominó (primeiro que valeu), não a Teia.
    expect(one(['domino', 'copper-web', 'dark-mirror']).total).toBe(100 + 30 + 15 + 30)
  })

  it('O Reflexo desliga os ×N até a terceira sequência', () => {
    const b = (before: number) => scoreSequence('s', 100, {
      ctx: ctx({ cascade: 3 }), artifacts: inst(['overload']), filter: { rules: ['reflection'], sequencesBefore: before, reveals: 0 }, cards: [], cursesOnBoard: 0, kingCurse: false,
    })
    expect(b(1).total).toBe(100)
    expect(b(1).entries[0]?.blocked).toBe(true)
    expect(b(2).total).toBe(200)
  })
})

describe('arcade v2: rodada', () => {
  it('revelar paga uma vez por carta; coluna vazia, uma vez por coluna; mover em laço nunca paga', () => {
    let s = snap(['#2h 8s', '9s', '9h', '10d'])
    s = act(baseConfig, s, { t: 'move', from: 0, index: 1, to: 1 })
    expect(s.score).toBe(5)
    s = act(baseConfig, s, { t: 'move', from: 0, index: 0, to: 4 })
    expect(s.score).toBe(5 + 20)
    const before = s.score
    for (let i = 0; i < 6; i++) {
      s = act(baseConfig, s, { t: 'move', from: 1, index: 1, to: 2 })
      s = act(baseConfig, s, { t: 'move', from: 2, index: 1, to: 1 })
    }
    expect(s.score).toBe(before)
    expect(s.round.coins).toBe(0)
  })

  it('jogada inválida não gera evento nem pontos', () => {
    const s = snap(['5s', '9h'])
    expect(roundMode.apply(baseConfig, s, { t: 'move', from: 0, index: 0, to: 1 })).toEqual({ ok: false, error: 'rank-mismatch' })
  })

  it('sequência paga 100; a segunda sem distribuir é cascata; distribuir zera a cascata', () => {
    const config = cfg({ artifacts: inst(['copper-web']) })
    let s = snap([`${run13}`, 'As', run13, 'As', '5h', '5h', '5h', '5h', '5h', '5h'], config, '9h 9h 9h 9h 9h 9h 9h 9h 9h 9h')
    s = act(config, s, { t: 'move', from: 1, index: 0, to: 0 })
    expect(s.round.cascade).toBe(1)
    // Sequência com a Teia de Cobre, e duas colunas esvaziadas (a de origem e a da sequência).
    expect(s.score).toBe(115 + 40)
    s = act(config, s, { t: 'move', from: 3, index: 0, to: 2 })
    expect(s.round.cascade).toBe(2)
    expect(s.score).toBe(155 + 115 + 30 + 40)
    s = act(config, { ...s, table: { ...s.table, columns: s.table.columns.map((c) => (c.length === 0 ? table(['Ks']).columns[0] ?? c : c)) } }, { t: 'deal' })
    expect(s.round.cascade).toBe(0)
  })

  it('vitória exige meta e mínimo de sequências; continuar jogando não tira a vitória', () => {
    const config = cfg({ target: 50, minSequences: 1 })
    let s = snap([run13, 'As', '#3h 4d', '5c'], config)
    expect(isEligible(config, s)).toBe(false)
    s = act(config, s, { t: 'move', from: 1, index: 0, to: 0 })
    expect(isEligible(config, s)).toBe(true)
    expect(roundMode.status(config, s)).toBe('playing')
    s = act(config, s, { t: 'move', from: 3, index: 0, to: 0 })
    expect(isEligible(config, s)).toBe(true)
    const points = cfg({ target: 10, minSequences: 2 })
    expect(isEligible(points, act(points, snap([run13, 'As'], points), { t: 'move', from: 1, index: 0, to: 0 }))).toBe(false)
  })

  it('desfazer volta pontos, moedas e contadores juntos', () => {
    const config = cfg({ artifacts: inst(['golden-core']) })
    const s0 = snap([run13, 'As', '#4h 9d'], config)
    let h = createHistory<RoundSnapshot, RoundAction>(s0)
    const s1 = act(config, s0, { t: 'move', from: 1, index: 0, to: 0 })
    h = push(h, { t: 'move', from: 1, index: 0, to: 0 }, s1)
    expect(s1.round.coins).toBe(3)
    const back = present(undo(h))
    expect([back.score, back.round.coins, back.round.cascade, back.table.completed.length]).toEqual([0, 0, 0, 0])
  })

  it('poder sem efeito não gasta; Escavação revela e paga a carta', () => {
    const config = cfg({ consumables: [{ key: 'k1', id: 'dig' }] })
    const s = snap(['#3h #4d 9s', '5c'], config)
    expect(canUse(config, s, { t: 'use', key: 'k1', column: 1 })).toBe(false)
    expect(roundMode.apply(config, s, { t: 'use', key: 'k1', column: 1 }).ok).toBe(false)
    const after = act(config, s, { t: 'use', key: 'k1', column: 0 })
    expect(after.round.hand).toHaveLength(0)
    expect(after.table.columns[0]?.[1]?.faceUp).toBe(true)
    expect(after.score).toBe(5)
  })

  it('Segunda Chance volta a última jogada e não volta a si mesma', () => {
    const config = cfg({ consumables: [{ key: 'sc', id: 'second-chance' }] })
    let s = snap(['#2h 8s', '9s'], config)
    expect(canUse(config, s, { t: 'use', key: 'sc' })).toBe(false)
    s = act(config, s, { t: 'move', from: 0, index: 1, to: 1 })
    expect(s.score).toBe(5)
    s = act(config, s, { t: 'use', key: 'sc' })
    expect(s.score).toBe(0)
    expect(s.table.columns[0]?.at(-1)?.rank).toBe(8)
    expect(s.round.hand).toHaveLength(0)
    expect(s.round.used).toBe(1)
  })

  it('Armazenamento guarda a carta e ela volta só onde cabe', () => {
    const config = cfg({ consumables: [{ key: 'st', id: 'storage' }] })
    let s = snap(['#Kh 8s', '5d', '9h'], config)
    s = act(config, s, { t: 'use', key: 'st', column: 0 })
    expect(s.round.stash?.rank).toBe(8)
    expect(roundMode.apply(config, s, { t: 'unstash', to: 1 }).ok).toBe(false)
    s = act(config, s, { t: 'unstash', to: 2 })
    expect(s.round.stash).toBeNull()
    expect(s.table.columns[2]?.at(-1)?.rank).toBe(8)
  })

  it('Carcereiro prende a coluna até a primeira sequência', () => {
    const config = cfg({ blocked: 1, rules: ['warden'], boss: 'warden' })
    const s = snap(['9s', '10h', '10d'], config)
    expect(roundMode.apply(config, s, { t: 'move', from: 0, index: 0, to: 1 }).ok).toBe(false)
    expect(roundMode.apply(config, s, { t: 'move', from: 0, index: 0, to: 2 }).ok).toBe(true)
  })

  it('Pedágio cobra o primeiro uso de cada poder, só com moedas para pagar', () => {
    const config = cfg({ rules: ['tollkeeper'], coins: 1, consumables: [{ key: 'd', id: 'dig' }] })
    const s = snap(['#3h 9s'], config)
    expect(canUse(config, s, { t: 'use', key: 'd', column: 0 })).toBe(false)
    const rich = cfg({ ...config, coins: 5 })
    expect(act(rich, s, { t: 'use', key: 'd', column: 0 }).round.coins).toBe(-2)
  })

  it('mesa sem saída: nada a fazer e nenhum poder útil', () => {
    const s = snap(['5s', '9h'])
    expect(roundStuck(baseConfig, s, [])).toBe(true)
    const withDig = cfg({ consumables: [{ key: 'd', id: 'dig' }] })
    const hidden = snap(['#3h 5s', '9h'], withDig)
    expect(roundStuck(withDig, hidden, hidden.round.hand)).toBe(false)
  })

  it('Teleporte ativo tira a mesa do sem saída até a jogada', () => {
    const config = cfg({ consumables: [{ key: 't', id: 'teleport' }] })
    const s = snap(['5s', '9h'], config)
    expect(roundStuck(config, s, s.round.hand)).toBe(false)
    const armed = act(config, s, { t: 'use', key: 't' })
    expect(armed.round.teleport).toBe(true)
    // O poder já foi gasto: só o Teleporte armado segura a mesa viva.
    expect(roundStuck(config, armed, [])).toBe(false)
    const moved = roundMode.apply(config, armed, { t: 'move', from: 0, index: 0, to: 1 })
    expect(moved.ok).toBe(true)
  })

  it('o replay da rodada reproduz o mesmo estado', () => {
    const run = prepareRound(startRun('replay'))
    const config = roundConfig(run)
    let state = initRound(config)
    const actions: RoundAction[] = []
    for (let i = 0; i < 40; i++) {
      const move = state.table.columns.flatMap((c, from) => state.table.columns.map((_, to) => ({ t: 'move' as const, from, index: c.length - 1, to })))
        .find((m) => roundMode.apply(config, state, m).ok)
      const action: RoundAction = move ?? { t: 'deal' }
      const r = roundMode.apply(config, state, action)
      if (!r.ok) break
      actions.push(action)
      state = r.state
    }
    const h = replay(roundMode, config, actions, actions.length)
    expect(h && present(h)).toEqual(state)
  })
})

describe('arcade v2: corrida', () => {
  const won = (run: ArcadeRun, extra: Partial<RoundSnapshot['round']> = {}): ArcadeRun => {
    const ready = prepareRound(run)
    const config = roundConfig(ready)
    const s = initRound(config)
    return finishRound(ready, config, { ...s, score: config.target, round: { ...s.round, ...extra } }, { won: true, spent: [], playMs: 1000 })
  }

  it('9 rodadas em 3 atos, chefe a cada 3, metas da tabela no Iniciante', () => {
    const run = startRun('metas')
    expect(ROUNDS).toHaveLength(MAIN_ROUNDS)
    expect(specFor(run, 1).target).toBe(ROUNDS[0]?.target)
    expect(specFor(run, 4).target).toBe(ROUNDS[3]?.target)
    expect(roundConfig({ ...run, round: 3 }).boss).not.toBeNull()
    expect(roundConfig({ ...run, round: 9 }).boss).toBe('weaver')
    expect(roundConfig({ ...run, round: 9 }).rules).toHaveLength(2)
    expect(specFor({ ...run, difficulty: 2 }, 1).target).toBe(Math.round(((ROUNDS[0]?.target ?? 0) * 1.25) / 10) * 10)
  })

  it('vitória normal: moedas anunciadas, recompensa uma vez, depois a loja', () => {
    const run = won(startRun('moedas'))
    expect(run.phase).toBe('reward')
    expect(run.coins).toBe(6 + 8)
    const picked = chooseReward(run, 2)
    expect(typeof picked).toBe('object')
    const shop = picked as ArcadeRun
    expect(shop.coins).toBe(18)
    expect(shop.phase).toBe('shop')
    expect(chooseReward(shop, 2)).toBe('phase')
  })

  it('loja: sem dinheiro não compra, cheio pede troca, venda devolve metade', () => {
    let run = chooseReward(won(startRun('loja')), null) as ArcadeRun
    const index = run.shop?.items.findIndex((i) => i.kind === 'artifact') ?? 0
    expect(canBuy({ ...run, coins: 0 }, index)).toBe('coins')
    run = { ...run, coins: 100 }
    const bought = buy(run, index) as ArcadeRun
    expect(bought.artifacts).toHaveLength(1)
    expect(buy(bought, index)).toBe('sold')
    const paid = bought.artifacts[0]?.paid ?? 0
    const sold = sell(bought, bought.artifacts[0]?.uid ?? 0) as ArcadeRun
    expect(sold.coins).toBe(bought.coins + Math.floor(paid / 2))
    const full: ArcadeRun = { ...run, artifacts: inst(['copper-web', 'golden-core', 'domino', 'overload', 'vault-key']) }
    expect(canBuy(full, index)).toBe('full')
    expect((buy(full, index, 1) as ArcadeRun).artifacts).toHaveLength(5)
  })

  it('troca de estoque: preço sobe a cada troca e a Ficha da Sorte desconta a primeira', () => {
    let run = { ...(chooseReward(won(startRun('troca')), null) as ArcadeRun), coins: 50 }
    expect(rerollPrice(run)).toBe(3)
    expect(rerollPrice({ ...run, artifacts: inst(['lucky-token']) })).toBe(2)
    run = reroll(run) as ArcadeRun
    expect(run.coins).toBe(47)
    expect(rerollPrice(run)).toBe(4)
    expect(reroll({ ...run, coins: 1 })).toBe('coins')
  })

  it('ofertas estáveis: a mesma corrida gera a mesma loja e o JSON volta igual', () => {
    const a = chooseReward(won(startRun('estavel')), null) as ArcadeRun
    const b = chooseReward(won(startRun('estavel')), null) as ArcadeRun
    expect(a.shop).toEqual(b.shop)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
  })

  it('chefe: três escolhas grandes; espaço extra vale uma vez', () => {
    let run: ArcadeRun = { ...startRun('chefe'), round: 3 }
    run = won(run)
    expect(run.reward?.boss).toBe(true)
    const slot = run.reward?.options.findIndex((o) => o.kind === 'slot') ?? -1
    const next = chooseReward(run, slot) as ArcadeRun
    expect(next.artifactSlots).toBe(6)
    expect(chooseReward(next, slot)).toBe('phase')
  })

  it('derrota vai ao resumo; vitória final conta uma vez e o infinito a preserva', () => {
    const ready = prepareRound(startRun('fim'))
    const config = roundConfig(ready)
    const lost = finishRound(ready, config, initRound(config), { won: false, reason: 'stuck', spent: [], playMs: 0 })
    expect(lost.phase).toBe('summary')
    expect(lost.end).toEqual({ won: false, reason: 'stuck' })

    const final = won({ ...startRun('fim'), round: MAIN_ROUNDS })
    expect(final.victory).toBe(true)
    expect(final.end?.won).toBe(true)
    const endless = continueEndless(final) as ArcadeRun
    expect(endless.victory).toBe(true)
    expect(endless.phase).toBe('reward')
    expect(continueEndless(endless)).toBe('phase')
    const last = ROUNDS[MAIN_ROUNDS - 1]?.target ?? 0
    expect(specFor(endless, 10).target).toBe(Math.round(Math.floor(last * ENDLESS_GROWTH) / 50) * 50)
    expect(specFor(endless, 10).sets).toBe(8)
    expect(stopRun({ ...endless, phase: 'shop' }).end).toEqual({ won: true, reason: 'endless-stop' })
  })

  it('poderes gastos não voltam para a corrida', () => {
    const ready = prepareRound({ ...startRun('gasto'), consumables: ['dig', 'vision'] })
    const config = roundConfig(ready)
    const s = initRound(config)
    const next = finishRound(ready, config, { ...s, score: config.target }, { won: true, spent: [config.consumables[0]?.key ?? ''], playMs: 0 })
    expect(next.consumables).toEqual(['vision'])
  })

  it('eventos: recusar nunca pune; pacto dá moedas e duas maldições', () => {
    const base = { ...startRun('evento'), phase: 'event' as const, event: { id: 'pact' as const, cardIds: [3, 40], artifact: null, price: 0 } }
    const no = resolveEncounter(base, false) as ArcadeRun
    expect([no.coins, Object.keys(no.enchants).length, no.phase]).toEqual([base.coins, 0, 'round'])
    const yes = resolveEncounter(base, true) as ArcadeRun
    expect(yes.coins).toBe(base.coins + 15)
    expect(yes.enchants[3]?.id).toBe('cursed')
  })

  it('a loja leva ao evento nas rodadas certas e à próxima rodada nas outras', () => {
    const shop1 = chooseReward(won(startRun('ev')), null) as ArcadeRun
    expect((leaveShop(shop1) as ArcadeRun).phase).toBe('round')
    const shop2 = chooseReward(won({ ...startRun('ev'), round: 2 }), null) as ArcadeRun
    expect((leaveShop(shop2) as ArcadeRun).phase).toBe('event')
  })
})
