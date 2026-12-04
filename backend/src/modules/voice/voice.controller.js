import * as voiceService from './voice.service.js'

export async function uploadUrl(req, res, next) {
  try {
    const data = await voiceService.createVoiceUploadUrl(req.db, req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function analyze(req, res, next) {
  try {
    const data = await voiceService.triggerVoiceAnalysis(req.db, req.auth, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await voiceService.getVoiceNoteById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

