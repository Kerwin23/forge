import { randomUUID } from 'node:crypto'
import {
  rounds,
  pending,
  type Lane,
  type Recording,
  type Project,
} from '../../shared/domain.ts'
import type { BuildRequest } from '../../shared/protocol.ts'
import type { AgentEngine } from '../agents/engine.ts'
import type { ProjectStore } from '../db/projects.ts'
import { generateCandidate } from './generation.ts'
import { ProjectConflict } from './conflict.ts'

function budget(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isSafeInteger(value) || value < 0)
    throw Error(name + ' 必须是非负整数')
  return value
}

export function readBuildLimits() {
  return {
    daily: budget('DAILY_LIMIT', 100),
    user: budget('USER_LIMIT', 20),
    parallel: budget('MAX_PARALLEL', 6),
  }
}

export function createBuildService(
  store: Pick<ProjectStore, 'reserveQuota'>,
  limits: ReturnType<typeof readBuildLimits>,
  recording?: Recording,
) {
  let inFlight = 0
  const building = new Set<string>()

  return async function build(
    owner: string,
    project: Project,
    request: BuildRequest,
    disconnect: AbortSignal,
    engine?: AgentEngine,
  ) {
    const { id, base, buildId, prompt, manual, offline, replay, race } = request
    const history = rounds(project)
    const last = history.at(-1) ?? []
    if (offline !== undefined && offline !== project.offline)
      throw new ProjectConflict('构建模式与项目不一致，请刷新')
    if (history.length >= 30) throw new ProjectConflict('已达项目版本上限')
    const old = project.runs.find((r) => r.id === base)
    // Older game runs were stored as "other", sometimes after a repair prompt.
    const initial = project.runs[0]?.prompt ?? prompt
    const game = /(?:^|\D)2048(?!\d|px|[kmg]b)/i.test(initial)
    const kind =
      game && (!old || old.kind === 'other')
        ? '2048'
        : old?.kind ||
          (/待办|清单|todo/i.test(prompt)
            ? 'todo'
            : /计算器/.test(prompt)
              ? 'calc'
              : 'other')
    const filter =
      !!old?.filter || (kind === 'todo' && /仅看未完成|只看未完成/.test(prompt))
    const recorded = replay && recording?.[replay]
    if (replay || project.replay) {
      if (
        !replay ||
        !recorded ||
        !project.replay ||
        project.offline ||
        prompt !== recording?.prompts[replay] ||
        manual !== prompt ||
        !!race !== (replay !== 'calc') ||
        (replay === 'filter'
          ? old?.lane !== 'A' ||
            old.base !== '' ||
            old.html !== recording?.initial[0]?.html
          : !!id)
      )
        throw new ProjectConflict('这组实测只记录了首轮 A 的后续修改')
    }
    if (
      project.offline &&
      (old ? kind !== 'todo' || old.filter || !filter : kind === 'other')
    )
      throw new ProjectConflict(
        '离线示例仅支持新建待办、计算器、2048，或给待办增加「仅看未完成」。自由修改需连接模型',
      )
    if (!project.offline && !engine && !recorded)
      throw new ProjectConflict('请在右上角配置模型，或选择离线示例')
    const lanes: (Lane | undefined)[] = race ? ['A', 'B'] : [undefined]
    const size = lanes.length
    if (
      recorded &&
      (recorded.length !== size || lanes.some((_, i) => !recorded[i]?.html))
    )
      throw new ProjectConflict('实测文件不完整')
    const group = race ? randomUUID() : undefined
    if (building.has(owner))
      throw new ProjectConflict('已有构建运行中，请等待完成')
    const generating = !project.offline && !recorded
    if (generating && inFlight + size > limits.parallel)
      throw new ProjectConflict('模型服务忙，请稍后重试')
    // Claim the local slots before the first database await.
    building.add(owner)
    if (generating) inFlight += size
    try {
      if (disconnect.aborted) return
      if (!(await store.reserveQuota(owner, size, limits)))
        throw new ProjectConflict(
          size === 2
            ? '剩余额度不足两次，无法开始赛马'
            : '今日构建额度已用完，已有项目仍可打开',
        )
      if (disconnect.aborted) return
      const signal = AbortSignal.any([disconnect, AbortSignal.timeout(120000)])
      const results = await Promise.all(
        lanes.map((lane, index) =>
          generateCandidate(
            {
              base,
              prompt,
              manual,
              kind,
              filter,
              old,
              offline: project.offline,
              group,
              lane,
              clip: recorded?.[index],
            },
            engine,
            signal,
          ),
        ),
      )
      if (disconnect.aborted) return
      for (const prior of last)
        if (pending(prior) || prior.state === '待检查') prior.state = '已过期'
      project.buildId = buildId
      project.runs.push(...results)
    } finally {
      building.delete(owner)
      if (generating) inFlight -= size
    }
  }
}

export type BuildService = ReturnType<typeof createBuildService>
