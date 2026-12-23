import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

let pool: Pool | undefined
let database: ReturnType<typeof drizzle> | undefined

export class MissingDatabaseUrlError extends Error {
  constructor() {
    super('DATABASE_URL is not configured')
    this.name = 'MissingDatabaseUrlError'
  }
}

export function getDatabase() {
  const connectionString = process.env.DATABASE_URL?.trim()

  if (!connectionString) {
    throw new MissingDatabaseUrlError()
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    })
  }

  if (!database) {
    database = drizzle(pool)
  }

  return database
}

export async function closeDatabase() {
  if (pool) {
    await pool.end()
    pool = undefined
    database = undefined
  }
}
