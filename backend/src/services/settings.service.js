import { Setting } from '../models/Setting.js'
import { config } from '../config/env.js'

const TTL_MS = 30_000
let cache = null
let loadedAt = 0

/** The admin's rules, cached for a short while (each server instance re-reads every 30 s). */
export async function getSettings({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - loadedAt < TTL_MS) return cache
  const doc = await Setting.findOneAndUpdate({ key: 'global' }, { $setOnInsert: { key: 'global' } }, { upsert: true, new: true })
  cache = doc.toObject()
  loadedAt = Date.now()
  return cache
}

/** Radius used for the service area: the admin's value, or the .env default. Sync, from the cache. */
export function serviceRadiusKm() {
  return cache?.serviceRadiusKm ?? config.SERVICE_AREA_RADIUS_KM
}

export function bookingCutoffMinutes() {
  return cache?.bookingCutoffMinutes ?? 60
}

export async function updateSettings(admin, patch) {
  const doc = await Setting.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...patch, updatedBy: admin?.fullName || null } },
    { upsert: true, new: true, runValidators: true },
  )
  cache = doc.toObject()
  loadedAt = Date.now()
  return cache
}

/** Tests: forget the cached copy. */
export function resetSettingsCache() {
  cache = null
  loadedAt = 0
}
