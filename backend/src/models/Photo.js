import mongoose from 'mongoose'

/**
 * Proof photos: the clothes at pickup (rider) and the bag on the scale (laundry).
 * Kept small (resized on the phone before upload) and stored with the order.
 */
const photoSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    kind: { type: String, enum: ['PICKUP', 'SCALE'], required: true },
    contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    data: { type: Buffer, required: true },
    size: { type: Number, required: true },
    takenBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
)

export const Photo = mongoose.model('Photo', photoSchema)
