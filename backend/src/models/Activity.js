import mongoose from 'mongoose'

/** Who did what, when. Shown in the admin's Activity log. */
const activitySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: 'System' },
    actorRole: { type: String, default: 'SYSTEM' },
    action: { type: String, required: true }, // e.g. ORDER_BOOKED, PICKED_UP, SETTINGS_SAVED
    reference: { type: String, default: null, index: true },
    laundryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Laundry', default: null },
    detail: { type: String, default: '' },
  },
  { versionKey: false },
)

export const Activity = mongoose.model('Activity', activitySchema)
