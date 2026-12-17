/** Teia em SVG na cor do texto: marca de slots, mesa e menu. */
export function Web({ rings = 5, spokes = 8, className }: { rings?: number; spokes?: number; className?: string }) {
  const at = (r: number, k: number) => {
    const a = (k / spokes) * Math.PI * 2 - Math.PI / 2
    return `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`
  }
  const lines: string[] = []
  for (let k = 0; k < spokes; k++) {
    lines.push(`M50 50L${at(50, k)}`)
    for (let i = 1; i <= rings; i++) {
      const r = (i / rings) * 46
      // Fio levemente tensionado para dentro, como seda entre dois raios.
      lines.push(`M${at(r, k)}Q${at(r * 0.86, k + 0.5)} ${at(r, k + 1)}`)
    }
  }
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d={lines.join('')} fill="none" stroke="currentColor" strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
