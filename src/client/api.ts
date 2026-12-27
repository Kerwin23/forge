import type { Project } from '../shared/domain.ts'
import type { ModelStatus } from '../shared/models.ts'
import type {
  ProjectCommand,
  ProjectList,
  BuildRequest,
} from '../shared/protocol.ts'

export async function listProjects(): Promise<ProjectList> {
  const response = await fetch('/api/projects')
  if (!response.ok) throw Error('无法获取项目列表，请刷新重试')
  return response.json()
}

export async function saveModel(
  version: string | undefined,
  settings?: { provider: string; model: string; key: string },
): Promise<ModelStatus> {
  const response = await fetch('/api/model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forge': '1' },
    body: JSON.stringify({
      action: settings ? 'set' : 'remove',
      version,
      ...settings,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    if (response.status === 409) throw Error((await response.json()).error)
    throw Error('模型配置失败，请刷新后重试')
  }
  return response.json()
}

class RequestRejected extends Error {}
export async function post(
  body: ProjectCommand,
  signal?: AbortSignal,
): Promise<Project> {
  const res = await fetch('/api', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'X-Forge': '1' },
    signal,
  })
  const json = await res.json()
  if (res.status >= 400 && res.status < 500)
    throw new RequestRejected(json.error)
  if (!res.ok) throw Error(json.error)
  return json
}

// A report or adoption may already be committed even if its response was lost.
export function reconcile(project: Project) {
  return post(
    { action: 'open', id: project.id },
    AbortSignal.timeout(5000),
  ).catch(() => project)
}

export async function requestBuild(
  request: BuildRequest,
  signal: AbortSignal,
  stage: (message: string) => void,
) {
  const buildId = crypto.randomUUID()
  try {
    return await post({ ...request, buildId }, signal)
  } catch (error) {
    // Recover an acknowledged build by ID. Retrying the POST would spend another credit.
    if (signal.aborted || error instanceof RequestRejected) throw error
    stage('找回本次构建结果')
    const saved = await post(
      { action: 'recover', buildId },
      AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    ).catch(() => null)
    if (
      !saved ||
      saved.buildId !== buildId ||
      (request.id && saved.id !== request.id)
    )
      throw Error('未收到构建结果，请先刷新查看已保存的进度，避免重复生成')
    return saved
  }
}

export async function adoptRun(project: Project, run: string) {
  try {
    return await post({
      action: 'confirm',
      id: project.id,
      base: project.stable,
      run,
    })
  } catch (error) {
    const saved = await reconcile(project)
    if (saved.stable !== run) throw error
    return saved
  }
}
