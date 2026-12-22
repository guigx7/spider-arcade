import pg from 'pg'

/** O mínimo que o servidor precisa de um Postgres: serve para o Supabase e para o banco local de testes. */
export interface Sql {
  query<T extends object>(text: string, params?: readonly unknown[]): Promise<T[]>
}
export interface Db extends Sql {
  /** Tudo ou nada. */
  tx<T>(work: (sql: Sql) => Promise<T>): Promise<T>
}

/** Conexão com o Supabase pelo pooler. Consultas sem nome: funcionam no modo de transação. */
export function connect(url: string, ca?: string): Db {
  const target = new URL(url)
  // O modo de TLS é decidido aqui embaixo, não pelo endereço.
  target.searchParams.delete('sslmode')
  const local = ['localhost', '127.0.0.1'].includes(target.hostname)
  const pool = new pg.Pool({
    connectionString: target.toString(), max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000, statement_timeout: 10_000,
    // O certificado do Supabase é assinado por uma autoridade própria: com ela em mãos, confere tudo.
    ssl: local ? false : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
  })
  pool.on('error', (e) => { console.error('Banco: conexão ociosa caiu', e.message) })
  const wrap = (client: pg.Pool | pg.PoolClient): Sql => ({
    query: async <T extends object>(text: string, params: readonly unknown[] = []) => (await client.query(text, [...params])).rows as T[],
  })
  return {
    ...wrap(pool),
    async tx(work) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        const result = await work(wrap(client))
        await client.query('commit')
        return result
      } catch (e) {
        await client.query('rollback').catch(() => undefined)
        throw e
      } finally {
        client.release()
      }
    },
  }
}
