import { appFromEnv, offline } from './env.ts'
import { toNode } from './node.ts'

/** Entrada na Vercel. O pacote é montado por scripts/vercel-output.ts. */
const app = appFromEnv(process.env)
const answer = app ?? ((request: Request) => Promise.resolve(offline(request)))

export default toNode((request) => {
  // A Vercel manda /api/qualquer/coisa para esta função. O caminho também vem na busca, caso ela troque o endereço.
  const url = new URL(request.url)
  const path = url.searchParams.get('rota')
  if (path === null) return answer(request)
  url.searchParams.delete('rota')
  url.pathname = `/api/${path}`
  return answer(new Request(url, request))
})
