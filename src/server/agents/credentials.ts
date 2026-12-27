import { readFileSync, statSync } from 'node:fs'

export function readModelKey(env: NodeJS.ProcessEnv) {
  const key = env.FORGE_KEY?.trim()
  const file = env.FORGE_KEY_FILE?.trim()
  if (!file) return key
  if (key) throw Error('FORGE_KEY 与 FORGE_KEY_FILE 只能设置一项')
  try {
    const stat = statSync(file)
    if (stat.isFile() && stat.size <= 4096) {
      const value = readFileSync(file, 'utf8').trim()
      if (/^[!-~]+$/.test(value) && !value.startsWith('FORGE_KEY='))
        return value
    }
  } catch {
    // Keep the path and the contents out of startup logs.
  }
  throw Error('无法读取 FORGE_KEY_FILE，请检查挂载、读取权限及单行密钥格式')
}
