import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as agentsController from './agents.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', requireRole('admin', 'manager', 'agent'), agentsController.list)
router.get('/me/dashboard', requireRole('agent'), agentsController.myDashboard)
router.patch(
  '/me/availability',
  requireRole('agent'),
  requireBodyFields(['availability_status']),
  agentsController.updateMyAvailability,
)
router.get('/me/notifications', requireRole('agent'), agentsController.myNotifications)
router.get('/me/assistant', requireRole('agent'), agentsController.myAssistant)
router.get('/me/voice-notes', requireRole('agent'), agentsController.myVoiceNotes)
router.get('/:id', validateUuidParam('id'), requireRole('admin', 'manager', 'agent'), agentsController.getById)
router.get('/:id/cases', validateUuidParam('id'), requireRole('admin', 'manager', 'agent'), agentsController.cases)

export const assignmentsRouter = Router()
assignmentsRouter.use(requireAuth)
assignmentsRouter.get('/history', requireRole('admin', 'manager', 'agent'), agentsController.assignmentHistory)
assignmentsRouter.post(
  '/',
  requireRole('admin', 'manager'),
  requireBodyFields(['case_id', 'agent_id']),
  agentsController.createAssignment,
)
assignmentsRouter.patch(
  '/:id',
  validateUuidParam('id'),
  requireRole('admin', 'manager'),
  requireBodyFields(['assignment_status']),
  agentsController.updateAssignment,
)

export default router

