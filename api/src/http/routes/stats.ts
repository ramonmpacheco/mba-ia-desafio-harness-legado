import { Router } from 'express'
import { asyncHandler } from '../errors'
import { requireAuth, requireRole } from '../middlewares/auth'

export default function createStatsRoutes(getTicketStats: () => Promise<Record<string, Record<string, number>>>) {
  const router = Router()
  router.get('/', requireAuth, requireRole('admin'), asyncHandler(async (_req, res) => {
    res.json(await getTicketStats())
  }))
  return router
}
