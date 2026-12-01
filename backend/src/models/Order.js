import { getChangeRules, getExpressRules } from '../services/orderPolicy.js'
import mongoose from 'mongoose'
import { encrypt, decrypt } from '../utils/crypto.js'

const orderItemSchema = new mongoose.Schema(
  {
    serviceId: {
      type: String,
      required: true,
    },
    serviceName: {
      type: String,
      required: true,
    },
    pricingUnit: {
      type: String,
      enum: ['KG', 'PIECE'],
      required: true,
    },
    quantity: {
      type: Number,
      default: null,
    },
    unitPricePaise: {
      type: Number,
      required: true,
    },
  },
  { _id: false },
)

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      enum: [
        'BOOKED',
        'PICKED_UP',
        'RECEIVED',
        'WASHING',
        'IRONING',
        'READY_FOR_DELIVERY',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
      ],
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: '',
    },
    // Team member who made the change (none for customer / system changes).
    by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { _id: false },
)

const orderSchema = new mongoose.Schema(
  {
    orderIdString: {
      type: String,
      unique: true,
      index: true,
    },
    reference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
    },
    // Express delivery, with the terms the customer saw when booking (so later setting changes don't affect it).
    express: {
      enabled: { type: Boolean, default: false },
      surchargePercent: { type: Number, default: 0 },
      turnaroundHours: { type: Number, default: null },
    },
    // The saved address used to book (the snapshot below keeps the address as it was).
    addressId: {
      type: String,
      default: null,
    },
    addressSnapshot: {
      label: String,
      recipientName: String,
      phone: String,
      addressLine1Encrypted: String,
      addressLine2Encrypted: String,
      landmark: String,
      city: String,
      state: String,
      postalCode: String,
      coordinatesEncrypted: String,
      locationAccuracyMeters: Number,
      locationSource: String,
      instructionsEncrypted: String,
    },
    pickupScheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    pickupSlotHours: {
      type: Number,
      default: 2,
    },
    instructionsEncrypted: {
      type: String,
      default: '',
    },
    estimatedDeliveryAt: {
      type: Date,
      default: null,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    currentStatus: {
      type: String,
      enum: [
        'BOOKED',
        'PICKED_UP',
        'RECEIVED',
        'WASHING',
        'IRONING',
        'READY_FOR_DELIVERY',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
      ],
      default: 'BOOKED',
      index: true,
    },
    // Clothes the customer listed at booking, and the estimate worked out from them.
    bookedItems: {
      type: [
        new mongoose.Schema(
          { itemId: String, name: String, count: Number, avgWeightGrams: Number },
          { _id: false },
        ),
      ],
      default: [],
    },
    estimate: {
      itemCount: { type: Number, default: null },
      weightGrams: { type: Number, default: null },
      pricePaise: { type: Number, default: null },
    },
    // The customer's Wise Laundry bag. First orders have none yet: the rider brings one.
    bag: {
      code: { type: String, default: null },
      needsNewBag: { type: Boolean, default: false },
      // Set when a rider is assigned to a first order: the customer is asked to scan the bag the rider brings.
      connectRequestedAt: { type: Date, default: null },
      // True for a customer's first order (the rider brings a new bag), even after the bag is linked.
      firstBag: { type: Boolean, default: false },
    },
    // Which partner laundry does this order, and where it fell in the day's block routing.
    laundryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Laundry', default: null, index: true },
    routing: {
      day: { type: String, default: null }, // YYYY-MM-DD (India time) the order was booked
      seq: { type: Number, default: null }, // nth order that day
      movedBy: { type: String, default: null }, // admin who moved it to another laundry
    },
    // Rider's check at the door: clothes counted against what the customer listed, with a photo.
    pickupCheck: {
      expectedCount: { type: Number, default: null },
      countedCount: { type: Number, default: null },
      matched: { type: Boolean, default: null },
      note: { type: String, default: '' },
      photoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Photo', default: null },
      riderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      at: { type: Date, default: null },
      resolvedAt: { type: Date, default: null }, // admin cleared the mismatch alert
      resolvedBy: { type: String, default: null },
    },
    // Rider dropped the picked-up bag at the laundry (before the laundry scans it in).
    handover: {
      droppedAt: { type: Date, default: null },
    },
    // Laundry intake: bag scanned, weighed on the scale with a photo.
    intake: {
      weightKg: { type: Number, default: null },
      count: { type: Number, default: null },
      photoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Photo', default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      at: { type: Date, default: null },
    },
    // Final bill, written by staff after weighing / counting.
    bill: {
      lines: {
        type: [
          new mongoose.Schema(
            { label: String, detail: String, amountPaise: Number },
            { _id: false },
          ),
        ],
        default: undefined,
      },
      subtotalPaise: { type: Number, default: null },
      totalPaise: { type: Number, default: null },
      finalizedAt: { type: Date, default: null },
      finalizedBy: { type: String, default: null },
      revision: { type: Number, default: 0 },
    },
    // Direct UPI / cash payment. The money goes straight to our UPI ID; a person confirms it here.
    payment: {
      status: { type: String, enum: ['UNPAID', 'PENDING', 'PAID'], default: 'UNPAID' },
      method: { type: String, enum: ['UPI', 'CASH'], default: null },
      upiRef: { type: String, default: '' }, // optional 12-digit UPI reference the customer pastes
      markedAt: { type: Date, default: null }, // when the customer said they paid
      confirmedBy: { type: String, default: null }, // rider/staff who confirmed, or 'CUSTOMER'
      confirmedAt: { type: Date, default: null },
    },
    // Cancel / reschedule
    rescheduleCount: {
      type: Number,
      default: 0,
    },
    scheduleHistory: {
      type: [
        new mongoose.Schema(
          {
            from: { type: Date, required: true },
            to: { type: Date, required: true },
            changedAt: { type: Date, default: Date.now },
            changedBy: { type: String, default: 'CUSTOMER' },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    cancellation: {
      reason: { type: String, default: null },
      note: { type: String, default: '' },
      cancelledAt: { type: Date, default: null },
      cancelledBy: { type: String, default: null },
    },
    // 4-digit code the customer gives the rider at delivery (stored encrypted), and wrong tries.
    deliveryCodeEncrypted: { type: String, default: null },
    deliveryCodeTries: { type: Number, default: 0 },
    // Rider doing the current pickup or delivery (set by staff).
    riderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // Customer's rating after delivery (one per order), plus an optional problem report.
    feedback: {
      rating: { type: Number, min: 1, max: 5, default: null },
      tags: { type: [String], default: undefined },
      comment: { type: String, default: '' },
      issue: {
        type: { type: String, default: null },
        note: { type: String, default: '' },
      },
      createdAt: { type: Date, default: null },
    },
    idempotencyKey: {
      type: String,
      index: true,
      sparse: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret.orderIdString || ret._id.toString()
        if (ret.addressSnapshot) {
          let coordinates = null
          if (ret.addressSnapshot.coordinatesEncrypted) {
            try {
              coordinates = JSON.parse(decrypt(ret.addressSnapshot.coordinatesEncrypted))
            } catch {
              coordinates = null
            }
          }
          ret.addressSnapshot = {
            label: ret.addressSnapshot.label,
            recipientName: ret.addressSnapshot.recipientName,
            phone: ret.addressSnapshot.phone,
            addressLine1: decrypt(ret.addressSnapshot.addressLine1Encrypted),
            addressLine2: decrypt(ret.addressSnapshot.addressLine2Encrypted),
            landmark: ret.addressSnapshot.landmark || '',
            city: ret.addressSnapshot.city,
            state: ret.addressSnapshot.state || '',
            postalCode: ret.addressSnapshot.postalCode,
            pincode: ret.addressSnapshot.postalCode,
            coordinates,
            locationAccuracyMeters: ret.addressSnapshot.locationAccuracyMeters ?? null,
            locationSource: ret.addressSnapshot.locationSource || 'MANUAL',
            instructions: decrypt(ret.addressSnapshot.instructionsEncrypted) || '',
          }
        }
        ret.instructions = decrypt(ret.instructionsEncrypted) || ''
        ret.bookedItems = (ret.bookedItems || []).map(({ itemId, name, count, avgWeightGrams }) => ({ itemId, name, count, avgWeightGrams }))
        ret.estimate = ret.estimate?.weightGrams != null || ret.estimate?.itemCount != null
          ? { itemCount: ret.estimate.itemCount, weightGrams: ret.estimate.weightGrams, pricePaise: ret.estimate.pricePaise }
          : null
        ret.bag = {
          code: ret.bag?.code || null,
          needsNewBag: Boolean(ret.bag?.needsNewBag),
          connectRequestedAt: ret.bag?.connectRequestedAt ? new Date(ret.bag.connectRequestedAt).toISOString() : null,
        }
        ret.bag.firstBag = Boolean(ret.bag && doc.bag?.firstBag)
        // Proof the customer can see: the count at their door and the weight at the laundry.
        ret.pickupCheck = ret.pickupCheck?.at
          ? {
              expectedCount: ret.pickupCheck.expectedCount,
              countedCount: ret.pickupCheck.countedCount,
              matched: ret.pickupCheck.matched,
              note: ret.pickupCheck.note || '',
              hasPhoto: Boolean(ret.pickupCheck.photoId),
              at: ret.pickupCheck.at.toISOString(),
            }
          : null
        ret.intake = ret.intake?.at
          ? {
              weightKg: ret.intake.weightKg,
              count: ret.intake.count,
              hasPhoto: Boolean(ret.intake.photoId),
              at: ret.intake.at.toISOString(),
            }
          : null
        ret.statusHistory = (ret.statusHistory || []).map(({ status, changedAt, note }) => ({ status, changedAt, note }))
        ret.updatedAt = ret.updatedAt ? ret.updatedAt.toISOString() : ret.createdAt ? ret.createdAt.toISOString() : new Date().toISOString()
        ret.createdAt = ret.createdAt ? ret.createdAt.toISOString() : new Date().toISOString()
        ret.pickupScheduledAt = ret.pickupScheduledAt ? ret.pickupScheduledAt.toISOString() : null
        ret.estimatedDeliveryAt = ret.estimatedDeliveryAt ? ret.estimatedDeliveryAt.toISOString() : null

        // What the customer can still change, worked out on the server's clock.
        ret.changeRules = getChangeRules(doc)
        ret.expressRules = getExpressRules(doc)
        ret.rescheduleCount = ret.rescheduleCount || 0
        ret.scheduleHistory = (ret.scheduleHistory || []).map((h) => ({
          from: h.from?.toISOString?.() ?? h.from,
          to: h.to?.toISOString?.() ?? h.to,
          changedAt: h.changedAt?.toISOString?.() ?? h.changedAt,
          changedBy: h.changedBy,
        }))
        ret.express = ret.express?.enabled
          ? { surchargePercent: ret.express.surchargePercent, turnaroundHours: ret.express.turnaroundHours }
          : null
        ret.feedback = ret.feedback?.createdAt
          ? {
              rating: ret.feedback.rating,
              tags: ret.feedback.tags || [],
              comment: ret.feedback.comment || '',
              issue: ret.feedback.issue?.type ? { type: ret.feedback.issue.type, note: ret.feedback.issue.note || '' } : null,
              createdAt: ret.feedback.createdAt.toISOString(),
            }
          : null
        ret.cancellation = ret.cancellation?.cancelledAt
          ? {
              reason: ret.cancellation.reason,
              note: ret.cancellation.note || '',
              cancelledAt: ret.cancellation.cancelledAt.toISOString(),
              cancelledBy: ret.cancellation.cancelledBy,
            }
          : null

        ret.payment = {
          status: ret.payment?.status || 'UNPAID',
          method: ret.payment?.method || null,
          upiRef: ret.payment?.upiRef || '',
          confirmedAt: ret.payment?.confirmedAt ? ret.payment.confirmedAt.toISOString() : null,
        }

        const priced = ret.items.length > 0 && ret.items.every((i) => i.quantity != null)
        ret.bill = ret.bill?.finalizedAt
          ? {
              lines: ret.bill.lines || [],
              subtotalPaise: ret.bill.subtotalPaise,
              totalPaise: ret.bill.totalPaise,
              finalizedAt: ret.bill.finalizedAt.toISOString(),
              revision: ret.bill.revision || 1,
            }
          : null
        ret.totalPaise = ret.bill
          ? ret.bill.totalPaise
          : priced
            ? Math.round(ret.items.reduce((acc, i) => acc + i.quantity * i.unitPricePaise, 0))
            : null

        delete ret._id
        delete ret.__v
        delete ret.orderIdString
        delete ret.instructionsEncrypted
        delete ret.riderId
        delete ret.laundryId
        delete ret.routing
        delete ret.handover
        delete ret.deliveryCodeEncrypted
        delete ret.deliveryCodeTries
        return ret
      },
    },
  },
)

orderSchema.methods.setEncryptedAddressSnapshot = function (rawAddress) {
  this.addressSnapshot = {
    label: rawAddress.label,
    recipientName: rawAddress.recipientName,
    phone: rawAddress.phone,
    addressLine1Encrypted: encrypt(rawAddress.addressLine1),
    addressLine2Encrypted: encrypt(rawAddress.addressLine2),
    landmark: rawAddress.landmark || '',
    city: rawAddress.city,
    state: rawAddress.state || '',
    postalCode: rawAddress.postalCode,
    coordinatesEncrypted: rawAddress.coordinates ? encrypt(JSON.stringify(rawAddress.coordinates)) : '',
    locationAccuracyMeters: rawAddress.locationAccuracyMeters ?? null,
    locationSource: rawAddress.locationSource || 'MANUAL',
    instructionsEncrypted: encrypt(rawAddress.instructions || ''),
  }
}

orderSchema.methods.setEncryptedInstructions = function (rawInstructions) {
  this.instructionsEncrypted = encrypt(rawInstructions || '')
}

export const Order = mongoose.model('Order', orderSchema)

