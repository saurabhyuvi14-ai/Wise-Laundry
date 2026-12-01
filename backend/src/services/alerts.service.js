import { Order } from '../models/Order.js'
import { User } from '../models/User.js'

const DAY = 86400000
const ACTIVE = ['PICKED_UP', 'RECEIVED', 'WASHING', 'IRONING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']

/**
 * Things a person should look at, worked out from the orders (nothing extra to keep in sync):
 * - MISMATCH: rider's count didn't match the customer's list (until admin marks it sorted)
 * - UNPAID: billed 2+ days ago and still not paid
 * - LATE: past its delivery time and not delivered
 */
export async function listAlerts(scope = {}) {
  const now = Date.now()
  const [mismatch, unpaid, late] = await Promise.all([
    Order.find({ ...scope, 'pickupCheck.matched': false, 'pickupCheck.resolvedAt': null, currentStatus: { $ne: 'CANCELLED' } }).sort({ 'pickupCheck.at': -1 }).limit(50),
    Order.find({ ...scope, 'bill.finalizedAt': { $lt: new Date(now - 2 * DAY) }, 'payment.status': { $ne: 'PAID' }, currentStatus: { $ne: 'CANCELLED' } }).sort({ 'bill.finalizedAt': 1 }).limit(50),
    Order.find({ ...scope, estimatedDeliveryAt: { $lt: new Date(now) }, currentStatus: { $in: ACTIVE } }).sort({ estimatedDeliveryAt: 1 }).limit(50),
  ])
  const ids = [...new Set([...mismatch, ...unpaid, ...late].map((o) => String(o.userId)))]
  const names = new Map((await User.find({ _id: { $in: ids } }).select('fullName')).map((u) => [String(u._id), u.fullName]))
  const base = (o) => ({ reference: o.reference, customer: names.get(String(o.userId)) || 'Customer', status: o.currentStatus, laundryId: o.laundryId ? String(o.laundryId) : null })
  return [
    ...mismatch.map((o) => ({ ...base(o), kind: 'MISMATCH', text: `count ${o.pickupCheck.countedCount}/${o.pickupCheck.expectedCount ?? '?'}`, note: o.pickupCheck.note, at: o.pickupCheck.at.toISOString() })),
    ...unpaid.map((o) => ({ ...base(o), kind: 'UNPAID', text: `unpaid ${Math.floor((now - o.bill.finalizedAt) / DAY)} days`, at: o.bill.finalizedAt.toISOString() })),
    ...late.map((o) => ({ ...base(o), kind: 'LATE', text: 'past delivery time', at: o.estimatedDeliveryAt.toISOString() })),
  ]
}
