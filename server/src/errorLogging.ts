import type { Request } from 'express'

type RequestLogContext = Pick<Request, 'method' | 'path'>

function getErrorCode(error: unknown) {
  let current = error

  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof current !== 'object' || current === null) {
      return 'unknown'
    }

    if (
      'code' in current &&
      typeof current.code === 'string' &&
      /^[A-Z0-9_]{1,32}$/.test(current.code)
    ) {
      return current.code
    }

    current = 'cause' in current ? current.cause : undefined
  }

  return 'unknown'
}

export function logApiRequestFailure(
  error: unknown,
  request: RequestLogContext,
  status: number,
) {
  console.error(JSON.stringify({
    event: 'api_request_failed',
    method: request.method,
    path: request.path,
    status,
    errorCode: getErrorCode(error),
  }))
}
