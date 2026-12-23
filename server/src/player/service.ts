import { and, eq, gt, lt } from 'drizzle-orm'
import { getDatabase } from '../db.js'
import { playerGameSessions, players, sessions } from '../schema.js'

export const PLAYER_MAP_WIDTH = 1600
export const PLAYER_MAP_HEIGHT = 1200
export const HUNGER_DRAIN_INTERVAL_MS = 10 * 60 * 1000
export const HEALTH_DRAIN_INTERVAL_MS = 5 * 60 * 1000
export const GAME_HEARTBEAT_TIMEOUT_MS = 30 * 1000

export type SurvivalProgress = {
  health: number
  hunger: number
  hungerProgressMs: number
  healthProgressMs: number
}

type GamePresenceDeadline = {
  lastHeartbeatAt: Date
  sessionExpiresAt: Date
}

type DatabaseTransaction = Parameters<
  Parameters<ReturnType<typeof getDatabase>['transaction']>[0]
>[0]

export type PlayerPosition = {
  x: number
  y: number
}

export type PlayerState = {
  id: string
  health: number
  hunger: number
  x: number
  y: number
  createdAt: Date
  updatedAt: Date
}

export class GameSessionExpiredError extends Error {
  constructor() {
    super('Game session is no longer active')
    this.name = 'GameSessionExpiredError'
  }
}

export function applyOnlineSurvivalTime(
  current: SurvivalProgress,
  elapsedMs: number,
): SurvivalProgress {
  let health = Math.min(100, Math.max(0, current.health))
  let hunger = Math.min(100, Math.max(0, current.hunger))
  let hungerProgressMs = Math.min(
    HUNGER_DRAIN_INTERVAL_MS - 1,
    Math.max(0, Math.floor(current.hungerProgressMs)),
  )
  let healthProgressMs = Math.min(
    HEALTH_DRAIN_INTERVAL_MS - 1,
    Math.max(0, Math.floor(current.healthProgressMs)),
  )
  let remainingMs = Number.isFinite(elapsedMs) ? Math.max(0, Math.floor(elapsedMs)) : 0

  if (hunger > 0) {
    healthProgressMs = 0
    const timeUntilHungerIsEmpty =
      Math.ceil(hunger) * HUNGER_DRAIN_INTERVAL_MS - hungerProgressMs

    if (remainingMs < timeUntilHungerIsEmpty) {
      const totalHungerProgress = hungerProgressMs + remainingMs
      const hungerPointsLost = Math.floor(totalHungerProgress / HUNGER_DRAIN_INTERVAL_MS)

      return {
        health,
        hunger: Math.max(0, hunger - hungerPointsLost),
        hungerProgressMs: totalHungerProgress % HUNGER_DRAIN_INTERVAL_MS,
        healthProgressMs,
      }
    }

    // Carry only the remaining online time into the health timer.
    remainingMs -= timeUntilHungerIsEmpty
    hunger = 0
    hungerProgressMs = 0
  } else {
    hungerProgressMs = 0
  }

  if (health === 0) {
    return { health, hunger, hungerProgressMs, healthProgressMs: 0 }
  }

  const totalHealthProgress = healthProgressMs + remainingMs
  const healthPointsLost = Math.floor(totalHealthProgress / HEALTH_DRAIN_INTERVAL_MS)

  health = Math.max(0, health - healthPointsLost)
  healthProgressMs = health > 0
    ? totalHealthProgress % HEALTH_DRAIN_INTERVAL_MS
    : 0

  return { health, hunger, hungerProgressMs, healthProgressMs }
}

export function getLatestGamePresenceUntil(
  presences: GamePresenceDeadline[],
  heartbeatTimeoutMs = GAME_HEARTBEAT_TIMEOUT_MS,
) {
  let latestUntil: Date | null = null

  for (const presence of presences) {
    const presenceUntil = new Date(Math.min(
      presence.lastHeartbeatAt.getTime() + heartbeatTimeoutMs,
      presence.sessionExpiresAt.getTime(),
    ))

    if (!latestUntil || presenceUntil.getTime() > latestUntil.getTime()) {
      latestUntil = presenceUntil
    }
  }

  return latestUntil
}

export function getOnlineElapsedMs(
  lastProcessedAt: Date,
  presenceUntil: Date | null,
  now: Date,
) {
  if (!presenceUntil) return 0

  return Math.max(
    0,
    Math.min(now.getTime(), presenceUntil.getTime()) - lastProcessedAt.getTime(),
  )
}

const playerStateColumns = {
  id: players.id,
  health: players.health,
  hunger: players.hunger,
  x: players.x,
  y: players.y,
  createdAt: players.createdAt,
  updatedAt: players.updatedAt,
}

