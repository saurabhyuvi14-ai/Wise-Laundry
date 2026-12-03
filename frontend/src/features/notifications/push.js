import { api } from '../../services/api-client'

export const pushSupported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// VAPID public key (base64url) -> Uint8Array for PushManager.subscribe.
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js')
}

/** Current state: 'unsupported' | 'blocked' | 'on' | 'off'. */
export async function pushState() {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = reg && (await reg.pushManager.getSubscription())
    return sub ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

/** Is push set up on the server? (No key = the option is hidden, never an error.) */
export async function pushAvailable() {
  try {
    const { data } = await api.pushKey()
    return Boolean(data?.publicKey)
  } catch {
    return false
  }
}

// The browser's own notification service refused (e.g. "push service error"): shown as
// a calm note, never the raw browser text.
export class PushUnavailableError extends Error {
  constructor() {
    super('This browser can’t turn on notifications right now. You’ll still see every update here in the app.')
    this.name = 'PushUnavailableError'
  }
}

async function subscribe(reg, key) {
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) })
}

/** Ask permission, subscribe, and tell the backend. Throws a friendly message on failure. */
export async function enablePush() {
  if (!pushSupported()) throw new PushUnavailableError()
  const { data } = await api.pushKey()
  if (!data?.publicKey) throw new PushUnavailableError()
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Allow notifications in your browser to turn these on.')
  const reg = await registration()
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    try {
      sub = await subscribe(reg, data.publicKey)
    } catch {
      // An old subscription made with another key, or a hiccup: clear it and try once more.
      try {
        const old = await reg.pushManager.getSubscription()
        if (old) await old.unsubscribe()
        sub = await subscribe(reg, data.publicKey)
      } catch {
        throw new PushUnavailableError()
      }
    }
  }
  await api.pushSubscribe(sub.toJSON())
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration('/sw.js')
  const sub = reg && (await reg.pushManager.getSubscription())
  if (sub) {
    await api.pushUnsubscribe(sub.endpoint).catch(() => {})
    await sub.unsubscribe().catch(() => {})
  }
}
