import mongoose from 'mongoose'

/**
 * One document of business rules the admin can change without a code change.
 * Empty values fall back to the server's .env defaults.
 */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    blockSize: { type: Number, default: 50, min: 1, max: 1000 },
    // The laundry whose "day" it is on rotationAnchorDay; days then alternate through active laundries.
    rotationStartLaundryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Laundry', default: null },
    rotationAnchorDay: { type: String, default: '2026-01-01' }, // YYYY-MM-DD, India time
    serviceRadiusKm: { type: Number, default: null, min: 0.5, max: 50 },
    // A window can be booked until this many minutes before it starts.
    bookingCutoffMinutes: { type: Number, default: 60, min: 0, max: 24 * 60 },
    lostBagFeePaise: { type: Number, default: 15000, min: 0 },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true },
)

export const Setting = mongoose.model('Setting', settingSchema)