async function getPlayerGamePresenceDeadlines(
  transaction: DatabaseTransaction,
  playerId: string,
) {
  return transaction
    .select({
      lastHeartbeatAt: playerGameSessions.lastHeartbeatAt,
      sessionExpiresAt: sessions.expiresAt,
    })
    .from(playerGameSessions)
    .innerJoin(sessions, eq(playerGameSessions.sessionId, sessions.id))
    .where(eq(playerGameSessions.playerId, playerId))
}

async function applyPlayerOnlineTime(
  transaction: DatabaseTransaction,
  currentPlayer: SurvivalProgress & {
    id: string
    survivalProcessedAt: Date
  },
  now: Date,
) {
  const presences = await getPlayerGamePresenceDeadlines(transaction, currentPlayer.id)
  const presenceUntil = getLatestGamePresenceUntil(presences)
  const elapsedMs = getOnlineElapsedMs(currentPlayer.survivalProcessedAt, presenceUntil, now)
  const progress = applyOnlineSurvivalTime(currentPlayer, elapsedMs)

  await transaction
    .update(players)
    .set({
      ...progress,
      survivalProcessedAt: now,
      updatedAt: now,
    })
    .where(eq(players.id, currentPlayer.id))
}

export async function getPlayerForUser(userId: string): Promise<PlayerState | null> {
  const [player] = await getDatabase()
    .select(playerStateColumns)
    .from(players)
    .where(eq(players.userId, userId))
    .limit(1)

  return player ?? null
}

export async function ensurePlayerForUser(userId: string): Promise<PlayerState> {
  await getDatabase()
    .insert(players)
    .values({ userId })
    .onConflictDoNothing({ target: players.userId })

  const player = await getPlayerForUser(userId)

  if (!player) {
    throw new Error('Unable to load player after ensuring player record')
  }

  return player
}

export async function savePlayerPositionForUser(
  userId: string,
  position: PlayerPosition,
): Promise<PlayerState | null> {
  const [player] = await getDatabase()
    .update(players)
    .set({ ...position, updatedAt: new Date() })
    .where(eq(players.userId, userId))
    .returning(playerStateColumns)

  return player ?? null
}

export async function heartbeatPlayerForUser(
  userId: string,
  sessionId: string,
  instanceId: string,
) {
  const database = getDatabase()

  return database.transaction(async (transaction) => {
    const now = new Date()
    const [activeSession] = await transaction
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        gt(sessions.expiresAt, now),
      ))
      .limit(1)
      .for('share')

    if (!activeSession) {
      throw new GameSessionExpiredError()
    }

    const [currentPlayer] = await transaction
      .select({
        id: players.id,
        health: players.health,
        hunger: players.hunger,
        hungerProgressMs: players.hungerProgressMs,
        healthProgressMs: players.healthProgressMs,
        survivalProcessedAt: players.survivalProcessedAt,
      })
      .from(players)
      .where(eq(players.userId, userId))
      .limit(1)
      .for('update')

    if (!currentPlayer) return null

    await applyPlayerOnlineTime(transaction, currentPlayer, now)

    await transaction
      .delete(playerGameSessions)
      .where(and(
        eq(playerGameSessions.playerId, currentPlayer.id),
        lt(
          playerGameSessions.lastHeartbeatAt,
          new Date(now.getTime() - GAME_HEARTBEAT_TIMEOUT_MS),
        ),
      ))

    await transaction
      .insert(playerGameSessions)
      .values({
        playerId: currentPlayer.id,
        sessionId,
        instanceId,
        lastHeartbeatAt: now,
      })
      .onConflictDoUpdate({
        target: [playerGameSessions.sessionId, playerGameSessions.instanceId],
        set: {
          playerId: currentPlayer.id,
          lastHeartbeatAt: now,
        },
      })

    const [updatedPlayer] = await transaction
      .select(playerStateColumns)
      .from(players)
      .where(eq(players.id, currentPlayer.id))
      .limit(1)

    return updatedPlayer ?? null
  })
}

export async function revokeSessionAndFinalizeSurvival(tokenHash: string) {
  const database = getDatabase()

  await database.transaction(async (transaction) => {
    const [session] = await transaction
      .select({ id: sessions.id, userId: sessions.userId })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1)
      .for('update')

    if (!session) return

    const [currentPlayer] = await transaction
      .select({
        id: players.id,
        health: players.health,
        hunger: players.hunger,
        hungerProgressMs: players.hungerProgressMs,
        healthProgressMs: players.healthProgressMs,
        survivalProcessedAt: players.survivalProcessedAt,
      })
      .from(players)
      .where(eq(players.userId, session.userId))
      .limit(1)
      .for('update')

    const now = new Date()
    if (currentPlayer) {
      await applyPlayerOnlineTime(transaction, currentPlayer, now)
    }

    await transaction.delete(sessions).where(eq(sessions.id, session.id))
  })
}
