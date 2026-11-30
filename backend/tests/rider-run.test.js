import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { windowAt } from './helpers/windows.js'
import { Order } from '../src/models/Order.js'
import { User } from '../src/models/User.js'

describe('Rider run', () => {
  let server, baseUrl
  before(async () => { await setupTestDb(); server = app.listen(0); baseUrl = `http://127.0.0.1:${server.address().port}/api/v1` })
  after(async () => { server.close(); await teardownTestDb() })
  beforeEach(async () => { await clearTestDb() })

  const headers = (cookie) => ({ 'Content-Type': 'application/json', cookie, 'x-test-bypass-csrf': '1' })
  const post = (cookie, path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: headers(cookie), body: JSON.stringify(body ?? {}) })
  const get = (cookie, path) => fetch(`${baseUrl}${path}`, { headers: headers(cookie) })

  async function signup(email, role) {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' },
      body: JSON.stringify({ fullName: email.split('@')[0], email, phone: '9876543210', password: 'Password123!' }),
    })
    const cookie = reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    if (role) await User.updateOne({ email }, { $set: { role } })
    return cookie
  }
  async function login(email) {
    const res = await fetch(`${baseUrl}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' }, body: JSON.stringify({ email, password: 'Password123!' }) })
    return res.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
  }

  async function book(customer) {
    const { data: address } = await (await post(customer, '/addresses', {
      label: 'HOME', recipientName: 'Asha', phone: '9876500000', addressLine1: 'Villa 2', addressLine2: 'Whitefield', city: 'Bengaluru', postalCode: '560066',
    })).json()
    const when = windowAt(20)
    return (await (await post(customer, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: when.toISOString() })).json()).data
  }

  test("a rider sees only their own pickups and drops, as one ordered list", async () => {
    const customer = await signup('asha@example.com')
    await signup('ravi@example.com', 'RIDER')
    await signup('kiran@example.com', 'RIDER')
    const ravi = await User.findOne({ email: 'ravi@example.com' })
    const kiran = await User.findOne({ email: 'kiran@example.com' })

    const pickup = await book(customer) // stays BOOKED -> a pickup
    const drop = await book(customer)
    const other = await book(customer)
    await Order.updateOne({ reference: pickup.reference }, { $set: { riderId: ravi._id, pickupScheduledAt: new Date() } }) // a today pickup
    await Order.updateOne({ reference: drop.reference }, { $set: { riderId: ravi._id, currentStatus: 'OUT_FOR_DELIVERY' } })
    await Order.updateOne({ reference: other.reference }, { $set: { riderId: kiran._id } }) // Kiran's, not Ravi's

    const raviCookie = await login('ravi@example.com')
    const run = (await (await get(raviCookie, '/staff/run')).json()).data

    assert.equal(run.counts.pickups, 1)
    assert.equal(run.counts.drops, 1)
    assert.equal(run.counts.total, 2)
    const refs = run.stops.map((s) => s.reference)
    assert.ok(refs.includes(pickup.reference))
    assert.ok(refs.includes(drop.reference))
    assert.ok(!refs.includes(other.reference)) // Kiran's order is not in Ravi's run
    assert.deepEqual(run.stops.map((s) => s.seq), [1, 2]) // numbered in sequence
    assert.deepEqual([...new Set(run.stops.map((s) => s.type))].sort(), ['DROP', 'PICKUP'])
  })

  test('a rider with nothing assigned gets an empty run', async () => {
    await signup('ravi@example.com', 'RIDER')
    const cookie = await login('ravi@example.com')
    const run = (await (await get(cookie, '/staff/run')).json()).data
    assert.equal(run.counts.total, 0)
    assert.deepEqual(run.stops, [])
  })

  test('a customer cannot open a run', async () => {
    const customer = await signup('asha@example.com')
    assert.equal((await get(customer, '/staff/run')).status, 403)
  })
})
