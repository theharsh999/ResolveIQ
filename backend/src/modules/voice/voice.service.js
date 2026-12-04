import crypto from 'node:crypto'
import { AppError } from '../../middleware/errorHandler.js'
import { getAdminClient, handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
]
const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024 // 15 MB
const VOICE_BUCKET = 'voice-notes'

export async function createVoiceUploadUrl(db, auth, payload) {
  const caseRow = await assertCaseAccess(db, auth, payload.case_id)

  if (!ALLOWED_AUDIO_MIME_TYPES.includes(payload.mime_type)) {
    throw new AppError(
      `Unsupported audio MIME type. Allowed: ${ALLOWED_AUDIO_MIME_TYPES.join(', ')}`,
      400,
    )
  }

  const sizeBytes = Number(payload.file_size_bytes)
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_AUDIO_SIZE_BYTES) {
    throw new AppError(`Audio file size must be between 1 byte and ${MAX_AUDIO_SIZE_BYTES} bytes`, 400)
  }

  const ext = (payload.file_name || 'recording.webm').split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'webm'
  const storagePath = `${auth.organizationId}/${caseRow.id}/${crypto.randomUUID()}.${ext}`

  const admin = getAdminClient()
  const { data: signed, error: signErr } = await admin.storage
    .from(VOICE_BUCKET)
    .createSignedUploadUrl(storagePath)

  if (signErr) {
    throw new AppError('Unable to generate signed upload URL for voice storage', 502)
  }

  const { data: voiceNote, error: insertErr } = await db
    .from('voice_notes')
    .insert({
      organization_id: auth.organizationId,
      case_id: caseRow.id,
      borrower_id: caseRow.borrower_id,
      uploaded_by: auth.userId,
      storage_bucket: VOICE_BUCKET,
      storage_path: storagePath,
      language_detected: payload.language || null,
      analysis_status: 'pending',
    })
    .select('*')
    .single()

  if (insertErr) handleDbError(insertErr, 'Failed to register voice note metadata')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'VOICE_UPLOAD_URL_CREATED',
    entityType: 'voice_note',
    entityId: voiceNote.id,
    newValues: { case_id: caseRow.id, storage_path: storagePath },
  })

  return {
    voiceNote,
    upload: {
      bucket: VOICE_BUCKET,
      path: storagePath,
      signedUrl: signed?.signedUrl || null,
      token: signed?.token || null,
    },
  }
}

export async function triggerVoiceAnalysis(db, auth, payload) {
  const { data: voiceNote, error } = await db
    .from('voice_notes')
    .select('*')
    .eq('id', payload.voice_note_id)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to fetch voice note')
  if (!voiceNote) throw new AppError('Voice note not found', 404)

  await assertCaseAccess(db, auth, voiceNote.case_id)

  const aiProviderConfigured = Boolean(process.env.AI_PROVIDER_API_KEY)
  if (!aiProviderConfigured) {
    return {
      voiceNoteId: voiceNote.id,
      analysisStatus: voiceNote.analysis_status,
      aiConfigured: false,
      message: 'AI transcription/analysis provider is not configured yet. Audio metadata is safely stored.',
    }
  }

  const { data: updated, error: updateErr } = await db
    .from('voice_notes')
    .update({ analysis_status: 'processing' })
    .eq('id', voiceNote.id)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (updateErr) handleDbError(updateErr, 'Failed to queue voice analysis')

  return {
    voiceNoteId: updated.id,
    analysisStatus: updated.analysis_status,
    aiConfigured: true,
    message: 'Voice note queued for asynchronous AI processing.',
  }
}

export async function getVoiceNoteById(db, auth, voiceId) {
  const { data: voiceNote, error } = await db
    .from('voice_notes')
    .select('*')
    .eq('id', voiceId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to load voice note')
  if (!voiceNote) throw new AppError('Voice note not found', 404)

  await assertCaseAccess(db, auth, voiceNote.case_id)

  let playbackUrl = null
  if (voiceNote.storage_path) {
    const admin = getAdminClient()
    const { data: signed } = await admin.storage
      .from(voiceNote.storage_bucket || VOICE_BUCKET)
      .createSignedUrl(voiceNote.storage_path, 300)
    playbackUrl = signed?.signedUrl || null
  }

  return { ...voiceNote, playbackUrl }
}

