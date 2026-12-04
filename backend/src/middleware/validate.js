import { AppError } from './errorHandler.js'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Ensures required fields are present and non-empty in req.body.
 */
export function requireBodyFields(fields) {
  return (req, _res, next) => {
    const missing = fields.filter((field) => {
      const value = req.body?.[field]
      return value === undefined || value === null || value === ''
    })

    if (missing.length > 0) {
      return next(
        new AppError('Validation failed: missing required fields', 400, {
          missing,
        }),
      )
    }

    return next()
  }
}

/**
 * Validates that a route parameter is a valid UUID v4/standard UUID.
 */
export function validateUuidParam(paramName = 'id') {
  return (req, _res, next) => {
    const value = req.params?.[paramName]
    if (!value || !UUID_REGEX.test(value)) {
      return next(new AppError(`Invalid UUID parameter: ${paramName}`, 400))
    }
    return next()
  }
}

/**
 * Validates an enum value if present in req.body.
 */
export function assertEnum(value, allowed, fieldName) {
  if (value !== undefined && !allowed.includes(value)) {
    throw new AppError(`Invalid ${fieldName}. Allowed values: ${allowed.join(', ')}`, 400)
  }
}

/**
 * Validates a positive finite number.
 */
export function assertPositiveNumber(value, fieldName) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(`${fieldName} must be a positive number`, 400)
  }
  return num
}
