import { DatabaseSync } from 'node:sqlite'
import { AsyncLocalStorage } from 'node:async_hooks'
import pg from 'pg'

// Scope every statement to its own transaction, including nested repository calls.
export async function database(file, suppliedPool) {
  const postgres = !!suppliedPool || /^postgres(ql)?:/.test(file)
  const pool = suppliedPool || (postgres ? new pg.Pool({ connectionString: file, max: 12 }) : null)
  const sqlite = postgres ? null : new DatabaseSync(file)
  const ctx = new AsyncLocalStorage(),
    cache = new Map()
  let serial = Promise.resolve()
  function queue(fn) {
    if (postgres || ctx.getStore()) return fn()
    const p = serial.then(fn)
    serial = p.catch(() => {})
    return p
  }
  async function tx(f) {
    if (ctx.getStore()) return f()
    return queue(async () => {
      const c = postgres ? await pool.connect() : sqlite
      const raw = (sql) => (postgres ? c.query(sql) : c.exec(sql))
      try {
        await raw(postgres ? 'BEGIN' : 'BEGIN IMMEDIATE')
        const result = await ctx.run(c, f)
        await raw('COMMIT')
        return result
      } catch (error) {
        await raw('ROLLBACK')
        throw error
      } finally {
        if (postgres) c.release()
      }
    })
  }
  const exec = (sql) => (postgres ? pool.query(sql) : sqlite.exec(sql))
  function stmt(sql) {
    if (cache.has(sql)) return cache.get(sql)
    let i = 0
    const query = sql.replaceAll('?', () => '$' + ++i)
    const local = sqlite?.prepare(sql)
    const adapter = {}
    for (const op of ['get', 'all', 'run'])
      adapter[op] = (...args) =>
        queue(async () => {
          if (local) return local[op](...args)
          const result = await (ctx.getStore() || pool).query(query, args)
          return op === 'get' ? result.rows[0] : op === 'run' ? { changes: result.rowCount } : result.rows
        })
    cache.set(sql, adapter)
    return adapter
  }
  return { postgres, stmt, tx, exec, close: () => (postgres ? pool.end() : sqlite.close()) }
}
