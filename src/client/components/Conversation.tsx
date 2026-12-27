import {
  roundId,
  rounds,
  direction,
  pending,
  type Run,
} from '../../shared/domain.ts'
import { Report, Result, timing } from './RunStatus.tsx'
import type { WorkspaceProps } from '../hooks/useWorkbench.ts'

export function Conversation({
  project,
  view,
  select,
  disabled,
  code,
  adopt,
  edit,
  recheck,
}: WorkspaceProps & {
  edit: (r: Run) => void
  recheck: () => void
}) {
  const history = rounds(project)
  return (
    <>
      {history.map((group, index) => {
        const r = group[0],
          id = roundId(r)
        const current = index === history.length - 1,
          selected = id === view
        const winner = group.find((x) => x.state === '已采用')
        const race = !!r.race
        const unresolved = !winner && current
        const canShow = group.some((x) => x.html)
        return (
          <section key={id} className="round">
            <div className="bubble">{r.prompt}</div>
            <div className="round-head">
              <strong>
                V{index + 1} ·{' '}
                {race
                  ? winner
                    ? '已采用 ' + winner.lane
                    : '赛马对比'
                  : r.state}
              </strong>
              {race ? <span>2 个方案</span> : <span>{timing(r)}</span>}
            </div>
            {group.map((item) => (
              <div key={item.id}>
                {race && (
                  <div className="race-line">
                    <b className="lane">{item.lane}</b>
                    {direction(item.lane!, !!item.base)}{' '}
                    <span className="grow" />
                    <Result r={item} />
                  </div>
                )}
                <Report r={item} expanded={current && !race} />
              </div>
            ))}
            <div className="actions">
              {canShow &&
                (race || (project.stable && r.id !== project.stable)) &&
                (!selected || project.stable) && (
                  <button
                    disabled={disabled}
                    onClick={() => select(selected ? '' : id)}
                  >
                    {selected
                      ? '查看稳定版'
                      : race
                        ? current
                          ? '对比方案'
                          : '回看 V' + (index + 1) + ' 赛马'
                        : current
                          ? '试用候选副本'
                          : '回看 V' + (index + 1) + ' 副本'}
                  </button>
                )}
              {selected && !race && unresolved && pending(r) && (
                <button
                  className="active"
                  disabled={disabled || code}
                  onClick={() => adopt(r)}
                >
                  已逐项确认，采用
                </button>
              )}
              {unresolved && group.some((x) => x.state === '待检查') && (
                <button disabled={disabled} onClick={recheck}>
                  重新检查
                </button>
              )}
              {unresolved && !project.replay && (
                <button disabled={disabled} onClick={() => edit(r)}>
                  重新编辑
                </button>
              )}
            </div>
          </section>
        )
      })}
    </>
  )
}
