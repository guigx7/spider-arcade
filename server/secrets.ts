import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'

/** Senhas, tokens e códigos. No banco só entram resumos; o segredo fica com a pessoa. */
export const newToken = (): string => randomBytes(32).toString('base64url')
export const digest = (value: string): string => createHash('sha256').update(value).digest('base64url')
export const newCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0')
/** O código tem só um milhão de combinações: o resumo leva junto o segredo do pedido, que não está no banco. */
export const codeDigest = (ticket: string, code: string): string => digest(`${ticket}:${code}`)

export function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** scrypt com o custo recomendado pela OWASP (32 MB por conta). */
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const derive = (password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> => new Promise((resolve, reject) => {
  scrypt(password.normalize('NFKC'), salt, 32, cost, (e, key) => { if (e) reject(e); else resolve(key) })
})

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), (await derive(password, salt, COST)).toString('base64url')].join('$')
}

/** Sem conta (ou sem senha), gasta o mesmo tempo: a demora não conta quem existe. */
export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  const [kind, N, r, p, salt, key] = (stored ?? '').split('$')
  if (kind !== 'scrypt' || !salt || !key) {
    await derive(password, randomBytes(16), COST)
    return false
  }
  const got = await derive(password, Buffer.from(salt, 'base64url'), { ...COST, N: Number(N), r: Number(r), p: Number(p) })
  return same(got.toString('base64url'), key)
}
