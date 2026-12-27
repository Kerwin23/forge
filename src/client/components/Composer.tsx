import { useState, useEffect } from 'react'
import { ArrowUp, Box, ClipboardList, Columns2 } from 'lucide-react'
import type { Workbench } from '../hooks/useWorkbench.ts'

type ComposerProps = Pick<
  Workbench,
  | 'project'
  | 'draft'
  | 'updateDraft'
  | 'busy'
  | 'error'
  | 'ready'
  | 'locked'
  | 'view'
  | 'offline'
  | 'catalog'
  | 'home'
  | 'build'
  | 'stop'
>

export function Composer({ workbench }: { workbench: ComposerProps }) {
  const {
    project,
    draft,
    updateDraft,
    busy,
    error,
    ready,
    locked,
    view,
    offline,
    catalog,
    home,
    build,
    stop,
  } = workbench
  const { plan, goal, keep, criteria, race } = draft
  const { testMode, online, review } = catalog
  const last = project?.runs.at(-1)
  const stable = project?.runs.find((run) => run.id === project.stable)
  const [elapsed, seconds] = useState(0)
  useEffect(() => {
    seconds(0)
    if (!busy) return
    const start = Date.now(),
      timer = setInterval(
        () => seconds(Math.floor((Date.now() - start) / 1000)),
        1000,
      )
    return () => clearInterval(timer)
  }, [busy])

  return (
    <>
      {project?.replay ? (
        <section className="replay-info">
          <strong>DeepSeek 实测回放</strong>
          <p>使用原始 HTML 和实测耗时，验收在你的浏览器重新执行。</p>
          {stable?.kind === 'todo' && !stable.filter && (!view || !!error) ? (
            stable.lane === 'A' ? (
              <button
                className="go"
                disabled={!locked || !!busy}
                onClick={() => build('filter')}
              >
                <Columns2 />
                回放「仅看未完成」赛马
              </button>
            ) : (
              <p>实测第二轮基于 A。可回首页重新开始并选择 A。</p>
            )
          ) : !stable && last?.race ? (
            <p>选 A 后可添加两条事项、勾选一条，再体验第二轮。</p>
          ) : null}
          <button disabled={!!busy} onClick={home}>
            回到首页
          </button>
        </section>
      ) : (
        <section className="composer">
          <textarea
            disabled={!!busy}
            aria-label="需求"
            placeholder={
              project
                ? '描述下一步修改…'
                : '想做什么应用？描述用途、功能或风格…'
            }
            value={goal}
            maxLength={1600}
            onChange={(e) => updateDraft({ goal: e.target.value })}
            onKeyDown={(e) => {
              if (!plan && e.key === 'Enter' && (e.ctrlKey || e.metaKey))
                build()
            }}
          />
          {plan && (
            <div className="plan">
              上方编辑目标 · 必须保留
              <input
                aria-label="必须保留"
                disabled={!!busy}
                value={keep}
                onChange={(e) => updateDraft({ keep: e.target.value })}
              />
              验收条件
              <input
                aria-label="验收条件"
                disabled={!!busy}
                value={criteria}
                onChange={(e) => updateDraft({ criteria: e.target.value })}
                placeholder="试用时需要满足什么？"
              />
            </div>
          )}
          <div className="bar">
            {[false, true].map((x, i) => (
              <button
                key={i}
                className={plan === x ? 'active' : ''}
                aria-pressed={plan === x}
                disabled={!!busy}
                onClick={() => updateDraft({ plan: x })}
              >
                {x ? <ClipboardList /> : <Box />}
                {x ? '计划' : '构建'}
              </button>
            ))}
            <button
              className={race ? 'race-toggle active' : 'race-toggle'}
              disabled={!!busy}
              aria-pressed={race}
              onClick={() => updateDraft({ race: !race })}
            >
              <Columns2 />
              赛马
            </button>
            <span className="grow" />
            {busy ? (
              <button disabled={!stop} onClick={stop}>
                停止
              </button>
            ) : (
              <button
                className="go"
                aria-label={
                  plan ? '按计划构建' : race ? '开始赛马' : '开始构建'
                }
                disabled={!ready || !goal.trim() || (!!project && !locked)}
                onClick={() => build()}
              >
                {plan ? '按计划构建' : race ? '开始赛马' : ''}
                <ArrowUp />
              </button>
            )}
          </div>
          {!online && !offline && !testMode && (
            <div className="local-note">
              {review
                ? '当前可体验下方实测回放或离线示例。'
                : project
                  ? '在右上角配置模型后即可继续修改。'
                  : '点击右上角配置模型，或直接体验下方离线示例。'}
            </div>
          )}
          {race && (
            <div className="race-hint">
              {offline
                ? '离线双方案 · 不调用模型'
                : !online
                  ? '配置模型后可并行生成两个方案 · 使用两次额度'
                  : testMode === '本地回放'
                    ? '回放两份产物'
                    : '并行生成两个方案 · 使用两次额度'}
              ，选择后才生效。
            </div>
          )}
        </section>
      )}
      {busy && (
        <p className="progress" role="status">
          <span />
          {busy} · {elapsed} 秒
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )
}
