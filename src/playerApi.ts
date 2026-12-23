export type PlayerState = {
  id: string
  health: number
  hunger: number
  x: number
  y: number
  createdAt: string
  updatedAt: string
}

export class PlayerApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PlayerApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPlayerState(value: unknown): value is PlayerState {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.health === 'number' &&
    typeof value.hunger === 'number' &&
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  )
}

async function requestPlayerApi(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response

  try {
    response = await fetch(`/api/player/${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new PlayerApiError('Không thể kết nối máy chủ nhân vật.', 0)
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : 'Yêu cầu nhân vật không thành công.'
    throw new PlayerApiError(message, response.status)
  }

  return payload
}

function readPlayer(payload: unknown): PlayerState {
  if (isRecord(payload) && isPlayerState(payload.player)) {
    return payload.player
  }

  throw new PlayerApiError('Phản hồi nhân vật từ máy chủ không hợp lệ.', 500)
}

export async function getPlayer() {
  return readPlayer(await requestPlayerApi('me'))
}

export async function ensurePlayer() {
  return readPlayer(await requestPlayerApi('me', { method: 'PUT' }))
}

export async function getOrCreatePlayer() {
  try {
    return await getPlayer()
  } catch (error) {
    if (error instanceof PlayerApiError && error.status === 404) {
      return ensurePlayer()
    }

    throw error
  }
}

export async function savePlayerPosition(position: { x: number; y: number }) {
  return readPlayer(
    await requestPlayerApi('me/position', {
      method: 'PATCH',
      body: JSON.stringify(position),
    }),
  )
}

export async function sendPlayerHeartbeat(instanceId: string) {
  return readPlayer(
    await requestPlayerApi('me/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ instanceId }),
    }),
  )
}
