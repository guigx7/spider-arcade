import { present, replay } from '../src/game/history.ts'
import type { CoreAction, SuitCount } from '../src/game/types.ts'
import { ACHIEVEMENT_IDS, isAchievement } from '../src/modes/achievements.ts'
import { ARTIFACTS } from '../src/modes/arcade/artifacts.ts'
import { DECK_IDS, DIFFICULTY_IDS, MAIN_ROUNDS } from '../src/modes/arcade/balance.ts'
import type { ArcadeDeckId, ArtifactId, DifficultyId } from '../src/modes/arcade/types.ts'
import { classicMode } from '../src/modes/classic.ts'
import { dailyConfig, isDateKey } from '../src/modes/daily.ts'
import { applyMatch, CLAIMABLE, grant, mergeLedgers, readLedger, withRhythm, xpCeiling, type Ledger, type Match } from '../src/modes/ledger.ts'
import type { ServerSave, SyncReply } from '../src/services/protocol.ts'
import type { SessionKind } from '../src/store/session.ts'
import type { Sql } from './db.ts'

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const int = (v: unknown, max = 2_000_000_000): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0)
const DAY = 86_400_000
const MAX_ACTIONS = 6000
/** Ninguém joga mais rápido que isto: um tempo menor vira este. */
const FASTEST_MOVE = 200

/**
 * Lê uma partida mandada pelo jogo. No Clássico e no desafio, refaz as jogadas
 * pelo mesmo motor: vitória, pontos e movimentos são os que o servidor achou,
 * não os que chegaram. Devolve null se não for uma partida possível.
 */
export function readMatch(raw: unknown, now: number): Match | null {
  if (!isRecord(raw)) return null
  const { id, kind, day } = raw
  if (typeof id !== 'string' || !/^[\w+-]{1,64}$/.test(id) || typeof day !== 'string' || !isDateKey(day)) return null
  const at = Math.min(now, int(raw['at'], now))
  // O dia é o do relógio de quem jogou: pode estar um dia para lá ou para cá.
  if (at < now - 400 * DAY || Math.abs(Date.parse(`${day}T12:00:00Z`) - at) > 1.6 * DAY) return null
  const base = { id, at, day, hour: int(raw['hour'], 23) }

  if (kind === 'arcade') {
    const { seed, deck, difficulty, build } = raw
    if (typeof seed !== 'string' || seed.length > 64 || !DECK_IDS.includes(deck as ArcadeDeckId) || !DIFFICULTY_IDS.includes(difficulty as DifficultyId)) return null
    const roundsWon = int(raw['roundsWon'], 60)
    const endless = raw['endless'] === true
    const won = roundsWon >= MAIN_ROUNDS
    if (endless && !won) return null
    // Cada rodada leva algum tempo de verdade.
    if (int(raw['time']) < roundsWon * 5000) return null
    return {
      ...base, kind, seed, deck: deck as ArcadeDeckId, difficulty: difficulty as DifficultyId, won, endless, roundsWon,
      round: won && !endless ? MAIN_ROUNDS : roundsWon + 1, score: int(raw['score']), sequences: int(raw['sequences'], roundsWon * 8 + 8),
      bestSequence: int(raw['bestSequence']), bestCascade: int(raw['bestCascade'], 8), time: int(raw['time']),
      build: Array.isArray(build) ? build.filter((a): a is ArtifactId => typeof a === 'string' && Object.hasOwn(ARTIFACTS, a)).slice(0, 7) : [],
    }
  }

  if (kind !== 'classic' && kind !== 'daily') return null
  const { log, result, date } = raw
  if (!isRecord(log) || !isRecord(result) || !Array.isArray(log['actions']) || log['actions'].length > MAX_ACTIONS || !log['actions'].every(isCoreAction)) return null
  let config: { seed: string; suits: SuitCount }
  if (kind === 'daily') {
    if (typeof date !== 'string' || !isDateKey(date) || Math.abs(Date.parse(date) - Date.parse(day)) > DAY) return null
    config = dailyConfig(date)
  } else {
    if (typeof log['seed'] !== 'string' || log['seed'].length > 64 || ![1, 2, 4].includes(raw['suits'] as number)) return null
    config = { seed: log['seed'], suits: raw['suits'] as SuitCount }
  }
  const actions = log['actions'] as CoreAction[]
  const history = replay(classicMode, config, actions, actions.length)
  if (!history) return null
  const { table, score, moves } = present(history)
  const splits = Array.isArray(result['splits']) ? result['splits'].map((n) => int(n)).slice(0, 8) : []
  return {
    ...base, kind, suits: config.suits, ...(kind === 'daily' ? { date: date as string } : {}),
    result: { won: classicMode.status(config, present(history)) === 'won', score, moves, runs: table.completed.length, splits, time: Math.max(int(result['time']), moves * FASTEST_MOVE) },
    hints: int(raw['hints'], 10_000), undos: int(raw['undos'], 10_000), log: { seed: config.seed, actions, cursor: actions.length },
  }
}

