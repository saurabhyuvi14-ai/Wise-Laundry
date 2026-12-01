import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { Laundry } from '../models/Laundry.js'
import { Bag } from '../models/Bag.js'
import { Invite } from '../models/Invite.js'
import { Activity } from '../models/Activity.js'
import { LaundryItem } from '../models/LaundryItem.js'
import { config } from '../config/env.js'
import { ApiError } from '../utils/errors.js'
import { istDayRange } from './staff.service.js'
import { routingStatus, istDay } from './routing.service.js'
import { listAlerts } from './alerts.service.js'
import { getSettings, updateSettings } from './settings.service.js'
import { logActivity } from './activity.service.js'
import { createInvite, cancelInvite, removeFromTeam, inviteView } from './invite.service.js'
import { PICKUP_WINDOWS } from './pickupWindows.js'

// Pipeline buckets shown on the overview, left to right.
export const STAGE_GROUPS = {
  BOOKED: { label: 'Booked', filter: { currentStatus: 'BOOKED', riderId: null } },
  PICKUP_RUN: { label: 'Pickup run', filter: { currentStatus: 'BOOKED', riderId: { $ne: null } } },
  AT_LAUNDRY: { label: 'At laundry', filter: { currentStatus: { $in: ['PICKED_UP', 'RECEIVED'] } } },
  WASHING: { label: 'Washing', filter: { currentStatus: { $in: ['WASHING', 'IRONING'] } } },
  PACKED: { label: 'Packed', filter: { currentStatus: 'READY_FOR_DELIVERY' } },
  OUT: { label: 'Out', filter: { currentStatus: 'OUT_FOR_DELIVERY' } },
  DELIVERED: { label: 'Delivered', filter: { currentStatus: 'DELIVERED' } },
  CANCELLED: { label: 'Cancelled', filter: { currentStatus: 'CANCELLED' } },
}

const laundryMap = async () => new Map((await Laundry.find()).map((l) => [String(l._id), l]))
const lname = (map, id) => (id ? map.get(String(id))?.name ?? '—' : 'Not routed')

// ---------- Overview ----------

async function liveRuns() {
  const { start, end } = istDayRange()
  const riders = await User.find({ role: 'RIDER' }).select('fullName laundryId')
  const runs = []
  for (const r of riders) {
    const [pickLeft, out, doneToday] = await Promise.all([
      Order.countDocuments({ riderId: r._id, currentStatus: 'BOOKED', pickupScheduledAt: { $lt: end } }),
      Order.countDocuments({ riderId: r._id, currentStatus: 'OUT_FOR_DELIVERY' }),
      Order.find({ statusHistory: { $elemMatch: { by: r._id, changedAt: { $gte: start, $lt: end }, status: { $in: ['PICKED_UP', 'DELIVERED'] } } } }).select('statusHistory'),
    ])
    const did = (status) => doneToday.filter((o) => o.statusHistory.some((h) => String(h.by) === String(r._id) && h.status === status && h.changedAt >= start)).length
    if (out) runs.push({ rider: r.fullName, kind: 'delivery', stop: did('DELIVERED') + 1, of: did('DELIVERED') + out })
    else if (pickLeft && did('PICKED_UP')) runs.push({ rider: r.fullName, kind: 'pickup', stop: did('PICKED_UP') + 1, of: did('PICKED_UP') + pickLeft })
  }
  return runs
}

