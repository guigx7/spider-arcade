import { execFileSync } from 'node:child_process'
import { formatVersion } from '../src/utils/version.ts'

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

/** Versão do jogo pelo número de commits. Sem git, ou com histórico cortado, não inventa: devolve null. */
export function appVersion(): string | null {
  try {
    // Servidores de publicação costumam baixar só os últimos commits; busca o resto antes de contar.
    if (git('rev-parse', '--is-shallow-repository') === 'true') git('fetch', '--unshallow', '--quiet')
    return formatVersion(Number(git('rev-list', '--count', 'HEAD')))
  } catch {
    return null
  }
}
