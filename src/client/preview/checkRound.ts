import { rounds, type Project, type Check } from '../../shared/domain.ts'
import { verify } from './verify.ts'
import { post } from '../api.ts'
import { unchanged, rememberRevision, type Baseline } from './storage.ts'

export async function checkRound(
  next: Project,
  baseline: Baseline,
  signal: AbortSignal,
  stage: (message: string) => void,
) {
  const latest = rounds(next).at(-1) ?? []
  const batch = latest.filter((r) => r.state === '待检查')
  if (!batch.length) return next
  stage(batch.length === 2 ? '正在独立检查 A 和 B' : '在数据副本中检查')
  const sample = '测试' + crypto.randomUUID().slice(0, 8)
  const reports = await Promise.all(
    batch.map(async (r) => {
      let checks: Check[]
      try {
        checks = await verify(r, JSON.parse(baseline.raw), sample, signal)
      } catch {
        checks = [
          {
            name: '检查异常',
            expected: '在副本中完成全部检查',
            actual: '无法读取数据或执行检查，保留原版',
            status: '失败',
          },
        ]
      }
      return { run: r.id, checks }
    }),
  )
  signal.throwIfAborted()
  for (const report of reports) {
    if (report.checks[0].name !== '检查异常' && !unchanged(next.id, baseline))
      report.checks.push({
        name: '数据冲突',
        expected: '检查期间数据不变',
        actual: '原版已变化，请重新构建',
        status: '失败',
      })
    rememberRevision(report.run, baseline.revision)
  }
  return post(
    { action: 'report', id: next.id, base: next.stable, reports },
    signal,
  )
}
