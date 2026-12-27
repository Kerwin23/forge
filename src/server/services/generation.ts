import { randomUUID } from 'node:crypto'
import { generationInput, type AgentEngine } from '../agents/engine.ts'
import { example } from '../examples.ts'
import type { Lane, Recording, Run } from '../../shared/domain.ts'

function failure(e: unknown, signal: AbortSignal) {
  if (signal.aborted) return '超时或取消'
  const message = e instanceof Error ? e.message : ''
  if (message === 'HTTP 429') return '模型限流，请稍后重试'
  if (message === 'HTTP 402') return '模型额度不足'
  if (['HTTP 401', 'HTTP 403'].includes(message)) return '模型鉴权失败'
  return '模型失败或输出不完整'
}

// Keep request lifetime bounded even when a custom engine ignores cancellation.
function generate(engine: AgentEngine, input: string, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    const stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, { once: true })
    engine
      .generate(input, signal)
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener('abort', stop)
      })
  })
}

type Candidate = {
  base: string
  prompt: string
  manual: string
  kind: string
  filter: boolean
  old?: Run
  offline: boolean
  group?: string
  lane?: Lane
  clip?: Recording['initial'][number]
}

export async function generateCandidate(
  options: Candidate,
  engine: AgentEngine | undefined,
  signal: AbortSignal,
): Promise<Run> {
  const {
    base,
    prompt,
    manual,
    kind,
    filter,
    old,
    offline,
    group,
    lane,
    clip,
  } = options
  const r: Run = {
    id: randomUUID(),
    base,
    prompt,
    manual: manual.trim() ? manual : !offline ? prompt : '',
    kind,
    filter,
    checks: [],
    html: '',
    state: '待检查',
    race: group,
    lane,
    theme: old?.theme ?? (old ? 'A' : (lane ?? 'A')),
  }
  if (offline) {
    r.html = example(kind === 'calc', filter, r.theme, lane)
    return r
  }
  const start = Date.now()
  try {
    let html: string
    if (clip) html = clip.html
    else if (engine)
      html = await generate(
        engine,
        generationInput(prompt, old?.html, lane),
        signal,
      )
    else throw Error('未启用模型')
    signal.throwIfAborted()
    if (
      !/^<!doctype html>\s*<html\b/i.test(html) ||
      !/<\/html>$/i.test(html) ||
      Buffer.byteLength(html) > 160000 ||
      /<(?:iframe|object|embed|base|link|meta[^>]+http-equiv|script[^>]+src)\b/i.test(
        html,
      )
    )
      throw Error()
    r.html = html
  } catch (e) {
    r.state = failure(e, signal)
  }
  r.elapsed = clip?.elapsed ?? Date.now() - start
  return r
}
