import mongoose from 'mongoose'

/**
 * A Wise Laundry bag with a QR sticker. The rider brings one on a customer's first order and
 * links it to them; every later order is placed by scanning that same bag.
 */
export const BAG_CODE = /WL-B-\d{4,6}/i

const bagSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^WL-B-\d{4,6}$/ },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    issuedAt: { type: Date, default: null },
    status: { type: String, enum: ['IN_STOCK', 'WITH_CUSTOMER', 'LOST'], default: 'IN_STOCK' },
  },
  { timestamps: true },
)

/** Pull a bag code out of whatever the QR held (a bare code or a link containing it). */
export function readBagCode(raw) {
  const match = String(raw || '').match(BAG_CODE)
  return match ? match[0].toUpperCase() : null
}

export const Bag = mongoose.model('Bag', bagSchema)
