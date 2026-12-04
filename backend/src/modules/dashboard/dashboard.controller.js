import * as dashboardService from './dashboard.service.js'

export async function overview(req, res, next) {
  try {
    const data = await dashboardService.getOverview(req.db, req.auth.organizationId, req.query)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function analytics(req, res, next) {
  try {
    const data = await dashboardService.getAnalytics(req.db, req.auth.organizationId, req.query)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function recoveryPerformance(req, res, next) {
  try {
    const data = await dashboardService.getRecoveryPerformance(req.db, req.auth.organizationId, req.query)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function riskDistribution(req, res, next) {
  try {
    const data = await dashboardService.getRiskDistribution(req.db, req.auth.organizationId)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function recoveryPipeline(req, res, next) {
  try {
    const data = await dashboardService.getRecoveryPipeline(req.db, req.auth.organizationId)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

export async function recentActivity(req, res, next) {
  try {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 15))
    const data = await dashboardService.getRecentActivity(req.db, req.auth.organizationId, limit)
    res.status(200).json({ success: true, data })
  } catch (err) {
    next(err)
  }
}

