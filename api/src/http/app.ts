import express from 'express'
import cors from 'cors'
import createHealthRoutes from './routes/health'
import createAuthRoutes from './routes/auth'
import createTicketRoutes from './routes/tickets'
import createAttachmentRoutes from './routes/attachments'
import createStatsRoutes from './routes/stats'
import { errorHandler, notFoundHandler } from './errors'

export function createApp(
  auth: Parameters<typeof createAuthRoutes>[0],
  tickets: Parameters<typeof createTicketRoutes>[0],
  attachments: Parameters<typeof createAttachmentRoutes>[0],
  checkDatabase: Parameters<typeof createHealthRoutes>[0],
  getTicketStats: Parameters<typeof createStatsRoutes>[0],
) {
  const app = express()
  app.use(cors({ origin: 'http://localhost:5173' }))
  app.use(express.json())

  app.use('/api/health', createHealthRoutes(checkDatabase))
  app.use('/api/auth', createAuthRoutes(auth))
  app.use('/api/tickets', createTicketRoutes(tickets, attachments, auth))
  app.use('/api/attachments', createAttachmentRoutes(attachments))
  app.use('/api/stats', createStatsRoutes(getTicketStats))

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
