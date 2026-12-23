import type { Request } from 'express'

export const SESSION_COOKIE_NAME = 'dao_session'

export function readSessionToken(request: Request) {
  const token = request.cookies?.[SESSION_COOKIE_NAME]
  return typeof token === 'string' ? token : undefined
}
