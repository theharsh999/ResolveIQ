import * as casesService from './cases.service.js'
import { getCaseAssistant } from '../agents/assistant.service.js'

export async function list(req, res, next) {
  try {
    const result = await casesService.listCases(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await casesService.getCaseById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function getDetails(req, res, next) {
  try {
    const data = await casesService.getCaseDetails(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const data = await casesService.createCase(req.db, req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const data = await casesService.updateCase(req.db, req.auth, req.params.id, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function timeline(req, res, next) {
  try {
    const data = await casesService.getCaseTimeline(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function interactions(req, res, next) {
  try {
    const data = await casesService.getCaseInteractions(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function recommendations(req, res, next) {
  try {
    const data = await casesService.getCaseRecommendations(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function assistant(req, res, next) {
  try {
    const data = await getCaseAssistant(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function voiceNotes(req, res, next) {
  try {
    const data = await casesService.getCaseVoiceNotes(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

