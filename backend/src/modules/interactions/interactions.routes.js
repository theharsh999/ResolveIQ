import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import * as interactionsController from './interactions.controller.js'

const router = Router()

router.use(requireAuth, requireRole('admin', 'manager', 'agent'))
router.get('/', interactionsController.list)

export default router

