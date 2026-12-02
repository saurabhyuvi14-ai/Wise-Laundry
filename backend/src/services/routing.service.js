import { Laundry } from '../models/Laundry.js'
import { User } from '../models/User.js'
import { Counter, nextSeq } from '../models/Counter.js'
import { getSettings } from './settings.service.js'

/** Today's date in India as YYYY-MM-DD. */
export const istDay = (date = new Date()) => new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10)

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

export async function activeLaundries() {
  return Laundry.find({ active: true }).sort({ sort: 1, code: 1 })
}

/**
 * Laundries that can take new orders: active AND onboarded (at least one laundry staff
 * account linked to it). A laundry nobody works at yet never gets orders. If no laundry
 * has staff yet (very first setup), every active laundry is used so booking still works.
 */
export async function routableLaundries() {
  const laundries = await activeLaundries()
  if (!laundries.length) return laundries
  const staffed = new Set((await User.distinct('laundryId', { role: 'STAFF', laundryId: { $in: laundries.map((l) => l._id) } })).map(String))
  const onboarded = laundries.filter((l) => staffed.has(String(l._id)))
  return onboarded.length ? onboarded : laundries
}

/**
 * Which laundry gets the nth order of a day.
 * Laundries take turns by day ("Laundry 1's day"). On its day a laundry gets orders 1–50,
 * the next laundry 51–100, then back to the day's laundry, and so on (block size from settings).
 */
export function laundryIndexFor({ day, seq, count, startIndex, anchorDay, blockSize }) {
  if (!count) return -1
  const dayOffset = ((daysBetween(anchorDay, day) % count) + count) % count
  const block = Math.floor((seq - 1) / blockSize)
  return (startIndex + dayOffset + block) % count
}

async function rotationContext(day) {
  const [settings, laundries] = await Promise.all([getSettings(), routableLaundries()])
  const start = laundries.findIndex((l) => String(l._id) === String(settings.rotationStartLaundryId))
  return {
    laundries,
    params: { day, count: laundries.length, startIndex: Math.max(0, start), anchorDay: settings.rotationAnchorDay || '2026-01-01', blockSize: settings.blockSize || 50 },
  }
}

/** Pick the laundry for a new order. Returns { laundryId, routing } (laundryId null if none are set up). */
export async function routeNewOrder(now = new Date()) {
  const day = istDay(now)
  const { laundries, params } = await rotationContext(day)
  if (!laundries.length) return { laundryId: null, routing: { day, seq: null } }
  const seq = await nextSeq(`route:${day}`)
  const i = laundryIndexFor({ ...params, seq })
  return { laundryId: laundries[i]._id, routing: { day, seq } }
}

/** For the admin overview: whose day it is, where the next order goes and how many are left in the block. */
export async function routingStatus(day = istDay()) {
  const { laundries, params } = await rotationContext(day)
  if (!laundries.length) return { day, dayLaundry: null, next: null, leftInBlock: 0, bookedToday: 0, blockSize: params.blockSize }
  const counter = await Counter.findById(`route:${day}`)
  const booked = counter?.seq || 0
  const dayLaundry = laundries[laundryIndexFor({ ...params, seq: 1 })]
  const next = laundries[laundryIndexFor({ ...params, seq: booked + 1 })]
  const leftInBlock = params.blockSize - (booked % params.blockSize)
  const pick = (l) => ({ id: String(l._id), code: l.code, name: l.name })
  return { day, dayLaundry: pick(dayLaundry), next: pick(next), leftInBlock, bookedToday: booked, blockSize: params.blockSize }
}
