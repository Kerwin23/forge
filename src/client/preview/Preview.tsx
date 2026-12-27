import { useEffect, useMemo, useRef } from 'react'
import type { Run } from '../../shared/domain.ts'
import { frame } from './verify.ts'
import { snapshot, saveData, type Baseline } from './storage.ts'

export function Preview({
  r,
  id,
  copy,
  warn,
}: {
  r: Run
  id: string
  copy: boolean
  warn: (s: string) => void
}) {
  const el = useRef<HTMLIFrameElement>(null)
  const src = useMemo(() => {
    try {
      const { raw, data, revision } = snapshot(id)
      const token = crypto.randomUUID()
      return { token, html: frame(r.html, data, token), raw, revision }
    } catch {
      return null
    }
  }, [r.id, id])
  useEffect(() => {
    if (!src) return
    const { token } = src

    let baseline: Baseline = src
    function handle(e: MessageEvent) {
      if (e.source !== el.current?.contentWindow || e.data?.token !== token)
        return
      if (e.data.type === 'error') warn('预览出现脚本异常')
      if (!copy && e.data.type === 'write') {
        try {
          const next = saveData(id, e.data.value, baseline)
          if (!next) return warn('原版数据已变化，未保存本次操作，请重载预览')
          baseline = next
        } catch {
          warn('预览数据过大或浏览器存储不足，数据未能完整保存')
        }
      }
    }
    window.addEventListener('message', handle)
    return () => window.removeEventListener('message', handle)
  }, [src, copy, id, warn])
  if (!src) return <p>无法读取项目数据，已暂停预览和写入</p>
  return (
    <iframe
      title={r.lane && copy ? '方案 ' + r.lane + ' 预览' : '应用预览'}
      ref={el}
      sandbox="allow-scripts allow-forms"
      srcDoc={src.html}
    />
  )
}