export async function getOverview() {
  const { start, end } = istDayRange()
  const [routing, laundries, alerts, runs] = await Promise.all([routingStatus(), Laundry.find({ active: true }).sort({ sort: 1 }), listAlerts(), liveRuns()])
  const todayOrders = await Order.find({ createdAt: { $gte: start, $lt: end }, currentStatus: { $ne: 'CANCELLED' } }).select('laundryId')
  const perLaundry = laundries.map((l) => ({ id: String(l._id), name: l.name, today: todayOrders.filter((o) => String(o.laundryId) === String(l._id)).length }))
  const paid = await Order.find({ 'payment.status': 'PAID', 'payment.confirmedAt': { $gte: start, $lt: end } }).select('bill.totalPaise')
  const pipeline = {}
  for (const [key, g] of Object.entries(STAGE_GROUPS)) {
    if (key === 'CANCELLED') continue
    pipeline[key] = key === 'DELIVERED'
      ? await Order.countDocuments({ statusHistory: { $elemMatch: { status: 'DELIVERED', changedAt: { $gte: start, $lt: end } } } })
      : await Order.countDocuments(g.filter)
  }
  return {
    day: routing.day,
    routing,
    ordersToday: todayOrders.length,
    perLaundry,
    paidTodayPaise: paid.reduce((s, o) => s + (o.bill?.totalPaise || 0), 0),
    pipeline,
    alerts: alerts.slice(0, 6),
    alertCount: alerts.length,
    liveRuns: runs,
  }
}

// ---------- Orders ----------

export async function listOrders({ laundryId, stage, day, q, page = 1 }) {
  const filter = {}
  if (laundryId) filter.laundryId = laundryId === 'none' ? null : laundryId
  if (stage && STAGE_GROUPS[stage]) Object.assign(filter, STAGE_GROUPS[stage].filter)
  if (day) {
    const { start, end } = istDayRange(day)
    filter.createdAt = { $gte: start, $lt: end }
  }
  if (q) filter.reference = { $regex: `^${String(q).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')}` }
  const pageSize = 50
  const [total, orders, laundries] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    laundryMap(),
  ])
  const names = new Map((await User.find({ _id: { $in: orders.map((o) => o.userId) } }).select('fullName')).map((u) => [String(u._id), u.fullName]))
  return {
    total,
    page,
    pageSize,
    orders: orders.map((o) => ({
      reference: o.reference,
      customer: names.get(String(o.userId)) || 'Customer',
      laundryId: o.laundryId ? String(o.laundryId) : null,
      laundry: lname(laundries, o.laundryId),
      status: o.currentStatus,
      mismatch: o.pickupCheck?.matched === false && !o.pickupCheck?.resolvedAt,
      weightKg: o.intake?.weightKg ?? (o.items[0]?.pricingUnit === 'KG' ? o.items[0]?.quantity : null),
      payment: o.bill?.finalizedAt ? o.payment?.status || 'UNPAID' : null,
      totalPaise: o.bill?.totalPaise ?? null,
      createdAt: o.createdAt.toISOString(),
    })),
  }
}

/** Every step with who did it and when, plus the photos. */
export async function getOrder(ref) {
  const order = await Order.findOne({ reference: String(ref).toUpperCase() })
  if (!order) throw ApiError.notFound('No such order.')
  const ids = [order.userId, order.riderId, ...order.statusHistory.map((h) => h.by)].filter(Boolean)
  const people = new Map((await User.find({ _id: { $in: ids } }).select('fullName phone email role')).map((u) => [String(u._id), u]))
  const laundries = await laundryMap()
  const o = order.toJSON()
  const customer = people.get(String(order.userId))
  return {
    ...o,
    laundryId: order.laundryId ? String(order.laundryId) : null,
    laundry: lname(laundries, order.laundryId),
    routing: { day: order.routing?.day, seq: order.routing?.seq, movedBy: order.routing?.movedBy },
    customer: customer ? { fullName: customer.fullName, phone: customer.phone, email: customer.email } : null,
    rider: order.riderId ? people.get(String(order.riderId))?.fullName ?? null : null,
    timeline: order.statusHistory.map((h) => ({ status: h.status, at: h.changedAt.toISOString(), note: h.note, by: h.by ? people.get(String(h.by))?.fullName ?? 'Team' : 'Customer / system' })),
    mismatchResolved: Boolean(order.pickupCheck?.resolvedAt),
  }
}

