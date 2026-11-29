// Register printed bag stickers as stock, e.g. WL-B-0001 to WL-B-0200.
// Usage: npm run add-bags -- 1 200
import mongoose from 'mongoose'
import { config } from '../src/config/env.js'
import { Bag } from '../src/models/Bag.js'

const from = Number(process.argv[2])
const to = Number(process.argv[3])
if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 999999) {
  console.log('Usage: npm run add-bags -- 1 200   (adds WL-B-0001 … WL-B-0200)')
  process.exit(1)
}

await mongoose.connect(config.MONGODB_URI)
let added = 0
for (let n = from; n <= to; n++) {
  const code = `WL-B-${String(n).padStart(4, '0')}`
  const res = await Bag.updateOne({ code }, { $setOnInsert: { code, status: 'IN_STOCK' } }, { upsert: true })
  if (res.upsertedCount) added++
}
console.log(`${added} new bag(s) added to stock (${to - from + 1 - added} already existed).`)
await mongoose.disconnect()
