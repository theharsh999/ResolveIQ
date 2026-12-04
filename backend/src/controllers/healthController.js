import { env } from '../config/env.js'
import { checkDatabaseConnectivity, getSupabaseStatus } from '../config/supabase.js'

export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    service: 'resolveiq-backend',
    status: 'ok',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    supabase: getSupabaseStatus(),
  })
}

export async function getDatabaseHealth(_req, res, next) {
  try {
    const db = await checkDatabaseConnectivity()
    res.status(db.connected ? 200 : 503).json({
      success: db.connected,
      service: 'resolveiq-backend',
      timestamp: new Date().toISOString(),
      database: db,
    })
  } catch (err) {
    next(err)
  }
}
