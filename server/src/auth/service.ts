import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, or } from 'drizzle-orm'
import { getDatabase } from '../db.js'
import { revokeSessionAndFinalizeSurvival } from '../player/service.js'
import { sessions, users } from '../schema.js'
import { hashPassword, verifyPassword } from './password.js'
import type { LoginInput, RegistrationInput } from './validation.js'

export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

export type PublicUser = {
  id: string
  username: string
  email: string
  createdAt: Date
}

export type AuthSession = {
  user: PublicUser
  token: string
}

export class AccountConflictError extends Error {
  constructor() {
    super('Email or username is already registered')
    this.name = 'AccountConflictError'
  }
}

function hashSessionToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function createSessionToken() {
  return randomBytes(32).toString('base64url')
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  )
}

let dummyPasswordHash: Promise<string> | undefined

function getDummyPasswordHash() {
  dummyPasswordHash ??= hashPassword(randomBytes(32).toString('hex'))
  return dummyPasswordHash
}

export async function registerAccount(input: RegistrationInput): Promise<AuthSession> {
  const database = getDatabase()
  const existingUser = await database
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, input.email), eq(users.username, input.username)))
    .limit(1)

  if (existingUser.length > 0) {
    throw new AccountConflictError()
  }

  const passwordHash = await hashPassword(input.password)
  const token = createSessionToken()
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS)

  try {
    const user = await database.transaction(async (transaction) => {
      const [createdUser] = await transaction
        .insert(users)
        .values({
          username: input.username,
          email: input.email,
          passwordHash,
        })
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
          createdAt: users.createdAt,
        })

      await transaction.insert(sessions).values({
        userId: createdUser.id,
        tokenHash,
        expiresAt,
      })

      return createdUser
    })

    return { user, token }
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AccountConflictError()
    }

    throw error
  }
}

export async function loginAccount(input: LoginInput): Promise<AuthSession | null> {
  const database = getDatabase()
  const [user] = await database
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      createdAt: users.createdAt,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1)

  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? (await getDummyPasswordHash()),
  )

  if (!user || !passwordMatches) {
    return null
  }

  const token = createSessionToken()
  await database.insert(sessions).values({
    userId: user.id,
    tokenHash: hashSessionToken(token),
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE_MS),
  })

  const publicUser: PublicUser = {
    id: user.id,
    username: user.username,
    email: user.email,
    createdAt: user.createdAt,
  }
  return { user: publicUser, token }
}

export async function findGameSessionForToken(token: string) {
  const [result] = await getDatabase()
    .select({
      sessionId: sessions.id,
      id: users.id,
      username: users.username,
      email: users.email,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashSessionToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1)

  if (!result) return null

  const { sessionId, ...user } = result
  return { id: sessionId, user }
}

export async function findUserForSession(token: string): Promise<PublicUser | null> {
  const gameSession = await findGameSessionForToken(token)
  return gameSession?.user ?? null
}

export async function revokeSession(token: string) {
  await revokeSessionAndFinalizeSurvival(hashSessionToken(token))
}
