import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export function readDatabaseEnv() {
  return schema.parse(process.env)
}

export const env = {
  port: process.env.PORT || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  uploadDir: process.env.UPLOAD_DIR || '/tmp/balcao/uploads',
  triageIntervalMs: Number(process.env.TRIAGE_INTERVAL_MS || 2000),
  get aiMode() {
    return process.env.AI_MODE
  },
  get openaiApiKey() {
    return process.env.OPENAI_API_KEY
  },
}
