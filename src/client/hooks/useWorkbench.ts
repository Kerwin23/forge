import { useEffect, useRef, useState } from 'react'
import {
  roundId,
  rounds,
  type Project,
  type Run,
  type Replay,
} from '../../shared/domain.ts'
import type { ProjectList } from '../../shared/protocol.ts'
import type { ModelStatus } from '../../shared/models.ts'
import {
  adoptRun,
  listProjects,
  post,
  reconcile,
  requestBuild,
} from '../api.ts'
import { buildRequest, editDraft, emptyDraft, type Draft } from '../draft.ts'
import { checkRound } from '../preview/checkRound.ts'
import { canAdopt, snapshot, type Baseline } from '../preview/storage.ts'
import { lockError, useProjectLock } from './useProjectLock.ts'

function message(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请刷新后重试'
}

export function useWorkbench() {
  const [catalog, setCatalog] = useState<ProjectList>({
    items: [],
    online: false,
    shared: false,
    review: false,
  })
  const [ready, setReady] = useState(false)
  const [modelOpen, setModelOpen] = useState(false)
  const [project, setProject] = useState<Project>()
  const [exampleMode, setExampleMode] = useState(false)
  const [draft, setDraft] = useState(emptyDraft)
  const [busy, stage] = useState('')
  const [error, warn] = useState('')
  const [view, setView] = useState('')
  const [code, source] = useState(false)
  const ctrl = useRef<AbortController | null>(null)
  const [canStop, setCanStop] = useState(false)
  const locked = useProjectLock(project?.id, warn)
  const offline = project?.offline ?? exampleMode

  function applyModel(next: ModelStatus) {
    setCatalog((current) => ({ ...current, ...next, personal: next.personal }))
    if (!project && next.online) setExampleMode(false)
    warn('')
    setModelOpen(false)
  }

  function updateDraft(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }
  function select(id: string) {
    setView(id)
    source(false)
  }
  function display(next: Project) {
    setProject(next)
    const latest = rounds(next).at(-1)
    const compare =
      latest &&
      !latest.some((run) => run.state === '已采用') &&
      (latest.length === 2 || !next.stable) &&
      latest.some((run) => run.html)
    select(compare ? roundId(latest[0]) : '')
    history.replaceState(null, '', '#' + next.id)
  }
  function reset() {
    setDraft(emptyDraft)
    warn('')
    select('')
  }
  function home() {
    reset()
    setProject(undefined)
    setExampleMode(false)
    history.replaceState(null, '', location.pathname)
  }
  async function openProject(id: string) {
    stage('正在打开项目')
    try {
      const saved = await post({ action: 'open', id })
      reset()
      display(saved)
    } catch (error) {
      warn(message(error))
    } finally {
      stage('')
    }
  }
  useEffect(() => {
    listProjects()
      .then((items) => {
        setCatalog(items)
        const id = location.hash.slice(1)
        if (id) return openProject(id)
      })
      .catch((e) => warn(message(e)))
      .finally(() => setReady(true))
  }, [])

  async function finishRound(
    next: Project,
    baseline: Baseline,
    signal: AbortSignal,
  ) {
    try {
      display(await checkRound(next, baseline, signal, stage))
    } catch (error) {
      const saved = await reconcile(next)
      display(saved)
      if (
        rounds(saved)
          .at(-1)
          ?.some((run) => run.state === '待检查')
      )
        warn(signal.aborted ? '已停止检查，已保留生成结果' : message(error))
    }
  }

  async function runTask(task: (signal: AbortSignal) => Promise<void>) {
    if (ctrl.current) return
    const controller = new AbortController()
    ctrl.current = controller
    setCanStop(true)
    warn('')
    try {
      await task(controller.signal)
    } catch (error) {
      warn(
        controller.signal.aborted
          ? '已停止，刷新可查看已保存的进度'
          : message(error),
      )
    } finally {
      stage('')
      ctrl.current = null
      setCanStop(false)
    }
  }

  function recheck() {
    if (!project || busy || !locked) return
    return runTask((signal) =>
      finishRound(project, snapshot(project.id), signal),
    )
  }

  function build(replay?: Replay) {
    if (
      (!draft.goal.trim() && !replay) ||
      busy ||
      !ready ||
      (project && !locked)
    )
      return
    if (!navigator.locks) return warn(lockError)
    if (
      !offline &&
      !replay &&
      !catalog.online &&
      !catalog.review &&
      !catalog.testMode
    )
      return setModelOpen(true)
    const recording =
      replay && catalog.replayPrompts
        ? { key: replay, prompt: catalog.replayPrompts[replay] }
        : undefined
    if (replay && !recording) return warn('未找到回放数据，请刷新页面')
    const request = buildRequest(draft, project, offline, recording)
    if (!offline && !replay) request.modelVersion = catalog.personal?.version
    if (
      !replay &&
      /清空|重置数据/.test(request.prompt) &&
      !confirm('此操作可能删除数据，确认继续构建？')
    )
      return
    return runTask(async (signal) => {
      stage(
        replay
          ? '读取实测 HTML'
          : offline
            ? '准备离线示例'
            : catalog.testMode === '本地回放'
              ? '读取本地产物'
              : request.race
                ? '正在并行生成 A 和 B'
                : '正在请求模型',
      )
      const baseline = project
        ? snapshot(project.id)
        : { raw: '{}', revision: '0' }
      const next = await requestBuild(request, signal, stage)
      reset()
      await finishRound(next, baseline, signal)
      setCatalog(await listProjects())
    })
  }

  async function adopt(run: Run) {
    if (
      !project ||
      busy ||
      code ||
      !locked ||
      !rounds(project).at(-1)?.includes(run) ||
      view !== roundId(run)
    )
      return
    stage('切换版本')
    try {
      if (!canAdopt(project.id, run.id))
        return warn('原版数据已变化，请重新构建')
      display(await adoptRun(project, run.id))
      warn('')
    } catch (error) {
      warn(message(error))
    } finally {
      stage('')
    }
  }

  return {
    catalog,
    modelOpen,
    setModelOpen,
    applyModel,
    project,
    offline,
    ready,
    draft,
    busy,
    error,
    view,
    code,
    locked,
    home,
    openProject,
    select,
    source,
    warn,
    setExampleMode,
    updateDraft,
    edit: (run: Run) => setDraft(editDraft(run)),
    build,
    adopt,
    recheck,
    stop: canStop ? () => ctrl.current?.abort() : undefined,
  }
}

export type Workbench = ReturnType<typeof useWorkbench>

export type WorkspaceProps = Pick<
  Workbench,
  'view' | 'select' | 'code' | 'adopt'
> & {
  project: Project
  disabled: boolean
}
