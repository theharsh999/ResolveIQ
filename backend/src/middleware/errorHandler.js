import { env } from '../config/env.js'

export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.details = details
  }
}

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404))
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500
  const isProduction = env.nodeEnv === 'production'

  const payload = {
    success: false,
    error: {
      message: statusCode >= 500 && isProduction ? 'Internal server error' : err.message || 'Internal server error',
      ...(err.details ? { details: err.details } : {}),
      ...(!isProduction && err.stack ? { stack: err.stack } : {}),
    },
  }

  res.status(statusCode).json(payload)
}

