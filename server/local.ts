import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import type { Db, Sql } from './db.ts'
import type { Mailer } from './mail.ts'

/** Sempre a partir da raiz do projeto. */
const SQL = 'server/sql'

/** Banco de verdade (Postgres em WebAssembly) dentro do Node: para desenvolver e testar sem tocar no compartilhado. */
export async function localDb(dir?: string): Promise<Db> {
  const lite = new PGlite(dir)
  for (const file of (await readdir(SQL)).toSorted()) await lite.exec(await readFile(`${SQL}/${file}`, 'utf8'))
  const wrap = (q: PGlite | Transaction): Sql => ({
    query: async <T extends object>(text: string, params: readonly unknown[] = []) => (await q.query<T>(text, [...params])).rows,
  })
  return { ...wrap(lite), tx: (work) => lite.transaction((t) => work(wrap(t))) }
}

/** Em vez de enviar, grava o e-mail numa pasta para abrir no navegador. */
export const fileMailer = (dir: string): Mailer => async (mail) => {
  await mkdir(dir, { recursive: true })
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${mail.key.split('-')[0] ?? 'email'}`
  await writeFile(`${dir}/${name}.html`, mail.html)
  await writeFile(`${dir}/${name}.txt`, `Para: ${mail.to}\nAssunto: ${mail.subject}\n\n${mail.text}\n`)
}
