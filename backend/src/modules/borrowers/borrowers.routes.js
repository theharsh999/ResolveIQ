import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as borrowersController from './borrowers.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', borrowersController.list)
router.get('/:id', validateUuidParam('id'), borrowersController.getById)
router.post(
  '/',
  requireRole('admin', 'manager'),
  requireBodyFields(['external_borrower_ref', 'full_name', 'phone', 'city', 'state']),
  borrowersController.create,
)
router.patch('/:id', validateUuidParam('id'), requireRole('admin', 'manager'), borrowersController.update)
router.get('/:id/cases', validateUuidParam('id'), borrowersController.cases)
router.get('/:id/payments', validateUuidParam('id'), borrowersController.payments)
router.post(
  '/:id/invite',
  validateUuidParam('id'),
  requireRole('admin', 'manager'),
  borrowersController.invite,
)

export default router

