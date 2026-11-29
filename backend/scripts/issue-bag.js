// Link a Wise Laundry bag to a customer (until the rider portal does this at first pickup).
// Usage: npm run issue-bag -- customer@example.com WL-B-0142
import mongoose from 'mongoose'
import { config } from '../src/config/env.js'
import { User } from '../src/models/User.js'
import { Bag, readBagCode } from '../src/models/Bag.js'

const [email, raw] = process.argv.slice(2)
const code = readBagCode(raw)
if (!email || !code) {
  console.log('Usage: npm run issue-bag -- customer@example.com WL-B-0142')
  process.exit(1)
}

await mongoose.connect(config.MONGODB_URI)
const user = await User.findOne({ email: email.trim().toLowerCase() })
if (!user) {
  console.log(`No account with email ${email}.`)
} else {
  await Bag.updateMany({ userId: user._id, code: { $ne: code } }, { $set: { userId: null, status: 'IN_STOCK', issuedAt: null } })
  await Bag.findOneAndUpdate({ code }, { $set: { userId: user._id, status: 'WITH_CUSTOMER', issuedAt: new Date() } }, { upsert: true })
  console.log(`Bag ${code} now belongs to ${user.email}.`)
}
await mongoose.disconnect()
