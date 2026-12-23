export type AccountUser = {
  id: string
  username: string
  email: string
  createdAt: string
}

export class AuthApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAccountUser(value: unknown): value is AccountUser {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    typeof value.email === 'string' &&
    typeof value.createdAt === 'string'
  )
}

async function requestAuthApi(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response

  try {
    response = await fetch(`/api/auth/${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new AuthApiError('Không thể kết nối máy chủ. Vui lòng thử lại.', 0)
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
        : 'Yêu cầu không thành công.'
    throw new AuthApiError(message, response.status)
  }

  return payload
}

function readUser(payload: unknown): AccountUser {
  if (isRecord(payload) && isAccountUser(payload.user)) {
    return payload.user
  }

  throw new AuthApiError('Phản hồi máy chủ không hợp lệ.', 500)
}

export async function getCurrentUser() {
  return readUser(await requestAuthApi('me'))
}

export async function registerAccount(input: {
  username: string
  email: string
  password: string
}) {
  return readUser(
    await requestAuthApi('register', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  )
}

export async function loginAccount(input: { email: string; password: string }) {
  return readUser(
    await requestAuthApi('login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  )
}

export async function logoutAccount() {
  await requestAuthApi('logout', { method: 'POST' })
}
