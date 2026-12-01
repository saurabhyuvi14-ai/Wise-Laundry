import mongoose from 'mongoose'

/**
 * Team invite by email. Nobody can sign up as team: the laundry invites its riders and the
 * admin invites laundry staff (and riders, admins). When the invited person signs in with
 * that email (emailed code or Google), they get the role and laundry from the invite.
 */
const inviteSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    role: { type: String, enum: ['RIDER', 'STAFF', 'ADMIN'], required: true },
    laundryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Laundry', default: null },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    invitedByName: { type: String, default: '' },
    status: { type: String, enum: ['PENDING', 'ACCEPTED', 'CANCELLED'], default: 'PENDING', index: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

export const Invite = mongoose.model('Invite', inviteSchema)
