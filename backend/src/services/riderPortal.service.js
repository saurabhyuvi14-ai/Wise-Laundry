import { randomInt } from 'node:crypto'
import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { Bag, readBagCode } from '../models/Bag.js'
import { Laundry } from '../models/Laundry.js'
import { config } from '../config/env.js'
import { ApiError } from '../utils/errors.js'
import { encrypt, decrypt } from '../utils/crypto.js'
import { istDayRange } from './staff.service.js'
import { WINDOW_HOURS } from './pickupWindows.js'
import { km, orderByNearest } from './rider.service.js'
import { buildUpiIntent } from './billing.service.js'
import { parsePhoto, savePhoto } from './photo.service.js'
import { logActivity } from './activity.service.js'
import { notifyOrderStatus } from './push.service.js'
import { emailOrderDelivered } from './email.service.js'
import { setPayment } from './payment.service.js'

const MAX_CODE_TRIES = 5
const round1 = (n) => Math.round(n * 10) / 10
const centre = () => ({ lat: config.SERVICE_AREA_CENTER_LAT, lng: config.SERVICE_AREA_CENTER_LNG })

async function laundryOf(rider) {
  const l = rider.laundryId ? await Laundry.findById(rider.laundryId) : null
  return l ? { id: String(l._id), name: l.name, code: l.code } : null
}

/** Address, phone and map point for a stop. The rider needs these to reach the customer. */
function stopView(order, people) {
  const o = order.toJSON()
  const a = o.addressSnapshot || {}
  const u = people.get(String(order.userId))
  return {
    reference: o.reference,
    status: o.currentStatus,
    serviceName: o.items?.[0]?.serviceName || '',
    customer: { name: a.recipientName || u?.fullName || 'Customer', phone: a.phone || u?.phone || '' },
    address: [a.addressLine1, a.addressLine2, a.landmark, a.city, a.postalCode].filter(Boolean).join(', '),
    coordinates: a.coordinates?.lat != null ? { lat: a.coordinates.lat, lng: a.coordinates.lng } : null,
    pickupScheduledAt: o.pickupScheduledAt,
    bag: { code: o.bag.code, newBag: Boolean(order.bag?.firstBag) },
    expectedCount: o.estimate?.itemCount ?? null,
    bookedItems: o.bookedItems,
    express: Boolean(o.express),
    payment: o.payment.status,
    totalPaise: o.bill?.totalPaise ?? null,
  }
}

async function peopleFor(orders) {
  const ids = [...new Set(orders.map((o) => String(o.userId)))]
  const people = await User.find({ _id: { $in: ids } }).select('fullName phone')
  return new Map(people.map((u) => [String(u._id), u]))
}

/** Stops in driving order from the laundry, with the distance of each leg. */
function route(stops) {
  let here = centre()
  let total = 0
  const ordered = orderByNearest(stops, here).map((s, i) => {
    const leg = s.coordinates ? km(here, s.coordinates) : null
    if (s.coordinates) { total += leg; here = s.coordinates }
    return { ...s, seq: i + 1, legKm: leg != null ? round1(leg) : null }
  })
  return { stops: ordered, totalKm: round1(total) }
}

async function mine(rider, ref) {
  const order = await Order.findOne({ reference: String(ref || '').toUpperCase(), riderId: rider._id })
  if (!order) throw ApiError.notFound('This job is not assigned to you.')
  return order
}

function history(by, status, note) {
  return { status, changedAt: new Date(), note, by }
}

// ---------- Today ----------

/**
 * The rider's pickup run: their pickups in the current (or next) window, plus any overdue ones.
 * Later windows show up once this run is done.
 */
async function myPickups(rider) {
  const all = await Order.find({ riderId: rider._id, currentStatus: 'BOOKED' }).sort({ pickupScheduledAt: 1 }).limit(200)
  const live = all.find((o) => o.pickupScheduledAt.getTime() >= Date.now() - WINDOW_HOURS * 3600000)
  return live ? all.filter((o) => o.pickupScheduledAt <= live.pickupScheduledAt) : all
}

/** Jobs this rider finished today, in the order they did them (for "done today" and km). */
async function doneToday(rider) {
  const { start, end } = istDayRange()
  const orders = await Order.find({ statusHistory: { $elemMatch: { by: rider._id, status: { $in: ['PICKED_UP', 'DELIVERED'] }, changedAt: { $gte: start, $lt: end } } } })
  const jobs = []
  for (const o of orders) {
    for (const h of o.statusHistory) {
      if (String(h.by) === String(rider._id) && ['PICKED_UP', 'DELIVERED'].includes(h.status) && h.changedAt >= start && h.changedAt < end) {
        jobs.push({ order: o, status: h.status, at: h.changedAt })
      }
    }
  }
  return jobs.sort((a, b) => a.at - b.at)
}

