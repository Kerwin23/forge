import {
  ArrowUpRight,
  Box,
  Calculator,
  Grid2X2,
  CheckSquare,
  Columns2,
} from 'lucide-react'
import type { Workbench } from '../hooks/useWorkbench.ts'
import { todo, calc, game } from '../draft.ts'
import { Composer } from '../components/Composer.tsx'

export function HomePage({ workbench }: { workbench: Workbench }) {
  const {
    offline,
    setExampleMode,
    updateDraft,
    catalog,
    busy,
    openProject,
    build,
  } = workbench
  const { online, review, items } = catalog
  return (
    <main>
      <div className="eyebrow">FORGE　 /　 应用工坊</div>
      <h1>
        今天，想做点<span>什么？</span>
      </h1>
      <p>描述你的想法，试用生成的应用。每次改动，都能检查旧数据和功能。</p>
      <Composer workbench={workbench} />
      <div className="choices">
        {!online && offline && (
          <button disabled={!!busy} onClick={() => setExampleMode(false)}>
            退出示例
          </button>
        )}
        <button
          disabled={!!busy}
          onClick={() => {
            setExampleMode(true)
            updateDraft({ goal: todo })
          }}
        >
          <CheckSquare />
          待办清单示例
        </button>
        <button
          disabled={!!busy}
          onClick={() => {
            setExampleMode(true)
            updateDraft({ goal: calc })
          }}
        >
          <Calculator />
          计算器示例
        </button>
        <button
          disabled={!!busy}
          onClick={() => {
            setExampleMode(true)
            updateDraft({ goal: game })
          }}
        >
          <Grid2X2 />
          2048 示例
        </button>
        {online && offline && (
          <button disabled={!!busy} onClick={() => setExampleMode(false)}>
            切回模型
          </button>
        )}
      </div>
      {review && (
        <section className="showcase">
          <div>
            <strong>DeepSeek · 实测回放</strong>
            <p>两轮赛马与计算器，直接试用已生成的应用，不消耗额度。</p>
          </div>
          <button
            disabled={!!busy}
            className="go"
            onClick={() => build('initial')}
          >
            <Columns2 />
            回放待办赛马
          </button>
          <button disabled={!!busy} onClick={() => build('calc')}>
            <Calculator />
            回放计算器
          </button>
        </section>
      )}
      {items.length > 0 && (
        <article>
          <h3>最近项目</h3>
          {items.map((x) => (
            <button
              key={x.id}
              disabled={!!busy}
              onClick={() => openProject(x.id)}
            >
              <Box />
              {x.title}
              <span className="grow" />
              <ArrowUpRight />
            </button>
          ))}
        </article>
      )}
    </main>
  )
}
