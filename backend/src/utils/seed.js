import { Service } from '../models/Service.js'
import { LaundryItem } from '../models/LaundryItem.js'
import { logger } from '../config/logger.js'
import { Laundry } from '../models/Laundry.js'

export const DEFAULT_SERVICES = [
  {
    serviceId: 'service_wash_fold',
    code: 'WASH_FOLD',
    name: 'Wash & Fold',
    description: 'Everyday clothes washed, dried and neatly folded.',
    pricingUnit: 'KG',
    unitPricePaise: 6000,
    turnaroundHours: 48,
    active: true,
    stages: ['BOOKED', 'PICKED_UP', 'RECEIVED', 'WASHING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  },
  {
    serviceId: 'service_wash_iron',
    code: 'WASH_IRON',
    name: 'Wash & Iron',
    description: 'Washed, dried and pressed — ready to wear.',
    pricingUnit: 'KG',
    unitPricePaise: 9000,
    turnaroundHours: 48,
    active: true,
    stages: ['BOOKED', 'PICKED_UP', 'RECEIVED', 'WASHING', 'IRONING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  },
  {
    serviceId: 'service_iron_only',
    code: 'IRON_ONLY',
    name: 'Iron Only',
    description: 'Already clean? We press and fold them for you.',
    pricingUnit: 'PIECE',
    unitPricePaise: 1500,
    turnaroundHours: 24,
    active: true,
    stages: ['BOOKED', 'PICKED_UP', 'RECEIVED', 'IRONING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  },
]

// Typical dry weights, used only for the booking estimate. The laundry weighs the real bag.
export const DEFAULT_ITEMS = [
  { itemId: 'jeans', name: 'Jeans', avgWeightGrams: 500, sort: 1 },
  { itemId: 'trousers', name: 'Trousers', avgWeightGrams: 350, sort: 2 },
  { itemId: 'shirt', name: 'Shirt', avgWeightGrams: 250, sort: 3 },
  { itemId: 'tshirt', name: 'T-shirt', avgWeightGrams: 200, sort: 4 },
  { itemId: 'shorts', name: 'Shorts', avgWeightGrams: 200, sort: 5 },
  { itemId: 'kurta', name: 'Kurta', avgWeightGrams: 300, sort: 6 },
  { itemId: 'bedsheet', name: 'Bedsheet', avgWeightGrams: 700, sort: 7 },
  { itemId: 'towel', name: 'Towel', avgWeightGrams: 450, sort: 8 },
  { itemId: 'other', name: 'Other', avgWeightGrams: 300, sort: 9 },
]

// Two partner laundries to start with; the admin can rename them or add more.
export const DEFAULT_LAUNDRIES = [
  { code: 'L1', name: 'Laundry 1', sort: 1 },
  { code: 'L2', name: 'Laundry 2', sort: 2 },
]

export async function seedInitialServices() {
  if ((await Laundry.countDocuments()) === 0) {
    await Laundry.insertMany(DEFAULT_LAUNDRIES)
    logger.info('Default partner laundries seeded into database')
  }
  const count = await Service.countDocuments()
  if (count === 0) {
    await Service.insertMany(DEFAULT_SERVICES)
    logger.info('Default laundry services catalogue seeded into database')
  }
  // Older databases: give the standard services the laundry's Washing → Ironing → Packed steps.
  for (const svc of DEFAULT_SERVICES) {
    await Service.updateOne({ serviceId: svc.serviceId, stages: { $ne: 'READY_FOR_DELIVERY' } }, { $set: { stages: svc.stages } })
  }
  if ((await LaundryItem.countDocuments()) === 0) {
    await LaundryItem.insertMany(DEFAULT_ITEMS)
    logger.info('Default clothing items seeded into database')
  }
}

