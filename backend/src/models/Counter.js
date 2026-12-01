import mongoose from 'mongoose'

/** Atomic counters, e.g. how many orders were booked on a given day (for block routing). */
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false })

export const Counter = mongoose.model('Counter', counterSchema)

export async function nextSeq(key) {
  const doc = await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, new: true })
  return doc.seq
}
