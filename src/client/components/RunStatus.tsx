import { CheckCircle2, Clock3, TriangleAlert } from 'lucide-react'
import { pending, type Check, type Run } from '../../shared/domain.ts'

export const total = (checks: Check[]) =>
  checks.filter((c) => c.status === '通过').length + '/' + checks.length
export function Report({ r, expanded }: { r: Run; expanded: boolean }) {
  if (!r.checks.length) return null
  return (
    <details open={expanded}>
      <summary>
        {r.lane && <b className="lane">{r.lane}</b>}验收记录 · {total(r.checks)}{' '}
        通过
      </summary>
      {r.checks.map((c, j) => (
        <div className="check" key={j}>
          <em className={c.status}>{c.status}</em>
          {c.name}
          <div>
            预期　{c.expected}
            <br />
            实际　{c.actual}
          </div>
        </div>
      ))}
    </details>
  )
}

export function timing(r: Run) {
  return r.elapsed !== undefined ? (r.elapsed / 1000).toFixed(1) + ' 秒' : ''
}
export function Result({ r }: { r: Run }) {
  const failure = !r.html || ['未采用', '关键项未验证'].includes(r.state)
  return (
    <span className={failure ? 'status bad' : 'status'}>
      {failure ? <TriangleAlert /> : pending(r) ? <Clock3 /> : <CheckCircle2 />}
      {r.state} {timing(r)}
    </span>
  )
}
