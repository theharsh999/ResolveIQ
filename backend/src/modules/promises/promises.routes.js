import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as promisesController from './promises.controller.js'

const router = Router()

router.use(requireAuth)
router.patch(
  '/:id',
  validateUuidParam('id'),
  requireRole('admin', 'manager', 'agent'),
  requireBodyFields(['status']),
  promisesController.update,
)

export default router

