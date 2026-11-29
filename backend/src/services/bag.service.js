import { Bag, readBagCode } from '../models/Bag.js'
import { ApiError } from '../utils/errors.js'
import { Order } from '../models/Order.js'
import { ACTIVE_STATUSES } from './booking.service.js'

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

/**
 * First order: the customer scans the new bag the rider hands them. The bag becomes theirs
 * and is attached to their open first order, so the rider counts the clothes into that bag.
 * Returns { code, orderReference }.
 */
export async function linkBag(userId, scanned) {
  const code = readBagCode(scanned)
  if (!code) throw ApiError.badRequest('That isn’t a Wise Laundry bag code. Scan the QR on the bag.', { code: 'Scan the bag’s QR.' })

  const mine = await Bag.findOne({ userId, status: 'WITH_CUSTOMER' })
  if (mine && mine.code !== code) {
    throw ApiError.badRequest(`Your account already has bag ${mine.code}.`, { code: 'You already have a bag.' })
  }

  const bag = await Bag.findOne({ code })
  if (!bag) throw ApiError.badRequest('We don’t recognise this bag. Check the code and try again.', { code: 'Unknown bag.' })
  if (bag.userId && String(bag.userId) !== String(userId)) {
    throw ApiError.badRequest('This bag belongs to another customer.', { code: 'Not your bag.' })
  }
  if (bag.status === 'LOST') throw ApiError.badRequest('This bag was reported lost. Ask your rider for another one.', { code: 'Lost bag.' })

  if (!mine) {
    bag.userId = userId
    bag.status = 'WITH_CUSTOMER'
    bag.issuedAt = new Date()
    await bag.save()
  }

  // Put the bag on the oldest open order that was waiting for one.
  const order = await Order.findOneAndUpdate(
    { userId, currentStatus: { $in: ACTIVE_STATUSES }, 'bag.needsNewBag': true, 'bag.code': null },
    { $set: { 'bag.code': code, 'bag.needsNewBag': false } },
    { sort: { createdAt: 1 }, new: true },
  )
  return { code, orderReference: order?.reference ?? null }
}
