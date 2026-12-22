import type { ApiError } from '../src/services/protocol.ts'

/** Um erro que a pessoa vai ler. O texto diz o que houve e o que fazer. */
export class Oops extends Error {
  readonly status: number
  readonly extra: Omit<ApiError, 'error'>
  constructor(status: number, message: string, extra: Omit<ApiError, 'error'> = {}) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export const json = (body: unknown, status = 200, headers: Headers = new Headers()): Response => {
  headers.set('content-type', 'application/json; charset=utf-8')
  headers.set('cache-control', 'no-store')
  headers.set('x-content-type-options', 'nosniff')
  return new Response(JSON.stringify(body), { status, headers })
}

export function readCookies(request: Request): Map<string, string> {
  const out = new Map<string, string>()
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out.set(part.slice(0, i).trim(), part.slice(i + 1).trim())
  }
  return out
}

export const cookie = (name: string, value: string, seconds: number, secure: boolean): string =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? '; Secure' : ''}`

const MAX_BODY = 2_000_000
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) throw new Oops(415, 'Pedido em formato inválido.')
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new Oops(413, 'Pedido grande demais.')
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Oops(413, 'Pedido grande demais.')
  try {
    const body = JSON.parse(text) as unknown
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) return body as Record<string, unknown>
  } catch {
    // Cai no erro de baixo.
  }
  throw new Oops(400, 'Pedido em formato inválido.')
}

export const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** "Chrome no Mac", pelo que o navegador conta de si. */
export function deviceOf(agent: string): { name: string; kind: 'pc' | 'cel' } {
  const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /SamsungBrowser/.test(agent) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(agent) ? 'Firefox' : /Chrome|CriOS/.test(agent) ? 'Chrome' : /Safari/.test(agent) ? 'Safari' : 'Navegador'
  const [system, kind] = /iPhone/.test(agent) ? ['iPhone', 'cel'] as const : /iPad/.test(agent) ? ['iPad', 'cel'] as const
    : /Android/.test(agent) ? ['Android', 'cel'] as const : /Windows/.test(agent) ? ['Windows', 'pc'] as const
      : /Mac OS X|Macintosh/.test(agent) ? ['Mac', 'pc'] as const : /CrOS/.test(agent) ? ['Chromebook', 'pc'] as const
        : /Linux/.test(agent) ? ['Linux', 'pc'] as const : ['computador', 'pc'] as const
  return { name: `${browser} no ${system}`, kind }
}
