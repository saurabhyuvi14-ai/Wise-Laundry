import { Router } from 'express'
import * as c from '../controllers/rider.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { privateCacheControl } from '../middleware/cacheControl.js'

// Delivery partner portal. Riders only ever see the jobs given to them.
const router = Router()
router.use(requireAuth, requireRole('RIDER'), privateCacheControl)

router.get('/today', c.today)
router.get('/pickups', c.pickupRun)
router.post('/pickups/drop', c.drop)
router.get('/deliveries', c.deliveryRun)
router.post('/deliveries/start', c.startDelivery)
router.get('/history', c.history)
router.get('/stops/:ref', c.stop)
router.post('/stops/:ref/pickup', c.confirmPickup)
router.post('/stops/:ref/payment', c.payment)
router.post('/stops/:ref/deliver', c.deliver)

export default router
