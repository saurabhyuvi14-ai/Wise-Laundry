import { Service } from '../models/Service.js'
import { LaundryItem } from '../models/LaundryItem.js'
import { expressFor } from './billing.service.js'
import { ApiError } from '../utils/errors.js'

export async function listServices() {
  const list = await Service.find({ active: true }).sort({ unitPricePaise: 1 })
  return list.map((s) => ({ ...s.toJSON(), express: expressFor(s) }))
}

/** Clothing types shown in the booking pop-up, with average weights for the estimate. */
export async function listItems() {
  const list = await LaundryItem.find({ active: true }).sort({ sort: 1, name: 1 })
  return list.map((i) => i.toJSON())
}

export async function getServiceByIdOrCode(idOrCode) {
  return Service.findOne({
    $or: [{ serviceId: idOrCode }, { code: idOrCode }],
    active: true,
  })
}

// ---------- Admin: manage the catalogue ----------

// A standard wet-service flow; used for any service an admin adds.
const DEFAULT_STAGES = ['BOOKED', 'PICKED_UP', 'RECEIVED', 'WASHING', 'OUT_FOR_DELIVERY', 'DELIVERED']

/** Everything in the catalogue, active and inactive, for the admin screen. */
export async function listAllServices() {
  const list = await Service.find().sort({ active: -1, unitPricePaise: 1 })
  return list.map((s) => ({ ...s.toJSON(), express: expressFor(s) }))
}

const slug = (name) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/** Add a new service. serviceId and code are generated from the name. */
export async function createService({ name, description, pricingUnit, unitPricePaise, turnaroundHours }) {
  const base = slug(name)
  if (!base) throw ApiError.badRequest('Enter a service name.', { name: 'Required.' })
  const serviceId = `service_${base}`
  const code = base.toUpperCase()
  if (await Service.findOne({ $or: [{ serviceId }, { code }] })) {
    throw ApiError.badRequest('A service with this name already exists.', { name: 'Already used.' })
  }
  const created = await Service.create({ serviceId, code, name: name.trim(), description: description.trim(), pricingUnit, unitPricePaise, turnaroundHours, stages: DEFAULT_STAGES, active: true })
  return { ...created.toJSON(), express: expressFor(created) }
}

/** Edit a service's price, name, description, turnaround or active flag. */
export async function updateService(idOrCode, patch) {
  const service = await Service.findOne({ $or: [{ serviceId: idOrCode }, { code: idOrCode }] })
  if (!service) throw ApiError.notFound('No service with that id.')
  for (const field of ['name', 'description', 'unitPricePaise', 'turnaroundHours', 'active']) {
    if (patch[field] !== undefined) service[field] = typeof patch[field] === 'string' ? patch[field].trim() : patch[field]
  }
  await service.save()
  return { ...service.toJSON(), express: expressFor(service) }
}

