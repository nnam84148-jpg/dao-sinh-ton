import cookieParser from 'cookie-parser'
import { Router } from 'express'
import type { Request, Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  AccountConflictError,
  findUserForSession,
  loginAccount,
  registerAccount,
  revokeSession,
  SESSION_MAX_AGE_MS,
} from './service.js'
import { loginSchema, registrationSchema } from './validation.js'

const SESSION_COOKIE = 'dao_session'
const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
}

export type AuthOperations = {
  register: typeof registerAccount
  login: typeof loginAccount
  findUserForSession: typeof findUserForSession
  revokeSession: typeof revokeSession
}

const defaultOperations: AuthOperations = {
  register: registerAccount,
  login: loginAccount,
  findUserForSession,
  revokeSession,
}

function createAuthRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({ error: 'Quá nhiều lần thử. Vui lòng thử lại sau.' })
    },
  })
}

function readSessionToken(request: Request) {
  const token = request.cookies?.[SESSION_COOKIE]
  return typeof token === 'string' ? token : undefined
}

function setSessionCookie(response: Response, token: string) {
  response.cookie(SESSION_COOKIE, token, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  })
}

function clearSessionCookie(response: Response) {
  response.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS)
}

export function createAuthRouter(operations: AuthOperations = defaultOperations) {
  const router = Router()
  const rateLimitAuth = createAuthRateLimit()

  router.use(cookieParser())

  router.post('/register', rateLimitAuth, async (request, response, next) => {
    const parsed = registrationSchema.safeParse(request.body)

    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' })
      return
    }

    try {
      const session = await operations.register(parsed.data)
      setSessionCookie(response, session.token)
      response.status(201).json({ user: session.user })
    } catch (error) {
      if (error instanceof AccountConflictError) {
        response.status(409).json({ error: 'Email hoặc tên tài khoản đã được sử dụng.' })
        return
      }

      next(error)
    }
  })

  router.post('/login', rateLimitAuth, async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body)

    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' })
      return
    }

    try {
      const session = await operations.login(parsed.data)

      if (!session) {
        response.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' })
        return
      }

      setSessionCookie(response, session.token)
      response.status(200).json({ user: session.user })
    } catch (error) {
      next(error)
    }
  })

  router.post('/logout', async (request, response, next) => {
    try {
      const token = readSessionToken(request)
      if (token) {
        await operations.revokeSession(token)
      }
      clearSessionCookie(response)
      response.status(200).json({ ok: true })
    } catch (error) {
      next(error)
    }
  })

  router.get('/me', async (request, response, next) => {
    const token = readSessionToken(request)

    if (!token) {
      response.status(401).json({ error: 'Bạn chưa đăng nhập.' })
      return
    }

    try {
      const user = await operations.findUserForSession(token)

      if (!user) {
        clearSessionCookie(response)
        response.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' })
        return
      }

      response.status(200).json({ user })
    } catch (error) {
      next(error)
    }
  })

  return router
}
