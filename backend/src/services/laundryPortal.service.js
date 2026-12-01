import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { Laundry } from '../models/Laundry.js'
import { Service } from '../models/Service.js'
import { Invite } from '../models/Invite.js'
import { readBagCode } from '../models/Bag.js'
import { config } from '../config/env.js'
import { ApiError } from '../utils/errors.js'
import { km } from './rider.service.js'
import { routingStatus } from './routing.service.js'
import { assignRider, saveBill, advanceStatus } from './staff.service.js'
import { parsePhoto, savePhoto } from './photo.service.js'
import { logActivity } from './activity.service.js'
import { listAlerts } from './alerts.service.js'
import { createInvite, cancelInvite, removeFromTeam, inviteView } from './invite.service.js'

const AT_LAUNDRY = ['PICKED_UP', 'RECEIVED', 'WASHING', 'IRONING']
const WASH_STEPS = ['WASHING', 'IRONING', 'READY_FOR_DELIVERY']
const round1 = (n) => Math.round(n * 10) / 10

/**
 * Which laundry this request works on. Laundry staff: their own, always.
 * Admin: the one they pick (?laundryId), or the first.
 */
export async function laundryScope(user, laundryId) {
  if (user.role === 'STAFF') {
    if (!user.laundryId) throw ApiError.forbidden('Your account is not linked to a laundry yet. Ask the admin.')
    const l = await Laundry.findById(user.laundryId)
    if (!l) throw ApiError.forbidden('Your laundry no longer exists. Ask the admin.')
    return l
  }
  const l = laundryId ? await Laundry.findById(laundryId).catch(() => null) : await Laundry.findOne({ active: true }).sort({ sort: 1 })
  if (!l) throw ApiError.notFound('No such laundry.')
  return l
}

async function ordersIn(laundry, filter, sort = { pickupScheduledAt: 1 }, limit = 200) {
  return Order.find({ laundryId: laundry._id, ...filter }).sort(sort).limit(limit)
}

async function inLaundry(laundry, ref) {
  const order = await Order.findOne({ reference: String(ref || '').toUpperCase(), laundryId: laundry._id })
  if (!order) throw ApiError.notFound('No order with that number in this laundry.')
  return order
}

async function namesFor(orders) {
  const ids = [...new Set(orders.flatMap((o) => [String(o.userId), o.riderId && String(o.riderId)]).filter(Boolean))]
  return new Map((await User.find({ _id: { $in: ids } }).select('fullName phone')).map((u) => [String(u._id), u]))
}

function card(order, people) {
  const o = order.toJSON()
  const a = o.addressSnapshot || {}
  const here = a.coordinates?.lat != null ? a.coordinates : null
  const centre = { lat: config.SERVICE_AREA_CENTER_LAT, lng: config.SERVICE_AREA_CENTER_LNG }
  const rider = order.riderId && people.get(String(order.riderId))
  return {
    reference: o.reference,
    status: o.currentStatus,
    customer: a.recipientName || people.get(String(order.userId))?.fullName || 'Customer',
    serviceName: o.items[0]?.serviceName,
    pricingUnit: o.items[0]?.pricingUnit,
    itemCount: o.estimate?.itemCount ?? null,
    weightKg: o.intake?.weightKg ?? (o.items[0]?.pricingUnit === 'KG' ? o.items[0]?.quantity : null),
    distanceKm: here ? round1(km(centre, here)) : null,
    express: Boolean(o.express),
    newBag: Boolean(order.bag?.firstBag),
    bagCode: o.bag.code,
    pickupScheduledAt: o.pickupScheduledAt,
    estimatedDeliveryAt: o.estimatedDeliveryAt,
    rider: rider ? { id: String(rider._id), fullName: rider.fullName } : null,
    payment: o.payment.status,
    totalPaise: o.bill?.totalPaise ?? null,
    billed: Boolean(o.bill),
    dropped: Boolean(order.handover?.droppedAt),
    mismatch: o.pickupCheck ? !o.pickupCheck.matched : false,
  }
}

// ---------- Riders and invites ----------

