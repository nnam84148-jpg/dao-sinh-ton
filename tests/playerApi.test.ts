import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  getOrCreatePlayer,
  PlayerApiError,
  sendPlayerHeartbeat,
  type PlayerState,
} from '../src/playerApi'

const player: PlayerState = {
  id: '00000000-0000-4000-8000-000000000002',
  health: 100,
  hunger: 99.123456,
  x: 800,
  y: 600,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function installFetchMock(
  responses: Array<{ status: number; body: unknown }>,
  requests: Array<{ url: string; method: string; credentials: RequestCredentials | undefined }>,
) {
  let responseIndex = 0

  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      credentials: init?.credentials,
    })

    const nextResponse = responses[responseIndex]
    responseIndex += 1

    if (!nextResponse) {
      throw new Error('Unexpected extra Player API request')
    }

    return new Response(JSON.stringify(nextResponse.body), {
      status: nextResponse.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

test('existing Player is returned exactly and does not trigger a create request', async () => {
  const originalFetch = globalThis.fetch
  const requests: Array<{
    url: string
    method: string
    credentials: RequestCredentials | undefined
  }> = []

  installFetchMock([{ status: 200, body: { player } }], requests)

  try {
    assert.deepEqual(await getOrCreatePlayer(), player)
    assert.deepEqual(requests, [{
      url: '/api/player/me',
      method: 'GET',
      credentials: 'include',
    }])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('a 404 creates the default Player only through the PUT endpoint', async () => {
  const originalFetch = globalThis.fetch
  const requests: Array<{
    url: string
    method: string
    credentials: RequestCredentials | undefined
  }> = []
  const defaultPlayer = { ...player, health: 100, hunger: 100 }

  installFetchMock([
    { status: 404, body: { error: 'Nhân vật chưa được tạo.' } },
    { status: 200, body: { player: defaultPlayer } },
  ], requests)

  try {
    assert.deepEqual(await getOrCreatePlayer(), defaultPlayer)
    assert.deepEqual(requests.map(({ url, method }) => ({ url, method })), [
      { url: '/api/player/me', method: 'GET' },
      { url: '/api/player/me', method: 'PUT' },
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('server errors do not trigger creation of another Player', async () => {
  const originalFetch = globalThis.fetch
  const requests: Array<{
    url: string
    method: string
    credentials: RequestCredentials | undefined
  }> = []

  installFetchMock([{ status: 500, body: { error: 'Server error' } }], requests)

  try {
    await assert.rejects(
      getOrCreatePlayer(),
      (error: unknown) => error instanceof PlayerApiError && error.status === 500,
    )
    assert.equal(requests.length, 1)
    assert.equal(requests[0].method, 'GET')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('game heartbeat sends its per-game instance id with the authenticated request', async () => {
  const originalFetch = globalThis.fetch
  let heartbeatRequest: {
    url: string
    method: string | undefined
    credentials: RequestCredentials | undefined
    body: BodyInit | null | undefined
  } | undefined

  globalThis.fetch = async (input, init) => {
    heartbeatRequest = {
      url: String(input),
      method: init?.method,
      credentials: init?.credentials,
      body: init?.body,
    }

    return new Response(JSON.stringify({ player }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  try {
    assert.deepEqual(await sendPlayerHeartbeat('00000000-0000-4000-8000-000000000004'), player)
    assert.deepEqual(heartbeatRequest, {
      url: '/api/player/me/heartbeat',
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({ instanceId: '00000000-0000-4000-8000-000000000004' }),
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})
