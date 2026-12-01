import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { windowAt } from './helpers/windows.js'
import { User } from '../src/models/User.js'
import { Bag } from '../src/models/Bag.js'
import { Order } from '../src/models/Order.js'
import { Laundry } from '../src/models/Laundry.js'
import { TINY_JPEG } from './helpers/photo.js'

describe('Delivery partner portal', () => {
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
  const json = async (res) => (await res).json()

  async function account(email, role = 'CUSTOMER', laundryId = null) {
    const reg = await post(null, '/auth/register', { fullName: `${role} Person`, email, phone: '9876543210', password: 'Password123!' })
    const cookie = reg.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]
    const user = await User.findOneAndUpdate({ email }, { $set: { role, laundryId } }, { new: true })
    return { cookie, user }
  }

  async function bookFor(customer, items = [{ itemId: 'shirt', count: 10 }]) {
    const { data: address } = await json(post(customer.cookie, '/addresses', {
      label: 'HOME', recipientName: 'Saurabh K', phone: '9876543210', addressLine1: 'Flat 302', addressLine2: 'Green Park Society', city: 'Bengaluru', postalCode: '560066',
    }))
    const { data } = await json(post(customer.cookie, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: windowAt(1.5).toISOString(), bookedItems: items }))
    return data
  }

  const pickup = (rider, ref, body) => post(rider.cookie, `/rider/stops/${ref}/pickup`, { bagCode: 'WL-B-0142', countedCount: 10, matched: true, photo: TINY_JPEG, ...body })

  test('only delivery partners can open the portal', async () => {
    const customer = await account('cust-only@example.com')
    assert.equal((await get(customer.cookie, '/rider/today')).status, 403)
    assert.equal((await get(null, '/rider/today')).status, 401)
  })

  test('pickup run: scan the bag, count, matched or not with a note, photo, then Picked up', async () => {
    const laundry = await Laundry.findOne({ code: 'L1' })
    const rider = await account('amit@example.com', 'RIDER', laundry._id)
    const otherRider = await account('ravi@example.com', 'RIDER', laundry._id)
    const customer = await account('saurabh@example.com')
    const order = await bookFor(customer)
    await Order.updateOne({ reference: order.reference }, { $set: { riderId: rider.user._id } })
    await Bag.create({ code: 'WL-B-0142', status: 'IN_STOCK' })
    await Bag.create({ code: 'WL-B-0999', status: 'WITH_CUSTOMER', userId: otherRider.user._id })

    const today = (await json(get(rider.cookie, '/rider/today'))).data
    assert.equal(today.rider.firstName, 'RIDER')
    assert.equal(today.laundry.name, 'Laundry 1')
    assert.equal(today.pickupRun.stops, 1)

    const run = (await json(get(rider.cookie, '/rider/pickups'))).data
    assert.equal(run.stops.length, 1)
    assert.equal(run.stops[0].bag.newBag, true)
    assert.equal(run.stops[0].expectedCount, 10)
    assert.equal(run.stops[0].address, 'Flat 302, Green Park Society, Bengaluru, 560066')

    // Someone else's job, no photo, mismatch without a note, someone else's bag: all refused.
    assert.equal((await pickup(otherRider, order.reference, {})).status, 404)
    assert.equal((await pickup(rider, order.reference, { photo: 'data:image/jpeg;base64,AAAA' })).status, 400)
    assert.equal((await pickup(rider, order.reference, { matched: false, countedCount: 8 })).status, 400)
    assert.equal((await pickup(rider, order.reference, { bagCode: 'WL-B-0999' })).status, 400)

    const res = await pickup(rider, order.reference, { countedCount: 8, matched: false, note: '2 shirts missing, customer informed' })
    assert.equal(res.status, 200)
    const done = (await res.json()).data
    assert.equal(done.currentStatus, 'PICKED_UP')
    assert.equal(done.bag.code, 'WL-B-0142')
    assert.deepEqual({ ...done.pickupCheck, at: undefined }, { expectedCount: 10, countedCount: 8, matched: false, note: '2 shirts missing, customer informed', hasPhoto: true, at: undefined })
    // The new bag is now the customer's, and they can see the photo.
    assert.equal(String((await Bag.findOne({ code: 'WL-B-0142' })).userId), String(customer.user._id))
    assert.equal((await get(customer.cookie, `/orders/${order.reference}/photos/pickup`)).status, 200)
    assert.equal((await pickup(rider, order.reference, {})).status, 409) // twice

    const after = (await json(get(rider.cookie, '/rider/today'))).data
    assert.equal(after.stats.doneToday, 1)
    assert.equal(after.pickupRun.toDrop, 1)
    assert.equal((await json(post(rider.cookie, '/rider/pickups/drop'))).data.dropped, 1)
    assert.ok((await Order.findOne({ reference: order.reference })).handover.droppedAt)
  })

  test('delivery run: scan packed bags out, collect payment, scan the customer QR to deliver', async () => {
    const rider = await account('amit2@example.com', 'RIDER')
    const customer = await account('deliver@example.com')
    const order = await bookFor(customer)
    await Bag.create({ code: 'WL-B-0118', status: 'WITH_CUSTOMER', userId: customer.user._id })
    // Laundry has weighed (bill), washed and packed it, and given it to this rider.
    await Order.updateOne({ reference: order.reference }, {
      $set: {
        currentStatus: 'READY_FOR_DELIVERY', riderId: rider.user._id, 'bag.code': 'WL-B-0118',
        'items.0.quantity': 3, bill: { lines: [], subtotalPaise: 18000, totalPaise: 18000, finalizedAt: new Date(), revision: 1 },
      },
    })

    const run = (await json(get(rider.cookie, '/rider/deliveries'))).data
    assert.deepEqual(run.toCollect.map((b) => b.bagCode), ['WL-B-0118'])
    assert.equal((await post(rider.cookie, '/rider/deliveries/start', { bagCodes: ['WL-B-7777'] })).status, 400)
    const started = (await json(post(rider.cookie, '/rider/deliveries/start', { bagCodes: ['https://wiselaundry.in/bag/WL-B-0118'] }))).data
    assert.equal(started.stops.length, 1)
    assert.equal(started.toCollect.length, 0)

    // The customer's page shows the code (as a QR); the rider must collect payment first.
    const { data: mineView } = await json(get(customer.cookie, `/orders/${order.reference}`))
    assert.match(mineView.deliveryCode, /^\d{4}$/)
    const qr = `WLD:${order.reference}:${mineView.deliveryCode}`
    const blocked = await post(rider.cookie, `/rider/stops/${order.reference}/deliver`, { qr })
    assert.equal(blocked.status, 409)
    assert.equal((await blocked.json()).error.code, 'NOT_PAID')

    const stop = (await json(get(rider.cookie, `/rider/stops/${order.reference}`))).data
    assert.equal(stop.type, 'DELIVERY')
    assert.equal(stop.totalPaise, 18000)
    assert.equal((await post(rider.cookie, `/rider/stops/${order.reference}/payment`, { method: 'CASH' })).status, 200)

    assert.equal((await post(rider.cookie, `/rider/stops/${order.reference}/deliver`, { qr: `WLD:WL-9999:${mineView.deliveryCode}` })).status, 400)
    const wrong = mineView.deliveryCode === '0000' ? '1111' : '0000'
    assert.equal((await post(rider.cookie, `/rider/stops/${order.reference}/deliver`, { qr: `WLD:${order.reference}:${wrong}` })).status, 400)
    const ok = await post(rider.cookie, `/rider/stops/${order.reference}/deliver`, { qr })
    assert.equal(ok.status, 200)
    assert.equal((await ok.json()).data.currentStatus, 'DELIVERED')
    const saved = await Order.findOne({ reference: order.reference })
    assert.equal(saved.deliveryCodeEncrypted, null)
    assert.equal(saved.statusHistory.at(-1).note, 'Delivered by RIDER Person.')

    const history = (await json(get(rider.cookie, '/rider/history'))).data
    assert.equal(history.totals.deliveries, 1)
    assert.equal(history.jobs[0].reference, order.reference)
  })
})
