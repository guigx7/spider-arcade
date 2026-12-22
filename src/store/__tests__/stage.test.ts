import { beforeEach, describe, expect, it } from 'vitest'
import { COUNT, countLength, countStep, useStage, type Act } from '../stageStore'

const title = (text: string): Act => ({ kind: 'title', text })
const stage = () => useStage.getState()
const finish = () => { stage().done(stage().current?.id ?? -1) }
const shown = () => { const act = stage().current?.act; return act?.kind === 'title' ? act.text : null }

describe('palco', () => {
  beforeEach(() => { stage().clear() })

  it('mostra um ato por vez, na ordem de chegada', () => {
    stage().push(title('Sequência!'))
    stage().push(title('Cascata'))
    stage().push(title('Meta batida'))
    expect(shown()).toBe('Sequência!')
    finish()
    expect(shown()).toBe('Cascata')
    finish()
    expect(shown()).toBe('Meta batida')
    finish()
    expect(stage().current).toBeNull()
  })

  it('ignora o fim de um ato que já saiu de cena', () => {
    stage().push(title('Um'))
    const old = stage().current?.id ?? -1
    stage().push(title('Dois'))
    stage().done(old)
    stage().done(old)
    expect(shown()).toBe('Dois')
  })

  it('retém os pontos até o número chegar ao placar', () => {
    stage().hold(120)
    stage().hold(30)
    stage().release(120)
    expect(stage().held).toBe(30)
    stage().release(999)
    expect(stage().held).toBe(0)
  })

  it('só se apressa com algo em cena, e volta ao normal quando a fila esvazia', () => {
    stage().rush()
    expect(stage().hurry).toBe(false)
    stage().push(title('Um'))
    stage().rush()
    expect(stage().hurry).toBe(true)
    finish()
    expect(stage().hurry).toBe(false)
  })

  it('limpar solta tudo: fila, pontos retidos e poder a caminho', () => {
    stage().push(title('Um'))
    stage().push(title('Dois'))
    stage().hold(50)
    stage().expect('teleport')
    stage().clear()
    expect(stage()).toMatchObject({ current: null, queue: [], held: 0, arriving: null, hurry: false })
  })

  it('a conta não se arrasta com muitos artefatos', () => {
    expect(countStep(0)).toBe(0)
    expect(countLength(0)).toBe(COUNT.build + COUNT.total + COUNT.fly)
    expect(countLength(8)).toBeLessThan(5000)
  })
})
