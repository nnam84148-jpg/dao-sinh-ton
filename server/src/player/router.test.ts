import assert from 'node:assert/strict'
import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import request from 'supertest'
import { test } from 'node:test'
import { createPlayerRouter } from './router.js'
import type { PlayerOperations } from './router.js'
import type { PlayerState } from './service.js'

const ownerId = '00000000-0000-4000-8000-000000000001'
const player: PlayerState = {
  id: '00000000-0000-4000-8000-000000000002',
  health: 100,
  hunger: 100,
  x: 800,
  y: 600,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
}

function createTestApp(overrides: Partial<PlayerOperations> = {}) {
  const savedPositions: Array<{ userId: string; x: number; y: number }> = []
  const operations: PlayerOperations = {
    findUserForSession: async (token) =>
      token === 'valid-session'
        ? {
            id: ownerId,
            username: 'islander',
            email: 'islander@example.com',
            createdAt: player.createdAt,
          }
        : null,
    getPlayerForUser: async (userId) => (userId === ownerId ? player : null),
    ensurePlayerForUser: async () => player,
    savePlayerPositionForUser: async (userId, position) => {
      savedPositions.push({ userId, ...position })
      return { ...player, ...position }
    },
    heartbeatPlayerForUser: async (userId) => (userId === ownerId ? player : null),
    ...overrides,
  }

  const app = express()
  app.use(express.json())
  app.use('/api/player', createPlayerRouter(operations))

  return { app, savedPositions }
}

test('player endpoints require a valid session and scope reads to its account', async () => {
  const { app } = createTestApp()

  assert.equal((await request(app).get('/api/player/me')).status, 401)
  assert.equal(
    (await request(app).get('/api/player/me').set('Cookie', 'dao_session=invalid-session')).status,
    401,
  )

  const response = await request(app)
    .get('/api/player/me')
    .set('Cookie', 'dao_session=valid-session')

  assert.equal(response.status, 200)
  assert.equal(response.body.player.id, player.id)
  assert.equal(response.body.player.userId, undefined)
})

test('player creation and heartbeat use the authenticated account', async () => {
  const { app } = createTestApp()
  const cookie = 'dao_session=valid-session'

  const created = await request(app).put('/api/player/me').set('Cookie', cookie)
  assert.equal(created.status, 200)
  assert.equal(created.body.player.id, player.id)

  const heartbeat = await request(app)
    .post('/api/player/me/heartbeat')
    .set('Cookie', cookie)
  assert.equal(heartbeat.status, 200)
})

test('missing players return 404 and database failures reach the API error handler', async () => {
  const cookie = 'dao_session=valid-session'
  const missingPlayerApp = createTestApp({
    getPlayerForUser: async () => null,
  }).app

  const missingPlayer = await request(missingPlayerApp)
    .get('/api/player/me')
    .set('Cookie', cookie)
  assert.equal(missingPlayer.status, 404)
  assert.equal(missingPlayer.body.error, 'Nhân vật chưa được tạo.')

  const databaseError = Object.assign(new Error('query failed'), {
    cause: Object.assign(new Error('relation does not exist'), { code: '42P01' }),
  })
  const databaseFailureApp = createTestApp({
    getPlayerForUser: async () => {
      throw databaseError
    },
  }).app

  databaseFailureApp.use((
    error: unknown,
    _request: Request,
    response: Response,
    next: NextFunction,
  ) => {
    if (response.headersSent) {
      next(error)
      return
    }

    response.status(500).json({ error: 'Đã xảy ra lỗi máy chủ.' })
  })

  const databaseFailure = await request(databaseFailureApp)
    .get('/api/player/me')
    .set('Cookie', cookie)
  assert.equal(databaseFailure.status, 500)
  assert.equal(databaseFailure.body.error, 'Đã xảy ra lỗi máy chủ.')
})

test('position updates reject out-of-bounds or client-selected account data', async () => {
  const { app, savedPositions } = createTestApp()
  const cookie = 'dao_session=valid-session'

  const outOfBounds = await request(app)
    .patch('/api/player/me/position')
    .set('Cookie', cookie)
    .send({ x: 1601, y: 600 })
  assert.equal(outOfBounds.status, 400)

  const clientSelectedUser = await request(app)
    .patch('/api/player/me/position')
    .set('Cookie', cookie)
    .send({ x: 400, y: 500, userId: '00000000-0000-4000-8000-000000000099' })
  assert.equal(clientSelectedUser.status, 400)
  assert.deepEqual(savedPositions, [])

  const valid = await request(app)
    .patch('/api/player/me/position')
    .set('Cookie', cookie)
    .send({ x: 400, y: 500 })
  assert.equal(valid.status, 200)
  assert.deepEqual(savedPositions, [{ userId: ownerId, x: 400, y: 500 }])
})
