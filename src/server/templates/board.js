// Cells are stored in row-major order. Read and write each line in the
// same order, starting at the edge the tiles are moving towards.
export function slide(board, direction) {
  const vertical = direction === 'ArrowUp' || direction === 'ArrowDown'
  const reverse = direction === 'ArrowRight' || direction === 'ArrowDown'
  const next = Array(16).fill(0)
  let points = 0
  for (let line = 0; line < 4; line++) {
    const cells = [0, 1, 2, 3].map((i) => {
      const offset = reverse ? 3 - i : i
      return vertical ? offset * 4 + line : line * 4 + offset
    })
    const values = cells.map((index) => board[index]).filter(Boolean)
    let target = 0
    for (let i = 0; i < values.length; i++) {
      let value = values[i]
      if (value === values[i + 1]) {
        value *= 2
        points += value
        i++
      }
      next[cells[target++]] = value
    }
  }
  return { board: next, points, moved: next.some((n, i) => n !== board[i]) }
}

export function spawn(board) {
  const empty = board.flatMap((n, i) => (n ? [] : [i]))
  if (!empty.length) return board
  const index = empty[Math.floor(Math.random() * empty.length)]
  return board.with(index, Math.random() < 0.9 ? 2 : 4)
}
