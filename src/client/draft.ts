import { type Replay, type Project, type Run } from '../shared/domain.ts'
import type { BuildRequest } from '../shared/protocol.ts'

export const todo =
  '做一个中文待办清单，支持新增、勾选、删除，显示剩余数量，刷新后保留。'
export const game = '做一个 2048 数字合并游戏，支持方向键和滑动，显示得分和最佳记录。'
export const calc = '做一个支持加减乘除的简约计算器，除零提示错误。'
export const change = '只增加「仅看未完成」开关，保留原有事项、勾选状态和布局。'

export const emptyDraft = {
  goal: '',
  plan: false,
  keep: '已有数据和功能',
  criteria: '',
  race: false,
}
export type Draft = typeof emptyDraft

// Plans are stored as a single prompt so existing histories remain editable.
export function editDraft(run: Pick<Run, 'prompt' | 'race'>): Draft {
  const prior = /^(.*)\n保留：([^\n]*)\n验收：([^\n]*)$/s.exec(run.prompt)
  return {
    goal: prior ? prior[1] : run.prompt,
    plan: !!prior,
    keep: prior ? prior[2] : emptyDraft.keep,
    criteria: prior ? prior[3] : '',
    race: !!run.race,
  }
}

export function buildRequest(
  draft: Draft,
  project: Project | undefined,
  offline: boolean,
  recording?: { key: Replay; prompt: string },
): BuildRequest {
  const { goal, plan, keep, criteria, race } = draft
  const replay = recording?.key
  const prompt = recording
    ? recording.prompt
    : plan
      ? goal + '\n保留：' + keep + '\n验收：' + criteria
      : goal
  const fixedExample = project
    ? goal === change
    : goal === todo || goal === calc || goal === game
  const manual =
    replay || plan || !offline || !fixedExample
      ? prompt
      : project?.stable
        ? '其他布局与交互保持一致'
        : ''
  return {
    action: 'build',
    id: project?.id,
    base: project?.stable ?? '',
    prompt,
    manual,
    offline: replay ? false : offline,
    replay,
    race: replay ? replay !== 'calc' : race,
  }
}
