import { DatabaseSync } from 'node:sqlite'
import type { Project } from '../../shared/domain.ts'

export function openProjectStore(file: string) {
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,owner TEXT,json TEXT,updated INTEGER);
 CREATE INDEX IF NOT EXISTS byOwner ON projects(owner);
 CREATE TABLE IF NOT EXISTS quota(day TEXT,owner TEXT);
 CREATE INDEX IF NOT EXISTS quotaByDay ON quota(day,owner);`)
  // A single write checks both limits and reserves every lane, or none.
  const reserve = db.prepare(`
    WITH lanes(n) AS (VALUES (1), (2))
    INSERT INTO quota(day,owner)
    SELECT $day, $owner FROM lanes
    WHERE n <= $size
      AND (SELECT count(*) FROM quota WHERE day=$day) + $size <= $daily
      AND (SELECT count(*) FROM quota WHERE day=$day AND owner=$owner) + $size <= $user`)

  const list = db.prepare(
    "SELECT id,json_extract(json,'$.title') title FROM projects WHERE owner=? ORDER BY updated DESC",
  )
  const read = db.prepare('SELECT json FROM projects WHERE id=? AND owner=?')
  const recover = db.prepare(
    "SELECT json FROM projects WHERE owner=? AND json_extract(json,'$.buildId')=?",
  )
  const insert = db.prepare('INSERT INTO projects VALUES(?,?,?,?)')
  const update = db.prepare(
    'UPDATE projects SET json=?,updated=? WHERE id=? AND owner=? AND json=?',
  )
  return {
    close: () => db.close(),
    list(owner: string) {
      return list
        .all(owner)
        .map((row) => ({ id: String(row.id), title: String(row.title) }))
    },
    recover(owner: string, buildId: string): Project | undefined {
      const row = recover.get(owner, buildId)
      if (row) return JSON.parse(String(row.json))
    },
    load(owner: string, id: string) {
      const row = read.get(id, owner)
      if (!row) return
      const snapshot = String(row.json)
      const project: Project = JSON.parse(snapshot)
      return { project, snapshot }
    },
    // Match the whole snapshot so a late build cannot overwrite either lane's report.
    save(owner: string, project: Project, snapshot?: string) {
      const json = JSON.stringify(project)
      const result =
        snapshot === undefined
          ? insert.run(project.id, owner, json, Date.now())
          : update.run(json, Date.now(), project.id, owner, snapshot)
      return !!result.changes
    },
    reserveQuota(
      owner: string,
      size: number,
      limits: { daily: number; user: number },
    ) {
      const day = new Date().toISOString().slice(0, 10)
      return !!reserve.run({
        day,
        owner,
        size,
        daily: limits.daily,
        user: limits.user,
      }).changes
    },
  }
}

export type ProjectStore = ReturnType<typeof openProjectStore>
