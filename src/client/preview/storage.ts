export type Data = Record<string, string>

export const key = (id: string) => 'forge:' + id
const read = (id: string) => localStorage.getItem(key(id)) ?? '{}'
const rev = (id: string) => localStorage.getItem(key(id) + ':rev') || '0'
function valid(value: unknown): value is Data {
  return (
    !!value &&
    !Array.isArray(value) &&
    typeof value === 'object' &&
    Object.values(value).every((v) => typeof v === 'string')
  )
}

export function snapshot(id: string) {
  try {
    const raw = read(id)
    const data: unknown = JSON.parse(raw)
    if (!valid(data)) throw Error()
    return { raw, data, revision: rev(id) }
  } catch {
    throw Error('无法读取项目数据，已暂停预览和写入。请检查浏览器存储后刷新。')
  }
}

export type Baseline = Pick<ReturnType<typeof snapshot>, 'raw' | 'revision'>
export function unchanged(id: string, baseline: Baseline) {
  return baseline.revision === rev(id) && baseline.raw === read(id)
}

export function saveData(
  id: string,
  value: unknown,
  baseline: Baseline,
): Baseline | undefined {
  if (!valid(value)) throw Error('预览数据格式无效')
  if (!unchanged(id, baseline)) return
  const raw = JSON.stringify(value)
  if (raw.length > 500000) throw Error('预览数据过大')
  if (baseline.raw === raw) return baseline
  const revision = crypto.randomUUID()
  localStorage.setItem(key(id) + ':rev', revision)
  localStorage.setItem(key(id), raw)
  return { raw, revision }
}

export function rememberRevision(runId: string, revision: string) {
  localStorage.setItem('baseline:' + runId, revision)
}

export function canAdopt(projectId: string, runId: string) {
  return (
    snapshot(projectId).revision === localStorage.getItem('baseline:' + runId)
  )
}
