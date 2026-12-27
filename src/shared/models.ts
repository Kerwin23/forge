// Only these destinations can receive a visitor's credential.
export const providers = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-5.4', 'glm-5.3-flash'],
  },
  {
    id: 'moonshot',
    name: 'Kimi · 国内',
    url: 'https://api.moonshot.cn/v1',
    models: ['kimi-k3.1-pro'],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    url: 'https://api.openai.com/v1',
    models: ['gpt-4.1-mini'],
  },
]

export type PersonalModel = {
  provider: string
  model: string
  version: string
  expires: number
}

export type ModelStatus = {
  online: boolean
  shared: boolean
  personal?: PersonalModel
}
