import { Router } from 'express'
import agentsRoutes, { assignmentsRouter } from '../modules/agents/agents.routes.js'
import authRoutes from '../modules/auth/auth.routes.js'
import borrowersRoutes from '../modules/borrowers/borrowers.routes.js'
import casesRoutes from '../modules/cases/cases.routes.js'
import complianceRoutes, { auditLogsRouter } from '../modules/compliance/compliance.routes.js'
import dashboardRoutes from '../modules/dashboard/dashboard.routes.js'
import grievancesRoutes from '../modules/grievances/grievances.routes.js'
import interactionsRoutes from '../modules/interactions/interactions.routes.js'
import paymentsRoutes from '../modules/payments/payments.routes.js'
import promisesRoutes from '../modules/promises/promises.routes.js'
import voiceRoutes from '../modules/voice/voice.routes.js'
import healthRoutes from './healthRoutes.js'

const router = Router()

router.use('/health', healthRoutes)
router.use('/auth', authRoutes)
router.use('/dashboard', dashboardRoutes)
router.use('/borrowers', borrowersRoutes)
router.use('/cases', casesRoutes)
router.use('/agents', agentsRoutes)
router.use('/assignments', assignmentsRouter)
router.use('/interactions', interactionsRoutes)
router.use('/promises', promisesRoutes)
router.use('/payments', paymentsRoutes)
router.use('/grievances', grievancesRoutes)
router.use('/compliance', complianceRoutes)
router.use('/audit-logs', auditLogsRouter)
router.use('/voice', voiceRoutes)

export default router
