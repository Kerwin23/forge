import { useState } from 'react'

const initial = { display: '0', fresh: true }

function press({ display, fresh, op, value }, key) {
  if (key === 'C') return initial
  if (/\d/.test(key)) {
    const digits = fresh || display === '0' ? key : display + key
    return { display: digits, fresh: false, op, value }
  }
  let n = Number(display)
  if (op && !fresh) {
    if (op === '+') n = value + n
    if (op === '-') n = value - n
    if (op === '×') n = value * n
    if (op === '÷') n = value / n
  }
  if (!Number.isFinite(n)) return { display: '错误', fresh: true }
  return {
    display: String(n),
    fresh: true,
    op: key === '=' ? null : key,
    value: n,
  }
}

export default function Calculator() {
  const [state, setState] = useState(initial)
  return (
    <>
      <div id="display">{state.display}</div>
      <div id="keys">
        {[...'789÷456×123-C0+='].map((key) => (
          <button
            key={key}
            className={key === '=' ? 'equal' : ''}
            onClick={() => setState(press(state, key))}
          >
            {key}
          </button>
        ))}
      </div>
    </>
  )
}
