import { strToU8, zipSync } from 'fflate'
import { useState } from 'react'
import {
  Code2,
  Columns2,
  Download,
  Maximize2,
  Monitor,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import {
  roundId,
  rounds,
  direction,
  pending,
  type Run,
  type SourceFiles,
} from '../../shared/domain.ts'
import { Preview } from '../preview/Preview.tsx'
import { Result, total } from './RunStatus.tsx'
import type { WorkspaceProps } from '../hooks/useWorkbench.ts'

function projectZip(files: SourceFiles) {
  const entries = Object.entries(files).map(([path, code]) => [
    path,
    strToU8(code),
  ])
  const bytes = zipSync(Object.fromEntries(entries))
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
}

function download(r: Run, files?: SourceFiles) {
  const a = document.createElement('a')
  const blob = files
    ? projectZip(files)
    : new Blob([r.html], { type: 'text/html' })
  a.href = URL.createObjectURL(blob)
  a.download =
    'forge-' +
    (r.lane ? r.lane + '-' : '') +
    r.id.slice(0, 6) +
    (files ? '.zip' : '.html')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Downloads({ run }: { run: Run }) {
  const files = run.files
  return (
    <>
      {files && (
        <button
          aria-label="下载 React 工程 ZIP"
          onClick={() => download(run, files)}
        >
          <Download />
          工程 ZIP
        </button>
      )}
      <button
        title={
          run.lane
            ? '下载方案 ' + run.lane + ' 的 HTML'
            : '下载 HTML，不含预览数据'
        }
        onClick={() => download(run)}
      >
        {files ? 'HTML' : <Download />}
      </button>
    </>
  )
}

function Source({ run }: { run: Run }) {
  const [path, setPath] = useState('src/App.jsx')
  const files = run.files
  if (!files) return <pre>{run.html}</pre>
  return (
    <>
      <div className="source-bar">
        <select
          aria-label="源码文件"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        >
          {Object.keys(files)
            .sort()
            .map((name) => (
              <option key={name}>{name}</option>
            ))}
        </select>
      </div>
      <pre>{files[path]}</pre>
    </>
  )
}

export function Canvas({
  project,
  view,
  select,
  disabled,
  adopt,
  warn,
  locked,
  code,
  source,
}: WorkspaceProps & {
  warn: (msg: string) => void
  locked: boolean
  source: (value: boolean) => void
}) {
  const [focus, expand] = useState('')
  const [revision, reload] = useState(0)
  const history = rounds(project)
  const stable = project.runs.find((r) => r.id === project.stable)
  const copy = !!view
  const group =
    history.find((g) => roundId(g[0]) === view) ?? (stable ? [stable] : [])
  const version = history.findIndex((g) => g.includes(group[0])) + 1
  const race = group.length === 2
  const current = version === history.length
  const picking = race && current && !group.some((r) => r.state === '已采用')
  const label =
    'V' + version + (stable?.lane && !copy ? ' · ' + stable.lane : '')
  const show = (r: Run) => !focus || focus === r.id
  return (
    <section className={'canvas' + (race ? ' arena' : '')}>
      <div className="bar">
        <button className={!code ? 'active' : ''} onClick={() => source(false)}>
          <Monitor />
          预览
        </button>
        <button className={code ? 'active' : ''} onClick={() => source(true)}>
          <Code2 />
          源码
        </button>
        <span className="grow" />
        {group.length > 0 && (
          <>
            <span className="version">
              {label} · {copy ? '副本，不保存' : '稳定版'}
            </span>
            {race && focus && (
              <button onClick={() => expand('')}>
                <Columns2 />
                并排
              </button>
            )}
            {race && stable && (
              <button disabled={disabled} onClick={() => select('')}>
                稳定版
              </button>
            )}
            <button title="重载" onClick={() => reload(revision + 1)}>
              <RefreshCw />
            </button>
            {!race && group[0].html && <Downloads run={group[0]} />}
          </>
        )}
      </div>
      {!locked || !group.length ? (
        <p>暂无可用预览</p>
      ) : (
        <div className={'panels' + (race && !focus ? ' split' : '')}>
          {group.map((r) => (
            <section className="panel" key={r.id} hidden={!show(r)}>
              {race && (
                <div className="lane-head">
                  <b className="lane">{r.lane}</b>
                  <strong>{direction(r.lane!, !!r.base)}</strong>
                  <span className="grow" />
                  {r.html && <Downloads run={r} />}
                  <button
                    title={focus ? '并排对比' : '放大方案 ' + r.lane}
                    onClick={() => expand(focus ? '' : r.id)}
                  >
                    {focus ? <Columns2 /> : <Maximize2 />}
                  </button>
                </div>
              )}
              {r.html ? (
                <>
                  <div hidden={code} className="preview">
                    <Preview
                      key={r.id + revision + copy}
                      r={r}
                      id={project.id}
                      copy={copy}
                      warn={warn}
                    />
                  </div>
                  {code && <Source run={r} />}
                </>
              ) : (
                <div className="empty">
                  <TriangleAlert />
                  {r.state}
                  <small>未生成可用的应用</small>
                </div>
              )}
              {race && (
                <div className="lane-foot">
                  <div>
                    <Result r={r} />
                    {!!r.checks.length && <small>{total(r.checks)} 通过</small>}
                  </div>
                  <span className="grow" />
                  {picking && pending(r) && (
                    <button
                      className="go"
                      disabled={disabled || code}
                      onClick={() => adopt(r)}
                    >
                      {r.manual ? '确认并采用 ' : '采用方案 '}
                      {r.lane}
                    </button>
                  )}
                  {r.id === project.stable && <strong>当前稳定版</strong>}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {picking && group.some(pending) && (
        <div className="notice">
          请试用两个副本，核对左侧验收项后选择。试用数据不写回稳定版。
        </div>
      )}
    </section>
  )
}
