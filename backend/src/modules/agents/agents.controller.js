import * as agentsService from './agents.service.js'
import { getAgentAssistantQueue } from './assistant.service.js'

export async function list(req, res, next) {
  try {
    const data = await agentsService.listAgents(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await agentsService.getAgentById(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function cases(req, res, next) {
  try {
    const data = await agentsService.getAgentCases(req.db, req.auth, req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function createAssignment(req, res, next) {
  try {
    const data = await agentsService.assignCaseToAgent(req.auth, req.body)
    res.status(201).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function updateAssignment(req, res, next) {
  try {
    const data = await agentsService.updateAssignmentStatus(req.auth, req.params.id, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function assignmentHistory(req, res, next) {
  try {
    const result = await agentsService.getAssignmentHistory(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function myDashboard(req, res, next) {
  try {
    const data = await agentsService.getAgentDashboard(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function updateMyAvailability(req, res, next) {
  try {
    const data = await agentsService.updateAgentAvailability(req.db, req.auth, req.body)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function myNotifications(req, res, next) {
  try {
    const data = await agentsService.getAgentNotifications(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function myAssistant(req, res, next) {
  try {
    const data = await getAgentAssistantQueue(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function myVoiceNotes(req, res, next) {
  try {
    const data = await agentsService.getAgentVoiceNotes(req.db, req.auth)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

