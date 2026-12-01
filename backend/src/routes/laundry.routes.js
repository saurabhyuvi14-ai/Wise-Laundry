import { Router } from 'express'
import * as c from '../controllers/laundry.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { privateCacheControl } from '../middleware/cacheControl.js'

// Laundry portal: laundry staff see only their own laundry; admins may open any.
const router = Router()
router.use(requireAuth, requireRole('STAFF', 'ADMIN'), privateCacheControl)

router.get('/today', c.today)
router.get('/riders', c.riders)
router.post('/riders/invite', c.inviteRider)
router.delete('/riders/invites/:id', c.cancelInvite)
router.delete('/riders/:id', c.removeRider)
router.get('/pickups', c.pickups)
router.post('/assign', c.assign)
router.post('/intake/scan', c.intakeScan)
router.post('/intake/:ref', c.intake)
router.get('/process', c.process)
router.post('/process/:ref', c.move)
router.get('/dispatch', c.dispatch)
router.get('/history', c.history)

export default router
