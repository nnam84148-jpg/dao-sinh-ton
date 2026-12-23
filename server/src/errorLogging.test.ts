import assert from 'node:assert/strict'
import { test } from 'node:test'
import { logApiRequestFailure } from './errorLogging.js'

test('API failure logging includes safe request metadata and nested database codes only', () => {
  const databaseError = Object.assign(
    new Error('database message includes a sensitive value'),
    { code: '42P01' },
  )
  const wrappedError = new Error('wrapper message includes another sensitive value', {
    cause: databaseError,
  })
  let logEntry = ''
  const originalError = console.error

  console.error = (message?: unknown) => {
    logEntry = String(message)
  }

  try {
    logApiRequestFailure(wrappedError, {
      method: 'GET',
      path: '/api/player/me',
    }, 500)
  } finally {
    console.error = originalError
  }

  assert.deepEqual(JSON.parse(logEntry), {
    event: 'api_request_failed',
    method: 'GET',
    path: '/api/player/me',
    status: 500,
    errorCode: '42P01',
  })
  assert.doesNotMatch(logEntry, /sensitive value/)
})
