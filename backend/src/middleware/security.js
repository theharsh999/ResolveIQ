import cors from 'cors'
import helmet from 'helmet'
import { env } from '../config/env.js'

export const securityMiddleware = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
})

export const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow non-browser clients (curl, Postman, server-to-server) with no Origin header
    if (!origin || env.frontendOrigins.includes(origin)) {
      return callback(null, true)
    }
    const error = new Error(`Origin ${origin} is not allowed by CORS`)
    error.statusCode = 403
    return callback(error)
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
})

