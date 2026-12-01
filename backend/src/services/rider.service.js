import { Order } from '../models/Order.js'
import { User } from '../models/User.js'
import { config } from '../config/env.js'
import { istDayRange } from './staff.service.js'

// Great-circle distance in km (good enough to order nearby stops).
const R = 6371
const toRad = (d) => (d * Math.PI) / 180
export function km(a, b) {
  if (!a || !b) return Infinity
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/** Greedy nearest-neighbour order from a start point. Stops with no location keep their time order at the end. */
export function orderByNearest(stops, start) {
  const pool = stops.filter((s) => s.coordinates)
  const noCoords = stops.filter((s) => !s.coordinates)
  const route = []
  let here = start
  while (pool.length) {
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < pool.length; i++) {
      const d = km(here, pool[i].coordinates)
      if (d < bestD) { bestD = d; best = i }
    }
    const next = pool.splice(best, 1)[0]
    route.push(next)
    here = next.coordinates
  }
  return [...route, ...noCoords]
}

function toStop(order, type, peopleById) {
  const o = order.toJSON()
  const a = o.addressSnapshot || {}
  const u = peopleById.get(String(o.userId))
  return {
    type, // PICKUP | DROP
    reference: o.reference,
    id: o.id,
    serviceName: o.items?.[0]?.serviceName || '',
    customer: { name: a.recipientName || u?.fullName || 'Customer', phone: a.phone || u?.phone || '' },
    address: {
      line1: a.addressLine1 || '',
      line2: a.addressLine2 || '',
      landmark: a.landmark || '',
      city: a.city || '',
      postalCode: a.postalCode || '',
    },
    coordinates: a.coordinates?.lat != null ? { lat: a.coordinates.lat, lng: a.coordinates.lng } : null,
    pickupWindow: type === 'PICKUP' ? { at: o.pickupScheduledAt, slotHours: o.pickupSlotHours ?? 2 } : null,
  }
}

/**
 * A rider's run for the day: the pickups and drops assigned to them, in one ordered sequence
 * (nearest-neighbour from the laundry's area centre). `day` is YYYY-MM-DD; defaults to today.
 */
export async function getRiderRun(rider, { day } = {}) {
  const { key, end } = istDayRange(day)
  const [pickups, drops] = await Promise.all([
    Order.find({ riderId: rider._id, currentStatus: 'BOOKED', pickupScheduledAt: { $lt: end } }).sort({ pickupScheduledAt: 1 }),
    Order.find({ riderId: rider._id, currentStatus: 'OUT_FOR_DELIVERY' }).sort({ updatedAt: 1 }),
  ])

  const peopleIds = [...new Set([...pickups, ...drops].map((o) => String(o.userId)))]
  const people = await User.find({ _id: { $in: peopleIds } }).select('fullName phone')
  const peopleById = new Map(people.map((u) => [String(u._id), u]))

  const stops = [
    ...pickups.map((o) => toStop(o, 'PICKUP', peopleById)),
    ...drops.map((o) => toStop(o, 'DROP', peopleById)),
  ]
  const start = { lat: config.SERVICE_AREA_CENTER_LAT, lng: config.SERVICE_AREA_CENTER_LNG }
  const ordered = orderByNearest(stops, start).map((s, i) => ({ seq: i + 1, ...s }))

  return { day: key, counts: { pickups: pickups.length, drops: drops.length, total: stops.length }, stops: ordered }
}