export async function getToday(rider) {
  const [laundry, pickups, ready, out, jobs] = await Promise.all([
    laundryOf(rider),
    myPickups(rider),
    Order.countDocuments({ riderId: rider._id, currentStatus: 'READY_FOR_DELIVERY' }),
    Order.countDocuments({ riderId: rider._id, currentStatus: 'OUT_FOR_DELIVERY' }),
    doneToday(rider),
  ])
  // Rough distance covered: laundry → each finished stop in turn.
  let here = centre()
  let travelled = 0
  for (const j of jobs) {
    const c = j.order.toJSON().addressSnapshot?.coordinates
    if (c?.lat != null) { travelled += km(here, c); here = c }
  }
  const pickedUp = await Order.countDocuments({ 'pickupCheck.riderId': rider._id, currentStatus: 'PICKED_UP', 'handover.droppedAt': null })
  return {
    rider: { fullName: rider.fullName, firstName: rider.fullName.split(' ')[0] },
    laundry,
    pickupRun: { stops: pickups.length, windowAt: pickups[0]?.pickupScheduledAt?.toISOString() ?? null, toDrop: pickedUp },
    deliveryRun: { toCollect: ready, out },
    stats: { doneToday: jobs.length, kmToday: round1(travelled) },
  }
}

// ---------- Pickup run ----------

export async function getPickupRun(rider) {
  const pickups = await myPickups(rider)
  const picked = await Order.find({ 'pickupCheck.riderId': rider._id, currentStatus: 'PICKED_UP', 'handover.droppedAt': null }).sort({ 'pickupCheck.at': 1 })
  const people = await peopleFor([...pickups, ...picked])
  const { stops, totalKm } = route(pickups.map((o) => stopView(o, people)))
  return {
    laundry: await laundryOf(rider),
    windowAt: pickups[0]?.pickupScheduledAt?.toISOString() ?? null,
    totalKm,
    stops,
    pickedUp: picked.map((o) => ({ ...stopView(o, people), countedCount: o.pickupCheck?.countedCount, matched: o.pickupCheck?.matched })),
  }
}

export async function getStop(rider, ref) {
  const order = await mine(rider, ref)
  const people = await peopleFor([order])
  const view = stopView(order, people)
  return {
    ...view,
    type: order.currentStatus === 'OUT_FOR_DELIVERY' ? 'DELIVERY' : order.currentStatus === 'BOOKED' ? 'PICKUP' : 'DONE',
    instructions: order.toJSON().instructions || '',
    upi: order.currentStatus === 'OUT_FOR_DELIVERY' ? buildUpiIntent(order) : null,
    pickupCheck: order.toJSON().pickupCheck,
  }
}

/**
 * At the customer's door: scan the bag, count the clothes, say whether the count matches
 * what the customer listed (with a note if not), take a photo. Then it is Picked up.
 * First orders: the rider's scan also gives the new bag to the customer.
 */
