import { useState } from 'react'

export default function Todo({ filter, near }) {
  const [tasks, setTasks] = useState(() =>
    JSON.parse(localStorage.getItem('tasks') || '[]'),
  )
  const [onlyPending, setOnlyPending] = useState(false)
  function save(next) {
    localStorage.setItem('tasks', JSON.stringify(next))
    setTasks(next)
  }
  function add(event) {
    event.preventDefault()
    const input = event.currentTarget.elements.task
    const text = input.value.trim()
    if (text) save([...tasks, { id: crypto.randomUUID(), text, done: false }])
    input.value = ''
  }
  const toggle = filter && (
    <label>
      <input
        type="checkbox"
        id="filter"
        checked={onlyPending}
        onChange={(e) => setOnlyPending(e.target.checked)}
      />
      仅看未完成
    </label>
  )
  return (
    <>
      <form onSubmit={add}>
        <input id="task" name="task" placeholder="添加一件小事" required />
        <button id="add">添加</button>
      </form>
      {near && toggle && <div className="toolbar">{toggle}</div>}
      <section>
        {!tasks.length && (
          <div className="empty">还没有事项，写下第一件小事吧</div>
        )}
        {tasks
          .filter((t) => !onlyPending || !t.done)
          .map((task) => (
            <div className="row" key={task.id}>
              <input
                type="checkbox"
                checked={task.done}
                onChange={(e) =>
                  save(
                    tasks.map((t) =>
                      t === task ? { ...t, done: e.target.checked } : t,
                    ),
                  )
                }
              />
              <span className="label">{task.text}</span>
              <button
                className="del"
                onClick={() => save(tasks.filter((t) => t !== task))}
              >
                删除
              </button>
            </div>
          ))}
      </section>
      <footer>
        <span>
          还剩 <b id="left">{tasks.filter((t) => !t.done).length}</b> 项
        </span>
        {!near && toggle}
      </footer>
    </>
  )
}