function isCoreAction(a: unknown): boolean {
  if (!isRecord(a)) return false
  return a['t'] === 'deal' || (a['t'] === 'move' && [a['from'], a['index'], a['to']].every(Number.isInteger))
}

const KINDS: readonly SessionKind[] = ['classic', 'daily', 'arcade']
const MAX_SAVE = 400_000

interface ProgressRow { readonly ledger: unknown; readonly imports: string[]; readonly rev: number }
interface SaveRow {
  readonly kind: SessionKind; readonly rev: number; readonly game_id: string; readonly payload: Record<string, unknown> | null
  readonly device_id: string; readonly device_name: string; readonly device_kind: 'pc' | 'cel'; readonly saved_at: Date
}
export interface Player { readonly userId: string; readonly device: { readonly id: string; readonly name: string; readonly kind: 'pc' | 'cel' } }

async function openLedger(sql: Sql, userId: string): Promise<{ ledger: Ledger; imports: string[] }> {
  // A trava da linha põe dois aparelhos enviando juntos em fila.
  const [row] = await sql.query<ProgressRow>('select ledger, imports, rev from spdr_progress where user_id = $1 for update', [userId])
  return { ledger: readLedger(row?.ledger), imports: row?.imports ?? [] }
}

async function closeLedger(sql: Sql, userId: string, before: Ledger, after: Ledger, imports: readonly string[]): Promise<void> {
  if (before === after) return
  await sql.query(
    'update spdr_progress set ledger = $2::jsonb, xp = $3, imports = $4::text[], rev = rev + 1, updated_at = now() where user_id = $1',
    [userId, JSON.stringify(after), after.xp, imports],
  )
  const fresh = ACHIEVEMENT_IDS.filter((id) => id in after.achievements && !(id in before.achievements))
  if (fresh.length > 0) {
    await sql.query(
      `insert into spdr_achievements (user_id, id, won_at)
       select $1, a.id, to_timestamp(a.at / 1000.0) from jsonb_to_recordset($2::jsonb) as a(id text, at double precision) on conflict do nothing`,
      [userId, JSON.stringify(fresh.map((id) => ({ id, at: after.achievements[id] || Date.now() })))],
    )
  }
}

/** Recebe o que o aparelho tem de novo e devolve o estado da conta. Repetir o mesmo pedido não muda nada. */
export async function sync(sql: Sql, player: Player, body: Record<string, unknown>, now: number): Promise<Omit<SyncReply, 'user'>> {
  const { userId } = player
  const { ledger: before, imports } = await openLedger(sql, userId)
  let ledger = before

  const incoming = (Array.isArray(body['matches']) ? body['matches'].slice(0, 40) : [])
    .map((m) => readMatch(m, now)).filter((m) => m !== null).toSorted((a, b) => a.at - b.at)
  for (const m of incoming) {
    const { ledger: next, award } = applyMatch(ledger, m)
    const [won, score, time] = m.kind === 'arcade' ? [m.won, m.score, m.time] : [m.result.won, m.result.score, m.result.time]
    const added = await sql.query(
      `insert into spdr_matches (user_id, id, kind, won, score, time_ms, xp, detail, played_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, to_timestamp($9 / 1000.0)) on conflict do nothing returning id`,
      [userId, m.id, m.kind, won, score, time, award.gained, JSON.stringify(m), m.at],
    )
    if (added.length > 0) ledger = next
  }

  for (const claim of Array.isArray(body['claims']) ? body['claims'].slice(0, 40) : []) {
    if (!isRecord(claim) || !isAchievement(claim['id']) || !CLAIMABLE.includes(claim['id'])) continue
    ledger = grant(ledger, [claim['id']], Math.min(now, int(claim['at'], now)) || now).ledger
  }
  ledger = withRhythm(ledger, int(body['rhythm'], 300))
  await closeLedger(sql, userId, before, ledger, imports)
  return { ledger, saves: await syncSaves(sql, player, body, now) }
}

