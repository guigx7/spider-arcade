/**
 * Energia da mesa: os grandes momentos dão um empurrão que acelera o fundo
 * vivo e se esvai sozinho em um ou dois segundos.
 */
let energy = 0

export function kick(amount: number): void {
  energy = Math.min(4, energy + amount)
}

/** Fator de velocidade do fundo neste quadro; já desconta a perda de energia. */
export function drain(dt: number): number {
  energy = Math.max(0, energy - dt * (0.8 + energy * 0.7))
  return 1 + energy * 2.2
}
