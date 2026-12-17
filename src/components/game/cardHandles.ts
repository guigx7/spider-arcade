import type { MotionValue } from 'motion/react'

/** Acesso direto à posição de cada carta, para o arraste não passar pelo React. */
export interface CardHandle {
  readonly x: MotionValue<number>
  readonly y: MotionValue<number>
  /** Inclinação em graus. */
  readonly tilt: MotionValue<number>
  readonly element: HTMLElement
  /** Interrompe qualquer animação em curso. */
  readonly halt: () => void
}

export const cardHandles = new Map<number, CardHandle>()
