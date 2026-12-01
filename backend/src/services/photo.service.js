import { Photo } from '../models/Photo.js'
import { ApiError } from '../utils/errors.js'

const MAX_BYTES = 600 * 1024
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/

/** Check a photo sent as a data URL (the phone shrinks it first). Returns { contentType, data }. */
export function parsePhoto(dataUrl, field = 'photo') {
  const m = DATA_URL.exec(String(dataUrl || ''))
  if (!m) throw ApiError.badRequest('Take a photo first.', { [field]: 'Photo needed.' })
  const data = Buffer.from(m[2], 'base64')
  if (!data.length || data.length > MAX_BYTES) throw ApiError.badRequest('That photo is too large. Take it again.', { [field]: 'Photo too large.' })
  // Make sure the bytes really are an image of that type.
  const jpeg = data[0] === 0xff && data[1] === 0xd8
  const png = data[0] === 0x89 && data[1] === 0x50
  const webp = data.subarray(8, 12).toString('ascii') === 'WEBP'
  if (!({ 'image/jpeg': jpeg, 'image/png': png, 'image/webp': webp })[m[1]]) {
    throw ApiError.badRequest('That file is not a photo.', { [field]: 'Not a photo.' })
  }
  return { contentType: m[1], data }
}

export async function savePhoto({ orderId, kind, photo, takenBy }) {
  const doc = await Photo.create({ orderId, kind, contentType: photo.contentType, data: photo.data, size: photo.data.length, takenBy })
  return doc._id
}

/** Send a stored photo. `photoId` comes from the order, so callers check access first. */
export async function sendPhoto(res, photoId) {
  const photo = photoId && (await Photo.findById(photoId))
  if (!photo) throw ApiError.notFound('No photo.')
  res.set('Content-Type', photo.contentType)
  res.set('Cache-Control', 'private, max-age=86400')
  res.set('X-Content-Type-Options', 'nosniff')
  res.send(photo.data)
}
