import { sendPhoto } from '../services/photo.service.js'
import { enforceOwnership } from '../middleware/auth.js'
import * as bookingService from '../services/booking.service.js'
import * as trackingService from '../services/tracking.service.js'
import * as paymentService from '../services/payment.service.js'
import { buildInvoicePdf } from '../services/invoice.service.js'
import { ApiError } from '../utils/errors.js'
import { createOrderSchema, listOrdersQuerySchema, cancelOrderSchema, rescheduleOrderSchema, feedbackSchema, expressSwitchSchema, payNowSchema, validate } from '../utils/validation.js'

export async function downloadInvoice(req, res, next) {
  try {
    const order = await bookingService.getOrderById(req.user._id, req.params.id)
    if (!order.bill) throw new ApiError(409, 'NO_BILL', "This invoice isn't ready yet — it appears once we weigh and bill your order.")
    const pdf = await buildInvoicePdf(order)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.reference}.pdf"`)
    return res.send(pdf)
  } catch (err) {
    next(err)
  }
}

export async function createOrder(req, res, next) {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey
    const data = validate(createOrderSchema, req.body)

    const order = await bookingService.createOrder(req.user._id, data, idempotencyKey)
    return res.status(201).json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function listOrders(req, res, next) {
  try {
    const query = validate(listOrdersQuerySchema, req.query)
    const { orders, meta } = await bookingService.listOrders(req.user._id, query)
    return res.json({ data: orders, meta })
  } catch (err) {
    next(err)
  }
}

/** Proof photo for an order: PICKUP (rider at the door) or SCALE (laundry weighing). Owner or team only. */
export async function getPhoto(req, res, next) {
  try {
    const kind = String(req.params.kind || '').toUpperCase()
    if (!['PICKUP', 'SCALE'].includes(kind)) throw ApiError.notFound('No photo.')
    const order = await bookingService.findOrderByIdOrRef(req.params.id)
    if (!order) throw ApiError.notFound('Order not found.')
    const team = ['RIDER', 'STAFF', 'ADMIN'].includes(req.user.role)
    if (!team) enforceOwnership(order.userId, req.user._id)
    if (req.user.role === 'STAFF' && req.user.laundryId && String(order.laundryId) !== String(req.user.laundryId)) {
      throw ApiError.forbidden('This order belongs to another laundry.')
    }
    return await sendPhoto(res, kind === 'PICKUP' ? order.pickupCheck?.photoId : order.intake?.photoId)
  } catch (err) {
    next(err)
  }
}

export async function getOrder(req, res, next) {
  try {
    const order = await bookingService.getOrderById(req.user._id, req.params.id)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function getTracking(req, res, next) {
  try {
    const tracking = await trackingService.getTracking(req.user._id, req.params.id)
    return res.json({ data: tracking })
  } catch (err) {
    next(err)
  }
}

export async function advanceOrder(req, res, next) {
  try {
    const order = await trackingService.advanceOrder(req.user._id, req.params.id)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}


export async function cancelOrder(req, res, next) {
  try {
    const data = validate(cancelOrderSchema, req.body)
    const order = await bookingService.cancelOrder(req.user._id, req.params.id, data)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function rescheduleOrder(req, res, next) {
  try {
    const data = validate(rescheduleOrderSchema, req.body)
    const order = await bookingService.rescheduleOrder(req.user._id, req.params.id, data)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function submitFeedback(req, res, next) {
  try {
    const data = validate(feedbackSchema, req.body)
    const order = await bookingService.submitFeedback(req.user._id, req.params.id, data)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function setExpress(req, res, next) {
  try {
    const data = validate(expressSwitchSchema, req.body)
    const order = await bookingService.setExpress(req.user._id, req.params.id, data)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}

export async function markPaid(req, res, next) {
  try {
    const data = validate(payNowSchema, req.body)
    const order = await paymentService.markPaidByCustomer(req.user._id, req.params.id, data)
    return res.json({ data: order })
  } catch (err) {
    next(err)
  }
}
