import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import send from '@fastify/send'
import { resolve } from 'node:path'

import type { Recording } from '../shared/domain.ts'
import type { ProjectList } from '../shared/protocol.ts'
import type { AgentEngine } from './agents/engine.ts'
import { StoreUnavailable, type ProjectStore } from './db/projects.ts'
import { openSqlite } from './db/sqlite.ts'
import { registerProjects } from './routes/projects.ts'
import { registerModels } from './routes/models.ts'
import { createBuildService, readBuildLimits } from './services/build.ts'
import { ProjectConflict } from './services/conflict.ts'

export function app(
  database: string | ProjectStore,
  engine?: AgentEngine,
  testMode?: ProjectList['testMode'],
  recording?: Recording,
) {
  if (testMode && database !== ':memory:')
    throw Error('测试标识只用于临时数据库')

  const limits = readBuildLimits()
  const store = typeof database === 'string' ? openSqlite(database) : database
  const api = Fastify({ bodyLimit: 32000 })
  api.register(cookie)
  api.addHook('onClose', async () => store.close())
  api.addHook('onSend', async (req, res, body) => {
    res
      .header('X-Frame-Options', 'DENY')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'no-referrer')
    if (req.url.startsWith('/api')) res.header('Cache-Control', 'no-store')
    return body
  })

  api.setErrorHandler((error, _, reply) => {
    if (error instanceof StoreUnavailable)
      return reply.code(503).send({ error: '项目存储暂时不可用，请稍后再试' })
    if (error instanceof ProjectConflict)
      return reply.code(409).send({ error: error.message })
    return reply.code(400).send({ error: '请求失败，请刷新后重试' })
  })
  // Serve only the Vite entry page and compiled assets from the build directory.
  const root = resolve('dist')
  api.get('/*', async (req, res) => {
    const path = req.url.split('?', 1)[0]
    if (!/^\/(?:index\.html|assets\/[\w-]+\.(?:js|css))?$/.test(path))
      return res.callNotFound()
    const file = await send(req.raw, path === '/' ? '/index.html' : path, {
      root,
    })
    if (file.type !== 'file')
      return res.code(file.statusCode >= 400 ? file.statusCode : 404).send()
    return res.code(file.statusCode).headers(file.headers).send(file.stream)
  })

  registerProjects(
    api,
    store,
    createBuildService(store, limits, recording),
    registerModels(api, engine, !!testMode || !!recording),
    {
      review: !!recording,
      replayPrompts: recording?.prompts,
      testMode,
    },
  )
  return api
}
