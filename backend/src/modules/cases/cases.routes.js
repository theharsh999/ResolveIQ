import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as interactionsController from '../interactions/interactions.controller.js'
import * as promisesController from '../promises/promises.controller.js'
import * as casesController from './cases.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', casesController.list)
router.get('/:id', validateUuidParam('id'), casesController.getById)
router.get('/:id/details', validateUuidParam('id'), casesController.getDetails)
router.get('/:id/assistant', validateUuidParam('id'), casesController.assistant)
router.get('/:id/voice-notes', validateUuidParam('id'), casesController.voiceNotes)
router.post(
  '/',
  requireRole('admin', 'manager'),
  requireBodyFields(['case_reference', 'loan_account_number', 'borrower_id', 'outstanding_amount', 'due_amount']),
  casesController.create,
)
router.patch('/:id', validateUuidParam('id'), requireRole('admin', 'manager', 'agent'), casesController.update)
router.get('/:id/timeline', validateUuidParam('id'), casesController.timeline)
router.get('/:id/interactions', validateUuidParam('id'), casesController.interactions)
router.post(
  '/:id/interactions',
  validateUuidParam('id'),
  requireRole('admin', 'manager', 'agent'),
  requireBodyFields(['interaction_type', 'channel']),
  interactionsController.createForCase,
)
router.get('/:id/promises', validateUuidParam('id'), promisesController.listForCase)
router.post(
  '/:id/promises',
  validateUuidParam('id'),
  requireBodyFields(['promised_amount', 'promised_date']),
  promisesController.createForCase,
)
router.get('/:id/recommendations', validateUuidParam('id'), casesController.recommendations)

export default router
