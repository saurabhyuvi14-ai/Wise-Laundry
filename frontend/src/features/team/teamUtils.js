/** Google Maps directions through the stops in order (from the phone's current location). */
export function mapsRouteUrl(stops) {
  const points = stops.map((s) => (s.coordinates ? `${s.coordinates.lat},${s.coordinates.lng}` : s.address)).filter(Boolean)
  if (!points.length) return null
  const destination = points.at(-1)
  const waypoints = points.slice(0, -1).slice(0, 9) // Google allows 9 stops in between
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destination)}${waypoints.length ? `&waypoints=${encodeURIComponent(waypoints.join('|'))}` : ''}`
}

export const mapsPlaceUrl = (stop) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.coordinates ? `${stop.coordinates.lat},${stop.coordinates.lng}` : stop.address)}`

export const kmText = (km) => (km == null ? '' : `${km.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`)

/** Big white rounded block used across the team portals. */
export const panel = 'rounded-2xl border border-line bg-white p-4 shadow-soft'