/** This laundry's riders (with how busy they are) and the invites still waiting. */
export async function listRiders(laundry) {
  const [riders, invites] = await Promise.all([
    User.find({ role: 'RIDER', laundryId: laundry._id }).select('fullName email phone').sort({ fullName: 1 }),
    Invite.find({ role: 'RIDER', laundryId: laundry._id, status: 'PENDING' }).sort({ createdAt: -1 }),
  ])
  const busy = await Order.aggregate([
    { $match: { riderId: { $in: riders.map((r) => r._id) }, currentStatus: { $in: ['BOOKED', 'OUT_FOR_DELIVERY'] } } },
    { $group: { _id: '$riderId', n: { $sum: 1 } } },
  ])
  const jobs = new Map(busy.map((b) => [String(b._id), b.n]))
  return {
    riders: riders.map((r) => ({ id: String(r._id), fullName: r.fullName, email: r.email, phone: r.phone || '', openJobs: jobs.get(String(r._id)) || 0 })),
    invites: invites.map((i) => inviteView(i, new Map([[String(laundry._id), laundry.name]]))),
  }
}

export const inviteRider = (actor, laundry, { email }) => createInvite(actor, { email, role: 'RIDER', laundryId: laundry._id })
export const cancelRiderInvite = (actor, laundry, id) => cancelInvite(actor, id, { laundryId: laundry._id })
export async function removeRider(actor, laundry, userId) {
  const rider = await User.findOne({ _id: userId, role: 'RIDER', laundryId: laundry._id })
  if (!rider) throw ApiError.notFound('No such rider in this laundry.')
  return removeFromTeam(actor, userId)
}

async function riderOfLaundry(laundry, riderId) {
  const rider = await User.findOne({ _id: riderId, role: 'RIDER', laundryId: laundry._id })
  if (!rider) throw ApiError.badRequest('Pick one of this laundry’s riders.', { riderId: 'Pick a rider.' })
  return rider
}

// ---------- Today ----------

export async function getToday(laundry) {
  const [routing, newOrders, awaitingPickup, atLaundry, readyToSend, intakeQueue] = await Promise.all([
    routingStatus(),
    ordersIn(laundry, { currentStatus: 'BOOKED', riderId: null }),
    Order.countDocuments({ laundryId: laundry._id, currentStatus: 'BOOKED', riderId: { $ne: null } }),
    Order.countDocuments({ laundryId: laundry._id, currentStatus: { $in: AT_LAUNDRY } }),
    Order.countDocuments({ laundryId: laundry._id, currentStatus: 'READY_FOR_DELIVERY' }),
    ordersIn(laundry, { currentStatus: 'PICKED_UP' }, { 'handover.droppedAt': -1 }),
  ])
  const people = await namesFor([...newOrders, ...intakeQueue])
  return {
    laundry: { id: String(laundry._id), name: laundry.name },
    yourDay: routing.dayLaundry?.id === String(laundry._id),
    counts: { new: newOrders.length, awaitingPickup, atLaundry, readyToSend, toIntake: intakeQueue.length },
    newOrders: newOrders.map((o) => card(o, people)),
    intakeQueue: intakeQueue.map((o) => card(o, people)),
  }
}

// ---------- Pickups ----------

export async function getPickups(laundry) {
  const orders = await ordersIn(laundry, { currentStatus: 'BOOKED' })
  const people = await namesFor(orders)
  return { orders: orders.map((o) => card(o, people)), ...(await listRiders(laundry)) }
}

/** "Add 2 to Amit's pickup run": give the selected pickups to one rider. */
export async function assignRun(actor, laundry, { riderId, references, stage }) {
  const rider = await riderOfLaundry(laundry, riderId)
  const status = stage === 'DELIVERY' ? 'READY_FOR_DELIVERY' : 'BOOKED'
  const orders = await Order.find({ laundryId: laundry._id, currentStatus: status, reference: { $in: references } })
  if (orders.length !== references.length) throw ApiError.badRequest('Some orders changed. Refresh and pick again.')
  for (const o of orders) {
    if (status === 'BOOKED') await assignRider(o.reference, { riderId: String(rider._id) }) // also asks first-time customers to connect their bag
    else await Order.updateOne({ _id: o._id }, { $set: { riderId: rider._id } })
  }
  logActivity(actor, status === 'BOOKED' ? 'PICKUP_RUN_ASSIGNED' : 'DELIVERY_RUN_ASSIGNED', { laundryId: laundry._id, detail: `${orders.map((o) => o.reference).join(', ')} → ${rider.fullName}` })
  return { assigned: orders.length, rider: rider.fullName }
}

// ---------- Intake ----------

