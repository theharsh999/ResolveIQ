import { Router } from 'express'
import { requireAuth } from '../../middleware/auth.js'
import { createRateLimiter } from '../../middleware/rateLimit.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as paymentsController from './payments.controller.js'

const router = Router()
const paymentLimiter = createRateLimiter({ windowMs: 60_000, max: 15, message: 'Too many payment requests' })

router.use(requireAuth)

router.get('/', paymentsController.list)
router.get('/history', paymentsController.list)
router.get('/:id', validateUuidParam('id'), paymentsController.getById)
router.post(
  '/initiate',
  paymentLimiter,
  requireBodyFields(['case_id', 'amount', 'payment_method']),
  paymentsController.initiate,
)

export default router

