import { Router } from 'express'
import * as c from '../controllers/admin.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { privateCacheControl } from '../middleware/cacheControl.js'

// Admin portal: the control room. Admins only.
const router = Router()
router.use(requireAuth, requireRole('ADMIN'), privateCacheControl)

router.get('/overview', c.overview)
router.get('/orders', c.orders)
router.get('/orders/:ref', c.order)
router.post('/orders/:ref/move', c.moveOrder)
router.get('/alerts', c.alerts)
router.post('/alerts/:ref/resolve', c.resolve)
router.get('/laundries', c.laundries)
router.post('/laundries', c.addLaundry)
router.patch('/laundries/:id', c.updateLaundry)
router.get('/team', c.team)
router.post('/team/invites', c.invite)
router.delete('/team/invites/:id', c.cancelInvite)
router.patch('/team/:id', c.updateMember)
router.delete('/team/:id', c.removeMember)
router.get('/bags', c.bags)
router.post('/bags', c.addBags)
router.post('/bags/:code/lost', c.lostBag)
router.get('/items', c.items)
router.post('/items', c.addItem)
router.patch('/items/:id', c.updateItem)
router.get('/payments', c.payments)
router.get('/settings', c.settings)
router.put('/settings', c.saveSettings)
router.get('/activity', c.activity)

export default router
