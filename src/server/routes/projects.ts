import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { replayKeys, type Project } from '../../shared/domain.ts'
import type {
  BuildRequest,
  ProjectCommand,
  ProjectList,
} from '../../shared/protocol.ts'
import type { ProjectStore } from '../db/projects.ts'
import { applyReport, confirmRun } from '../services/acceptance.ts'
import type { BuildService } from '../services/build.ts'
import { ProjectConflict } from '../services/conflict.ts'
import type { registerModels } from './models.ts'
import { requireVisitor, uuid, visitor } from './visitor.ts'

function validateBuild(request: BuildRequest) {
  const { prompt, manual, race, offline, replay } = request
  if (
    typeof prompt !== 'string' ||
    !prompt.trim() ||
    prompt.length > 3000 ||
    typeof manual !== 'string' ||
    manual.length > 3000 ||
    (race !== undefined && typeof race !== 'boolean') ||
    (offline !== undefined && typeof offline !== 'boolean') ||
    (replay !== undefined &&
      (typeof replay !== 'string' || !replayKeys.includes(replay)))
  )
    throw new ProjectConflict('请检查需求长度或构建选项')
}

function newProject(request: BuildRequest): Project {
  return {
    id: randomUUID(),
    title: Array.from(request.prompt).slice(0, 32).join(''),
    offline: !!request.offline,
    replay: !!request.replay,
    stable: '',
    runs: [],
  }
}

export function registerProjects(
  api: FastifyInstance,
  store: ProjectStore,
  build: BuildService,
  models: ReturnType<typeof registerModels>,
  options: Pick<ProjectList, 'review' | 'testMode' | 'replayPrompts'>,
) {
  api.get('/api/projects', async (req, res) => {
    const uid = visitor(req) || randomUUID()
    res.setCookie('forge', uid, {
      httpOnly: true,
      path: '/',
      sameSite: 'strict',
      secure: process.env.SECURE_COOKIE === '1',
      maxAge: 31536000,
    })

    return {
      ...options,
      ...models.status(req),
      storage: store.storage,
      items: await store.list(uid),
    }
  })

  api.post<{ Body: ProjectCommand }>('/api', async (req, res) => {
    const uid = requireVisitor(req)
    const request = req.body
    if (!request || typeof request !== 'object')
      throw new ProjectConflict('请求格式有误')
    if (
      'id' in request &&
      request.id !== undefined &&
      (typeof request.id !== 'string' || !uuid.test(request.id))
    )
      throw new ProjectConflict('找不到项目')
    if (
      'buildId' in request &&
      request.buildId !== undefined &&
      (typeof request.buildId !== 'string' || !uuid.test(request.buildId))
    )
      throw new ProjectConflict('构建编号无效')
    if (request.action === 'recover') {
      const found =
        request.buildId && (await store.recover(uid, request.buildId))
      if (!found) throw new ProjectConflict('未找到已保存的构建')
      return found
    }
    if (request.action === 'build') validateBuild(request)
    const saved = request.id ? await store.load(uid, request.id) : undefined
    const project =
      saved?.project ??
      (request.action === 'build' && !request.id
        ? newProject(request)
        : undefined)
    if (!project) throw new ProjectConflict('找不到项目')
    if (request.action === 'open') return project
    if (request.base !== project.stable)
      throw new ProjectConflict('版本已变化，请刷新')

    switch (request.action) {
      case 'report':
        applyReport(project, request)
        break
      case 'confirm':
        confirmRun(
          project,
          request.run,
          !!options.testMode ||
            (options.review && req.headers['x-forge-replay-test'] === '1'),
        )
        break
      case 'build': {
        const stop = new AbortController()
        if (res.raw.destroyed) return
        res.raw.once('close', () => stop.abort())
        const engine =
          project.offline || project.replay
            ? undefined
            : models.resolve(req, request.modelVersion)
        await build(uid, project, request, stop.signal, engine)
        if (stop.signal.aborted) return
        break
      }
      default:
        throw new ProjectConflict('请求格式有误')
    }
    if (!(await store.save(uid, project, saved?.snapshot)))
      throw new ProjectConflict('项目已变更，请刷新重试')
    return project
  })
}
