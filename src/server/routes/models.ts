import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  providers,
  type ModelStatus,
  type PersonalModel,
} from '../../shared/models.ts'
import type { AgentEngine } from '../agents/engine.ts'
import { ProjectConflict } from '../services/conflict.ts'
import { requireVisitor, visitor } from './visitor.ts'

type Session = {
  owner: string
  info: PersonalModel
  engine: AgentEngine
  timer: NodeJS.Timeout
}

export function registerModels(
  api: FastifyInstance,
  shared?: AgentEngine,
  disabled = false,
) {
  const sessions = new Map<string, Session>()
  const lifetime = 2 * 60 * 60 * 1000
  function remove(token: string) {
    clearTimeout(sessions.get(token)?.timer)
    sessions.delete(token)
  }
  api.addHook('onClose', async () => {
    for (const token of sessions.keys()) remove(token)
  })
  function current(req: FastifyRequest) {
    const token = req.cookies.forge_model
    if (!token) return
    const session = sessions.get(token)
    if (!session || session.owner !== visitor(req)) return
    if (session.info.expires > Date.now()) return session
    remove(token)
  }
  function status(personal?: PersonalModel): ModelStatus {
    return { online: !!personal || !!shared, shared: !!shared, personal }
  }

  api.post<{ Body: Record<string, unknown> }>(
    '/api/model',
    async (req, res) => {
      const owner = requireVisitor(req)
      if (disabled) throw new ProjectConflict('回放和测试环境不接受个人密钥')
      const origin = URL.parse(req.headers.origin ?? '')
      const local =
        origin?.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
      if (
        (!local && origin?.protocol !== 'https:') ||
        (req.headers['sec-fetch-site'] &&
          req.headers['sec-fetch-site'] !== 'same-origin')
      )
        throw new ProjectConflict('请使用 HTTPS 或本机地址配置模型')
      const cookie = {
        httpOnly: true,
        path: '/api',
        sameSite: 'strict',
        secure: !local,
      } as const
      const body = req.body
      if (!body || typeof body !== 'object')
        throw new ProjectConflict('请检查模型设置')
      const { action, provider, model, key, version } = body
      const { adapter } = await import('../agents/pi-adapter.ts')
      const previous = current(req)
      if (previous?.info.version !== version)
        throw new ProjectConflict('模型设置已变更或过期，请刷新页面')
      if (action === 'remove') {
        if (previous) remove(req.cookies.forge_model!)
        res.clearCookie('forge_model', cookie)
        return status()
      }
      const preset = providers.find((item) => item.id === provider)
      if (action !== 'set' || !preset || 'url' in body || 'baseUrl' in body)
        throw new ProjectConflict('请选择支持的模型服务')
      if (typeof key !== 'string' || !/^[!-~]{8,1024}$/.test(key))
        throw new ProjectConflict('请检查 API Key，不能包含空格或换行')
      if (
        typeof model !== 'string' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(model) ||
        model.includes(key) ||
        /^sk-/i.test(model)
      )
        throw new ProjectConflict('请检查模型 ID，密钥只能填在 API Key 栏')
      if (!previous && sessions.size >= 512)
        throw new ProjectConflict('个人模型会话已满，请稍后重试')
      const engine = adapter(preset.url, model, key)
      const token = randomUUID()
      const info = {
        provider: preset.id,
        model,
        version: randomUUID(),
        expires: Date.now() + lifetime,
      }
      if (previous) remove(req.cookies.forge_model!)
      sessions.set(token, {
        owner,
        info,
        engine,
        timer: setTimeout(() => remove(token), lifetime).unref(),
      })
      res.setCookie('forge_model', token, cookie)
      return status(info)
    },
  )
  return {
    status: (req: FastifyRequest) => status(current(req)?.info),
    resolve(req: FastifyRequest, version?: string) {
      const session = current(req)
      // A stale tab must not accidentally switch the provider or the payer.
      if (version !== session?.info.version)
        throw new ProjectConflict('模型设置已变更或过期，请刷新并确认后再构建')
      return session?.engine ?? shared
    },
  }
}
