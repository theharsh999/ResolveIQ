import { AppError } from '../middleware/errorHandler.js'

/**
 * Lightweight in-memory rate limiter for sensitive endpoints.
 */
export function createRateLimiter({ windowMs = 60_000, max = 30, message = 'Too many requests, please try again later' } = {}) {
  const hits = new Map()

  return (req, res, next) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`
    const now = Date.now()
    const entry = hits.get(key)

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
      res.setHeader('X-RateLimit-Limit', String(max))
      res.setHeader('X-RateLimit-Remaining', String(max - 1))
      return next()
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000)
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)))
      return next(new AppError(message, 429))
    }

    entry.count += 1
    res.setHeader('X-RateLimit-Limit', String(max))
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)))
    return next()
  }
}

