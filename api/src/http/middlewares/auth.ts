import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../../config/env'
import type { CurrentUser, Role } from '../../domain/ticket'

declare global {
  namespace Express {
    interface Request {
      user?: CurrentUser
    }
  }
}

const secret = env.jwtSecret

export function signToken(user: CurrentUser) {
  return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '8h' })
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
  }
  try {
    const payload = jwt.verify(header.slice(7), secret)
    if (
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      (payload.role !== 'customer' && payload.role !== 'agent' && payload.role !== 'admin')
    ) {
      return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
    }
    req.user = { id: payload.sub, role: payload.role }
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
  }
  next()
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}

export function currentUser(req: Request): CurrentUser {
  if (!req.user) throw new Error('A rota precisa executar requireAuth')
  return req.user
}
