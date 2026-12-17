/** Acesso tolerante ao LocalStorage: modo privado, cota cheia ou JSON quebrado nunca derrubam o jogo. */
// Nome antigo do projeto, mantido para não perder saves e recordes já gravados.
const PREFIX = 'spidercade:'

export function load(key: string): unknown {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Sem armazenamento disponível não há o que remover.
  }
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