export async function confirmPickup(rider, ref, { bagCode, countedCount, matched, note, photo }) {
  const order = await mine(rider, ref)
  if (order.currentStatus !== 'BOOKED') throw new ApiError(409, 'ORDER_CHANGED', 'This pickup is already done.')
  const image = parsePhoto(photo)
  if (!matched && !note) throw ApiError.badRequest('Say what does not match.', { note: 'Add a short note.' })

  const code = readBagCode(bagCode)
  if (!code) throw ApiError.badRequest('Scan the QR on the bag.', { bagCode: 'Scan the bag.' })
  const bag = await Bag.findOne({ code })
  if (!bag || bag.status === 'LOST') throw ApiError.badRequest('We don’t recognise this bag.', { bagCode: 'Unknown bag.' })
  if (order.bag?.code && order.bag.code !== code) {
    throw ApiError.badRequest(`Wrong bag. This customer's bag is ${order.bag.code}.`, { bagCode: 'Wrong bag.' })
  }
  if (!order.bag?.code) {
    // First order: the new bag becomes the customer's.
    if (bag.userId && String(bag.userId) !== String(order.userId)) throw ApiError.badRequest('This bag belongs to another customer.', { bagCode: 'Not this customer’s bag.' })
    const other = await Bag.findOne({ userId: order.userId, status: 'WITH_CUSTOMER', code: { $ne: code } })
    if (other) throw ApiError.badRequest(`This customer already has bag ${other.code}.`, { bagCode: 'Wrong bag.' })
    await Bag.updateOne({ _id: bag._id }, { $set: { userId: order.userId, status: 'WITH_CUSTOMER', issuedAt: bag.issuedAt || new Date() } })
  }

  const expected = order.estimate?.itemCount ?? null
  const photoId = await savePhoto({ orderId: order._id, kind: 'PICKUP', photo: image, takenBy: rider._id })
  const now = new Date()
  const countText = expected != null ? `Counted ${countedCount} of ${expected}` : `Counted ${countedCount}`
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, currentStatus: 'BOOKED', riderId: rider._id },
    {
      $set: {
        currentStatus: 'PICKED_UP',
        'bag.code': code,
        'bag.needsNewBag': false,
        pickupCheck: { expectedCount: expected, countedCount, matched, note: note || '', photoId, riderId: rider._id, at: now, resolvedAt: null, resolvedBy: null },
      },
      $push: { statusHistory: history(rider._id, 'PICKED_UP', `Picked up by ${rider.fullName}. ${countText}${matched ? ', matched.' : `, not matched: ${note}`}`) },
    },
    { new: true },
  )
  if (!updated) throw new ApiError(409, 'ORDER_CHANGED', 'Someone already updated this order. Refresh to see the latest.')
  logActivity(rider, matched ? 'PICKED_UP' : 'PICKUP_MISMATCH', { reference: updated.reference, laundryId: updated.laundryId, detail: `${countText} · bag ${code}${matched ? '' : ` · ${note}`}` })
  notifyOrderStatus(updated)
  return updated.toJSON()
}

/** End of the pickup run: the rider hands the collected bags to the laundry. */
export async function dropAtLaundry(rider) {
  const res = await Order.updateMany(
    { 'pickupCheck.riderId': rider._id, currentStatus: 'PICKED_UP', 'handover.droppedAt': null },
    { $set: { 'handover.droppedAt': new Date() } },
  )
  if (res.modifiedCount) logActivity(rider, 'DROPPED_AT_LAUNDRY', { laundryId: rider.laundryId, detail: `${res.modifiedCount} bag(s) handed to the laundry` })
  return { dropped: res.modifiedCount }
}

// ---------- Delivery run ----------

export async function getDeliveryRun(rider) {
  const [ready, out] = await Promise.all([
    Order.find({ riderId: rider._id, currentStatus: 'READY_FOR_DELIVERY' }).sort({ updatedAt: 1 }),
    Order.find({ riderId: rider._id, currentStatus: 'OUT_FOR_DELIVERY' }).sort({ updatedAt: 1 }),
  ])
  const people = await peopleFor([...ready, ...out])
  const { stops, totalKm } = route(out.map((o) => stopView(o, people)))
  return {
    laundry: await laundryOf(rider),
    toCollect: ready.map((o) => ({ reference: o.reference, bagCode: o.bag?.code || null, customerName: stopView(o, people).customer.name })),
    stops,
    totalKm,
  }
}

/** At the laundry: the rider scans every packed bag they are taking; all of them go out for delivery together. */
export async function startDeliveryRun(rider, { bagCodes }) {
  const codes = [...new Set(bagCodes.map(readBagCode).filter(Boolean))]
  if (!codes.length) throw ApiError.badRequest('Scan at least one bag.', { bagCodes: 'Scan the bags.' })
  const orders = await Order.find({ riderId: rider._id, currentStatus: 'READY_FOR_DELIVERY', 'bag.code': { $in: codes } })
  const found = new Set(orders.map((o) => o.bag.code))
  const unknown = codes.filter((c) => !found.has(c))
  if (unknown.length) throw ApiError.badRequest(`Not packed for you: ${unknown.join(', ')}.`, { bagCodes: 'Some bags are not yours to deliver.' })
  const notBilled = orders.filter((o) => !o.bill?.finalizedAt).map((o) => o.reference)
  if (notBilled.length) throw new ApiError(409, 'NOT_BILLED', `Not weighed yet: ${notBilled.join(', ')}. Ask the laundry.`)

  const now = new Date()
  for (const o of orders) {
    const updated = await Order.findOneAndUpdate(
      { _id: o._id, currentStatus: 'READY_FOR_DELIVERY' },
      {
        $set: { currentStatus: 'OUT_FOR_DELIVERY', deliveryCodeEncrypted: encrypt(String(randomInt(0, 10000)).padStart(4, '0')), deliveryCodeTries: 0 },
        $push: { statusHistory: history(rider._id, 'OUT_FOR_DELIVERY', `Out for delivery with ${rider.fullName}.`) },
      },
      { new: true },
    )
    if (updated) notifyOrderStatus(updated)
  }
  logActivity(rider, 'OUT_FOR_DELIVERY', { laundryId: rider.laundryId, detail: `${orders.length} bag(s): ${orders.map((o) => o.reference).join(', ')}` })
  return getDeliveryRun(rider)
}

