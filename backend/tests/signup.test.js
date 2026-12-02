import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { User } from '../src/models/User.js'
import { EmailLoginCode } from '../src/models/EmailLoginCode.js'

describe('Email sign-up: code, password, details', () => {
  let server, baseUrl
  before(async () => { await setupTestDb(); server = app.listen(0); baseUrl = `http://127.0.0.1:${server.address().port}/api/v1` })
  after(async () => { server.close(); await teardownTestDb() })
  beforeEach(async () => { await clearTestDb() })

  const headers = { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' }
  const post = (path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}) })
  const askCode = async (email) => (await (await post('/auth/email/request', { email, purpose: 'signup' })).json()).meta.codeNotice
  const wrong = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')
  const details = { fullName: 'Neha Singh', phone: '9811122233', password: 'Password123!' }

  test('code check, then the account is made verified with a password, and the code is used up', async () => {
    const code = await askCode('neha@example.com')
    assert.match(code, /^\d{6}$/)

    assert.equal((await post('/auth/signup/check-code', { email: 'neha@example.com', code: wrong(code) })).status, 400)
    const ok = await post('/auth/signup/check-code', { email: 'neha@example.com', code })
    assert.equal(ok.status, 200)
    assert.equal(await User.countDocuments(), 0) // nothing made yet

    const res = await post('/auth/register', { ...details, email: 'neha@example.com', code })
    assert.equal(res.status, 201)
    assert.ok(res.headers.getSetCookie().some((c) => c.startsWith('wise_session=')))
    const saved = await User.findOne({ email: 'neha@example.com' })
    assert.equal(saved.isEmailVerified, true)
    assert.equal(saved.emailVerificationToken, null)
    assert.equal(await EmailLoginCode.countDocuments(), 0)

    // Logs in with the password from now on.
    assert.equal((await post('/auth/login', { email: 'neha@example.com', password: 'Password123!' })).status, 200)
  })

  test('a wrong code cannot create the account', async () => {
    const code = await askCode('neha@example.com')
    const res = await post('/auth/register', { ...details, email: 'neha@example.com', code: wrong(code) })
    assert.equal(res.status, 400)
    assert.ok((await res.json()).error.fields.code)
    assert.equal(await User.countDocuments(), 0)
  })

  test('an email that already has an account is told to log in, at the first step', async () => {
    await User.create({ fullName: 'Old User', email: 'old@example.com', phone: '9811122233', role: 'CUSTOMER', isEmailVerified: true })
    const res = await post('/auth/email/request', { email: 'old@example.com', purpose: 'signup' })
    assert.equal(res.status, 409)
    assert.match((await res.json()).error.fields.email, /Log in/)
  })

  test('an account without a password gets a clear message at login', async () => {
    await User.create({ fullName: 'Google User', email: 'g@example.com', phone: '9811122233', role: 'CUSTOMER', isEmailVerified: true })
    const res = await post('/auth/login', { email: 'g@example.com', password: 'Whatever123!' })
    assert.equal(res.status, 400)
    assert.match((await res.json()).error.message, /no password yet/)
  })

  test('someone who registered another person’s email loses the account once the owner proves it', async () => {
    // Squatter: password account, never verified.
    const squat = await post('/auth/register', { ...details, email: 'owner@example.com' })
    const squatCookie = squat.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    // The real owner signs in with an emailed code.
    const code = (await (await post('/auth/email/request', { email: 'owner@example.com' })).json()).meta.codeNotice
    assert.equal((await post('/auth/email/verify', { email: 'owner@example.com', code })).status, 200)
    // The squatter's password and session no longer work.
    assert.equal((await post('/auth/login', { email: 'owner@example.com', password: details.password })).status, 400)
    assert.equal((await fetch(`${baseUrl}/auth/me`, { headers: { cookie: squatCookie } })).status, 401)
  })
})
