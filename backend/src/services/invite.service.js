import { Invite } from '../models/Invite.js'
import { User } from '../models/User.js'
import { Order } from '../models/Order.js'
import { Session } from '../models/Session.js'
import { Laundry } from '../models/Laundry.js'
import { config } from '../config/env.js'
import { ApiError } from '../utils/errors.js'
import { sendEmail } from './email.service.js'
import { logActivity } from './activity.service.js'

const ROLE_NAME = { RIDER: 'delivery partner', STAFF: 'laundry staff', ADMIN: 'admin' }
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function inviteEmail(role, laundryName) {
  const where = laundryName ? ` for ${escape(laundryName)}` : ''
  const url = `${config.APP_URL.replace(/\/$/, '')}/login`
  return {
    subject: `You're invited to Wise Laundry as ${ROLE_NAME[role]}`,
    html: `<p>You have been added as a <b>${ROLE_NAME[role]}</b>${where}.</p>
      <p>Sign in with <b>this email address</b> (Google or an emailed code) and your ${ROLE_NAME[role]} screens open automatically.</p>
      <p><a href="${url}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700">Sign in</a></p>`,
  }
}

export function inviteView(i, laundries = new Map()) {
  return { id: String(i._id), email: i.email, role: i.role, laundry: laundries.get(String(i.laundryId)) || null, status: i.status, invitedBy: i.invitedByName, createdAt: i.createdAt?.toISOString() }
}

/** Invite someone by email. Re-inviting the same email replaces the old pending invite. */
export async function createInvite(actor, { email, role, laundryId }) {
  email = email.trim().toLowerCase()
  if (['RIDER', 'STAFF'].includes(role) && !laundryId) throw ApiError.badRequest('Pick the laundry.', { laundryId: 'Pick a laundry.' })
  const laundry = laundryId ? await Laundry.findById(laundryId) : null
  if (laundryId && !laundry) throw ApiError.badRequest('That laundry does not exist.', { laundryId: 'Pick a laundry.' })

  const existing = await User.findOne({ email })
  if (existing && existing.role !== 'CUSTOMER') {
    throw ApiError.badRequest(`${existing.fullName} is already on the team.`, { email: 'Already on the team.' })
  }
  await Invite.updateMany({ email, status: 'PENDING' }, { $set: { status: 'CANCELLED' } })
  const invite = await Invite.create({ email, role, laundryId: laundry?._id ?? null, invitedBy: actor._id, invitedByName: actor.fullName })
  const mail = await sendEmail({ to: email, ...inviteEmail(role, laundry?.name) })
  logActivity(actor, 'INVITED', { laundryId: laundry?._id, detail: `${email} as ${ROLE_NAME[role]}` })
  return { ...inviteView(invite, new Map(laundry ? [[String(laundry._id), laundry.name]] : [])), emailed: mail.sent }
}

export async function cancelInvite(actor, id, { laundryId } = {}) {
  const invite = await Invite.findOne({ _id: id, status: 'PENDING', ...(laundryId ? { laundryId } : {}) })
  if (!invite) throw ApiError.notFound('No pending invite.')
  invite.status = 'CANCELLED'
  await invite.save()
  logActivity(actor, 'INVITE_CANCELLED', { laundryId: invite.laundryId, detail: invite.email })
  return { ok: true }
}

/**
 * Called on every sign-in: a pending invite for this email turns the account into that team role.
 * Only for a proven email (emailed code or Google), so nobody can claim an invite by
 * registering someone else's address with a password.
 */
export async function applyInvite(user) {
  if (!user || user.role !== 'CUSTOMER' || !user.isEmailVerified) return user
  const invite = await Invite.findOne({ email: user.email, status: 'PENDING' }).sort({ createdAt: -1 })
  if (!invite) return user
  user.role = invite.role
  user.laundryId = invite.laundryId
  await user.save()
  invite.status = 'ACCEPTED'
  invite.acceptedAt = new Date()
  await invite.save()
  logActivity(user, 'JOINED_TEAM', { laundryId: invite.laundryId, detail: `${user.fullName} joined as ${ROLE_NAME[invite.role]}` })
  return user
}

/** Take someone off the team: back to a customer account, signed out everywhere, open jobs unassigned. */
export async function removeFromTeam(actor, userId, { laundryId } = {}) {
  const user = await User.findOne({ _id: userId, role: { $ne: 'CUSTOMER' }, ...(laundryId ? { laundryId } : {}) })
  if (!user) throw ApiError.notFound('No such team member.')
  if (String(user._id) === String(actor._id)) throw ApiError.badRequest("You can't remove yourself.")
  const was = user.role
  user.role = 'CUSTOMER'
  user.laundryId = null
  await user.save()
  await Session.deleteMany({ userId: user._id })
  if (was === 'RIDER') await Order.updateMany({ riderId: user._id, currentStatus: { $in: ['BOOKED', 'READY_FOR_DELIVERY'] } }, { $set: { riderId: null } })
  logActivity(actor, 'REMOVED_FROM_TEAM', { laundryId: actor.laundryId, detail: `${user.fullName} (${ROLE_NAME[was]})` })
  return { ok: true }
}
