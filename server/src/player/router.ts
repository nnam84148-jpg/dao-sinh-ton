import cookieParser from 'cookie-parser'
import { Router } from 'express'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { z } from 'zod'
import { readSessionToken } from '../auth/session.js'
import {
  findGameSessionForToken,
  type PublicUser,
} from '../auth/service.js'
import {
  ensurePlayerForUser,
  GameSessionExpiredError,
  getPlayerForUser,
  heartbeatPlayerForUser,
  PLAYER_MAP_HEIGHT,
  PLAYER_MAP_WIDTH,
  savePlayerPositionForUser,
} from './service.js'

export type PlayerOperations = {
  findGameSessionForToken: typeof findGameSessionForToken
  getPlayerForUser: typeof getPlayerForUser
  ensurePlayerForUser: typeof ensurePlayerForUser
  savePlayerPositionForUser: typeof savePlayerPositionForUser
  heartbeatPlayerForUser: typeof heartbeatPlayerForUser
}

const defaultOperations: PlayerOperations = {
  findGameSessionForToken,
  getPlayerForUser,
  ensurePlayerForUser,
  savePlayerPositionForUser,
  heartbeatPlayerForUser,
}

const positionSchema = z
  .object({
    x: z.number().finite().min(0).max(PLAYER_MAP_WIDTH),
    y: z.number().finite().min(0).max(PLAYER_MAP_HEIGHT),
  })
  .strict()

const heartbeatSchema = z
  .object({
    instanceId: z.string().uuid(),
  })
  .strict()

type SessionHandler = (
  user: PublicUser,
  sessionId: string,
  request: Request,
  response: Response,
  next: NextFunction,
) => Promise<void>

function withPlayerSession(
  operations: PlayerOperations,
  handler: SessionHandler,
): RequestHandler {
  return async (request, response, next) => {
    const token = readSessionToken(request)

    if (!token) {
      response.status(401).json({ error: 'Bạn chưa đăng nhập.' })
      return
    }

    try {
      const session = await operations.findGameSessionForToken(token)
      if (!session) {
        response.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' })
        return
      }

      await handler(session.user, session.id, request, response, next)
    } catch (error) {
      next(error)
    }
  }
}

export function createPlayerRouter(operations: PlayerOperations = defaultOperations) {
  const router = Router()
  router.use(cookieParser())

  router.get(
    '/me',
    withPlayerSession(operations, async (user, _sessionId, _request, response) => {
      const player = await operations.getPlayerForUser(user.id)

      if (!player) {
        response.status(404).json({ error: 'Nhân vật chưa được tạo.' })
        return
      }

      response.status(200).json({ player })
    }),
  )

  router.put(
    '/me',
    withPlayerSession(operations, async (user, _sessionId, _request, response) => {
      const player = await operations.ensurePlayerForUser(user.id)
      response.status(200).json({ player })
    }),
  )

  router.patch(
    '/me/position',
    withPlayerSession(operations, async (user, _sessionId, request, response) => {
      const parsed = positionSchema.safeParse(request.body)

      if (!parsed.success) {
        response.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Tọa độ không hợp lệ.',
        })
        return
      }

      const player = await operations.savePlayerPositionForUser(user.id, parsed.data)

      if (!player) {
        response.status(404).json({ error: 'Nhân vật chưa được tạo.' })
        return
      }

      response.status(200).json({ player })
    }),
  )

  router.post(
    '/me/heartbeat',
    withPlayerSession(operations, async (user, sessionId, request, response) => {
      const parsed = heartbeatSchema.safeParse(request.body)

      if (!parsed.success) {
        response.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Phiên game không hợp lệ.',
        })
        return
      }

      let player
      try {
        player = await operations.heartbeatPlayerForUser(user.id, sessionId, parsed.data.instanceId)
      } catch (error) {
        if (error instanceof GameSessionExpiredError) {
          response.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' })
          return
        }

        throw error
      }

      if (!player) {
        response.status(404).json({ error: 'Nhân vật chưa được tạo.' })
        return
      }

      response.status(200).json({ player })
    }),
  )

  return router
}
