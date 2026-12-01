import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { windowAt } from './helpers/windows.js'
import { config } from '../src/config/env.js'
import { Bag } from '../src/models/Bag.js'
import { User } from '../src/models/User.js'
import { Order } from '../src/models/Order.js'
import { isWindowStart, windowAtOrAfter } from '../src/services/pickupWindows.js'

const HOUR = 60 * 60 * 1000

describe('Customer booking: area, windows, clothes and bags', () => {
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
    const reg = await post(null, '/auth/register', { fullName: 'Booking Tester', email, phone: '9876543210', password: 'Password123!' })
    const cookie = reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    const { data: address } = await (await post(cookie, '/addresses', {
      label: 'HOME', recipientName: 'Booking Tester', phone: '9876543210', addressLine1: 'Villa 5', addressLine2: 'Whitefield', city: 'Bengaluru', postalCode: '560066',
    })).json()
    return { cookie, address }
  }
  const book = (cookie, address, extra = {}) =>
    post(cookie, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: windowAt(24).toISOString(), ...extra })

  test('area check says yes inside the radius and no outside, without giving the distance away', async () => {
    const saved = config.SERVICE_AREA_RADIUS_KM
    config.SERVICE_AREA_RADIUS_KM = 3
    try {
      const centre = { lat: config.SERVICE_AREA_CENTER_LAT, lng: config.SERVICE_AREA_CENTER_LNG }
      const near = await (await post(null, '/catalog/area-check', { lat: centre.lat + 0.01, lng: centre.lng })).json() // ~1.1 km
      assert.deepEqual(near.data, { serviceable: true, message: null })
      const far = await (await post(null, '/catalog/area-check', { lat: centre.lat + 0.05, lng: centre.lng })).json() // ~5.6 km
      assert.deepEqual(far.data, { serviceable: false, message: 'Not serviceable at this location' })
      assert.equal((await post(null, '/catalog/area-check', { lat: 'x', lng: 1 })).status, 400)
    } finally {
      config.SERVICE_AREA_RADIUS_KM = saved
    }
  })

  test('pickup windows are 8 AM and 6 PM India time only', async () => {
    const w = windowAtOrAfter(new Date('2026-12-01T00:00:00Z')) // 05:30 IST → 8 AM IST = 02:30 UTC
    assert.equal(w.toISOString(), '2026-12-01T02:30:00.000Z')
    assert.equal(windowAtOrAfter(new Date('2026-12-01T03:00:00Z')).toISOString(), '2026-12-01T12:30:00.000Z')
    assert.ok(!isWindowStart(new Date('2026-12-01T04:30:00Z'))) // 10 AM IST

    const { cookie, address } = await signup('window@example.com')
    const off = await book(cookie, address, { pickupScheduledAt: new Date(windowAt(24).getTime() + 2 * HOUR).toISOString() })
    assert.equal(off.status, 400)
    assert.ok((await off.json()).error.fields.pickupScheduledAt)
    const ok = await book(cookie, address)
    assert.equal(ok.status, 201)
    assert.equal((await ok.json()).data.pickupSlotHours, 2)
  })

  test('clothes list gives a server-side estimate; first order needs a new bag', async () => {
    const { data: items } = await (await get(null, '/catalog/items')).json()
    assert.ok(items.find((i) => i.id === 'jeans' && i.avgWeightGrams === 500))

    const { cookie, address } = await signup('estimate@example.com')
    // 2 jeans (1000 g) + 4 shirts (1000 g) = 2 kg × ₹60 = ₹120
    const res = await book(cookie, address, { bookedItems: [{ itemId: 'jeans', count: 2 }, { itemId: 'shirt', count: 4 }] })
    assert.equal(res.status, 201)
    const { data } = await res.json()
    assert.deepEqual(data.estimate, { itemCount: 6, weightGrams: 2000, pricePaise: 12000 })
    assert.equal(data.bookedItems.length, 2)
    assert.deepEqual(data.bag, { code: null, needsNewBag: true, connectRequestedAt: null, firstBag: true })

    const bad = await book(cookie, address, { bookedItems: [{ itemId: 'spaceship', count: 1 }] })
    assert.equal(bad.status, 400)
  })

  test('a customer with a bag must scan their own bag to book', async () => {
    const { cookie, address } = await signup('bagowner@example.com')
    const user = await User.findOne({ email: 'bagowner@example.com' })
    await Bag.create({ code: 'WL-B-0142', userId: user._id, status: 'WITH_CUSTOMER', issuedAt: new Date() })
    await Bag.create({ code: 'WL-B-0999', status: 'IN_STOCK' })

    assert.deepEqual((await (await get(cookie, '/bags/mine')).json()).data.code, 'WL-B-0142')

    assert.equal((await book(cookie, address)).status, 400) // no scan
    assert.equal((await book(cookie, address, { bagCode: 'WL-B-0999' })).status, 400) // someone else's bag
    const check = await (await post(cookie, '/bags/check', { code: 'https://wiselaundry.in/bag/wl-b-0142' })).json()
    assert.deepEqual(check.data, { code: 'WL-B-0142', needsNewBag: false })

    const res = await book(cookie, address, { bagCode: 'WL-B-0142' })
    assert.equal(res.status, 201)
    assert.deepEqual((await res.json()).data.bag, { code: 'WL-B-0142', needsNewBag: false, connectRequestedAt: null, firstBag: false })
  })

  test('first order: rider assigned asks the customer to connect the bag, and scanning links it to that order', async () => {
    const { cookie, address } = await signup('firstbag@example.com')
    const { data: order } = await (await book(cookie, address, { bookedItems: [{ itemId: 'jeans', count: 2 }] })).json()
    assert.equal(order.bag.needsNewBag, true)
    await Bag.create({ code: 'WL-B-0500', status: 'IN_STOCK' })
    await Bag.create({ code: 'WL-B-0501', userId: (await User.create({ fullName: 'Other', email: 'other@example.com', phone: '9876543211', role: 'CUSTOMER' }))._id, status: 'WITH_CUSTOMER' })

    // Staff assign a rider -> the customer's bell shows "connect your bag".
    const staff = await signup('bagstaff@example.com')
    await User.updateOne({ email: 'bagstaff@example.com' }, { $set: { role: 'STAFF' } })
    const rider = await User.create({ fullName: 'Rider', email: 'rider-bag@example.com', phone: '9876543212', role: 'RIDER' })
    assert.equal((await post(staff.cookie, `/staff/orders/${order.reference}/rider`, { riderId: String(rider._id) })).status, 200)
    const bell = await (await get(cookie, '/notifications')).json()
    assert.ok(bell.data.some((n) => n.kind === 'CONNECT_BAG' && n.reference === order.reference))

    // Unknown bag, someone else's bag: refused. A stock bag: linked to the customer and the order.
    assert.equal((await post(cookie, '/bags/link', { code: 'WL-B-9999' })).status, 400)
    assert.equal((await post(cookie, '/bags/link', { code: 'WL-B-0501' })).status, 400)
    const linked = await (await post(cookie, '/bags/link', { code: 'wl-b-0500' })).json()
    assert.deepEqual(linked.data, { code: 'WL-B-0500', orderReference: order.reference })
    const saved = await Order.findOne({ reference: order.reference })
    assert.equal(saved.bag.code, 'WL-B-0500')
    assert.equal(saved.bag.needsNewBag, false)
    assert.equal((await (await get(cookie, '/bags/mine')).json()).data.code, 'WL-B-0500')
    // The notice goes away once the bag is linked.
    const after = await (await get(cookie, '/notifications')).json()
    assert.ok(!after.data.some((n) => n.kind === 'CONNECT_BAG'))
    // Next order must use that bag.
    assert.equal((await book(cookie, address)).status, 400)
    assert.equal((await book(cookie, address, { bagCode: 'WL-B-0500' })).status, 201)
  })

  test('bag endpoints need a login', async () => {
    assert.equal((await get(null, '/bags/mine')).status, 401)
  })
})
