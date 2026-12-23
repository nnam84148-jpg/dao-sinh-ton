import { eq } from 'drizzle-orm'
import { getDatabase } from '../db.js'
import { players } from '../schema.js'

export const PLAYER_MAP_WIDTH = 1600
export const PLAYER_MAP_HEIGHT = 1200
const HUNGER_DRAIN_INTERVAL_MS = 10 * 60 * 1000
const ONLINE_HEARTBEAT_GRACE_MS = 30 * 1000

export function drainOnlineHunger(
  hunger: number,
  previousUpdate: Date,
  currentUpdate: Date,
) {
  const elapsedMs = currentUpdate.getTime() - previousUpdate.getTime()
  if (elapsedMs <= 0 || elapsedMs > ONLINE_HEARTBEAT_GRACE_MS) {
    return hunger
  }

  return Math.max(0, hunger - elapsedMs / HUNGER_DRAIN_INTERVAL_MS)
}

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

const playerStateColumns = {
  id: players.id,
  health: players.health,
  hunger: players.hunger,
  x: players.x,
  y: players.y,
  createdAt: players.createdAt,
  updatedAt: players.updatedAt,
}

async function updateOnlinePlayer(userId: string, position?: PlayerPosition) {
  const database = getDatabase()

  return database.transaction(async (transaction) => {
    const [currentPlayer] = await transaction
      .select({
        hunger: players.hunger,
        hungerUpdatedAt: players.hungerUpdatedAt,
      })
      .from(players)
      .where(eq(players.userId, userId))
      .limit(1)
      .for('update')

    if (!currentPlayer) {
      return null
    }

    const now = new Date()
    const [updatedPlayer] = await transaction
      .update(players)
      .set({
        ...(position ?? {}),
        hunger: drainOnlineHunger(currentPlayer.hunger, currentPlayer.hungerUpdatedAt, now),
        hungerUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(players.userId, userId))
      .returning(playerStateColumns)

    return updatedPlayer ?? null
  })
}

export async function getPlayerForUser(userId: string) {
  return updateOnlinePlayer(userId)
}

export async function ensurePlayerForUser(userId: string) {
  await getDatabase()
    .insert(players)
    .values({ userId })
    .onConflictDoNothing({ target: players.userId })

  const player = await updateOnlinePlayer(userId)

  if (!player) {
    throw new Error('Unable to load player after ensuring player record')
  }

  return player
}

export async function savePlayerPositionForUser(
  userId: string,
  position: PlayerPosition,
) {
  return updateOnlinePlayer(userId, position)
}

export async function heartbeatPlayerForUser(userId: string) {
  return updateOnlinePlayer(userId)
}
