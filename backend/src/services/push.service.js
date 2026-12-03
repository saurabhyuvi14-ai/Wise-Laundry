import webpush from 'web-push'
import { config } from '../config/env.js'
import { logger } from '../config/logger.js'
import { ApiError } from '../utils/errors.js'
import { PushSubscription } from '../models/PushSubscription.js'

// Keys pasted into a hosting dashboard sometimes keep quotes or spaces around them.
const clean = (v) => String(v || '').trim().replace(/^['"]|['"]$/g, '').trim()

let ready = false
let broken = false
export function pushEnabled() {
  if (ready) return true
  if (broken) return false
  const pub = clean(config?.VAPID_PUBLIC_KEY)
  const priv = clean(config?.VAPID_PRIVATE_KEY)
  if (!pub || !priv) return false
  try {
    // The browser needs a 65-byte P-256 public key; anything else can never subscribe.
    if (Buffer.from(pub, 'base64url').length !== 65) throw new Error('VAPID_PUBLIC_KEY is not a valid key')
    const subject = clean(config.VAPID_SUBJECT) || 'mailto:support@wiselaundry.app'
    webpush.setVapidDetails(/^(mailto:|https:)/.test(subject) ? subject : `mailto:${subject}`, pub, priv)
  } catch (err) {
    // Bad keys turn push off (the app hides the option) instead of breaking the page.
    broken = true
    logger.error({ err: err.message }, 'Web push is off: check VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY')
    return false
  }
  config.VAPID_PUBLIC_KEY = pub
  ready = true
  return true
}

export const publicKey = () => (pushEnabled() ? config.VAPID_PUBLIC_KEY : null)

/** Save (or refresh) a device's subscription for this user. */
export async function saveSubscription(userId, sub, userAgent = '') {
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    throw ApiError.badRequest('Invalid push subscription.')
  }
  await PushSubscription.findOneAndUpdate(
    { endpoint: sub.endpoint },
    { userId, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, userAgent },
    { upsert: true, new: true },
  )
}

export async function removeSubscription(endpoint) {
  if (endpoint) await PushSubscription.deleteOne({ endpoint })
}

/** Send a push to every device a user has. Dead subscriptions are cleaned up automatically. */
export async function notifyUser(userId, payload) {
  if (!pushEnabled()) return
  const subs = await PushSubscription.find({ userId })
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload))
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id })
        else logger.warn({ err: err.message }, 'push send failed')
      }
    }),
  )
}

const STATUS_MESSAGE = {
  PICKED_UP: 'Picked up — on its way to our laundry.',
  RECEIVED: 'Your clothes reached our laundry.',
  WASHING: 'Your laundry is being washed.',
  IRONING: 'Your clothes are being ironed.',
  READY_FOR_DELIVERY: 'Your laundry is ready.',
  OUT_FOR_DELIVERY: 'Out for delivery — on the way to you.',
  DELIVERED: 'Delivered. Thank you!',
  CANCELLED: 'Your pickup was cancelled.',
}

/** First order: the rider is bringing a new bag; ask the customer to scan it in the app. */
export function notifyConnectBag(order) {
  notifyUser(order.userId, {
    title: 'Connect your Wise Laundry bag',
    body: 'Your rider is bringing your bag. Scan its QR in the app to link it to your account.',
    url: '/customer?connect=1',
    tag: `bag-${order.reference}`,
  }).catch(() => {})
}

/** Push an order's new status to its customer. Fire-and-forget; never blocks the request. */
export function notifyOrderStatus(order) {
  const body = STATUS_MESSAGE[order.currentStatus]
  if (!body) return
  notifyUser(order.userId, {
    title: `Wise Laundry · ${order.reference}`,
    body,
    url: `/customer/orders/${order.orderIdString || order._id}/tracking`,
    tag: `order-${order.reference}`,
  }).catch(() => {})
}
