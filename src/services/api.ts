import type { ApiError } from './protocol.ts'

/** Um pedido que não deu certo. `status` 0 é falta de conexão. */
export class ApiFail extends Error {
  readonly status: number
  readonly field: string | undefined
  readonly wait: number | undefined
  constructor(status: number, { error, field, wait }: ApiError) {
    super(error)
    this.status = status
    this.field = field
    this.wait = wait
  }
}

export const apiUrl = (path: string): string => new URL(`api/${path}`, document.baseURI).toString()

/** Fala com o servidor do jogo. Com `body`, envia; sem ele, só lê. */
export async function api<T>(path: string, body?: object, keepalive = false): Promise<T> {
  let reply: Response
  try {
    const text = body && JSON.stringify(body)
    reply = await fetch(apiUrl(path), {
      credentials: 'same-origin', cache: 'no-store',
      // O navegador só garante o envio na saída para corpos pequenos.
      ...(text ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: keepalive && text.length < 60_000 } : {}),
    })
  } catch {
    throw new ApiFail(0, { error: 'Sem conexão. Confira a internet e tente de novo.' })
  }
  // Hospedado sem servidor, a resposta é a própria página.
  if (!(reply.headers.get('content-type') ?? '').includes('application/json')) throw new ApiFail(reply.ok ? 404 : reply.status, { error: 'O servidor não respondeu. Tente de novo em instantes.' })
  const data = (await reply.json()) as T | ApiError
  if (!reply.ok) throw new ApiFail(reply.status, data as ApiError)
  return data as T
}
