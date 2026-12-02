import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { windowAt } from './helpers/windows.js'
import { TINY_JPEG } from './helpers/photo.js'
import { Laundry } from '../src/models/Laundry.js'
import { Order } from '../src/models/Order.js'
import { Photo } from '../src/models/Photo.js'
import { Activity } from '../src/models/Activity.js'
import { User } from '../src/models/User.js'
import { laundryIndexFor, routingStatus } from '../src/services/routing.service.js'
import { updateSettings } from '../src/services/settings.service.js'


describe('Workflow foundation: laundry routing, proof photos, cut-off', () => {
  let server
  let baseUrl
  before(async () => {
    await setupTestDb()
    server = app.listen(0)
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
  })
  after(async () => { server.close(); await teardownTestDb() })
  beforeEach(async () => { await clearTestDb() })

  const headers = (cookie) => ({ 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}), 'x-test-bypass-csrf': '1' })
  const post = (cookie, path, body) => fetch(`${baseUrl}${path}`, { method: 'POST', headers: headers(cookie), body: JSON.stringify(body ?? {}) })
  const get = (cookie, path) => fetch(`${baseUrl}${path}`, { headers: headers(cookie) })

  async function signup(email) {
    const reg = await post(null, '/auth/register', { fullName: 'Route Tester', email, phone: '9876543210', password: 'Password123!' })
    const cookie = reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    const { data: address } = await (await post(cookie, '/addresses', {
      label: 'HOME', recipientName: 'Route Tester', phone: '9876543210', addressLine1: 'Villa 5', addressLine2: 'Whitefield', city: 'Bengaluru', postalCode: '560066',
    })).json()
    return { cookie, address }
  }
  const book = (cookie, address, extra = {}) =>
    post(cookie, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: windowAt(24).toISOString(), ...extra })

  test('block rule: the day laundry gets 1–50, the other 51–100, then back; days alternate', () => {
    const base = { count: 2, startIndex: 0, anchorDay: '2026-01-01', blockSize: 50 }
    const on = (day, seq) => laundryIndexFor({ ...base, day, seq })
    assert.deepEqual([on('2026-01-01', 1), on('2026-01-01', 50), on('2026-01-01', 51), on('2026-01-01', 100), on('2026-01-01', 101)], [0, 0, 1, 1, 0])
    assert.deepEqual([on('2026-01-02', 1), on('2026-01-02', 51)], [1, 0]) // next day starts with the other laundry
    assert.equal(on('2026-01-03', 1), 0)
    assert.equal(laundryIndexFor({ ...base, count: 0, day: '2026-01-01', seq: 1 }), -1)
  })

  test('new orders are shared between laundries in blocks, and the overview knows what comes next', async () => {
    await updateSettings(null, { blockSize: 2 })
    const [l1, l2] = await Laundry.find().sort({ sort: 1 })
    const { cookie, address } = await signup('route@example.com')
    for (let i = 0; i < 5; i++) assert.equal((await book(cookie, address)).status, 201)
    const orders = await Order.find().sort({ 'routing.seq': 1 })
    const status = await routingStatus()
    const day = status.dayLaundry.id === String(l1._id) ? [l1, l2] : [l2, l1]
    assert.deepEqual(orders.map((o) => String(o.laundryId)), [day[0], day[0], day[1], day[1], day[0]].map((l) => String(l._id)))
    assert.deepEqual(orders.map((o) => o.routing.seq), [1, 2, 3, 4, 5])
    assert.equal(status.bookedToday, 5)
    assert.equal(status.next.id, String(day[0]._id))
    assert.equal(status.leftInBlock, 1)
    // The customer never sees which laundry or block.
    const { data } = await (await get(cookie, `/orders/${orders[0].reference}`)).json()
    assert.equal(data.laundryId, undefined)
    assert.equal(data.routing, undefined)
    assert.equal(data.bag.firstBag, true)
    assert.ok(await Activity.findOne({ action: 'ORDER_BOOKED', reference: orders[0].reference }))
  })

  test('only onboarded laundries (with staff) get orders, whichever laundry’s day it is', async () => {
    await updateSettings(null, { blockSize: 2 })
    const [l1, l2] = await Laundry.find().sort({ sort: 1 })
    await User.create({ fullName: 'Laundry Two Staff', email: 'l2staff@example.com', phone: '9876500001', role: 'STAFF', laundryId: l2._id, isEmailVerified: true })
    const { cookie, address } = await signup('onboard@example.com')
    for (let i = 0; i < 5; i++) assert.equal((await book(cookie, address)).status, 201)
    const orders = await Order.find()
    assert.ok(orders.every((o) => String(o.laundryId) === String(l2._id)))
    assert.equal((await routingStatus()).next.id, String(l2._id))

    // Once Laundry 1 has staff too, it joins the rotation.
    await User.create({ fullName: 'Laundry One Staff', email: 'l1staff@example.com', phone: '9876500002', role: 'STAFF', laundryId: l1._id, isEmailVerified: true })
    const status = await routingStatus()
    assert.ok([String(l1._id), String(l2._id)].includes(status.next.id))
    for (let i = 0; i < 4; i++) assert.equal((await book(cookie, address, { pickupScheduledAt: windowAt(48).toISOString() })).status, 201)
    assert.ok(await Order.exists({ laundryId: l1._id }))
  })

  test('a window closes for booking at the admin cut-off', async () => {
    await updateSettings(null, { bookingCutoffMinutes: 24 * 60 })
    const { cookie, address } = await signup('cutoff@example.com')
    const res = await book(cookie, address, { pickupScheduledAt: windowAt(2).toISOString() })
    assert.equal(res.status, 400)
    assert.ok((await res.json()).error.fields.pickupScheduledAt)
  })

  test('customers see the pickup count and the scale photo for their own order only', async () => {
    const a = await signup('photo-a@example.com')
    const b = await signup('photo-b@example.com')
    const { data: order } = await (await book(a.cookie, a.address, { bookedItems: [{ itemId: 'shirt', count: 10 }] })).json()
    const doc = await Order.findOne({ reference: order.reference })
    const photo = await Photo.create({ orderId: doc._id, kind: 'PICKUP', contentType: 'image/jpeg', data: Buffer.from(TINY_JPEG.split(',')[1], 'base64'), size: 10 })
    doc.pickupCheck = { expectedCount: 10, countedCount: 8, matched: false, note: '2 shirts missing, customer informed', photoId: photo._id, at: new Date() }
    await doc.save()

    const { data } = await (await get(a.cookie, `/orders/${order.reference}`)).json()
    assert.deepEqual({ ...data.pickupCheck, at: undefined }, { expectedCount: 10, countedCount: 8, matched: false, note: '2 shirts missing, customer informed', hasPhoto: true, at: undefined })
    const img = await get(a.cookie, `/orders/${order.reference}/photos/pickup`)
    assert.equal(img.status, 200)
    assert.equal(img.headers.get('content-type'), 'image/jpeg')
    assert.equal((await get(b.cookie, `/orders/${order.reference}/photos/pickup`)).status, 403)
    assert.equal((await get(a.cookie, `/orders/${order.reference}/photos/scale`)).status, 404)

    const bell = await (await get(a.cookie, '/notifications')).json()
    assert.ok(bell.data.some((n) => n.kind === 'PICKUP_MISMATCH' && n.counted === 8 && n.expected === 10))
  })
})