/** Move an order to another laundry before it is picked up. */
export async function moveOrder(admin, ref, { laundryId }) {
  const laundry = await Laundry.findOne({ _id: laundryId, active: true })
  if (!laundry) throw ApiError.badRequest('Pick an active laundry.', { laundryId: 'Pick a laundry.' })
  const order = await Order.findOneAndUpdate(
    { reference: String(ref).toUpperCase(), currentStatus: 'BOOKED' },
    { $set: { laundryId: laundry._id, riderId: null, 'routing.movedBy': admin.fullName } },
    { new: true },
  )
  if (!order) throw new ApiError(409, 'ORDER_CHANGED', 'Only orders that are not picked up yet can move.')
  logActivity(admin, 'ORDER_MOVED', { reference: order.reference, laundryId: laundry._id, detail: `to ${laundry.name}` })
  return { reference: order.reference, laundry: laundry.name }
}

export const getAlerts = () => listAlerts()

export async function resolveMismatch(admin, ref) {
  const order = await Order.findOneAndUpdate(
    { reference: String(ref).toUpperCase(), 'pickupCheck.matched': false, 'pickupCheck.resolvedAt': null },
    { $set: { 'pickupCheck.resolvedAt': new Date(), 'pickupCheck.resolvedBy': admin.fullName } },
  )
  if (!order) throw ApiError.notFound('No open mismatch on that order.')
  logActivity(admin, 'MISMATCH_RESOLVED', { reference: order.reference, laundryId: order.laundryId })
  return { ok: true }
}

// ---------- Laundries ----------

export async function listLaundries() {
  const laundries = await Laundry.find().sort({ sort: 1, code: 1 })
  const { start, end } = istDayRange()
  return Promise.all(laundries.map(async (l) => ({
    ...l.toJSON(),
    staff: await User.countDocuments({ role: 'STAFF', laundryId: l._id }),
    riders: await User.countDocuments({ role: 'RIDER', laundryId: l._id }),
    active: l.active,
    openOrders: await Order.countDocuments({ laundryId: l._id, currentStatus: { $nin: ['DELIVERED', 'CANCELLED'] } }),
    today: await Order.countDocuments({ laundryId: l._id, createdAt: { $gte: start, $lt: end } }),
  })))
}

export async function saveLaundry(admin, id, data) {
  let laundry
  if (id) {
    laundry = await Laundry.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true })
    if (!laundry) throw ApiError.notFound('No such laundry.')
  } else {
    const n = (await Laundry.countDocuments()) + 1
    laundry = await Laundry.create({ code: `L${n}`, sort: n, ...data })
  }
  logActivity(admin, id ? 'LAUNDRY_UPDATED' : 'LAUNDRY_ADDED', { laundryId: laundry._id, detail: laundry.name })
  return laundry.toJSON()
}

// ---------- Team ----------

export async function listTeam() {
  const [users, invites, laundries] = await Promise.all([
    User.find({ role: { $in: ['STAFF', 'RIDER', 'ADMIN'] } }).select('fullName email phone role laundryId').sort({ role: 1, fullName: 1 }),
    Invite.find({ status: 'PENDING' }).sort({ createdAt: -1 }),
    laundryMap(),
  ])
  const names = new Map([...laundries].map(([k, l]) => [k, l.name]))
  return {
    members: users.map((u) => ({ id: String(u._id), fullName: u.fullName, email: u.email, phone: u.phone || '', role: u.role, laundryId: u.laundryId ? String(u.laundryId) : null, laundry: u.laundryId ? names.get(String(u.laundryId)) ?? '—' : null })),
    invites: invites.map((i) => inviteView(i, names)),
  }
}

export const invite = (admin, data) => createInvite(admin, data)
export const cancelTeamInvite = (admin, id) => cancelInvite(admin, id)
export const removeMember = (admin, id) => removeFromTeam(admin, id)