/** Scan a bag the rider dropped off: shows the order and what the rider counted. */
export async function scanIntake(laundry, { code }) {
  const bagCode = readBagCode(code)
  if (!bagCode) throw ApiError.badRequest('That is not a Wise Laundry bag.', { code: 'Scan the bag.' })
  const order = await Order.findOne({ 'bag.code': bagCode, currentStatus: 'PICKED_UP' }).sort({ updatedAt: -1 })
  if (!order) throw ApiError.notFound(`No picked-up order for bag ${bagCode}.`)
  if (String(order.laundryId) !== String(laundry._id)) throw ApiError.badRequest(`Bag ${bagCode} belongs to another laundry.`, { code: 'Other laundry.' })
  const people = await namesFor([order])
  const o = order.toJSON()
  return { ...card(order, people), bookedItems: o.bookedItems, estimate: o.estimate, pickupCheck: o.pickupCheck, unitPricePaise: o.items[0].unitPricePaise, expressPercent: o.express?.surchargePercent ?? null }
}

/** Weigh on the scale with a photo; the bill goes to the customer and the order is at the laundry. */
export async function confirmIntake(actor, laundry, ref, { quantity, photo }) {
  const order = await inLaundry(laundry, ref)
  if (order.currentStatus !== 'PICKED_UP') throw new ApiError(409, 'ORDER_CHANGED', 'This bag is already at the laundry.')
  const image = parsePhoto(photo)
  const photoId = await savePhoto({ orderId: order._id, kind: 'SCALE', photo: image, takenBy: actor._id })
  await saveBill(actor, order.reference, { quantity })
  const unit = order.items[0].pricingUnit
  const updated = await Order.findOneAndUpdate(
    { _id: order._id },
    { $set: { intake: { weightKg: unit === 'KG' ? quantity : null, count: unit === 'PIECE' ? quantity : null, photoId, by: actor._id, at: new Date() } } },
    { new: true },
  )
  logActivity(actor, 'REACHED_LAUNDRY', { reference: order.reference, laundryId: laundry._id, detail: `${unit === 'KG' ? `${quantity} kg` : `${quantity} items`} · bill ₹${(updated.bill.totalPaise / 100).toFixed(0)}` })
  return updated.toJSON()
}

// ---------- In process ----------

export async function getProcess(laundry) {
  const orders = await ordersIn(laundry, { currentStatus: { $in: ['RECEIVED', ...WASH_STEPS] } }, { estimatedDeliveryAt: 1 })
  const people = await namesFor(orders)
  const services = new Map((await Service.find()).map((s) => [s.serviceId, s]))
  const withNext = (o) => {
    const stages = services.get(o.items[0]?.serviceId)?.stages || []
    const i = stages.indexOf(o.currentStatus)
    const next = i >= 0 ? stages[i + 1] : null
    return { ...card(o, people), next: WASH_STEPS.includes(next) ? next : null }
  }
  const cards = orders.map(withNext)
  return {
    columns: {
      washing: cards.filter((c) => ['RECEIVED', 'WASHING'].includes(c.status)),
      ironing: cards.filter((c) => c.status === 'IRONING'),
      packed: cards.filter((c) => c.status === 'READY_FOR_DELIVERY'),
    },
  }
}

/** Move to the next machine stage. Iron only skips Washing; Wash & Fold skips Ironing. */
export async function moveStage(actor, laundry, ref, { from }) {
  const order = await inLaundry(laundry, ref)
  const res = await advanceStatus(actor, order.reference, { from })
  if (!WASH_STEPS.includes(res.currentStatus)) throw new ApiError(409, 'ORDER_FINISHED', 'Use Dispatch to send it out.')
  logActivity(actor, res.currentStatus, { reference: order.reference, laundryId: laundry._id })
  return res
}

// ---------- Dispatch ----------

export async function getDispatch(laundry) {
  const [packed, out] = await Promise.all([
    ordersIn(laundry, { currentStatus: 'READY_FOR_DELIVERY' }, { estimatedDeliveryAt: 1 }),
    ordersIn(laundry, { currentStatus: 'OUT_FOR_DELIVERY' }, { updatedAt: 1 }),
  ])
  const people = await namesFor([...packed, ...out])
  return { packed: packed.map((o) => card(o, people)), out: out.map((o) => card(o, people)), ...(await listRiders(laundry)) }
}

// ---------- History & alerts ----------

export async function getHistory(laundry) {
  const [alerts, done] = await Promise.all([
    listAlerts({ laundryId: laundry._id }),
    ordersIn(laundry, { currentStatus: { $in: ['DELIVERED', 'CANCELLED'] } }, { updatedAt: -1 }, 30),
  ])
  const people = await namesFor(done)
  return { alerts, recent: done.map((o) => ({ ...card(o, people), at: o.updatedAt.toISOString() })) }
}