/** Rider saw the UPI success screen or took cash. */
export async function collectPayment(rider, ref, { method }) {
  const order = await mine(rider, ref)
  if (order.currentStatus !== 'OUT_FOR_DELIVERY') throw new ApiError(409, 'ORDER_CHANGED', 'This order is not out for delivery.')
  const res = await setPayment(rider, order.reference, { status: 'PAID', method })
  logActivity(rider, 'PAYMENT_COLLECTED', { reference: order.reference, laundryId: order.laundryId, detail: `${method} · ₹${(order.bill?.totalPaise || 0) / 100}` })
  return res
}

/** Read the order and code from the customer's delivery QR ("WLD:WL-1042:4821") or a typed code. */
function readDeliveryQr(raw, reference) {
  const text = String(raw || '').trim()
  const m = /^WLD:(WL-\d+):(\d{4})$/i.exec(text)
  if (m) {
    if (m[1].toUpperCase() !== reference) throw ApiError.badRequest(`This QR is for ${m[1].toUpperCase()}, not ${reference}.`, { qr: 'Wrong order.' })
    return m[2]
  }
  if (/^\d{4}$/.test(text)) return text
  throw ApiError.badRequest('Scan the QR on the customer’s phone.', { qr: 'Scan the customer’s QR.' })
}

/** Hand over: must be paid, then the customer's QR (or code) confirms it. */
export async function confirmDelivery(rider, ref, { qr }) {
  const order = await mine(rider, ref)
  if (order.currentStatus !== 'OUT_FOR_DELIVERY') throw new ApiError(409, 'ORDER_CHANGED', 'This order is not out for delivery.')
  if (order.payment?.status !== 'PAID') throw new ApiError(409, 'NOT_PAID', 'Collect payment first, then scan the customer’s QR.')
  const code = readDeliveryQr(qr, order.reference)
  if (order.deliveryCodeTries >= MAX_CODE_TRIES) throw new ApiError(409, 'CODE_LOCKED', 'Too many wrong codes. Call the laundry.')
  if (!order.deliveryCodeEncrypted || code !== decrypt(order.deliveryCodeEncrypted)) {
    await Order.updateOne({ _id: order._id }, { $inc: { deliveryCodeTries: 1 } })
    throw ApiError.badRequest('That code is not right. Ask the customer to open their order.', { qr: 'Wrong code.' })
  }
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, currentStatus: 'OUT_FOR_DELIVERY' },
    { $set: { currentStatus: 'DELIVERED', deliveryCodeEncrypted: null }, $push: { statusHistory: history(rider._id, 'DELIVERED', `Delivered by ${rider.fullName}.`) } },
    { new: true },
  )
  if (!updated) throw new ApiError(409, 'ORDER_CHANGED', 'Someone already updated this order. Refresh to see the latest.')
  logActivity(rider, 'DELIVERED', { reference: updated.reference, laundryId: updated.laundryId })
  notifyOrderStatus(updated)
  emailOrderDelivered(updated)
  return updated.toJSON()
}

// ---------- History ----------

export async function getHistory(rider) {
  const since = new Date(Date.now() - 14 * 86400000)
  const orders = await Order.find({ statusHistory: { $elemMatch: { by: rider._id, status: { $in: ['PICKED_UP', 'DELIVERED'] }, changedAt: { $gte: since } } } }).limit(300)
  const people = await peopleFor(orders)
  const jobs = []
  for (const o of orders) {
    for (const h of o.statusHistory) {
      if (String(h.by) === String(rider._id) && ['PICKED_UP', 'DELIVERED'].includes(h.status) && h.changedAt >= since) {
        jobs.push({ reference: o.reference, kind: h.status === 'PICKED_UP' ? 'PICKUP' : 'DELIVERY', at: h.changedAt.toISOString(), customerName: stopView(o, people).customer.name })
      }
    }
  }
  jobs.sort((a, b) => b.at.localeCompare(a.at))
  return { jobs, totals: { pickups: jobs.filter((j) => j.kind === 'PICKUP').length, deliveries: jobs.filter((j) => j.kind === 'DELIVERY').length } }
}
