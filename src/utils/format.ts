export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const number = new Intl.NumberFormat('pt-BR')
export const formatNumber = (n: number): string => number.format(n)
export const formatMult = (n: number): string => `×${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`
export const plural = (n: number, one: string, many: string): string => `${formatNumber(n)} ${n === 1 ? one : many}`

export const suitsLabel = (n: number): string => (n === 1 ? '1 naipe' : `${n} naipes`)
export const DIFFICULTY_NAME = { 1: 'Fácil', 2: 'Médio', 4: 'Difícil' } as const

export const longDate = (key: string): string =>
  new Date(`${key}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

/** Tempo somado de muitas partidas: "2 h 50" ou "48 min". */
export function formatPlayed(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  const h = Math.floor(minutes / 60)
  return h > 0 ? `${formatNumber(h)} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`
}

/** Há quanto tempo, por extenso e curto. */
export function formatAgo(at: number, now = Date.now()): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'ontem'
  return days < 7 ? `há ${days} dias` : new Date(at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}
export const shortDate = (key: string): string => new Date(`${key}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
