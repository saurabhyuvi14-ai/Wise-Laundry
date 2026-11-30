import mongoose from 'mongoose'

// Tracks failed password logins per account so we can lock out brute-force guessing.
// Kept in MongoDB (not memory) so the count holds across Vercel's serverless instances,
// where an in-memory counter would reset on every cold start.
const loginAttemptSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    fails: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  { timestamps: true },
)

// Drop stale rows a day after the last wrong attempt so the collection stays small.
loginAttemptSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 })

export const LoginAttempt = mongoose.model('LoginAttempt', loginAttemptSchema)
