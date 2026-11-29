import { ApiError } from '../utils/errors.js'

/**
 * Wise Laundry collects and delivers in two fixed windows a day (India time):
 * morning 8–10 AM and evening 6–8 PM. Pickup times must start exactly at one of these.
 */
export const WINDOW_HOURS = 2
export const PICKUP_WINDOWS = [
  { key: 'MORNING', startHour: 8, label: 'Morning', time: '8–10 AM' },
  { key: 'EVENING', startHour: 18, label: 'Evening', time: '6–8 PM' },
]

const IST_OFFSET_MS = 330 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

/** India-time clock reading of a moment (UTC getters on a shifted copy). */
function ist(date) {
  return new Date(new Date(date).getTime() + IST_OFFSET_MS)
}

/** True when `date` is the exact start of the morning or evening window. */
export function isWindowStart(date) {
  const d = ist(date)
  if (Number.isNaN(d.getTime())) return false
  if (d.getUTCMinutes() || d.getUTCSeconds() || d.getUTCMilliseconds()) return false
  return PICKUP_WINDOWS.some((w) => w.startHour === d.getUTCHours())
}

export function assertWindowStart(date) {
  if (!isWindowStart(date)) {
    throw ApiError.badRequest('Choose the morning (8–10 AM) or evening (6–8 PM) pickup window.', {
      pickupScheduledAt: 'Choose morning 8–10 AM or evening 6–8 PM.',
    })
  }
}

/** The first window start at or after `date`. */
export function windowAtOrAfter(date) {
  const t = new Date(date).getTime()
  const d = ist(t)
  const dayStartUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - IST_OFFSET_MS
  for (let day = 0; day < 3; day++) {
    for (const w of PICKUP_WINDOWS) {
      const start = dayStartUtc + day * 24 * HOUR_MS + w.startHour * HOUR_MS
      if (start >= t) return new Date(start)
    }
  }
  return new Date(t)
}

/**
 * When the clothes come back: `hours` after `from`, rounded up to the next drop window
 * (drops use the same morning and evening windows as pickups).
 */
export function deliveryWindowAfter(from, hours) {
  return windowAtOrAfter(new Date(new Date(from).getTime() + hours * HOUR_MS))
}