export async function updateMember(admin, id, { role, laundryId }) {
  if (String(id) === String(admin._id)) throw ApiError.badRequest("You can't change your own role.")
  if (['STAFF', 'RIDER'].includes(role) && !laundryId) throw ApiError.badRequest('Pick the laundry.', { laundryId: 'Pick a laundry.' })
  const user = await User.findOneAndUpdate({ _id: id, role: { $ne: 'CUSTOMER' } }, { $set: { role, laundryId: role === 'ADMIN' ? null : laundryId } }, { new: true })
  if (!user) throw ApiError.notFound('No such team member.')
  if (role !== 'RIDER') await Order.updateMany({ riderId: user._id, currentStatus: { $in: ['BOOKED', 'READY_FOR_DELIVERY'] } }, { $set: { riderId: null } })
  logActivity(admin, 'TEAM_UPDATED', { laundryId, detail: `${user.fullName} → ${role}` })
  return { ok: true }
}

// ---------- Bags ----------

export async function listBags({ status, q }) {
  const filter = {}
  if (status) filter.status = status
  if (q) filter.code = { $regex: String(q).toUpperCase().replace(/[^A-Z0-9-]/g, '') }
  const [bags, counts] = await Promise.all([
    Bag.find(filter).sort({ code: 1 }).limit(300),
    Bag.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ])
  const owners = new Map((await User.find({ _id: { $in: bags.map((b) => b.userId).filter(Boolean) } }).select('fullName')).map((u) => [String(u._id), u.fullName]))
  const settings = await getSettings()
  return {
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    lostFeePaise: settings.lostBagFeePaise,
    bags: bags.map((b) => ({ code: b.code, status: b.status, owner: b.userId ? owners.get(String(b.userId)) ?? '—' : null, issuedAt: b.issuedAt?.toISOString() ?? null })),
  }
}

/** Register a run of new bags, e.g. 201 to 260 → WL-B-0201 … WL-B-0260. */
export async function addBags(admin, { from, to }) {
  if (to < from || to - from > 499) throw ApiError.badRequest('Add up to 500 bags at a time.', { to: 'Check the range.' })
  const codes = []
  for (let n = from; n <= to; n++) codes.push(`WL-B-${String(n).padStart(4, '0')}`)
  const existing = new Set((await Bag.find({ code: { $in: codes } }).select('code')).map((b) => b.code))
  const fresh = codes.filter((c) => !existing.has(c))
  if (fresh.length) await Bag.insertMany(fresh.map((code) => ({ code, status: 'IN_STOCK' })))
  logActivity(admin, 'BAGS_ADDED', { detail: `${fresh.length} bags ${codes[0]}–${codes.at(-1)}` })
  return { added: fresh.length, skipped: existing.size, codes: fresh }
}

export async function markBagLost(admin, code) {
  const bag = await Bag.findOneAndUpdate({ code: String(code).toUpperCase() }, { $set: { status: 'LOST' } }, { new: true })
  if (!bag) throw ApiError.notFound('No such bag.')
  logActivity(admin, 'BAG_LOST', { detail: bag.code })
  return { ok: true }
}

// ---------- Clothing items (for the booking estimate) ----------

export async function listItems() {
  return (await LaundryItem.find().sort({ sort: 1 })).map((i) => ({ id: i.itemId, name: i.name, avgWeightGrams: i.avgWeightGrams, active: i.active }))
}

export async function saveItem(admin, id, { name, avgWeightGrams, active }) {
  let item
  if (id) {
    item = await LaundryItem.findOneAndUpdate({ itemId: id }, { $set: { name, avgWeightGrams, active } }, { new: true })
    if (!item) throw ApiError.notFound('No such item.')
  } else {
    const itemId = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `item-${Date.now()}`
    if (await LaundryItem.findOne({ itemId })) throw ApiError.badRequest('That item already exists.', { name: 'Already exists.' })
    item = await LaundryItem.create({ itemId, name, avgWeightGrams, sort: (await LaundryItem.countDocuments()) + 1 })
  }
  logActivity(admin, 'ITEM_SAVED', { detail: `${item.name} ${item.avgWeightGrams} g` })
  return { id: item.itemId, name: item.name, avgWeightGrams: item.avgWeightGrams, active: item.active }
}

// ---------- Payments ----------

