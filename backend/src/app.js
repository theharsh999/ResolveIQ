import express from 'express'
import apiRoutes from './routes/index.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { corsMiddleware, securityMiddleware } from './middleware/security.js'

const app = express()

app.use(securityMiddleware)
app.use(corsMiddleware)
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))

app.use('/api', apiRoutes)

app.use(notFoundHandler)
app.use(errorHandler)

export default app

