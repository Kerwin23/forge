import type { FastifyRequest } from 'fastify'
import { ProjectConflict } from '../services/conflict.ts'

export const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export function visitor(req: FastifyRequest) {
  const id = req.cookies.forge
  return id && uuid.test(id) ? id : ''
}

export function requireVisitor(req: FastifyRequest) {
  const owner = visitor(req)
  if (!owner || req.headers['x-forge'] !== '1')
    throw new ProjectConflict('请刷新页面启用 Cookie')
  return owner
}
