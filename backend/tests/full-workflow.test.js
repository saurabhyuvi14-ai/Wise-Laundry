import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { setupTestDb, teardownTestDb, clearTestDb } from './helpers/testDb.js'
import { windowAt } from './helpers/windows.js'
import { TINY_JPEG } from './helpers/photo.js'
import { User } from '../src/models/User.js'
import { Bag } from '../src/models/Bag.js'
import { Laundry } from '../src/models/Laundry.js'
import { Order } from '../src/models/Order.js'
import { outbox } from '../src/services/email.service.js'
import { updateSettings } from '../src/services/settings.service.js'

/**
 * One order all the way through: customer → laundry → delivery partner → laundry → rider → customer,
 * with the admin watching. Also checks each portal can only see its own work.
 */
describe('Full workflow across all four portals', () => {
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
  const call = (method) => (cookie, path, body) => fetch(`${baseUrl}${path}`, { method, headers: headers(cookie), ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })
  const post = call('POST')
  const put = call('PUT')
  const del = call('DELETE')
  const get = (cookie, path) => fetch(`${baseUrl}${path}`, { headers: headers(cookie) })
  const data = async (res) => {
    const r = await res
    const j = await r.json()
    assert.ok(r.ok, `${r.status} ${JSON.stringify(j)}`)
    return j.data
  }
  const cookieOf = (res) => res.headers.getSetCookie().find((c) => c.startsWith('wise_session=')).split(';')[0]

  async function account(email, role = 'CUSTOMER', laundryId = null) {
    const reg = await post(null, '/auth/register', { fullName: `${role} ${email.split('@')[0]}`, email, phone: '9876543210', password: 'Password123!' })
    const user = await User.findOneAndUpdate({ email }, { $set: { role, laundryId } }, { new: true })
    return { cookie: cookieOf(reg), user }
  }

  /** Sign in the way an invited rider would: an emailed code, then name and phone for a new account. */
  async function emailSignIn(email, fullName) {
    outbox.length = 0
    await data(post(null, '/auth/email/request', { email }))
    const code = outbox.at(-1).text.match(/\b(\d{6})\b/)[1]
    const res = await post(null, '/auth/email/verify', { email, code, fullName, phone: '9123456780' })
    const body = await res.json()
    assert.equal(res.status, 200, JSON.stringify(body))
    return { cookie: cookieOf(res), user: body.data.user }
  }

  test('book → laundry invites rider → pickup → intake → wash → dispatch → pay → deliver, admin sees it all', async () => {
    const [l1, l2] = await Laundry.find().sort({ sort: 1 })
    await updateSettings(null, { rotationStartLaundryId: l1._id, rotationAnchorDay: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) })
    const admin = await account('admin@example.com', 'ADMIN')
    const staff = await account('ramesh@example.com', 'STAFF', l1._id)
    const otherStaff = await account('suresh@example.com', 'STAFF', l2._id)
    const customer = await account('saurabh@example.com')
    await Bag.create({ code: 'WL-B-0142', status: 'IN_STOCK' })

    // 1. Customer books (first order: no bag yet). Today is Laundry 1's day, so it goes there.
    const { data: address } = await (await post(customer.cookie, '/addresses', { label: 'HOME', recipientName: 'Saurabh K', phone: '9876543210', addressLine1: 'Flat 302', addressLine2: 'Green Park Society', city: 'Bengaluru', postalCode: '560066' })).json()
    const order = await data(post(customer.cookie, '/orders', { items: [{ serviceId: 'service_wash_iron' }], addressId: address.id, pickupScheduledAt: windowAt(1.5).toISOString(), bookedItems: [{ itemId: 'shirt', count: 6 }, { itemId: 'tshirt', count: 4 }] }))
    assert.equal(String((await Order.findOne({ reference: order.reference })).laundryId), String(l1._id))

    // 2. Laundry 1 sees it as new; Laundry 2 does not.
    const today = await data(get(staff.cookie, '/laundry/today'))
    assert.equal(today.yourDay, true)
    assert.deepEqual(today.newOrders.map((o) => o.reference), [order.reference])
    assert.equal(today.newOrders[0].newBag, true)
    assert.equal((await data(get(otherStaff.cookie, '/laundry/today'))).newOrders.length, 0)
    assert.equal((await post(otherStaff.cookie, `/laundry/intake/${order.reference}`, { quantity: 1, photo: TINY_JPEG })).status, 404)

    // 3. Laundry invites a rider by email. They sign in with that email and become Laundry 1's rider.
    const invite = await data(post(staff.cookie, '/laundry/riders/invite', { email: 'Amit@Example.com' }))
    assert.equal(invite.email, 'amit@example.com')
    assert.ok(outbox.some((m) => m.to === 'amit@example.com' && /delivery partner/.test(m.subject)), JSON.stringify(outbox.map((m) => [m.to, m.subject])))
    assert.equal((await data(get(staff.cookie, '/laundry/riders'))).invites.length, 1)
    const rider = await emailSignIn('amit@example.com', 'Amit Kumar')
    assert.equal(rider.user.role, 'RIDER')
    assert.equal(String(rider.user.laundryId), String(l1._id))
    const riders = await data(get(staff.cookie, '/laundry/riders'))
    assert.deepEqual(riders.riders.map((r) => r.fullName), ['Amit Kumar'])
    assert.equal(riders.invites.length, 0)
    // An invite can't be claimed with a password account on someone else's email.
    await data(post(staff.cookie, '/laundry/riders/invite', { email: 'squat@example.com' }))
    const squatter = await post(null, '/auth/register', { fullName: 'Not Them', email: 'squat@example.com', phone: '9876543210', password: 'Password123!' })
    assert.equal((await squatter.json()).data.role, 'CUSTOMER')
    const again = await post(null, '/auth/login', { email: 'squat@example.com', password: 'Password123!' })
    assert.equal((await again.json()).data.role, 'CUSTOMER')
    // Laundry 2 cannot use Laundry 1's rider, and can't invite someone already on the team.
    assert.equal((await post(otherStaff.cookie, '/laundry/assign', { riderId: rider.user.id, references: [order.reference] })).status, 400)
    assert.equal((await post(otherStaff.cookie, '/laundry/riders/invite', { email: 'amit@example.com' })).status, 400)

    // 4. Laundry adds the order to Amit's pickup run; the customer is asked to connect the bag.
    assert.equal((await data(post(staff.cookie, '/laundry/assign', { riderId: rider.user.id, references: [order.reference] }))).assigned, 1)
    assert.ok((await data(get(customer.cookie, '/notifications'))).some((n) => n.kind === 'CONNECT_BAG'))

    // 5. Rider: bag, count (8 of 10, not matched), photo → Picked up. Then drop at the laundry.
    const run = await data(get(rider.cookie, '/rider/pickups'))
    assert.equal(run.stops[0].reference, order.reference)
    await data(post(rider.cookie, `/rider/stops/${order.reference}/pickup`, { bagCode: 'WL-B-0142', countedCount: 8, matched: false, note: '2 shirts missing, customer informed', photo: TINY_JPEG }))
    await data(post(rider.cookie, '/rider/pickups/drop'))

    // Admin sees the mismatch alert.
    let alerts = await data(get(admin.cookie, '/admin/alerts'))
    assert.ok(alerts.some((a) => a.kind === 'MISMATCH' && a.reference === order.reference))

    // 6. Laundry intake: scan bag, weigh 3.6 kg with a scale photo → bill → Reached laundry.
    const scanned = await data(post(staff.cookie, '/laundry/intake/scan', { code: 'WL-B-0142' }))
    assert.equal(scanned.reference, order.reference)
    assert.equal(scanned.pickupCheck.countedCount, 8)
    assert.equal(scanned.dropped, true)
    assert.equal((await post(staff.cookie, `/laundry/intake/${order.reference}`, { quantity: 3.6 })).status, 400) // photo needed
    // The rider's photo reaches the laundry (same bytes), but not another laundry or another customer.
    const pickupBytes = Buffer.from(TINY_JPEG.split(',')[1], 'base64')
    const bytes = async (cookie, kind) => {
      const res = await get(cookie, `/orders/${order.reference}/photos/${kind}`)
      return { status: res.status, body: Buffer.from(await res.arrayBuffer()) }
    }
    assert.ok(scanned.pickupCheck.hasPhoto)
    const atLaundry = await bytes(staff.cookie, 'pickup')
    assert.equal(atLaundry.status, 200)
    assert.ok(atLaundry.body.equals(pickupBytes), 'laundry sees exactly the rider’s photo')
    assert.equal((await bytes(otherStaff.cookie, 'pickup')).status, 403)
    const stranger = await account('stranger@example.com')
    assert.equal((await bytes(stranger.cookie, 'pickup')).status, 403)
    assert.equal((await bytes(null, 'pickup')).status, 401)

    // A different picture for the scale, so we can tell the two apart.
    const scaleBytes = Buffer.concat([pickupBytes, Buffer.from('scale-photo')])
    const scalePhoto = `data:image/jpeg;base64,${scaleBytes.toString('base64')}`
    const received = await data(post(staff.cookie, `/laundry/intake/${order.reference}`, { quantity: 3.6, photo: scalePhoto }))
    assert.equal(received.currentStatus, 'RECEIVED')
    assert.equal(received.intake.weightKg, 3.6)
    assert.equal(received.bill.totalPaise, 32400) // 3.6 kg × ₹90
    // Both photos reach the customer and the admin, each exactly as taken.
    for (const who of [customer, admin]) {
      assert.ok((await bytes(who.cookie, 'pickup')).body.equals(pickupBytes))
      assert.ok((await bytes(who.cookie, 'scale')).body.equals(scaleBytes))
    }
    assert.ok((await data(get(customer.cookie, `/orders/${order.reference}`))).intake.hasPhoto)
    assert.ok((await data(get(admin.cookie, `/admin/orders/${order.reference}`))).pickupCheck.hasPhoto)

    // 7. In process: Washing → Ironing → Packed (Wash & Iron has all three).
    let board = await data(get(staff.cookie, '/laundry/process'))
    assert.equal(board.columns.washing[0].next, 'WASHING')
    for (const from of ['RECEIVED', 'WASHING', 'IRONING']) await data(post(staff.cookie, `/laundry/process/${order.reference}`, { from }))
    board = await data(get(staff.cookie, '/laundry/process'))
    assert.deepEqual(board.columns.packed.map((c) => c.reference), [order.reference])
    assert.equal(board.columns.packed[0].next, null)

    // 8. Dispatch: give the packed bag to Amit's delivery run.
    const dispatch = await data(get(staff.cookie, '/laundry/dispatch'))
    assert.equal(dispatch.packed.length, 1)
    await data(post(staff.cookie, '/laundry/assign', { riderId: rider.user.id, references: [order.reference], stage: 'DELIVERY' }))

    // 9. Rider scans the bag out, collects UPI, scans the customer's QR → Delivered.
    await data(post(rider.cookie, '/rider/deliveries/start', { bagCodes: ['WL-B-0142'] }))
    const mine = await data(get(customer.cookie, `/orders/${order.reference}`))
    assert.equal(mine.currentStatus, 'OUT_FOR_DELIVERY')
    await data(post(rider.cookie, `/rider/stops/${order.reference}/payment`, { method: 'UPI' }))
    const delivered = await data(post(rider.cookie, `/rider/stops/${order.reference}/deliver`, { qr: `WLD:${order.reference}:${mine.deliveryCode}` }))
    assert.equal(delivered.currentStatus, 'DELIVERED')

    // 10. Admin: overview, order timeline with who did what, payments, activity log.
    const overview = await data(get(admin.cookie, '/admin/overview'))
    assert.equal(overview.ordersToday, 1)
    assert.equal(overview.routing.dayLaundry.id, String(l1._id))
    assert.equal(overview.perLaundry.find((l) => l.id === String(l1._id)).today, 1)
    assert.equal(overview.pipeline.DELIVERED, 1)
    assert.equal(overview.paidTodayPaise, 32400)
    const detail = await data(get(admin.cookie, `/admin/orders/${order.reference}`))
    assert.equal(detail.laundry, 'Laundry 1')
    assert.deepEqual(detail.timeline.map((t) => [t.status, t.by]), [
      ['BOOKED', 'Customer / system'],
      ['PICKED_UP', 'Amit Kumar'],
      ['RECEIVED', 'STAFF ramesh'],
      ['WASHING', 'STAFF ramesh'],
      ['IRONING', 'STAFF ramesh'],
      ['READY_FOR_DELIVERY', 'STAFF ramesh'],
      ['OUT_FOR_DELIVERY', 'Amit Kumar'],
      ['DELIVERED', 'Amit Kumar'],
    ])
    const list = await data(get(admin.cookie, `/admin/orders?laundryId=${l1._id}&stage=DELIVERED`))
    assert.deepEqual(list.orders.map((o) => [o.reference, o.weightKg, o.payment]), [[order.reference, 3.6, 'PAID']])
    assert.equal((await data(get(admin.cookie, '/admin/payments'))).totals.paidTodayPaise, 32400)
    const actions = (await data(get(admin.cookie, '/admin/activity'))).rows.map((r) => r.action)
    for (const a of ['ORDER_BOOKED', 'INVITED', 'JOINED_TEAM', 'PICKUP_RUN_ASSIGNED', 'PICKUP_MISMATCH', 'DROPPED_AT_LAUNDRY', 'REACHED_LAUNDRY', 'OUT_FOR_DELIVERY', 'PAYMENT_COLLECTED', 'DELIVERED']) {
      assert.ok(actions.includes(a), `activity has ${a}`)
    }
    // Admin clears the mismatch alert.
    await data(post(admin.cookie, `/admin/alerts/${order.reference}/resolve`))
    alerts = await data(get(admin.cookie, '/admin/alerts'))
    assert.ok(!alerts.some((a) => a.kind === 'MISMATCH'))
  })

  test('portals are locked to their roles', async () => {
    const [l1] = await Laundry.find().sort({ sort: 1 })
    const customer = await account('c@example.com')
    const staff = await account('s@example.com', 'STAFF', l1._id)
    const rider = await account('r@example.com', 'RIDER', l1._id)
    const unlinked = await account('u@example.com', 'STAFF')
    for (const who of [customer, rider]) assert.equal((await get(who.cookie, '/laundry/today')).status, 403)
    for (const who of [customer, rider, staff]) assert.equal((await get(who.cookie, '/admin/overview')).status, 403)
    assert.equal((await get(unlinked.cookie, '/laundry/today')).status, 403)
    assert.equal((await get(staff.cookie, '/rider/today')).status, 403)
  })

  test('admin: move before pickup, invite staff, settings, laundries, bags', async () => {
    const [l1, l2] = await Laundry.find().sort({ sort: 1 })
    const admin = await account('boss@example.com', 'ADMIN')
    const customer = await account('m@example.com')
    const address = await data(post(customer.cookie, '/addresses', { label: 'HOME', recipientName: 'Meera J', phone: '9876543210', addressLine1: 'Flat 9', addressLine2: 'Green Park', city: 'Bengaluru', postalCode: '560066' }))
    const order = await data(post(customer.cookie, '/orders', { items: [{ serviceId: 'service_wash_fold' }], addressId: address.id, pickupScheduledAt: windowAt(24).toISOString() }))
    const target = String((await Order.findOne({ reference: order.reference })).laundryId) === String(l1._id) ? l2 : l1
    assert.equal((await data(post(admin.cookie, `/admin/orders/${order.reference}/move`, { laundryId: String(target._id) }))).laundry, target.name)
    await Order.updateOne({ reference: order.reference }, { $set: { currentStatus: 'PICKED_UP' } })
    assert.equal((await post(admin.cookie, `/admin/orders/${order.reference}/move`, { laundryId: String(l1._id) })).status, 409)

    // Staff invite needs a laundry; then signing in makes them that laundry's staff.
    assert.equal((await post(admin.cookie, '/admin/team/invites', { email: 'new@example.com', role: 'STAFF' })).status, 400)
    await data(post(admin.cookie, '/admin/team/invites', { email: 'new@example.com', role: 'STAFF', laundryId: String(l2._id) }))
    const joined = await emailSignIn('new@example.com', 'Neha Staff')
    assert.equal(joined.user.role, 'STAFF')
    const team = await data(get(admin.cookie, '/admin/team'))
    assert.equal(team.members.find((m) => m.email === 'new@example.com').laundry, 'Laundry 2')
    await data(del(admin.cookie, `/admin/team/${joined.user.id}`))
    assert.equal((await get(joined.cookie, '/laundry/today')).status, 401) // signed out everywhere

    const settings = await data(put(admin.cookie, '/admin/settings', { blockSize: 40, serviceRadiusKm: 2.5 }))
    assert.equal(settings.blockSize, 40)
    assert.equal(settings.serviceRadiusKm, 2.5)
    assert.equal(settings.centreSet, true)
    assert.equal(JSON.stringify(settings).includes(String(process.env.SERVICE_AREA_CENTER_LAT || 'none')), false)

    await data(post(admin.cookie, '/admin/laundries', { name: 'Laundry 3', area: 'Kengeri' }))
    assert.equal((await data(get(admin.cookie, '/admin/laundries'))).length, 3)
    await Laundry.deleteOne({ name: 'Laundry 3' })

    assert.equal((await data(post(admin.cookie, '/admin/bags', { from: 201, to: 205 }))).added, 5)
    await data(post(admin.cookie, '/admin/bags/WL-B-0203/lost'))
    const bags = await data(get(admin.cookie, '/admin/bags'))
    assert.deepEqual(bags.counts, { IN_STOCK: 4, LOST: 1 })
    assert.equal(bags.lostFeePaise, 15000)
  })
})
