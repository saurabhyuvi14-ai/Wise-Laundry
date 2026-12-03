import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { LoginAttempt } from '../src/models/LoginAttempt.js'
import { config } from '../src/config/env.js'

describe('Login brute-force lockout', () => {
  let server
  let baseUrl

  before(async () => {
    await setupTestDb()
    server = app.listen(0)
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
  })

  after(async () => {
    server.close()
    await teardownTestDb()
  })

  beforeEach(async () => {
    await clearTestDb()
  })

  async function register(email, password) {
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' },
      body: JSON.stringify({ fullName: 'Lock Tester', email, phone: '9876543210', password }),
    })
  }

  function login(email, password) {
    return fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' },
      body: JSON.stringify({ email, password }),
    })
  }

  test('locks the account after too many wrong passwords, even when the right one is tried', async () => {
    const email = 'lockme@example.com'
    await register(email, 'Correct123!')

    // Each wrong password is rejected as invalid (not yet locked).
    for (let i = 0; i < config.LOGIN_MAX_FAILED_ATTEMPTS; i++) {
      const res = await login(email, 'Wrong0000!')
      assert.equal(res.status, 400)
    }

    // The limit is now reached: even the correct password is refused with 429.
    const locked = await login(email, 'Correct123!')
    assert.equal(locked.status, 429)
    const body = await locked.json()
    assert.match(body.error.message, /try again/i)
  })

  test('a correct login clears the failed-attempt counter', async () => {
    const email = 'clearme@example.com'
    await register(email, 'Correct123!')

    await login(email, 'Wrong0000!')
    await login(email, 'Wrong0000!')
    // The counter is stored per email AND caller IP, as "email::ip".
    const thisEmail = { email: { $regex: `^${email.replaceAll('.', '\\.')}::` } }
    const before2 = await LoginAttempt.findOne(thisEmail)
    assert.equal(before2.fails, 2)

    const ok = await login(email, 'Correct123!')
    assert.equal(ok.status, 200)

    // Cleared on success, so the next window starts fresh.
    const after = await LoginAttempt.findOne(thisEmail)
    assert.equal(after, null)
  })
})
