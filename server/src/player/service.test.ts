import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyOnlineSurvivalTime,
  GAME_HEARTBEAT_TIMEOUT_MS,
  getLatestGamePresenceUntil,
  getOnlineElapsedMs,
  HEALTH_DRAIN_INTERVAL_MS,
  HUNGER_DRAIN_INTERVAL_MS,
  type SurvivalProgress,
} from './service.js'

function progress(overrides: Partial<SurvivalProgress> = {}): SurvivalProgress {
  return {
    health: 100,
    hunger: 100,
    hungerProgressMs: 0,
    healthProgressMs: 0,
    ...overrides,
  }
}

test('hunger only drops after ten minutes of accumulated online time', () => {
  const afterNineMinutes = applyOnlineSurvivalTime(progress(), 9 * 60 * 1000)
  assert.deepEqual(afterNineMinutes, progress({ hungerProgressMs: 9 * 60 * 1000 }))

  const afterTenMinutes = applyOnlineSurvivalTime(progress(), HUNGER_DRAIN_INTERVAL_MS)
  assert.deepEqual(afterTenMinutes, progress({ hunger: 99 }))

  const afterFifteenMinutes = applyOnlineSurvivalTime(progress(), 15 * 60 * 1000)
  assert.deepEqual(
    afterFifteenMinutes,
    progress({ hunger: 99, hungerProgressMs: 5 * 60 * 1000 }),
  )
})

test('online progress remainder is preserved across an offline interval', () => {
  const startedAt = new Date('2026-01-01T00:00:00.000Z')
  const afterFirstOnlinePeriod = applyOnlineSurvivalTime(progress(), 9 * 60 * 1000)
  const lastProcessedAt = new Date(startedAt.getTime() + 9 * 60 * 1000)
  const presenceUntil = new Date(lastProcessedAt.getTime() + GAME_HEARTBEAT_TIMEOUT_MS)
  const returnAt = new Date(startedAt.getTime() + 69 * 60 * 1000)
  const timeoutElapsed = getOnlineElapsedMs(lastProcessedAt, presenceUntil, returnAt)
  const afterOfflineTimeout = applyOnlineSurvivalTime(afterFirstOnlinePeriod, timeoutElapsed)
  const resumedPresenceUntil = new Date(returnAt.getTime() + GAME_HEARTBEAT_TIMEOUT_MS)
  const afterReturningOnline = applyOnlineSurvivalTime(
    afterOfflineTimeout,
    getOnlineElapsedMs(returnAt, resumedPresenceUntil, resumedPresenceUntil),
  )

  assert.equal(timeoutElapsed, GAME_HEARTBEAT_TIMEOUT_MS)
  assert.equal(afterOfflineTimeout.hunger, 100)
  assert.equal(afterOfflineTimeout.hungerProgressMs, 9 * 60 * 1000 + GAME_HEARTBEAT_TIMEOUT_MS)
  assert.equal(afterReturningOnline.hunger, 99)
  assert.equal(afterReturningOnline.hungerProgressMs, 0)
})

test('offline time is excluded and heartbeats expire after the server-side timeout', () => {
  const lastHeartbeatAt = new Date('2026-01-01T00:00:00.000Z')
  const oneHourLater = new Date(lastHeartbeatAt.getTime() + 60 * 60 * 1000)
  const presenceUntil = getLatestGamePresenceUntil([{
    lastHeartbeatAt,
    sessionExpiresAt: new Date(lastHeartbeatAt.getTime() + 24 * 60 * 60 * 1000),
  }])

  assert.equal(presenceUntil?.getTime(), lastHeartbeatAt.getTime() + GAME_HEARTBEAT_TIMEOUT_MS)

  const onlineMs = getOnlineElapsedMs(lastHeartbeatAt, presenceUntil, oneHourLater)
  const afterDisconnect = applyOnlineSurvivalTime(progress(), onlineMs)

  assert.equal(onlineMs, GAME_HEARTBEAT_TIMEOUT_MS)
  assert.equal(afterDisconnect.hunger, 100)
  assert.equal(afterDisconnect.hungerProgressMs, GAME_HEARTBEAT_TIMEOUT_MS)
  assert.equal(getOnlineElapsedMs(lastHeartbeatAt, null, oneHourLater), 0)
})

