import mongoose from 'mongoose'

/**
 * A kind of clothing the customer can pick when booking (Jeans, Shirt, Bedsheet…), with its
 * average weight. Booking uses these to show an estimated weight and price; the real weight is
 * measured at the laundry. Admins will be able to edit names and weights later.
 */
const laundryItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    avgWeightGrams: { type: Number, required: true, min: 1, max: 10000 },
    sort: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret.itemId
        delete ret._id
        delete ret.itemId
        delete ret.__v
        delete ret.createdAt
        delete ret.updatedAt
        return ret
      },
    },
  },
)

export const LaundryItem = mongoose.model('LaundryItem', laundryItemSchema)