async function syncSaves(sql: Sql, { userId, device }: Player, body: Record<string, unknown>, now: number): Promise<ServerSave[]> {
  const rows = new Map((await sql.query<SaveRow>('select * from spdr_saves where user_id = $1 for update', [userId])).map((r) => [r.kind, r]))
  const uploads = new Map<SessionKind, Record<string, unknown>>()
  for (const s of Array.isArray(body['saves']) ? body['saves'] : []) {
    if (isRecord(s) && KINDS.includes(s['kind'] as SessionKind)) uploads.set(s['kind'] as SessionKind, s)
  }
  const known = isRecord(body['known']) ? body['known'] : {}
  const ids = [...rows.values()].map((r) => r.game_id).concat([...uploads.values()].map((u) => String(u['gameId'])))
  // Partida que já foi registrada acabou: não volta a ficar aberta em aparelho nenhum.
  const over = new Set((ids.length === 0 ? [] : await sql.query<{ id: string }>('select id from spdr_matches where user_id = $1 and id = any($2::text[])', [userId, ids])).map((r) => r.id))

  const reply: ServerSave[] = []
  for (const kind of KINDS) {
    let row = rows.get(kind)
    const up = uploads.get(kind)
    let accepted = false
    const put = async (gameId: string, game: unknown, at: number) => {
      const [saved] = await sql.query<SaveRow>(
        `insert into spdr_saves (user_id, kind, rev, game_id, payload, device_id, device_name, device_kind, saved_at)
         values ($1, $2, 1, $3, $4::jsonb, $5, $6, $7, to_timestamp($8 / 1000.0))
         on conflict (user_id, kind) do update set rev = spdr_saves.rev + 1, game_id = excluded.game_id, payload = excluded.payload,
           device_id = excluded.device_id, device_name = excluded.device_name, device_kind = excluded.device_kind, saved_at = excluded.saved_at
         returning *`,
        [userId, kind, gameId, game === null ? null : JSON.stringify(game), device.id, device.name, device.kind, at],
      )
      row = saved
    }
    if (up) {
      const gameId = String(up['gameId']).slice(0, 80)
      const game = isRecord(up['game']) && JSON.stringify(up['game']).length <= MAX_SAVE ? up['game'] : null
      const at = Math.min(now, int(up['at'], now)) || now
      if (game !== null && over.has(gameId)) {
        // Acabou em outro aparelho: a resposta manda apagar aqui.
        if (row?.game_id === gameId && row.payload) await put(gameId, null, now)
        else if (!row) await put(gameId, null, now)
      } else if (!row || int(up['base']) === row.rev || (game === null && row.game_id === gameId)) {
        await put(gameId, game, at)
        accepted = true
      }
    } else if (row?.payload && over.has(row.game_id)) await put(row.game_id, null, now)
    if (row && (up || int(known[kind]) !== row.rev)) {
      reply.push({
        kind, rev: row.rev, gameId: row.game_id, game: row.payload, at: new Date(row.saved_at).getTime(), accepted,
        device: { name: row.device_name, kind: row.device_kind, mine: row.device_id === device.id },
      })
    }
  }
  return reply
}

/** Traz para a conta o que foi jogado sem ela. O mesmo pacote entra uma vez só. */
export async function importProgress(sql: Sql, userId: string, id: string, raw: unknown): Promise<Ledger> {
  const { ledger: before, imports } = await openLedger(sql, userId)
  if (imports.includes(id)) return before
  const guest = readLedger(raw)
  const merged = mergeLedgers(before, { ...guest, xp: Math.min(guest.xp, xpCeiling(guest)) })
  await closeLedger(sql, userId, before, merged, [...imports, id])
  return merged
}
