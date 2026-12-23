import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from './password.js'

test('passwords are stored as bcrypt hashes and only verify for the correct password', async () => {
  const password = 'island-survivor-password'
  const passwordHash = await hashPassword(password)

  assert.notEqual(passwordHash, password)
  assert.match(passwordHash, /^\$2[aby]\$12\$/)
  assert.equal(await verifyPassword(password, passwordHash), true)
  assert.equal(await verifyPassword('wrong-password', passwordHash), false)
})
