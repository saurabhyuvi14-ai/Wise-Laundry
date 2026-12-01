import * as rider from '../services/riderPortal.service.js'
import { riderPickupSchema, riderStartDeliverySchema, riderPaymentSchema, riderDeliverSchema, validate } from '../utils/validation.js'

const handle = (fn) => async (req, res, next) => {
  try {
    res.json({ data: await fn(req) })
  } catch (err) {
    next(err)
  }
}

export const today = handle((req) => rider.getToday(req.user))
export const pickupRun = handle((req) => rider.getPickupRun(req.user))
export const stop = handle((req) => rider.getStop(req.user, req.params.ref))
export const confirmPickup = handle((req) => rider.confirmPickup(req.user, req.params.ref, validate(riderPickupSchema, req.body)))
export const drop = handle((req) => rider.dropAtLaundry(req.user))
export const deliveryRun = handle((req) => rider.getDeliveryRun(req.user))
export const startDelivery = handle((req) => rider.startDeliveryRun(req.user, validate(riderStartDeliverySchema, req.body)))
export const payment = handle((req) => rider.collectPayment(req.user, req.params.ref, validate(riderPaymentSchema, req.body)))
export const deliver = handle((req) => rider.confirmDelivery(req.user, req.params.ref, validate(riderDeliverSchema, req.body)))
export const history = handle((req) => rider.getHistory(req.user))
