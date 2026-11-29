import { Bag, readBagCode } from '../models/Bag.js'
import { ApiError } from '../utils/errors.js'

/** The customer's own bag, or null before their first pickup. */
export async function getMyBag(userId) {
  const bag = await Bag.findOne({ userId, status: 'WITH_CUSTOMER' })
  return bag ? { code: bag.code, issuedAt: bag.issuedAt?.toISOString() ?? null } : null
}

/**
 * Check a scanned bag before booking. Repeat customers must book with their own bag;
 * a customer without one gets a new bag at their first pickup.
 * Returns { code, needsNewBag }.
 */
export async function resolveBookingBag(userId, scanned) {
  const mine = await Bag.findOne({ userId, status: 'WITH_CUSTOMER' })
  if (!mine) return { code: null, needsNewBag: true }

  const code = readBagCode(scanned)
  if (!code) {
    throw ApiError.badRequest('Scan the QR on your Wise Laundry bag to book.', { bagCode: 'Scan your bag.' })
  }
  if (code !== mine.code) {
    throw ApiError.badRequest('This is not your bag. Scan the Wise Laundry bag that belongs to you.', { bagCode: 'Not your bag.' })
  }
  return { code, needsNewBag: false }
}
