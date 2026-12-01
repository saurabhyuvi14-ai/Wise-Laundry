import mongoose from 'mongoose'

/** A partner laundry. Orders are shared between laundries in blocks (see routing.service). */
const laundrySchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // L1, L2 …
    name: { type: String, required: true, trim: true },
    area: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
    sort: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString()
        delete ret._id
        delete ret.__v
        return ret
      },
    },
  },
)

export const Laundry = mongoose.model('Laundry', laundrySchema)
