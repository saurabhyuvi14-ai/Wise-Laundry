import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { privateCacheControl } from '../middleware/cacheControl.js'
import { getMyBag, resolveBookingBag, linkBag } from '../services/bag.service.js'
import { validate, checkBagSchema } from '../utils/validation.js'

const router = Router()
router.use(requireAuth)
router.use(privateCacheControl)

router.get('/mine', async (req, res, next) => {
  try {
    res.json({ data: await getMyBag(req.user._id) })
  } catch (err) {
    next(err)
  }
})

// Check a scanned bag before the customer fills in the rest of the booking.
router.post('/check', async (req, res, next) => {
  try {
    const { code } = validate(checkBagSchema, req.body)
    res.json({ data: await resolveBookingBag(req.user._id, code) })
  } catch (err) {
    next(err)
  }
})

// First order: link the new bag the rider handed over.
router.post('/link', async (req, res, next) => {
  try {
    const { code } = validate(checkBagSchema, req.body)
    res.json({ data: await linkBag(req.user._id, code) })
  } catch (err) {
    next(err)
  }
})

export default router
