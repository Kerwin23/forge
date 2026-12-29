import bridge from './bridge.js?raw'
import type { Check, Run } from '../../shared/domain.ts'
import type { Data } from './storage.ts'

type Subject = Pick<Run, 'html' | 'kind' | 'filter' | 'manual'>

type Row = [string, boolean]
type ObservedRow = [string | null, boolean | null]
type Snapshot = {
  rows: ObservedRow[]
  stored: Row[] | null
  filter: boolean | null
  left: boolean | null
}
// The frame can stop after any step. Missing evidence must remain unverified.
type Observation = {
  loaded?: boolean
  correct?: boolean
  saved?: Data
  afterDelete?: Data
} & Partial<
  Record<
    'before' | 'on' | 'off' | 'pair' | 'pairTick' | 'add' | 'tick' | 'deleted',
    Snapshot
  >
>

export function frame(
  html: string,
  data: Data,
  token: string,
  probe: unknown = null,
) {
  const start = html.match(
    /^(?:\s*<!doctype\s+html>)?\s*<html(?=\s|>)(?:[^<>"']|"[^"]*"|'[^']*')*>/i,
  )?.[0]
  if (!start) return ''
  // Parse as JSON so even a localStorage key named "__proto__" round-trips.
  const args = JSON.stringify(JSON.stringify([data, probe, token])).replaceAll(
    '<',
    '\\u003c',
  )
  const guard = `<meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'"><script>(()=>{document.currentScript.remove();\n${bridge}\nboot(...JSON.parse(${args}))})()</script>`
  return start + guard + html.slice(start.length)
}
function observe(
  r: Subject,
  data: Data,
  sample: string,
  signal: AbortSignal,
  reopen = false,
): Promise<Observation> {
  signal.throwIfAborted()
  return new Promise((resolve) => {
    const el = document.createElement('iframe'),
      token = crypto.randomUUID()
    el.sandbox.add('allow-scripts', 'allow-forms')
    el.style.cssText = 'position:fixed;left:-5000px;width:900px;height:720px'
    const timer = setTimeout(() => end({}), 4000)
    const cancel = () => end({})
    signal.addEventListener('abort', cancel, { once: true })
    function end(value: Observation) {
      signal.removeEventListener('abort', cancel)
      clearTimeout(timer)
      window.removeEventListener('message', receive)
      el.remove()
      resolve(value)
    }
    function receive(e: MessageEvent) {
      if (e.source !== el.contentWindow || e.data?.token !== token) return
      if (e.data.type === 'error') end({ loaded: false })
      if (e.data.type === 'result') end(e.data.value)
    }
    window.addEventListener('message', receive)
    const src = frame(r.html, data, token, {
      kind: r.kind,
      filter: r.filter,
      sample,
      reopen,
    })
    if (!src) return end({ loaded: false })
    el.srcdoc = src
    document.body.append(el)
  })
}

function sameRows(actual: ObservedRow[] | null, expected: ObservedRow[]) {
  const sorted = (rows: ObservedRow[]) =>
    JSON.stringify(rows.map((x) => JSON.stringify(x)).sort())
  return Array.isArray(actual) && sorted(actual) === sorted(expected)
}
function matches(s: Snapshot | undefined, rows: Row[], stored = rows) {
  return (
    s && s.left === true && sameRows(s.rows, rows) && sameRows(s.stored, stored)
  )
}
function filtered(o: Observation, rows: Row[]) {
  return (
    o.off &&
    o.before?.filter === false &&
    o.on?.filter === true &&
    o.off.filter === false &&
    matches(o.before, rows) &&
    matches(
      o.on,
      rows.filter((x) => !x[1]),
      rows,
    ) &&
    matches(o.off, rows)
  )
}
export async function verify(
  r: Subject,
  data: Data,
  sample: string,
  signal: AbortSignal,
): Promise<Check[]> {
  const checks: Check[] = []
  function check(
    name: string,
    expected: string,
    pass: boolean | undefined,
    actual: string,
  ) {
    checks.push({
      name,
      expected,
      actual,
      status: pass === undefined ? '未验证' : pass ? '通过' : '失败',
    })
  }
  const rows: Row[] =
    r.kind === 'todo'
      ? JSON.parse(data.tasks ?? '[]').map(
          (t: { text: string; done: boolean }) => [t.text, t.done],
        )
      : []
  const o = await observe(r, data, sample, signal)
  check(
    '页面加载',
    '出现文字且未捕获脚本异常',
    o.loaded,
    o.loaded ? '已显示' : o.loaded === false ? '空白或脚本异常' : '等待超时',
  )
  // Reports go to the server. Never include app-controlled text or storage values.
  const describe = (s: Snapshot | undefined, stored?: Row[]) => {
    if (!s) return '未取得控件'
    const left =
      s.left === true
        ? s.rows.filter((x) => !x[1]).length
        : s.left === null
          ? '未知'
          : '显示异常'
    return `${s.rows.length} 条，剩余 ${left}${sameRows(s.stored, stored ?? s.rows) ? '' : '，存储不符'}`
  }
  if (r.kind === 'todo') {
    const pending = rows.filter((x) => !x[1])
    check(
      '清单与勾选状态',
      `${rows.length} 条，剩余 ${pending.length}，逐条匹配`,
      matches(o.before, rows),
      describe(o.before) +
        (o.before && !matches(o.before, rows) ? '，与基线不符' : ''),
    )
    if (r.filter) {
      let f = o,
        fixture = rows
      if (!pending.length || pending.length === rows.length) {
        fixture = [
          [sample, true],
          [sample + 'B', false],
        ]
        f = await observe(
          r,
          {
            ...data,
            tasks: JSON.stringify(
              fixture.map(([text, done], id) => ({
                id: String(id),
                text,
                done,
              })),
            ),
          },
          sample + 'C',
          signal,
        )
      }
      check(
        '仅看未完成' + (f === o ? '' : ' · 合成副本'),
        '只显示未完成，关闭恢复全部',
        filtered(o, rows) && (f === o || filtered(f, fixture)),
        '开 ' + describe(f.on, fixture) + ' / 关 ' + describe(f.off),
      )
    }
    const tick: Row[] = [...rows, [sample, true]]
    const other: Row = [sample + 'B', false]
    check(
      '两条事项独立勾选',
      '加入两条后勾选先添加的一条，另一条仍未完成',
      o.pairTick &&
        matches(o.pair, [...rows, [sample, false], other]) &&
        matches(o.pairTick, [...tick, other]),
      [o.pair, o.pairTick].map((s) => describe(s)).join(' → '),
    )
    check(
      '新增、勾选、删除',
      '新条目状态和剩余数同步，删除后恢复',
      o.deleted &&
        matches(o.add, [...rows, [sample, false]]) &&
        matches(o.tick, tick) &&
        matches(o.deleted, rows),
      [o.add, o.tick, o.deleted].map((s) => describe(s)).join(' → '),
    )
    const reopen = (copy: Data | undefined) =>
      copy && observe(r, copy, sample, signal, true)
    const [re, deleted] = await Promise.all([
      reopen(o.saved),
      reopen(o.afterDelete),
    ])
    check(
      '刷新恢复',
      '勾选后和删除后分别重载，内容与状态均保留',
      matches(re?.before, [...tick, other]) && matches(deleted?.before, rows),
      '勾选后 ' +
        describe(re?.before) +
        ' / 删除后 ' +
        describe(deleted?.before),
    )
  } else if (r.kind === '2048') {
    const board = Array(16).fill(0)
    board[4] = 16 // Distinct from the random 2 or 4 spawned after a move.
    const fixture = {
      ...data,
      'forge.merge.v1': JSON.stringify({ board, score: 0, best: 0 }),
    }
    const down = await observe(r, fixture, sample, signal, true)
    check(
      '向下移动保持原列',
      '第 2 行第 1 列的 16 按 ↓ 后移到第 4 行第 1 列',
      down.correct,
      down.correct === undefined
        ? '无法验证固定棋盘'
        : down.correct
          ? '同列到底'
          : '落点错误',
    )
  } else if (r.kind === 'calc')
    check(
      '加法',
      '2 + 3 = 5',
      o.correct,
      o.correct === undefined
        ? '未取得结果'
        : o.correct
          ? '5'
          : '结果不符或未变化',
    )
  if (r.manual) check('人工验收', r.manual, undefined, '请对照需求试用候选副本')
  return checks
}
