import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drainOnlineHunger } from './service.js'

test('hunger decreases by one point per ten minutes of continuous online activity', () => {
  const start = new Date('2026-01-01T00:00:00.000Z')
  let hunger = 100

  for (let heartbeat = 1; heartbeat <= 60; heartbeat += 1) {
    const previousUpdate = new Date(start.getTime() + (heartbeat - 1) * 10_000)
    const currentUpdate = new Date(start.getTime() + heartbeat * 10_000)
    hunger = drainOnlineHunger(hunger, previousUpdate, currentUpdate)
  }

  assert.ok(Math.abs(hunger - 99) < 0.000001)
})

test('hunger ignores offline gaps and never drops below zero', () => {
  const start = new Date('2026-01-01T00:00:00.000Z')

  assert.equal(
    drainOnlineHunger(100, start, new Date(start.getTime() + 31_000)),
    100,
  )
  assert.equal(
    drainOnlineHunger(62, start, new Date(start.getTime() + 12 * 60 * 60 * 1000)),
    62,
  )
  assert.equal(
    drainOnlineHunger(0.01, start, new Date(start.getTime() + 10_000)),
    0,
  )
})
