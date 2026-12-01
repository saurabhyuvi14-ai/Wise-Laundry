import { Activity } from '../models/Activity.js'
import { logger } from '../config/logger.js'

/** Record an action for the admin's Activity log. Never fails the request. */
export async function logActivity(actor, action, { reference = null, laundryId = null, detail = '' } = {}) {
  try {
    await Activity.create({
      actorId: actor?._id || null,
      actorName: actor?.fullName || 'System',
      actorRole: actor?.role || 'SYSTEM',
      action,
      reference,
      laundryId,
      detail,
    })
  } catch (err) {
    logger.warn({ err }, 'activity log write failed')
  }
}
