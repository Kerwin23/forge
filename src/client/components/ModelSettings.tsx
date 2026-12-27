import { useEffect, useRef, useState } from 'react'
import { Cpu, ShieldCheck, X } from 'lucide-react'
import { providers } from '../../shared/models.ts'
import { saveModel } from '../api.ts'
import type { Workbench } from '../hooks/useWorkbench.ts'

export function ModelSettings({
  workbench,
}: {
  workbench: Pick<
    Workbench,
    'catalog' | 'setModelOpen' | 'applyModel' | 'project'
  >
}) {
  const {
    catalog: { personal, shared },
    setModelOpen,
    applyModel,
    project,
  } = workbench
  const dialog = useRef<HTMLDialogElement>(null)
  const secret = useRef<HTMLInputElement>(null)
  const [provider, setProvider] = useState(
    providers.find((item) => item.id === personal?.provider) ?? providers[0],
  )
  const [model, setModel] = useState(personal?.model ?? provider.models[0])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  async function submit(remove = false) {
    if (saving || !secret.current) return
    const settings = remove
      ? undefined
      : {
          provider: provider.id,
          model: model.trim(),
          key: secret.current.value.trim(),
        }
    secret.current.value = ''
    setError('')
    setSaving(true)
    try {
      applyModel(await saveModel(personal?.version, settings))
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : '无法确认保存结果，请刷新后查看当前设置',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="model-dialog"
      aria-labelledby="model-title"
      onCancel={(event) =>
        saving ? event.preventDefault() : setModelOpen(false)
      }
    >
      <div className="model-heading">
        <Cpu />
        <h2 id="model-title">配置模型</h2>
        <span className="grow" />
        <button
          aria-label="关闭"
          disabled={saving}
          onClick={() => setModelOpen(false)}
        >
          <X />
        </button>
      </div>
      <p className="model-current">
        {personal ? (
          <>
            个人模型 · <strong>{personal.model}</strong> ·{' '}
            {new Date(personal.expires).toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            到期
          </>
        ) : shared ? (
          '正在使用站点模型。配置后将优先使用你的个人额度。'
        ) : (
          '站点未配置默认模型。可为当前浏览器接入个人模型。'
        )}
        {project?.offline && (
          <span>当前项目仍是离线示例。请回首页新建模型项目。</span>
        )}
      </p>
      <form
        autoComplete="off"
        method="post"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <fieldset disabled={saving || !window.isSecureContext}>
          <label>
            服务商
            <select
              value={provider.id}
              onChange={(event) => {
                const next = providers.find(
                  (item) => item.id === event.target.value,
                )!
                if (secret.current) secret.current.value = ''
                setProvider(next)
                setModel(next.models[0])
                setError('')
              }}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="model-url">{provider.url}</div>
          <label>
            模型 ID
            <input
              required
              maxLength={100}
              spellCheck={false}
              list="model-options"
              value={model}
              onChange={(event) => setModel(event.target.value)}
            />
          </label>
          <datalist id="model-options">
            {provider.models.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
          <label>
            API Key
            <input
              ref={secret}
              required
              type="password"
              minLength={8}
              maxLength={1024}
              autoComplete="off"
              placeholder={
                personal ? '更换配置需重新输入密钥' : '请输入标准 API 密钥'
              }
            />
          </label>
        </fieldset>
        <div className="model-privacy">
          <ShieldCheck />
          <span>
            密钥将发送到本站服务器，仅在内存中保留 2
            小时。请仅在可信站点使用。保存不调用模型，构建时才会发送需求和已有源码，可能产生费用。
          </span>
        </div>
        {(!window.isSecureContext || error) && (
          <p role="alert" className="error">
            {!window.isSecureContext
              ? '请通过 HTTPS 或 localhost 访问后再配置。'
              : error}
          </p>
        )}
        <div className="model-buttons">
          {personal && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void submit(true)}
            >
              {shared ? '移除并使用站点模型' : '移除个人配置'}
            </button>
          )}
          <span className="grow" />
          <button
            type="submit"
            disabled={saving || !window.isSecureContext}
            className="go"
          >
            {saving ? '处理中…' : '保存并使用'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
