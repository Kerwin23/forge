import { Agent } from '@earendil-works/pi-agent-core'
import { streamSimple } from '@earendil-works/pi-ai/api/openai-completions'
import { DEEPSEEK_MODELS } from '@earendil-works/pi-ai/providers/deepseek.models'
import { KIMI_CODING_MODELS } from '@earendil-works/pi-ai/providers/kimi-coding.models'
import { instructions, type AgentEngine } from './engine.ts'

export function adapter(
  baseUrl: string,
  id: string,
  apiKey: string,
): AgentEngine {
  apiKey = apiKey.trim()
  if (!apiKey) throw Error('缺少模型凭据')
  baseUrl = baseUrl.trim().replace(/\/+$/, '')
  // Keep credentials in the authorization header. Plain HTTP is local-only.
  const endpoint = URL.parse(baseUrl)
  if (
    !endpoint ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    endpoint.search ||
    !(
      endpoint.protocol === 'https:' ||
      (endpoint.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname))
    )
  )
    throw Error('模型地址须为 HTTPS 或本机回环地址，不能包含凭据、查询串或片段')
  const kimi = KIMI_CODING_MODELS['kimi-for-coding']
  const coding = baseUrl === kimi.baseUrl && id === kimi.id
  const flash = DEEPSEEK_MODELS['deepseek-flash']
  const deepseek =
    (baseUrl === flash.baseUrl || baseUrl === flash.baseUrl + '/v1') &&
    id === flash.id
  const zhipu = endpoint.hostname === 'open.bigmodel.cn'
  return {
    async generate(prompt, signal) {
      signal.throwIfAborted()
      let calls = 0,
        sent = false
      let httpStatus: number | undefined
      const agent = new Agent({
        initialState: {
          systemPrompt: instructions,
          tools: [],
          model: coding
            ? kimi
            : deepseek
              ? { ...flash, baseUrl }
              : {
                  api: 'openai-completions',
                  id,
                  name: id,
                  baseUrl,
                  provider: 'forge',
                  input: ['text'],
                  reasoning: false,
                  contextWindow: 65536,
                  maxTokens: 10000,
                  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
                },
        },
        streamFn: (model, context, options) => {
          if (++calls > 1 || signal.aborted) throw Error()
          return streamSimple(
            { ...model, api: 'openai-completions' },
            context,
            {
              ...options,
              apiKey,
              reasoning: coding ? 'low' : options?.reasoning,
              onPayload:
                zhipu && id === 'glm-5.4'
                  ? (body) => {
                      const payload = { ...(body as Record<string, unknown>) }
                      delete payload.max_completion_tokens
                      delete payload.store
                      return {
                        ...payload,
                        max_tokens: 10000,
                      }
                    }
                  : options?.onPayload,
              maxRetries: 0,
              maxTokens: 10000,
              fetch: async (url, opts) => {
                if (sent || signal.aborted) throw Error()
                sent = true
                const response = await fetch(url, {
                  ...opts,
                  redirect: 'error',
                })
                httpStatus = response.status
                return response
              },
            },
          )
        },
      })
      const cancel = () => agent.abort()
      signal.addEventListener('abort', cancel)
      try {
        await agent.prompt(prompt)
        signal.throwIfAborted()
        const m = agent.state.messages.at(-1)
        if (
          m?.role !== 'assistant' ||
          m.stopReason !== 'stop' ||
          m.content.some((x) => x.type === 'toolCall')
        )
          throw Error(
            httpStatus && httpStatus >= 400
              ? 'HTTP ' + httpStatus
              : '生成未完成',
          )
        const html = m.content
          .filter((x) => x.type === 'text')
          .map((x) => x.text)
          .join('')
          .trim()
          .replace(/^\x60{3}html\s*|\x60{3}$/gi, '')
          .trim()
        if (html.includes(apiKey)) throw Error('生成内容异常')
        return html
      } finally {
        signal.removeEventListener('abort', cancel)
      }
    },
  }
}
