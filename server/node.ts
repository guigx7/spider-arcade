import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'

/** Liga o servidor do Node aos pedidos e respostas da web. Vale na Vercel e no servidor local. */
export function toNode(app: (request: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const headers = new Headers()
    for (const [name, value] of Object.entries(req.headers)) {
      if (value !== undefined && !name.startsWith(':')) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
    }
    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    const body = method === 'GET' || method === 'HEAD' ? null : (Readable.toWeb(req) as ReadableStream)
    const reply = await app(new Request(url, { method, headers, body, ...(body ? { duplex: 'half' } : {}) } as RequestInit))
    res.statusCode = reply.status
    reply.headers.forEach((value, name) => { if (name !== 'set-cookie') res.setHeader(name, value) })
    const cookies = reply.headers.getSetCookie()
    if (cookies.length > 0) res.setHeader('set-cookie', cookies)
    res.end(Buffer.from(await reply.arrayBuffer()))
  }
}
