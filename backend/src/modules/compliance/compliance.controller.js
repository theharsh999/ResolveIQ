import * as complianceService from './compliance.service.js'

export async function listAlerts(req, res, next) {
  try {
    const result = await complianceService.listComplianceAlerts(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

export async function reviewAlert(req, res, next) {
  try {
    const data = await complianceService.reviewComplianceAlert(
      req.db,
      req.auth,
      req.params.id,
      req.body,
    )
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const result = await complianceService.listAuditLogs(req.db, req.auth, req.query)
    res.status(200).json(result)
  } catch (err) {
    next(err)
  }
}