export async function listPayments({ status }) {
  const filter = { 'bill.finalizedAt': { $ne: null }, currentStatus: { $ne: 'CANCELLED' } }
  if (status) filter['payment.status'] = status
  const { start, end } = istDayRange()
  const [orders, paidToday, owed] = await Promise.all([
    Order.find(filter).sort({ 'bill.finalizedAt': -1 }).limit(200),
    Order.find({ 'payment.status': 'PAID', 'payment.confirmedAt': { $gte: start, $lt: end } }).select('bill.totalPaise payment.method'),
    Order.find({ 'bill.finalizedAt': { $ne: null }, 'payment.status': { $ne: 'PAID' }, currentStatus: { $ne: 'CANCELLED' } }).select('bill.totalPaise'),
  ])
  const names = new Map((await User.find({ _id: { $in: orders.map((o) => o.userId) } }).select('fullName')).map((u) => [String(u._id), u.fullName]))
  const laundries = await laundryMap()
  const sum = (list) => list.reduce((s, o) => s + (o.bill?.totalPaise || 0), 0)
  return {
    totals: {
      paidTodayPaise: sum(paidToday),
      upiTodayPaise: sum(paidToday.filter((o) => o.payment.method !== 'CASH')),
      cashTodayPaise: sum(paidToday.filter((o) => o.payment.method === 'CASH')),
      outstandingPaise: sum(owed),
      outstandingCount: owed.length,
    },
    orders: orders.map((o) => ({
      reference: o.reference,
      customer: names.get(String(o.userId)) || 'Customer',
      laundry: lname(laundries, o.laundryId),
      status: o.currentStatus,
      payment: o.payment.status,
      method: o.payment.method,
      totalPaise: o.bill.totalPaise,
      confirmedBy: o.payment.confirmedBy,
      at: (o.payment.confirmedAt || o.bill.finalizedAt).toISOString(),
    })),
  }
}

// ---------- Settings ----------

export async function readSettings() {
  const [s, laundries] = await Promise.all([getSettings({ fresh: true }), Laundry.find({ active: true }).sort({ sort: 1 })])
  return {
    blockSize: s.blockSize,
    rotationStartLaundryId: s.rotationStartLaundryId ? String(s.rotationStartLaundryId) : laundries[0] ? String(laundries[0]._id) : null,
    rotationAnchorDay: s.rotationAnchorDay,
    serviceRadiusKm: s.serviceRadiusKm ?? config.SERVICE_AREA_RADIUS_KM,
    centreSet: Number.isFinite(config.SERVICE_AREA_CENTER_LAT) && Number.isFinite(config.SERVICE_AREA_CENTER_LNG),
    bookingCutoffMinutes: s.bookingCutoffMinutes,
    lostBagFeePaise: s.lostBagFeePaise,
    windows: PICKUP_WINDOWS.map((w) => ({ label: w.label, time: w.time })),
    laundries: laundries.map((l) => ({ id: String(l._id), name: l.name })),
    updatedBy: s.updatedBy,
    updatedAt: s.updatedAt?.toISOString?.() ?? null,
  }
}

export async function saveSettings(admin, data) {
  const patch = { ...data }
  // Changing who starts the rotation starts it from today.
  if (data.rotationStartLaundryId) patch.rotationAnchorDay = istDay()
  await updateSettings(admin, patch)
  logActivity(admin, 'SETTINGS_SAVED', { detail: Object.keys(data).join(', ') })
  return readSettings()
}

// ---------- Activity ----------

export async function listActivity({ page = 1, laundryId }) {
  const filter = laundryId ? { laundryId } : {}
  const pageSize = 50
  const [total, rows, laundries] = await Promise.all([Activity.countDocuments(filter), Activity.find(filter).sort({ at: -1 }).skip((page - 1) * pageSize).limit(pageSize), laundryMap()])
  return {
    total,
    page,
    pageSize,
    rows: rows.map((a) => ({ id: String(a._id), at: a.at.toISOString(), who: a.actorName, role: a.actorRole, action: a.action, reference: a.reference, laundry: a.laundryId ? lname(laundries, a.laundryId) : null, detail: a.detail })),
  }
}
