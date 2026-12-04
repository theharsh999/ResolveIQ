import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { createRateLimiter } from '../../middleware/rateLimit.js'
import { requireBodyFields } from '../../middleware/validate.js'
import * as authController from './auth.controller.js'

const router = Router()
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20, message: 'Too many auth attempts' })

router.post('/login', authLimiter, requireBodyFields(['email', 'password']), authController.login)
router.post(
  '/register',
  authLimiter,
  requireBodyFields(['email', 'password', 'fullName', 'invitationCode']),
  authController.register,
)
router.post('/logout', requireAuth, authController.logout)
router.get('/me', requireAuth, authController.me)
router.post(
  '/admin/users',
  requireAuth,
  requireRole('admin'),
  requireBodyFields(['email', 'password', 'fullName', 'role']),
  authController.createUser,
)

export default router

