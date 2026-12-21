import { isReduced } from '../store/settingsStore.ts'

/**
 * A festa da sequência completa, em camadas de DOM por cima da mesa:
 * um pilar de luz em pixels sobe da coluna, a tela pisca, o letreiro
 * "Sequência!" estoura no meio e, quando o Rei pousa, o espaço solta raios.
 * Cada peça se remove sozinha quando a animação acaba.
 */

function piece(className: string, style: Record<string, string>, html = ''): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith('--')) element.style.setProperty(key, value)
    else (element.style as unknown as Record<string, string>)[key] = value
  }
  element.innerHTML = html
  document.body.append(element)
  element.addEventListener('animationend', (e) => { if (e.target === element) element.remove() })
  // Garantia: se a animação não rodar (aba oculta), some mesmo assim.
  setTimeout(() => { element.remove() }, 4000)
  return element
}

/** Pilar de luz subindo da coluna onde a sequência fechou. */
export function sequencePillar(x: number, top: number, bottom: number, width: number): void {
  if (isReduced()) return
  piece('seq-pillar', { left: `${x - width / 2}px`, top: `${top}px`, width: `${width}px`, height: `${Math.max(40, bottom - top)}px` })
}

/** Clarão e letreiro no meio da mesa. */
export function sequenceBanner(x: number, y: number, done: number, total: number): void {
  if (isReduced()) return
  piece('seq-flash', {})
  const last = done >= total
  const near = done === total - 1
  const title = last ? 'Mesa limpa!' : near ? 'Falta uma!' : 'Sequência!'
  piece('seq-banner', { left: `${x}px`, top: `${y}px` }, `<b data-text="${title}">${title}</b><small>${done} de ${total}</small>`).dataset.tier = last ? '2' : near ? '1' : '0'
}

/** Raios girando atrás do espaço de sequência que acabou de acender. */
export function slotRays(x: number, y: number, size: number): void {
  if (isReduced()) return
  piece('seq-rays', { left: `${x}px`, top: `${y}px`, '--size': `${size}px` })
}
