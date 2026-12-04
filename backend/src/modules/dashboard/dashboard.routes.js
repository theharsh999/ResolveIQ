import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import * as dashboardController from './dashboard.controller.js'

const router = Router()

router.use(requireAuth, requireRole('admin', 'manager'))

router.get('/overview', dashboardController.overview)
router.get('/analytics', dashboardController.analytics)
router.get('/recovery-performance', dashboardController.recoveryPerformance)
router.get('/risk-distribution', dashboardController.riskDistribution)
router.get('/recovery-pipeline', dashboardController.recoveryPipeline)
router.get('/recent-activity', dashboardController.recentActivity)

export default router

