import { Layers, Settings2 } from 'lucide-react'
import { ModelSettings } from './components/ModelSettings.tsx'
import { useWorkbench } from './hooks/useWorkbench.ts'
import { WorkspacePage } from './pages/WorkspacePage.tsx'
import { HomePage } from './pages/HomePage.tsx'

export function App() {
  const workbench = useWorkbench()
  const { project, busy, home, offline, catalog } = workbench
  const { online, review, testMode, personal } = catalog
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
        {testMode || review ? (
          <small>
            {testMode ??
              (project?.replay
                ? '实测回放'
                : offline
                  ? '离线示例'
                  : '本地验收')}
          </small>
        ) : (
          <button
            className="model-button"
            disabled={!!busy || !workbench.ready}
            onClick={() => workbench.setModelOpen(true)}
            aria-label="配置模型"
            aria-haspopup="dialog"
            title="配置模型"
          >
            <small>
              <b className={online && !offline ? 'green' : ''} />
              {offline
                ? '离线示例'
                : (personal?.model ?? (online ? '站点模型' : '配置模型'))}
            </small>
            <Settings2 />
          </button>
        )}
      </header>
      {workbench.modelOpen && <ModelSettings workbench={workbench} />}

      {project ? (
        <WorkspacePage project={project} workbench={workbench} />
      ) : (
        <HomePage workbench={workbench} />
      )}
    </>
  )
}
