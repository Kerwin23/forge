import { useEffect, useState } from 'react'
import { key, snapshot } from '../preview/storage.ts'

export const lockError =
  '浏览器无法锁定项目，请使用支持 Web Locks 的浏览器通过 HTTPS 或 localhost 访问'

export function useProjectLock(
  projectId: string | undefined,
  warn: (message: string) => void,
) {
  const [lockedId, lock] = useState('')
  useEffect(() => {
    lock('')
    if (!projectId) return
    if (!navigator.locks) {
      warn(lockError)
      return
    }
    let release = () => {},
      closed = false
    navigator.locks
      .request(key(projectId), { ifAvailable: true }, async (l) => {
        if (closed) return
        if (!l) {
          warn('项目已在其他标签页打开，请关闭后刷新')
          return
        }
        snapshot(projectId)
        lock(projectId)
        await new Promise<void>((done) => (release = done))
      })
      .catch((e) => {
        if (!closed) warn(e.message)
      })
    return () => {
      closed = true
      release()
    }
  }, [projectId, warn])

  return !!projectId && lockedId === projectId
}
