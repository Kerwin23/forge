import type { Check, Project, Replay } from './domain.ts'
import type { ModelStatus } from './models.ts'

export type ProjectList = ModelStatus & {
  items: Pick<Project, 'id' | 'title'>[]
  storage?: 'sqlite' | 'postgresql'
  review: boolean
  replayPrompts?: Record<Replay, string>
  testMode?: '本地回放' | '接口测试'
}
export type BuildRequest = {
  action: 'build'
  id?: string
  modelVersion?: string
  buildId?: string
  base: string
  prompt: string
  manual: string
  offline?: boolean
  race?: boolean
  replay?: Replay
}
export type Report = { run: string; checks: Check[] }
export type ReportRequest = {
  action: 'report'
  id: string
  base: string
} & ({ reports: Report[] } | Report)
export type ProjectCommand =
  | BuildRequest
  | ReportRequest
  | { action: 'open'; id: string }
  | { action: 'recover'; buildId: string }
  | { action: 'confirm'; id: string; base: string; run: string }
