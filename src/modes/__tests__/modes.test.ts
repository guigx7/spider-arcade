import { describe, expect, it } from 'vitest'
import { dealTable } from '../../game/deck.ts'
import { dailyConfig, dateKey } from '../daily.ts'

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
