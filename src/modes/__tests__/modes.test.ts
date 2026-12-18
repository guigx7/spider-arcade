import { describe, expect, it } from 'vitest'
import { createBot } from '../../game/bot.ts'
import { dealTable } from '../../game/deck.ts'
import { createHistory, present, push, replay } from '../../game/history.ts'
import { findViolations } from '../../game/invariants.ts'
import { cards, show, table } from '../../game/__tests__/helpers.ts'
import { BOSSES, MODIFIERS, PERKS as PERKS_INFO, PERK_IDS, PERK_SLOTS, RUN_CHIPS, TOTAL_ROUNDS } from '../arcade/catalog.ts'
import { arcadeMode, canUsePower, undoLimit, multiplier, objectiveProgress, powerTargets, tallyRun } from '../arcade/mode.ts'
import { beginRound, bossFor, buy, canBuy, canSkip, earned, isBossRound, roundSpec, skipRound, tagFor, finishRound, leaveShop, reroll, rerollPrice, roundConfig, sell, sellPrice, shift, startRun } from '../arcade/run.ts'
import type { ArcadeAction, ArcadeRoundConfig, ArcadeSnapshot, ArcadeState } from '../arcade/types.ts'
import { dailyConfig, dateKey } from '../daily.ts'

const base: ArcadeRoundConfig = {
  seed: 't', round: 1, suits: 1, target: 100000, moveLimit: 50, modifier: 'none',
  objective: { id: 'combo', goal: 3 }, perks: [], powers: [], runsBefore: 0, coins: 0, boss: null, stolen: null,
}
const snap = (columns: string[], over: Partial<ArcadeState> = {}, config = base): ArcadeSnapshot => {
  const s = arcadeMode.init(config)
  return { ...s, table: table(columns), arcade: { ...s.arcade, ...over } }
}
const act = (config: ArcadeRoundConfig, state: ArcadeSnapshot, action: ArcadeAction): ArcadeSnapshot => {
  const r = arcadeMode.apply(config, state, action)
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('desafio diário', () => {
  it('é igual para todos no mesmo dia e muda no dia seguinte', () => {
    const a = dailyConfig('2026-12-17')
    expect(dealTable(a.seed, a.suits)).toEqual(dealTable(a.seed, dailyConfig('2026-12-17').suits))
    expect(dealTable(a.seed, a.suits)).not.toEqual(dealTable(dailyConfig('2026-12-18').seed, a.suits))
  })
  it('usa a data local e cobre as três dificuldades ao longo do ano', () => {
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    const seen = new Set(Array.from({ length: 90 }, (_, i) => dailyConfig(dateKey(new Date(2026, 0, 1 + i))).suits))
    expect([...seen].toSorted()).toEqual([1, 2, 4])
    expect(() => dailyConfig('ontem')).toThrow()
  })
})

describe('arcade: pontos e combo', () => {
  it('liga, multiplica e quebra o combo', () => {
    let s = snap(['#2h 8s', '9s', '#3h 5s', '6s', '10d', '4h'])
    s = act(base, s, { t: 'move', from: 0, index: 1, to: 1 })
    expect(s.arcade.combo).toBe(1)
    expect(s.score).toBe(Math.round(20 * 1.25) + Math.round(15 * 1.25))
    s = act(base, s, { t: 'move', from: 2, index: 1, to: 3 })
    expect(s.arcade.combo).toBe(2)
    s = act(base, s, { t: 'move', from: 5, index: 0, to: 6 })
    expect(s.arcade.combo).toBe(0)
    expect(s.arcade.bestCombo).toBe(2)
    expect(s.arcade.movesLeft).toBe(47)
  })

  it('a mesma carta só paga a ligação uma vez', () => {
    let s = snap(['10h 8s', '9s', '9s'])
    s = act(base, s, { t: 'move', from: 0, index: 1, to: 1 })
    const score = s.score
    s = act(base, s, { t: 'move', from: 1, index: 1, to: 2 })
    expect(s.score).toBe(score)
    expect(s.arcade.combo).toBe(0)
  })

  it('respeita os tetos do multiplicador', () => {
    expect(multiplier(base, 99)).toBe(4)
    expect(multiplier({ ...base, modifier: 'thinLace' }, 99)).toBe(2)
    expect(multiplier({ ...base, perks: ['highCeiling'] }, 99)).toBe(6)
  })

  it('completar sequência paga, devolve movimentos e entrega um poder', () => {
    const s = act(base, snap(['Ks Qs Js 10s 9s 8s 7s 6s 5s 4s 3s 2s', '4h As', '9h']), { t: 'move', from: 1, index: 1, to: 0 })
    expect(s.score).toBeGreaterThanOrEqual(500)
    expect(s.arcade.movesLeft).toBe(50 - 1 + 8)
    expect(s.arcade.powers).toHaveLength(1)
  })

  it('perde sem movimentos e vence ao bater a meta', () => {
    const last = snap(['8s', '9h'], { movesLeft: 1 })
    expect(arcadeMode.status(base, act(base, last, { t: 'move', from: 0, index: 0, to: 1 }))).toBe('lost')
    const easy = { ...base, target: 10 }
    expect(arcadeMode.status(easy, act(easy, snap(['4h 8s', '9s'], { movesLeft: 1 }), { t: 'move', from: 0, index: 1, to: 1 }))).toBe('won')
  })
})

describe('arcade: poderes', () => {
  it('Lanterna revela uma oculta por coluna', () => {
    const s = act(base, snap(['#2h #3h 8s', '9s'], { powers: ['lantern'] }), { t: 'power', power: 'lantern' })
    expect(show(s.table.columns[0])).toBe('#2h 3h 8s')
    expect(s.arcade.powers).toEqual([])
  })
  it('Salto vale por um movimento', () => {
    let s = act(base, snap(['2h 8s', '3s', '5h'], { powers: ['leap'] }), { t: 'power', power: 'leap' })
    s = act(base, s, { t: 'move', from: 0, index: 1, to: 1 })
    expect(show(s.table.columns[1])).toBe('3s 8s')
    expect(arcadeMode.apply(base, s, { t: 'move', from: 1, index: 1, to: 2 }).ok).toBe(false)
  })
  it('Tinta unifica a sequência e pode completá-la', () => {
    const s = act(base, snap(['2h 9s 8h 7c'], { powers: ['dye'] }), { t: 'power', power: 'dye', column: 0 })
    expect(show(s.table.columns[0])).toBe('2h 9s 8s 7s')
    const full = act(base, snap(['Ks Qh Js 10s 9s 8s 7s 6s 5s 4s 3s 2s As'], { powers: ['dye'] }), { t: 'power', power: 'dye', column: 0 })
    expect(full.table.completed).toHaveLength(1)
  })
  it('Pente ordena só as reveladas', () => {
    const s = act(base, snap(['#Kh 3s 9s 5h'], { powers: ['comb'] }), { t: 'power', power: 'comb', column: 0 })
    expect(show(s.table.columns[0])).toBe('#Kh 9s 5h 3s')
  })
  it('recusa poder sem efeito, ausente ou sob Eclipse', () => {
    const s = snap(['9s 8s', '4h'], { powers: ['dye', 'hourglass'] })
    expect(powerTargets(base, s, 'dye')).toEqual([])
    expect(canUsePower(base, s, { t: 'power', power: 'spark' })).toBe(false)
    expect(canUsePower({ ...base, modifier: 'eclipse' }, s, { t: 'power', power: 'hourglass' })).toBe(false)
  })
  it('Ampulheta e Faísca', () => {
    let s = act(base, snap(['2h 8s', '9s'], { powers: ['hourglass', 'spark'] }), { t: 'power', power: 'hourglass' })
    expect(s.arcade.movesLeft).toBe(62)
    s = act(base, s, { t: 'power', power: 'spark' })
    s = act(base, s, { t: 'move', from: 0, index: 1, to: 1 })
    expect(s.score).toBe(50)
    expect(s.arcade.spark).toBe(5)
  })
})

describe('arcade: corrida', () => {
  it('é determinística, não repete modificador e termina na última rodada', () => {
    let run = startRun('R1')
    const seen: string[] = []
    while (run.phase === 'choose' || run.phase === 'playing') {
      run = beginRound(run)
      const config = roundConfig(run)
      expect(roundConfig(run)).toEqual(config)
      seen.push(config.boss ?? config.modifier)
      expect(config.boss !== null).toBe(isBossRound(run.round))
      run = finishRound(run, config, arcadeMode.init(config), true)
      if (run.phase === 'shop') {
        expect(run.shop?.items).toHaveLength(5)
        const shopping = run
        const perk = shopping.shop?.items.findIndex((it, i) => it.kind === 'perk' && canBuy(shopping, i) === null) ?? -1
        if (perk >= 0) run = buy(run, perk)
        run = leaveShop(run)
      }
    }
    expect(run.phase).toBe('cleared')
    expect(run.round).toBe(TOTAL_ROUNDS)
    expect(seen[0]).toBe('none')
    expect(new Set(seen).size).toBe(TOTAL_ROUNDS)
    expect(seen.filter((id) => id in BOSSES)).toHaveLength(3)
    expect(new Set(run.perks).size).toBe(run.perks.length)
  })

  it('objetivo cumprido rende moedas a mais; derrota encerra', () => {
    const run = startRun('R2')
    const config = { ...roundConfig(run), objective: { id: 'combo', goal: 3 } as const }
    const final = snap(['8s'], { bestCombo: 3 }, config)
    expect(objectiveProgress(config, final).done).toBe(true)
    const shop = finishRound(run, config, final, true)
    expect(shop.phase).toBe('shop')
    expect(shop.earnings?.objective).toBe(3)
    expect(shop.earnings && shop.coins - run.coins).toBe(shop.earnings && earned(shop.earnings))
    expect(finishRound(run, config, final, false).phase).toBe('lost')
  })

  it('loja: compra, vende, reordena e troca o estoque com preço crescente', () => {
    const first = startRun('LOJA')
    let run = { ...finishRound(first, roundConfig(first), arcadeMode.init(roundConfig(first)), true), coins: 40 }
    const items = () => run.shop?.items ?? []
    const perks = items().flatMap((it, i) => (it.kind === 'perk' ? [i] : []))
    for (const i of perks) run = buy(run, i)
    expect(run.perks).toHaveLength(perks.length)
    expect(canBuy(run, perks[0] ?? 0)).toBe('sold')
    const [a, b] = run.perks
    run = shift(run, 0, 1)
    expect(run.perks.slice(0, 2)).toEqual([b, a])
    const coins = run.coins
    run = sell(run, 0)
    expect(run.coins).toBe(coins + sellPrice(b ?? 'venom'))
    const before = items()
    const price = run.shop ? rerollPrice(run.shop, run.difficulty) : 0
    run = reroll(run)
    expect(items()).not.toEqual(before)
    expect(run.shop && rerollPrice(run.shop, run.difficulty)).toBe(price + 1)
    const full = { ...run, perks: PERK_IDS.slice(0, PERK_SLOTS) }
    expect(canBuy(full, items().findIndex((it) => it.kind === 'perk'))).not.toBeNull()
    expect(leaveShop(run).round).toBe(2)
  })

  it('dificuldades mudam metas, movimentos, loja e desfazer', () => {
    const easy = startRun('D', 'easy')
    const hard = startRun('D', 'hard')
    expect(easy.powers).toHaveLength(2)
    expect(hard.coins).toBeLessThan(startRun('D').coins)
    expect(roundSpec(4, 'hard').target).toBeGreaterThan(roundSpec(4, 'normal').target)
    expect(roundSpec(4, 'easy').target).toBeLessThan(roundSpec(4, 'normal').target)
    expect(roundSpec(1, 'hard').moveLimit).toBeLessThan(roundSpec(1, 'easy').moveLimit)
    expect(roundConfig(hard).modifier).not.toBe('none')
    expect(roundConfig(easy).modifier).toBe('none')
    expect(undoLimit(hard)).toBeLessThan(undoLimit(easy))
    const shopOf = (run: typeof easy) => finishRound(run, roundConfig(run), arcadeMode.init(roundConfig(run)), true)
    const [e, h] = [shopOf(easy), shopOf(hard)]
    expect(h.shop && rerollPrice(h.shop, 'hard')).toBe((e.shop && rerollPrice(e.shop, 'easy') || 0) + 1)
    expect(h.shop?.items.every((it) => it.price > 3)).toBe(true)
  })

  it('pular dá etiqueta, e as etiquetas mexem na próxima loja', () => {
    let run = startRun('TAGS')
    expect(canSkip(run)).toBe(true)
    // Acha uma corrida em que a etiqueta da rodada 1 vale para a loja.
    for (let i = 0; !['gift', 'sale', 'rare'].includes(tagFor(run)); i++) run = startRun(`TAGS${i}`)
    const tag = tagFor(run)
    run = beginRound(skipRound(run))
    expect(run.round).toBe(2)
    expect(run.tags).toEqual([tag])
    const shop = finishRound(run, roundConfig(run), arcadeMode.init(roundConfig(run)), true)
    expect(shop.tags).toEqual([])
    const first = shop.shop?.items[0]
    if (tag === 'gift') expect(first?.price).toBe(0)
    if (tag === 'rare') expect(first && PERKS_INFO[first.id as keyof typeof PERKS_INFO].rarity).toBe('rare')
    if (tag === 'sale') expect(shop.shop?.items.every((it) => it.price <= 4)).toBe(true)
    const boss = { ...startRun('B'), round: 3 }
    expect(canSkip(boss)).toBe(false)
    expect(skipRound(boss)).toBe(boss)
    expect(bossFor('B', 3)).not.toBe(bossFor('B', 6))
  })

  it('apostas somam regras no Difícil e não valem nas outras', () => {
    expect(startRun('S', 'normal', 5).stake).toBe(0)
    const s2 = startRun('S', 'hard', 2)
    expect([s2.coins, s2.powers.length]).toEqual([0, 0])
    expect(roundSpec(1, 'hard', 1).target).toBeGreaterThan(roundSpec(1, 'hard', 0).target)
    expect(roundSpec(1, 'hard', 4).moveLimit).toBe(roundSpec(1, 'hard', 0).moveLimit - 10)
    expect(roundSpec(3, 'hard', 5).target).toBeGreaterThan(roundSpec(3, 'hard', 4).target)
    expect(roundSpec(2, 'hard', 5).target).toBe(roundSpec(2, 'hard', 4).target)
    const s3 = { ...startRun('S', 'hard', 3), phase: 'playing' as const }
    const shop = finishRound(s3, roundConfig(s3), arcadeMode.init(roundConfig(s3)), true)
    expect(shop.shop?.items.filter((it) => it.kind === 'perk')).toHaveLength(2)
  })

  it('chefes: Tecelã, Casulo, Ladrão, Mariposa e Viúva', () => {
    const weaver = { ...base, boss: 'weaver' as const }
    const fresh = arcadeMode.init(weaver)
    const dealt = act(weaver, { ...fresh, arcade: { ...fresh.arcade, combo: 6 } }, { t: 'deal' })
    expect(dealt.arcade.combo).toBe(0)
    expect(dealt.arcade.movesLeft).toBe(base.moveLimit - 5)
    const cocoon = { ...base, boss: 'cocoon' as const }
    expect(canUsePower(cocoon, snap(['Ks'], { powers: ['hourglass'] }, cocoon), { t: 'power', power: 'hourglass' })).toBe(false)
    expect(undoLimit({ perks: [], difficulty: 'normal' }, 'cocoon')).toBe(0)
    const thiefRun = { ...startRun('LADRAO'), perks: ['venom', 'heavyBody'] as const, round: 3 }
    const thiefCfg = roundConfig({ ...thiefRun, perks: [...thiefRun.perks] })
    if (thiefCfg.boss === 'thief') {
      expect(thiefCfg.stolen).toBe('venom')
      expect(thiefCfg.perks).toEqual(['heavyBody'])
    }
    const moth = { ...base, boss: 'moth' as const }
    const revealed = act(base, snap(['#5s 8h', '9h']), { t: 'move', from: 0, index: 1, to: 1 })
    expect(revealed.arcade.movesLeft).toBe(base.moveLimit - 1)
    const flipped = act(moth, snap(['#5s 8h', '9h'], {}, moth), { t: 'move', from: 0, index: 1, to: 1 })
    expect(flipped.arcade.movesLeft).toBe(base.moveLimit - 2)
    const widow = { ...base, boss: 'widow' as const }
    const idle = act(widow, snap(['Ks 5h', '3c 9d', ''], {}, widow), { t: 'move', from: 1, index: 1, to: 2 })
    expect(idle.arcade.movesLeft).toBe(base.moveLimit - 4)
  })

  it('a conta da sequência passa pelos talentos na ordem da fileira', () => {
    const ctx = { suit: 'hearts' as const, movesLeft: 10, before: 3, firstOfRound: false }
    const plain = tallyRun(base, 0, false, 0, ctx)
    expect(plain.total).toBe(RUN_CHIPS)
    const addFirst = tallyRun({ ...base, perks: ['venom', 'redWidow'] }, 0, false, 0, ctx)
    const timesFirst = tallyRun({ ...base, perks: ['redWidow', 'venom'] }, 0, false, 0, ctx)
    expect(addFirst.total).toBe(RUN_CHIPS * (1 + 5) * 2)
    expect(timesFirst.total).toBe(RUN_CHIPS * (1 * 2 + 5))
    expect(addFirst.steps.map((s) => s.source)).toEqual(['venom', 'redWidow'])
    const grown = tallyRun({ ...base, perks: ['trophy', 'nightSpinner', 'heavyBody'] }, 4, false, 0, ctx)
    expect(grown.steps.map((s) => s.source)).toEqual(['trophy', 'heavyBody'])
    expect(grown.total).toBe((RUN_CHIPS + 120) * (2 + 3))
  })

  it('toda combinação de modificador sobrevive a uma partida e ao replay', () => {
    for (const modifier of Object.keys(MODIFIERS) as (keyof typeof MODIFIERS)[]) {
      const config: ArcadeRoundConfig = { ...base, seed: `m-${modifier}`, suits: 2, modifier, perks: PERK_IDS, powers: ['lantern', 'comb', 'dye'], runsBefore: 4, coins: 9 }
      const bot = createBot()
      let h = createHistory<ArcadeSnapshot, ArcadeAction>(arcadeMode.init(config))
      for (let i = 0; i < 300; i++) {
        const s = present(h)
        const target = s.arcade.powers.map((power): ArcadeAction => {
          const column = powerTargets(config, s, power)[0]
          return { t: 'power', power, ...(column === undefined ? {} : { column }) }
        }).find((a) => a.t === 'power' && canUsePower(config, s, a))
        const action = i % 7 === 3 && target ? target : bot(s.table)
        const r = action && arcadeMode.apply(config, s, action)
        if (!action || !r?.ok) break
        h = push(h, action, r.state)
        if (modifier !== 'none') expect(findViolations(r.state.table)).toEqual([])
      }
      expect(h.actions.length).toBeGreaterThan(5)
      const restored = replay(arcadeMode, config, h.actions, h.cursor)
      expect(restored && present(restored)).toEqual(present(h))
    }
  })
})

it('auxiliar de cartas lê valores e ocultas', () => {
  expect(show(cards('#10h Ks'))).toBe('#10h Ks')
})
