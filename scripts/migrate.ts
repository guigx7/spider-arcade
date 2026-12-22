import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { connect } from '../server/db.ts'

/** Cria as tabelas spdr_ no banco de DATABASE_URL. Pode rodar de novo: o que já existe fica como está. */
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const { DATABASE_URL, DATABASE_CA } = process.env
if (!DATABASE_URL) {
  console.error('Falta DATABASE_URL no .env.local. Pegue em Supabase > Connect > Transaction pooler.')
  process.exit(1)
}
const db = connect(DATABASE_URL, DATABASE_CA?.replaceAll('\\n', '\n'))
const dir = new URL('../server/sql/', import.meta.url)
for (const file of (await readdir(dir)).toSorted()) {
  const text = await readFile(new URL(file, dir), 'utf8')
  // Trava: este banco é de outros projetos também.
  const strange = [...text.matchAll(/(?:create|alter|drop)\s+table\s+(?:if (?:not )?exists\s+)?(?:public\.)?([\w%]+)/gi)].map((m) => m[1] ?? '').filter((t) => !t.startsWith('spdr_') && t !== '%I')
  if (strange.length > 0) throw new Error(`${file} mexe em tabela sem o prefixo spdr_: ${strange.join(', ')}`)
  await db.tx((sql) => sql.query(text))
  console.log(`${file}: aplicado`)
}
const tables = await db.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public' and tablename like 'spdr\\_%' order by 1")
console.log(`Tabelas do jogo: ${tables.map((t) => t.name).join(', ')}`)
process.exit(0)
