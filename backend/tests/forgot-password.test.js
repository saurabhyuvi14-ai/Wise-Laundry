import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { outbox } from '../src/services/email.service.js'
import { User } from '../src/models/User.js'

describe('Forgot password', () => {
  let server, baseUrl
  before(async () => { await setupTestDb(); server = app.listen(0); baseUrl = `http://127.0.0.1:${server.address().port}/api/v1` })
  after(async () => { server.close(); await teardownTestDb() })
  beforeEach(async () => { await clearTestDb(); outbox.length = 0 })

  const H = { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' }
  const post = (path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body ?? {}) })
  const register = (email) => post('/auth/register', { fullName: 'Asha Rao', email, phone: '9876543210', password: 'Password123!' })

  test('a password user gets a reset email, and the link resets the password', async () => {
    await register('asha@example.com')
    const res = await post('/auth/forgot-password', { email: 'asha@example.com' })
    assert.equal(res.status, 200)
    const token = (await res.json()).meta.resetTokenNotice
    assert.ok(token)

    // An email with the reset link was queued.
    const mail = outbox.find((m) => m.to === 'asha@example.com' && /reset/i.test(m.subject))
    assert.ok(mail, 'reset email sent')
    assert.match(mail.html, /\/reset-password\?token=/)

    // Reset works; the new password logs in and the old one does not.
    assert.equal((await post('/auth/reset-password', { token, newPassword: 'BrandNew123!' })).status, 200)
    assert.equal((await post('/auth/login', { email: 'asha@example.com', password: 'BrandNew123!' })).status, 200)
    assert.notEqual((await post('/auth/login', { email: 'asha@example.com', password: 'Password123!' })).status, 200) // old password no longer works
  })

  test('an account with no password (Google / email code) can set one through the emailed link', async () => {
    await User.create({ fullName: 'Code User', email: 'code@example.com', phone: '9811122233', role: 'CUSTOMER', isEmailVerified: true })
    const res = await post('/auth/forgot-password', { email: 'code@example.com' })
    assert.equal(res.status, 200)
    const token = (await res.json()).meta.resetTokenNotice
    assert.ok(token)
    assert.ok(outbox.some((m) => m.to === 'code@example.com' && /reset/i.test(m.subject)))
    assert.equal((await post('/auth/reset-password', { token, newPassword: 'BrandNew123!' })).status, 200)
    assert.equal((await post('/auth/login', { email: 'code@example.com', password: 'BrandNew123!' })).status, 200)
  })

  test('an unknown email reveals nothing', async () => {
    const res = await post('/auth/forgot-password', { email: 'nobody@example.com' })
    assert.equal(res.status, 200)
    assert.equal((await res.json()).meta.resetTokenNotice, undefined)
    assert.equal(outbox.length, 0)
  })

  test('a bad reset token is rejected', async () => {
    assert.equal((await post('/auth/reset-password', { token: 'not-a-real-token', newPassword: 'BrandNew123!' })).status, 400)
  })
})
