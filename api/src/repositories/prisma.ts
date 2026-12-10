import { PrismaClient } from '@prisma/client'
import { readDatabaseEnv } from '../config/env'

const env = readDatabaseEnv()

export const prisma = new PrismaClient({
  datasources: { db: { url: env.DATABASE_URL } },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
})
