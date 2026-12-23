import { sql } from 'drizzle-orm'
import type { Request, Response } from 'express'
import { getDatabase, MissingDatabaseUrlError } from './db.js'

export async function healthCheck(_request: Request, response: Response) {
  try {
    await getDatabase().execute(sql`select 1`)
    response.status(200).json({ server: 'ok', database: 'connected' })
  } catch (error) {
    if (error instanceof MissingDatabaseUrlError) {
      console.error('Database health check failed: DATABASE_URL is not configured')
      response.status(503).json({ server: 'ok', database: 'not_configured' })
      return
    }

    const rawErrorCode =
      typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'unknown'
    const errorCode = /^[A-Z0-9_]{1,32}$/.test(rawErrorCode) ? rawErrorCode : 'unknown'
    console.error(`Database health check failed (code: ${errorCode})`)
    response.status(503).json({ server: 'ok', database: 'disconnected' })
  }
}
