/** Acesso tolerante ao LocalStorage: modo privado, cota cheia ou JSON quebrado nunca derrubam o jogo. */
// Nome antigo do projeto, mantido para não perder saves e recordes já gravados.
const PREFIX = 'spidercade:'
/** Valem para o aparelho, com ou sem conta. O resto é separado por conta. */
const SHARED = new Set(['settings', 'account'])

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function read(full: string): unknown {
  try {
    const raw = localStorage.getItem(full)
    return raw === null ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/** Dono do que se lê e grava agora: '' é quem joga sem conta. Já nasce certo, para abrir sem internet. */
let owner = (() => {
  const account = read(`${PREFIX}account`)
  return isRecord(account) && typeof account['id'] === 'string' ? account['id'] : ''
})()
export const storageOwner = (): string => owner
export function setStorageOwner(id: string): void { owner = id }

const keyOf = (key: string, who = owner) => (who && !SHARED.has(key) ? `${PREFIX}u:${who}:${key}` : PREFIX + key)

export const load = (key: string): unknown => read(keyOf(key))
/** Lê o que ficou guardado sem conta, mesmo com uma conta aberta. */
export const loadGuest = (key: string): unknown => read(keyOf(key, ''))

export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(keyOf(key), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function drop(full: string): void {
  try {
    localStorage.removeItem(full)
  } catch {
    // Sem armazenamento disponível não há o que remover.
  }
}
export const remove = (key: string): void => { drop(keyOf(key)) }
export const removeGuest = (key: string): void => { drop(keyOf(key, '')) }

/** Apaga tudo que é da conta aberta neste aparelho. */
export function forgetOwner(id: string): void {
  if (!id) return
  try {
    const mine = Object.keys(localStorage).filter((k) => k.startsWith(`${PREFIX}u:${id}:`))
    mine.forEach(drop)
  } catch {
    // Idem.
  }
}
