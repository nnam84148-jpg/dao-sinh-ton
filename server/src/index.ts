import 'dotenv/config'
import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import { fileURLToPath } from 'node:url'
import { closeDatabase } from './db.js'
import { logApiRequestFailure } from './errorLogging.js'
import { healthCheck } from './health.js'
import { createAuthRouter } from './auth/router.js'
import { createPlayerRouter } from './player/router.js'
import { configureTrustProxy } from './trustProxy.js'

const app = express()
configureTrustProxy(app)
const port = Number(process.env.PORT ?? 3000)
const frontendDistPath = fileURLToPath(new URL('../../dist/', import.meta.url))
const frontendIndexPath = fileURLToPath(new URL('../../dist/index.html', import.meta.url))

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid port number between 1 and 65535')
}

app.disable('x-powered-by')
app.use(express.json({ limit: '10kb' }))
app.get('/api/health', healthCheck)
app.use('/api/auth', createAuthRouter())
app.use('/api/player', createPlayerRouter())
app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'API endpoint not found.' })
})
app.use(express.static(frontendDistPath))
app.use((request, response, next) => {
  if ((request.method !== 'GET' && request.method !== 'HEAD') || !request.accepts('html')) {
    next()
    return
  }

  response.sendFile(frontendIndexPath, (error) => {
    if (error) {
      next(error)
    }
  })
})

app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
  if (response.headersSent) {
    next(error)
    return
  }

  if (
    error instanceof SyntaxError &&
    'status' in error &&
    error.status === 400
  ) {
    response.status(400).json({ error: 'JSON không hợp lệ.' })
    return
  }

  response.status(500)
  logApiRequestFailure(error, _request, response.statusCode)
  response.json({ error: 'Đã xảy ra lỗi máy chủ.' })
})

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      void closeDatabase().then(() => process.exit(0))
    })
  })
}
