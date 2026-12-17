import { describe, expect, it } from 'vitest'
import { createBot } from '../../game/bot.ts'
import { dealTable } from '../../game/deck.ts'
import { createHistory, present, push, replay } from '../../game/history.ts'
import { findViolations } from '../../game/invariants.ts'
import { cards, show, table } from '../../game/__tests__/helpers.ts'
import { MODIFIERS, PERK_IDS, TOTAL_ROUNDS } from '../arcade/catalog.ts'
import { arcadeMode, canUsePower, multiplier, objectiveProgress, powerTargets } from '../arcade/mode.ts'
import { chooseReward, finishRound, roundConfig, startRun } from '../arcade/run.ts'
import type { ArcadeAction, ArcadeRoundConfig, ArcadeSnapshot, ArcadeState } from '../arcade/types.ts'
import { dailyConfig, dateKey } from '../daily.ts'

const base: ArcadeRoundConfig = {
  seed: 't', round: 1, suits: 1, target: 100000, moveLimit: 50, modifier: 'none',
  objective: { id: 'combo', goal: 3 }, perks: [], powers: [],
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
    while (run.phase === 'playing') {
      const config = roundConfig(run)
      expect(roundConfig(run)).toEqual(config)
      seen.push(config.modifier)
      run = finishRound(run, config, arcadeMode.init(config), true)
      if (run.phase === 'reward') {
        expect(run.offers).toHaveLength(3)
        while (run.phase === 'reward') run = chooseReward(run, 0)
      }
    }
    expect(run.phase).toBe('cleared')
    expect(run.round).toBe(TOTAL_ROUNDS)
    expect(seen[0]).toBe('none')
    expect(new Set(seen).size).toBe(TOTAL_ROUNDS)
    expect(new Set(run.perks).size).toBe(run.perks.length)
  })

  it('objetivo cumprido dá duas escolhas; derrota encerra', () => {
    const run = startRun('R2')
    const config = { ...roundConfig(run), objective: { id: 'combo', goal: 3 } as const }
    const final = snap(['8s'], { bestCombo: 3 }, config)
    expect(objectiveProgress(config, final).done).toBe(true)
    expect(finishRound(run, config, final, true).picksLeft).toBe(2)
    expect(finishRound(run, config, final, false).phase).toBe('lost')
  })

  it('toda combinação de modificador sobrevive a uma partida e ao replay', () => {
    for (const modifier of Object.keys(MODIFIERS) as (keyof typeof MODIFIERS)[]) {
      const config: ArcadeRoundConfig = { ...base, seed: `m-${modifier}`, suits: 2, modifier, perks: PERK_IDS, powers: ['lantern', 'comb', 'dye'] }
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
