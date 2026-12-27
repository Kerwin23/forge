import { useEffect, useRef } from 'react'
import type { Project } from '../../shared/domain.ts'
import { change } from '../draft.ts'
import type { Workbench, WorkspaceProps } from '../hooks/useWorkbench.ts'
import { Canvas } from '../components/Canvas.tsx'
import { Conversation } from '../components/Conversation.tsx'
import { Composer } from '../components/Composer.tsx'

export function WorkspacePage({
  workbench,
  project,
}: {
  workbench: Workbench
  project: Project
}) {
  const {
    view,
    code,
    locked,
    select,
    busy,
    error,
    warn,
    edit,
    adopt,
    source,
    updateDraft,
    recheck,
  } = workbench
  const context: WorkspaceProps = {
    project,
    view,
    code,
    select,
    adopt,
    disabled: !!busy || !locked,
  }
  const stable = project.runs.find((run) => run.id === project.stable)
  const last = project.runs.at(-1)
  const bottom = useRef<HTMLDivElement>(null)
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [last?.state, busy])

  return (
    <div className="workspace">
      <aside>
        <div className="chat">
          <Conversation {...context} edit={edit} recheck={recheck} />
          <div ref={bottom} />
        </div>
        {!project.replay &&
          stable?.kind === 'todo' &&
          !stable.filter &&
          (!view || !!error) &&
          !busy && (
            <button
              className="suggest"
              onClick={() => updateDraft({ goal: change })}
            >
              ＋ 增加「仅看未完成」
            </button>
          )}
        <Composer workbench={workbench} />
      </aside>
      <Canvas
        key={view || project.stable}
        {...context}
        locked={locked}
        warn={warn}
        source={source}
      />
    </div>
  )
}
