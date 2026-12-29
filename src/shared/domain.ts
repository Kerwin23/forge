export type Lane = 'A' | 'B'
export type Check = {
  name: string
  expected: string
  actual: string
  status: '通过' | '失败' | '未验证'
}
export type SourceFiles = Record<string, string>
export type Run = {
  id: string
  base: string
  html: string
  files?: SourceFiles
  prompt: string
  kind: string
  filter: boolean
  state: string
  checks: Check[]
  manual: string
  race?: string
  lane?: Lane
  elapsed?: number
  theme?: Lane
}
export type Project = {
  id: string
  buildId?: string
  title: string
  stable: string
  offline: boolean
  runs: Run[]
  replay?: boolean
}

export function rounds(project: Project): Run[][] {
  const out: Run[][] = []
  for (const r of project.runs) {
    const prev = out.at(-1)
    if (r.race && prev && prev[0].race === r.race) prev.push(r)
    else out.push([r])
  }
  return out
}

export function direction(lane: Lane, edit: boolean) {
  return edit
    ? lane === 'A'
      ? '就近操作'
      : '集中控制'
    : lane === 'A'
      ? '轻盈明亮'
      : '深色聚焦'
}

export function pending(r: Run) {
  return r.state === '待确认' || r.state === '待选择'
}

export function checklist(r: Run) {
  const names = ['页面加载']
  if (r.kind === 'todo') {
    names.push('清单与勾选状态')
    if (r.filter) names.push('仅看未完成')
    names.push('两条事项独立勾选', '新增、勾选、删除', '刷新恢复')
  } else if (r.kind === 'calc') names.push('加法')
  else if (r.kind === '2048') names.push('向下移动保持原列')
  if (r.manual) names.push('人工验收')
  return names
}

export const replayKeys = ['initial', 'filter', 'calc'] as const
export type Replay = (typeof replayKeys)[number]
export type Recording = {
  prompts: Record<Replay, string>
} & Record<Replay, { html: string; elapsed: number }[]>

export const roundId = (r: Run) => r.race ?? r.id
