import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as complianceController from './compliance.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/alerts', requireRole('admin', 'manager', 'agent'), complianceController.listAlerts)
router.patch(
  '/alerts/:id/review',
  validateUuidParam('id'),
  requireRole('admin', 'manager'),
  requireBodyFields(['status']),
  complianceController.reviewAlert,
)

export const auditLogsRouter = Router()
auditLogsRouter.use(requireAuth, requireRole('admin', 'manager'))
auditLogsRouter.get('/', complianceController.listAuditLogs)

export default router

