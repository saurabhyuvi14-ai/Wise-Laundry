import { Router } from 'express'
import * as authController from '../controllers/auth.controller.js'
import { requireAuth } from '../middleware/auth.js'
import { authLimiter, emailLimiter } from '../middleware/rateLimit.js'
import { privateCacheControl } from '../middleware/cacheControl.js'

const router = Router()

router.post('/register', authLimiter, authController.register)
router.post('/login', authLimiter, authController.login)
router.post('/google', authLimiter, authController.googleSignIn)
router.post('/email/request', emailLimiter, authController.requestEmailCode)
router.post('/email/verify', authLimiter, authController.verifyEmailCode)
router.post('/signup/check-code', authLimiter, authController.checkSignupCode)
router.post('/logout', authController.logout)
router.get('/me', requireAuth, privateCacheControl, authController.me)
router.post('/verify-email', authController.verifyEmail)
router.post('/forgot-password', emailLimiter, authController.forgotPassword)
router.post('/reset-password', authController.resetPassword)

export default router

