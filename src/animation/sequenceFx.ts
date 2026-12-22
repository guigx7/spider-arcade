import { isReduced } from '../store/settingsStore.ts'

/**
 * A festa da sequência completa, em camadas de DOM por cima da mesa:
 * um pilar de luz em pixels sobe da coluna, a tela pisca e, quando
 * o Rei pousa, o espaço solta raios. O letreiro é do palco (StageLayer).
 * Cada peça se remove sozinha quando a animação acaba.
 */

function piece(className: string, style: Record<string, string>): void {
  const element = document.createElement('div')
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith('--')) element.style.setProperty(key, value)
    else (element.style as unknown as Record<string, string>)[key] = value
  }
  document.body.append(element)
  element.addEventListener('animationend', (e) => { if (e.target === element) element.remove() })
  // Garantia: se a animação não rodar (aba oculta), some mesmo assim.
  setTimeout(() => { element.remove() }, 4000)
}

/** Pilar de luz subindo da coluna onde a sequência fechou. */
export function sequencePillar(x: number, top: number, bottom: number, width: number): void {
  if (isReduced()) return
  piece('seq-pillar', { left: `${x - width / 2}px`, top: `${top}px`, width: `${width}px`, height: `${Math.max(40, bottom - top)}px` })
}

/** Clarão curto na tela toda. */
export function screenFlash(): void {
  if (!isReduced()) piece('seq-flash', {})
}

/** Raios girando atrás do espaço de sequência que acabou de acender. */
export function slotRays(x: number, y: number, size: number): void {
  if (isReduced()) return
  piece('seq-rays', { left: `${x}px`, top: `${y}px`, '--size': `${size}px` })
}
