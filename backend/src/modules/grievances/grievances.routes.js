import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as grievancesController from './grievances.controller.js'

const router = Router()

router.use(requireAuth)

router.post(
  '/',
  requireBodyFields(['case_id', 'category', 'description']),
  grievancesController.create,
)
router.get('/', grievancesController.list)
router.get('/:id', validateUuidParam('id'), grievancesController.getById)
router.patch(
  '/:id',
  validateUuidParam('id'),
  requireRole('admin', 'manager'),
  requireBodyFields(['status']),
  grievancesController.update,
)

export default router

