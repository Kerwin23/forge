import { useEffect, useRef, useState } from 'react'
import { slide, spawn } from './board.js'
import './game.css'

const arrows = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']
const storageKey = 'forge.merge.v1'

function start(best = 0) {
  return { board: spawn(spawn(Array(16).fill(0))), score: 0, best }
}

function load() {
  try {
    const { board, score, best } = JSON.parse(
      localStorage.getItem(storageKey) || '{}',
    )
    if (
      Array.isArray(board) &&
      board.length === 16 &&
      board.every((n) => Number.isSafeInteger(n) && n >= 0) &&
      board.some(Boolean) &&
      Number.isSafeInteger(score) &&
      Number.isSafeInteger(best)
    ) {
      return { board, score, best }
    }
  } catch {
    /* Storage may be unavailable when opened from disk. */
  }
  return start()
}

export default function Game() {
  const [game, setGame] = useState(load)
  const current = useRef(game)
  const touch = useRef(null)
  const over = arrows.every((key) => !slide(game.board, key).moved)

  function save(next) {
    current.current = next
    setGame(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* Keep playing in memory. */
    }
  }

  function move(key) {
    const previous = current.current
    const result = slide(previous.board, key)
    if (!result.moved) return
    const score = previous.score + result.points
    save({
      board: spawn(result.board),
      score,
      best: Math.max(previous.best, score),
    })
  }

  useEffect(() => {
    function onKey(event) {
      if (
        !arrows.includes(event.key) ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return
      event.preventDefault()
      move(event.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function swipe(event) {
    if (!touch.current) return
    const dx = event.clientX - touch.current.x
    const dy = event.clientY - touch.current.y
    touch.current = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return
    move(
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'ArrowRight'
          : 'ArrowLeft'
        : dy > 0
          ? 'ArrowDown'
          : 'ArrowUp',
    )
  }

  return (
    <section className="game">
      <div className="scores">
        <span>
          得分 <b>{game.score}</b>
        </span>
        <span>
          最佳 <b>{game.best}</b>
        </span>
        <button onClick={() => save(start(game.best))}>重新开始</button>
      </div>
      <div
        className="board"
        aria-label="数字棋盘"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          touch.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerCancel={() => {
          touch.current = null
        }}
        onPointerUp={swipe}
      >
        {game.board.map((n, index) => (
          <div
            key={index}
            className="tile"
            data-cell={index}
            data-value={n}
            style={{ '--level': n ? Math.log2(n) : 0 }}
          >
            {n || ''}
          </div>
        ))}
      </div>
      <p role="status">
        {over
          ? '没有可移动的方块了'
          : game.board.some((n) => n >= 2048)
            ? '已达成 2048，可以继续挑战'
            : '用方向键或滑动合并相同数字'}
      </p>
      <div className="arrows">
        {arrows.map((key, i) => (
          <button key={key} disabled={over} onClick={() => move(key)}>
            {'←↑↓→'[i]}
          </button>
        ))}
      </div>
    </section>
  )
}