test('multiple tabs extend one online interval instead of adding duplicate time', () => {
  const start = new Date('2026-01-01T00:00:00.000Z')
  const expiresAt = new Date(start.getTime() + 60 * 60 * 1000)
  const latestUntil = getLatestGamePresenceUntil([
    { lastHeartbeatAt: start, sessionExpiresAt: expiresAt },
    {
      lastHeartbeatAt: new Date(start.getTime() + 10_000),
      sessionExpiresAt: expiresAt,
    },
  ])

  assert.equal(
    latestUntil?.getTime(),
    start.getTime() + 10_000 + GAME_HEARTBEAT_TIMEOUT_MS,
  )
  assert.equal(
    getOnlineElapsedMs(start, latestUntil, new Date(start.getTime() + 20_000)),
    20_000,
  )
})

test('duplicate heartbeat requests do not add the same elapsed time twice', () => {
  const start = new Date('2026-01-01T00:00:00.000Z')
  const presenceUntil = new Date(start.getTime() + GAME_HEARTBEAT_TIMEOUT_MS)
  const firstHeartbeatAt = new Date(start.getTime() + 10_000)
  const firstElapsed = getOnlineElapsedMs(start, presenceUntil, firstHeartbeatAt)
  const afterFirstHeartbeat = applyOnlineSurvivalTime(progress(), firstElapsed)
  const repeatedElapsed = getOnlineElapsedMs(firstHeartbeatAt, presenceUntil, firstHeartbeatAt)
  const afterRepeatedHeartbeat = applyOnlineSurvivalTime(afterFirstHeartbeat, repeatedElapsed)

  assert.equal(firstElapsed, 10_000)
  assert.equal(repeatedElapsed, 0)
  assert.deepEqual(afterRepeatedHeartbeat, afterFirstHeartbeat)
})

test('logout finalization counts only through logout and ignores later offline time', () => {
  const start = new Date('2026-01-01T00:00:00.000Z')
  const logoutAt = new Date(start.getTime() + 15_000)
  const presenceUntil = new Date(start.getTime() + GAME_HEARTBEAT_TIMEOUT_MS)
  const onlineBeforeLogout = getOnlineElapsedMs(start, presenceUntil, logoutAt)
  const afterLogout = applyOnlineSurvivalTime(progress(), onlineBeforeLogout)
  const oneHourLater = new Date(logoutAt.getTime() + 60 * 60 * 1000)

  assert.equal(afterLogout.hunger, 100)
  assert.equal(afterLogout.hungerProgressMs, 15_000)
  assert.equal(getOnlineElapsedMs(logoutAt, null, oneHourLater), 0)
})

test('session expiration caps the game presence lease', () => {
  const lastHeartbeatAt = new Date('2026-01-01T00:00:00.000Z')
  const sessionExpiresAt = new Date(lastHeartbeatAt.getTime() + 12_000)
  const presenceUntil = getLatestGamePresenceUntil([{
    lastHeartbeatAt,
    sessionExpiresAt,
  }])

  assert.equal(presenceUntil?.getTime(), sessionExpiresAt.getTime())
})

test('health loss starts only after hunger is empty and preserves its own remainder', () => {
  const hungerReachesZero = applyOnlineSurvivalTime(
    progress({ hunger: 1 }),
    HUNGER_DRAIN_INTERVAL_MS,
  )
  assert.equal(hungerReachesZero.hunger, 0)
  assert.equal(hungerReachesZero.health, 100)

  const afterFourHealthMinutes = applyOnlineSurvivalTime(
    hungerReachesZero,
    4 * 60 * 1000,
  )
  assert.equal(afterFourHealthMinutes.health, 100)
  assert.equal(afterFourHealthMinutes.healthProgressMs, 4 * 60 * 1000)

  const afterFiveHealthMinutes = applyOnlineSurvivalTime(
    afterFourHealthMinutes,
    60 * 1000,
  )
  assert.equal(afterFiveHealthMinutes.health, 99)
  assert.equal(afterFiveHealthMinutes.healthProgressMs, 0)
})

test('online time after hunger reaches zero carries over to the health timer', () => {
  const state = applyOnlineSurvivalTime(
    progress({ hunger: 1, hungerProgressMs: HUNGER_DRAIN_INTERVAL_MS - 60_000 }),
    3 * 60 * 1000,
  )

  assert.equal(state.hunger, 0)
  assert.equal(state.health, 100)
  assert.equal(state.healthProgressMs, 2 * 60 * 1000)
})

test('health never falls below zero and its timer stops at zero health', () => {
  const state = applyOnlineSurvivalTime(
    progress({ health: 1, hunger: 0 }),
    2 * HEALTH_DRAIN_INTERVAL_MS,
  )

  assert.equal(state.health, 0)
  assert.equal(state.healthProgressMs, 0)
})
