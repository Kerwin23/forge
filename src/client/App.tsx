import { Layers } from 'lucide-react'
import { useWorkbench } from './hooks/useWorkbench.ts'
import { WorkspacePage } from './pages/WorkspacePage.tsx'
import { HomePage } from './pages/HomePage.tsx'

export function App() {
  const workbench = useWorkbench()
  const { project, busy, home, offline, catalog } = workbench
  const { online, review, testMode } = catalog
  return (
    <>
      <header>
        <button disabled={!!busy} className="logo" onClick={home}>
          <i>
            <Layers />
          </i>
          Forge
        </button>
        {project && <span className="title">/　{project.title}</span>}
        <span className="grow" />
        <small>
          <b className={online && !offline ? 'green' : ''} />{' '}
          {testMode ??
            (project?.replay
              ? '实测回放'
              : offline
                ? '离线示例'
                : online
                  ? '模型已配置'
                  : review
                    ? '本地验收'
                    : '模型未连接')}
        </small>
      </header>

      {project ? (
        <WorkspacePage project={project} workbench={workbench} />
      ) : (
        <HomePage workbench={workbench} />
      )}
    </>
  )
}
