import {
  checklist,
  pending,
  rounds,
  type Project,
  type Run,
  type Check,
} from '../../shared/domain.ts'
import type { ReportRequest } from '../../shared/protocol.ts'
import { ProjectConflict } from './conflict.ts'

function validateReport(r: Run, checks: Check[]) {
  if (!Array.isArray(checks) || checks.length > 12) return false
  if (
    !checks.every(
      (c) =>
        c &&
        [c.name, c.expected, c.actual].every(
          (v) => typeof v === 'string' && v.length <= 3200,
        ) &&
        ['通过', '失败', '未验证'].includes(c.status),
    )
  )
    return false
  if (
    checks.length === 1 &&
    checks[0].name === '检查异常' &&
    checks[0].status === '失败'
  )
    return true
  const expected = checklist(r)
  if (
    !expected.every(
      (name, i) =>
        name === checks[i]?.name ||
        (name === '仅看未完成' && checks[i]?.name === '仅看未完成 · 合成副本'),
    )
  )
    return false
  if (
    r.manual &&
    (checks[expected.length - 1].expected !== r.manual ||
      checks[expected.length - 1].status !== '未验证')
  )
    return false
  return (
    checks.length === expected.length ||
    (checks.length === expected.length + 1 &&
      checks.at(-1)?.name === '数据冲突' &&
      checks.at(-1)?.status === '失败')
  )
}

export function applyReport(project: Project, request: ReportRequest) {
  const last = rounds(project).at(-1) ?? []
  const waiting = last.filter((r) => r.state === '待检查')
  const batch = 'reports' in request ? request.reports : [request]
  if (
    !waiting.length ||
    !Array.isArray(batch) ||
    batch.length !== waiting.length ||
    waiting.some(
      (r) => r.base !== request.base || !batch.some((x) => x?.run === r.id),
    )
  )
    throw new ProjectConflict('已有更新的构建')
  for (const r of waiting) {
    const records = batch.find((x) => x.run === r.id)?.checks
    if (!records || !validateReport(r, records))
      throw new ProjectConflict('检查记录缺失')
    r.checks = records.map(({ name, expected, actual, status }) => ({
      name,
      expected,
      actual,
      status,
    }))
    if (records.some((c) => c.status === '失败')) r.state = '未采用'
    else if (
      records.some((c) => c.status === '未验证' && c.name !== '人工验收')
    )
      r.state = '关键项未验证'
    else if (r.manual) r.state = '待确认'
    else if (r.race) r.state = '待选择'
    else {
      r.state = '已采用'
      project.stable = r.id
    }
  }
}

export function confirmRun(project: Project, run: string, simulated: boolean) {
  const last = rounds(project).at(-1) ?? []
  const r = last.find((x) => x.id === run)
  if (
    !r ||
    r.base !== project.stable ||
    !pending(r) ||
    !r.html ||
    last.some((x) => x.state === '待检查')
  )
    throw new ProjectConflict('当前版本不可采用，请刷新')
  if (
    !validateReport(r, r.checks) ||
    r.checks.some((c) => c.status !== '通过' && c.name !== '人工验收')
  )
    throw new ProjectConflict('关键检查未通过')
  for (const c of r.checks) {
    if (c.status !== '未验证') continue
    if (simulated) c.actual = '测试脚本模拟采用，未经人工确认'
    else {
      c.actual = '用户试用后确认'
      c.status = '通过'
    }
  }
  r.state = '已采用'
  project.stable = r.id
  for (const other of last) if (pending(other)) other.state = '未入选'
}
