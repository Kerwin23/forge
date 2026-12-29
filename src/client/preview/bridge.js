// Runs inside the opaque-origin frame, before the app.
function boot(seed, probe, token) {
  const data = new Map(Object.entries(seed))
  const persisted = new Map(data)
  const send = (type, value) => parent.postMessage({ token, type, value }, '*')
  // Startup writes affect the running app but must not be swept into a later user edit.
  let interactive = false
  for (const event of ['pointerdown', 'keydown', 'input', 'click'])
    addEventListener(
      event,
      (e) => {
        if (e.isTrusted) interactive = true
      },
      true,
    )
  const write = (method, ...args) => {
    data[method](...args)
    if (!interactive || probe) return
    persisted[method](...args)
    send('write', Object.fromEntries(persisted))
  }
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: (k) => data.get(String(k)) ?? null,
      setItem: (k, v) => write('set', String(k), String(v)),
      removeItem: (k) => write('delete', String(k)),
      clear: () => write('clear'),
      get length() {
        return data.size
      },
      key: (i) => [...data.keys()][i] ?? null,
    },
  })
  let error = false
  addEventListener('error', () => {
    error = true
    send('error')
  })
  addEventListener('unhandledrejection', () => {
    error = true
    send('error')
  })
  if (!probe) return
  const $ = (s) => document.querySelector(s)
  const visible = (e) =>
    e &&
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    e.getBoundingClientRect().width > 0 &&
    e.getBoundingClientRect().height > 0
  const storedRows = () => {
    try {
      return JSON.parse(data.get('tasks') ?? '[]').map((t) => [t.text, t.done])
    } catch {
      return null
    }
  }
  const snap = () => {
    const rows = [...document.querySelectorAll('.row')]
      .filter(visible)
      .map((e) => {
        const box = e.querySelector('[type=checkbox]'),
          label = e.querySelector('.label')
        return [
          visible(label) ? label.textContent : null,
          visible(box) ? box.checked : null,
        ]
      })
    const count = rows.filter(([, done]) => !done).length
    const left = $('#left')
    const filter = $('input#filter[type=checkbox]')
    return {
      rows,
      stored: storedRows(),
      filter: visible(filter) ? filter.checked : null,
      left: visible(left) ? left.innerText === String(count) : null,
    }
  }
  const wait = () => new Promise((r) => setTimeout(r, 60))
  addEventListener('load', async () => {
    await wait()
    const result = { loaded: !!document.body.innerText.trim() && !error }
    try {
      if (probe.kind === '2048' && probe.reopen) {
        const cells = [...document.querySelectorAll('.board [data-cell]')]
        const position = () =>
          cells.findIndex((cell) => cell.textContent === '16')
        if (cells.length !== 16 || !cells.every(visible) || position() !== 4)
          throw Error()
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            code: 'ArrowDown',
            bubbles: true,
            cancelable: true,
          }),
        )
        await wait()
        result.correct = position() === 12 && cells[4].textContent !== '16'
      }
      if (probe.kind === 'calc') {
        const display = () => {
          const d = $('#display')
          if (visible(d)) return d.value ?? d.innerText
        }
        const initial = display()
        let changed = false
        for (const k of '2+3=') {
          const button = [...document.querySelectorAll('button')].find(
            (b) => visible(b) && !b.disabled && b.innerText === k,
          )
          if (!button) throw Error()
          button.click()
          await wait()
          if (display() !== initial) changed = true
        }
        const answer = display()
        if (answer !== undefined) result.correct = changed && answer === '5'
      }
      if (probe.kind === 'todo') {
        result.before = snap()
        if (!probe.reopen) {
          if (probe.filter) {
            if (result.before.filter == null) throw Error()
            $('#filter').click()
            await wait()
            result.on = snap()
            $('#filter').click()
            await wait()
            result.off = snap()
          }
          const add = async (text) => {
            if (
              !visible($('#task')) ||
              $('#task').disabled ||
              $('#task').readOnly
            )
              throw Error()
            // Bypass React's instance setter so controlled inputs see a change.
            const setter = Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              'value',
            ).set
            setter.call($('#task'), text)
            $('#task').dispatchEvent(new Event('input', { bubbles: true }))
            await wait()
            if (!visible($('#add')) || $('#add').disabled) throw Error()
            $('#add').click()
            await wait()
          }
          await add(probe.sample)
          result.add = snap()
          const row = (text = probe.sample) =>
            [...document.querySelectorAll('.row')].find(
              (e) => e.querySelector('.label')?.textContent === text,
            )
          // A shared checkbox variable can appear to work on the last row only.
          const other = probe.sample + 'B'
          await add(other)
          result.pair = snap()
          row().querySelector('input[type=checkbox]').click()
          await wait()
          result.pairTick = snap()
          result.saved = Object.fromEntries(data)
          const remove = (text) => {
            const del = row(text).querySelector('.del')
            if (!visible(del) || del.disabled) throw Error()
            del.click()
          }
          remove(other)
          await wait()
          result.tick = snap()
          remove(probe.sample)
          await wait()
          result.deleted = snap()
          result.afterDelete = Object.fromEntries(data)
        }
      }
    } catch {
      result.incomplete = true
    }
    send('result', result)
  })
}
