import { Router } from 'express'
import { requireAuth } from '../../middleware/auth.js'
import { createRateLimiter } from '../../middleware/rateLimit.js'
import { requireBodyFields, validateUuidParam } from '../../middleware/validate.js'
import * as voiceController from './voice.controller.js'

const router = Router()
const voiceLimiter = createRateLimiter({ windowMs: 60_000, max: 20, message: 'Too many voice upload requests' })

router.use(requireAuth)

router.post(
  '/upload-url',
  voiceLimiter,
  requireBodyFields(['case_id', 'mime_type', 'file_size_bytes']),
  voiceController.uploadUrl,
)
router.post('/analyze', requireBodyFields(['voice_note_id']), voiceController.analyze)
router.get('/:id', validateUuidParam('id'), voiceController.getById)

export default router

