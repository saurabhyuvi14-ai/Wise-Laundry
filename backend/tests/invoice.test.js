import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { Order } from '../src/models/Order.js'
import { User } from '../src/models/User.js'

const HOUR = 60 * 60 * 1000

describe('PDF invoice', () => {
  let server, baseUrl
  before(async () => { await setupTestDb(); server = app.listen(0); baseUrl = `http://127.0.0.1:${server.address().port}/api/v1` })
  after(async () => { server.close(); await teardownTestDb() })
  beforeEach(async () => { await clearTestDb() })

  const headers = (cookie) => ({ 'Content-Type': 'application/json', cookie, 'x-test-bypass-csrf': '1' })
  const post = (cookie, path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: headers(cookie), body: JSON.stringify(body ?? {}) })
  const get = (cookie, path) => fetch(`${baseUrl}${path}`, { headers: headers(cookie) })

  async function signup(email) {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-bypass-csrf': '1' },
      body: JSON.stringify({ fullName: 'Asha Rao', email, phone: '9876543210', password: 'Password123!' }),
    })
    return reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
  }

  async function bookOrder(customer) {
    const { data: address } = await (await post(customer, '/addresses', {
      label: 'HOME', recipientName: 'Asha', phone: '9876543210', addressLine1: 'Villa 2', addressLine2: 'Whitefield', city: 'Bengaluru', postalCode: '560066',
    })).json()
    const when = new Date(Date.now() + 30 * HOUR); when.setUTCMinutes(0, 0, 0)
    return (await (await post(customer, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: when.toISOString() })).json()).data
  }

  async function bill(staff, ref) {
    await Order.updateOne({ reference: ref }, { $set: { currentStatus: 'PICKED_UP' } })
    await post(staff, `/staff/orders/${ref}/bill`, { quantity: 4 })
  }

  test('a billed order downloads as a PDF', async () => {
    const customer = await signup('asha@example.com')
    const staff = await signup('staff@example.com')
    await User.updateOne({ email: 'staff@example.com' }, { $set: { role: 'STAFF' } })
    const order = await bookOrder(customer)
    await bill(staff, order.reference)

    const res = await get(customer, `/orders/${order.id}/invoice`)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type'), /application\/pdf/)
    assert.match(res.headers.get('content-disposition'), new RegExp(order.reference))
    const buf = Buffer.from(await res.arrayBuffer())
    assert.equal(buf.subarray(0, 5).toString(), '%PDF-')
    assert.ok(buf.length > 500)
  })

  test('no invoice before the order is billed', async () => {
    const customer = await signup('asha@example.com')
    const order = await bookOrder(customer)
    const res = await get(customer, `/orders/${order.id}/invoice`)
    assert.equal(res.status, 409)
    assert.equal((await res.json()).error.code, 'NO_BILL')
  })

  test("another customer cannot download my invoice", async () => {
    const customer = await signup('asha@example.com')
    const staff = await signup('staff@example.com')
    await User.updateOne({ email: 'staff@example.com' }, { $set: { role: 'STAFF' } })
    const order = await bookOrder(customer)
    await bill(staff, order.reference)
    const other = await signup('other@example.com')
    assert.equal((await get(other, `/orders/${order.id}/invoice`)).status, 403)
  })
})
