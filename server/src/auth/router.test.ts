import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { test } from 'node:test'
import { createAuthRouter } from './router.js'
import type { AuthOperations } from './router.js'
import { AccountConflictError } from './service.js'
import type { PublicUser } from './service.js'
import { configureTrustProxy } from '../trustProxy.js'

const validUser: PublicUser = {
  id: '00000000-0000-4000-8000-000000000001',
  username: 'islander',
  email: 'islander@example.com',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
}

function createTestApp(nodeEnv?: string) {
  const sessions = new Map<string, PublicUser>()
  let registeredEmail: string | undefined

  const operations: AuthOperations = {
    register: async (input) => {
      if (registeredEmail === input.email) {
        throw new AccountConflictError()
      }

      registeredEmail = input.email
      sessions.set('register-session', validUser)
      return { user: validUser, token: 'register-session' }
    },
    login: async (input) => {
      if (input.email !== validUser.email || input.password !== 'correct-password') {
        return null
      }

      sessions.set('login-session', validUser)
      return { user: validUser, token: 'login-session' }
    },
    findUserForSession: async (token) => sessions.get(token) ?? null,
    revokeSession: async (token) => {
      sessions.delete(token)
    },
  }

  const app = express()
  configureTrustProxy(app, nodeEnv)
  app.use(express.json())
  app.use('/api/auth', createAuthRouter(operations))

  return app
}

test('registration validates input, creates a cookie session, and omits password fields', async () => {
  const app = createTestApp()
  const invalid = await request(app).post('/api/auth/register').send({
    username: 'ab',
    email: 'not-an-email',
    password: 'short',
  })

  assert.equal(invalid.status, 400)

  const response = await request(app).post('/api/auth/register').send({
    username: 'Islander',
    email: 'ISLANDER@example.com',
    password: 'safe-password-123',
  })

  assert.equal(response.status, 201)
  assert.equal(response.body.user.username, 'islander')
  assert.equal(response.body.user.passwordHash, undefined)
  assert.equal(response.body.user.password_hash, undefined)
  assert.match(response.headers['set-cookie'][0], /HttpOnly/i)
  assert.match(response.headers['set-cookie'][0], /SameSite=Lax/i)
  if (process.env.NODE_ENV === 'production') {
    assert.match(response.headers['set-cookie'][0], /Secure/i)
  }
})

test('registration rejects a duplicate email without returning internal errors', async () => {
  const app = createTestApp()
  const input = {
    username: 'islander',
    email: 'islander@example.com',
    password: 'safe-password-123',
  }

  assert.equal((await request(app).post('/api/auth/register').send(input)).status, 201)

  const duplicate = await request(app).post('/api/auth/register').send({
    ...input,
    username: 'another_user',
  })

  assert.equal(duplicate.status, 409)
  assert.equal(duplicate.body.error, 'Email hoặc tên tài khoản đã được sử dụng.')
})

test('registration accepts six characters and enforces the bcrypt UTF-8 byte limit', async () => {
  const app = createTestApp()
  const baseInput = {
    username: 'survivor',
    email: 'survivor@example.com',
  }

  const tooShort = await request(app).post('/api/auth/register').send({
    ...baseInput,
    password: 'abcde',
  })
  assert.equal(tooShort.status, 400)
  assert.equal(tooShort.body.error, 'Mật khẩu cần ít nhất 6 ký tự.')

  const accepted = await request(app).post('/api/auth/register').send({
    ...baseInput,
    password: 'abc123',
  })
  assert.equal(accepted.status, 201)

  const tooManyUtf8Bytes = await request(app).post('/api/auth/register').send({
    ...baseInput,
    email: 'another-survivor@example.com',
    password: 'é'.repeat(37),
  })
  assert.equal(tooManyUtf8Bytes.status, 400)
  assert.equal(tooManyUtf8Bytes.body.error, 'Mật khẩu không được vượt quá 72 byte UTF-8.')
})

test('login accepts valid credentials and rejects an incorrect password', async () => {
  const app = createTestApp()
  const successfulLogin = await request(app).post('/api/auth/login').send({
    email: validUser.email,
    password: 'correct-password',
  })

  assert.equal(successfulLogin.status, 200)
  assert.equal(successfulLogin.body.user.email, validUser.email)
  assert.equal(successfulLogin.body.user.passwordHash, undefined)
  assert.match(successfulLogin.headers['set-cookie'][0], /HttpOnly/i)

  const failedLogin = await request(app).post('/api/auth/login').send({
    email: validUser.email,
    password: 'incorrect-password',
  })

  assert.equal(failedLogin.status, 401)
  assert.equal(failedLogin.body.error, 'Email hoặc mật khẩu không chính xác.')
})

test('session lookup, unauthenticated access, and logout behave correctly', async () => {
  const app = createTestApp()

  assert.equal((await request(app).get('/api/auth/me')).status, 401)

  const login = await request(app).post('/api/auth/login').send({
    email: validUser.email,
    password: 'correct-password',
  })
  const sessionCookie = login.headers['set-cookie'][0].split(';')[0]

  const currentUser = await request(app).get('/api/auth/me').set('Cookie', sessionCookie)
  assert.equal(currentUser.status, 200)
  assert.equal(currentUser.body.user.username, validUser.username)
  assert.equal(currentUser.body.user.passwordHash, undefined)

  const logout = await request(app).post('/api/auth/logout').set('Cookie', sessionCookie)
  assert.equal(logout.status, 200)

  const afterLogout = await request(app).get('/api/auth/me').set('Cookie', sessionCookie)
  assert.equal(afterLogout.status, 401)
})

test('login attempts are rate limited', async () => {
  const app = createTestApp('production')
  let lastStatus = 0

  for (let attempt = 0; attempt < 11; attempt += 1) {
    const response = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'incorrect-password',
    }).set('X-Forwarded-For', '203.0.113.15')
    lastStatus = response.status
  }

  assert.equal(lastStatus, 429)

  const otherClient = await request(app).post('/api/auth/login').send({
    email: validUser.email,
    password: 'incorrect-password',
  }).set('X-Forwarded-For', '198.51.100.27')

  assert.equal(otherClient.status, 401)
})

test('production trusts the Render proxy hop to resolve the client IP', async () => {
  const app = express()
  configureTrustProxy(app, 'production')
  app.get('/client-ip', (request, response) => {
    response.json({ ip: request.ip })
  })

  const response = await request(app)
    .get('/client-ip')
    .set('X-Forwarded-For', '203.0.113.42')

  assert.equal(response.status, 200)
  assert.equal(response.body.ip, '203.0.113.42')
})
