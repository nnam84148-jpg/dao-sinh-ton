import { sql } from 'drizzle-orm'
import type { Request, Response } from 'express'
import { getDatabase, MissingDatabaseUrlError } from './db.js'
import { logApiRequestFailure } from './errorLogging.js'

export async function healthCheck(request: Request, response: Response) {
  try {
    await getDatabase().execute(sql`select 1`)
    response.status(200).json({ server: 'ok', database: 'connected' })
  } catch (error) {
    if (error instanceof MissingDatabaseUrlError) {
      logApiRequestFailure(
        { code: 'DATABASE_URL_NOT_CONFIGURED' },
        request,
        503,
      )
      response.status(503).json({ server: 'ok', database: 'not_configured' })
      return
    }

    logApiRequestFailure(error, request, 503)
    response.status(503).json({ server: 'ok', database: 'disconnected' })
  }
}
