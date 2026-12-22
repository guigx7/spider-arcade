import { execFileSync } from 'node:child_process'
import { formatVersion } from '../src/utils/version.ts'

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

/** A Vercel baixa só os últimos commits, então a conta certa vem do GitHub: uma página por commit, e a última é o total. */
async function countOnGitHub(owner: string, repo: string, sha: string): Promise<number> {
  const reply = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=1&sha=${sha}`, { headers: { 'user-agent': 'build' } })
  if (!reply.ok) throw new Error(`GitHub respondeu ${reply.status}`)
  const last = /[?&]page=(\d+)[^>]*>; rel="last"/.exec(reply.headers.get('link') ?? '')
  return last ? Number(last[1]) : ((await reply.json()) as unknown[]).length
}

/** Versão do jogo pelo número de commits. Sem como contar todos, não inventa: devolve null. */
export async function appVersion(): Promise<string | null> {
  const { VERCEL, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: repo, VERCEL_GIT_COMMIT_SHA: sha } = process.env
  try {
    if (VERCEL) return owner && repo && sha ? formatVersion(await countOnGitHub(owner, repo, sha)) : null
    if (git('rev-parse', '--is-shallow-repository') === 'true') return null
    return formatVersion(Number(git('rev-list', '--count', 'HEAD')))
  } catch {
    return null
  }
}
