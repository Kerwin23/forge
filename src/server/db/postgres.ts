import { Pool, type QueryResult, type QueryResultRow } from 'pg'
import type { Project } from '../../shared/domain.ts'
import { StoreUnavailable, type ProjectStore } from './projects.ts'

// A single batch runs in one implicit transaction. Serialize first-time setup
// when two instances start against the same empty database.
const schema = `
  SELECT pg_advisory_xact_lock(621847, 1);
  CREATE TABLE IF NOT EXISTS forge_projects (
    id uuid PRIMARY KEY,
    owner uuid NOT NULL,
    document jsonb NOT NULL,
    revision bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
  );
  CREATE INDEX IF NOT EXISTS forge_projects_owner_time
    ON forge_projects (owner, updated_at DESC);
  CREATE INDEX IF NOT EXISTS forge_projects_owner_build
    ON forge_projects (owner, (document->>'buildId'));
  CREATE TABLE IF NOT EXISTS forge_daily_quota (
    day date PRIMARY KEY,
    total bigint NOT NULL,
    visitors jsonb NOT NULL
  );`

// The daily row serializes competing reservations, including across pools.
// A rejected round changes neither counter. No lock spans a model request.
const reserve = `
  INSERT INTO forge_daily_quota AS q (day, total, visitors)
  VALUES ($1, $3::bigint, jsonb_build_object($2::text, $3::bigint))
  ON CONFLICT (day) DO UPDATE SET
    total = q.total + EXCLUDED.total,
    visitors = jsonb_set(q.visitors, ARRAY[$2::text],
      to_jsonb(COALESCE((q.visitors->>$2::text)::bigint, 0) + EXCLUDED.total))
  WHERE q.total + EXCLUDED.total <= $4
    AND COALESCE((q.visitors->>$2::text)::bigint, 0) + EXCLUDED.total <= $5`

export async function openPostgres(
  connectionString: string,
): Promise<ProjectStore> {
  const url = URL.parse(connectionString)
  if (!url?.hostname || !['postgres:', 'postgresql:'].includes(url.protocol))
    throw new Error('请检查 DATABASE_URL 的 PostgreSQL 连接格式')
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    url.searchParams.set('sslmode', 'verify-full')

  const pool = new Pool({
    connectionString: url.href,
    enableChannelBinding: true,
    max: 5,
    connectionTimeoutMillis: 12000,
    query_timeout: 15000,
    idleTimeoutMillis: 30000,
  })
  pool.on('error', () => console.warn('PostgreSQL 空闲连接已断开'))
  try {
    await pool.query(schema)
  } catch {
    await pool.end()
    throw new Error(
      'PostgreSQL 初始化失败，请检查 DATABASE_URL、网络及建表权限',
    )
  }

  async function query<T extends QueryResultRow>(
    sql: string,
    params: unknown[],
    read = false,
  ): Promise<QueryResult<T>> {
    try {
      return await pool.query<T>(sql, params)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? ''
      // A pooled socket can close on the first query after a database restart.
      // Never replay a write: its commit might already have succeeded.
      if (read && /^(57P0[12]|08...|ECONNRESET|EPIPE)$/.test(code))
        return query<T>(sql, params, false)
      console.warn(
        'PostgreSQL 请求失败',
        /^[A-Z0-9_]{3,20}$/.test(code) ? code : '',
      )
      throw new StoreUnavailable()
    }
  }
  return {
    storage: 'postgresql',
    close: () => pool.end(),
    async list(owner) {
      const result = await query<Pick<Project, 'id' | 'title'>>(
        `SELECT id, document->>'title' AS title FROM forge_projects
         WHERE owner = $1 ORDER BY updated_at DESC`,
        [owner],
        true,
      )
      return result.rows
    },
    async recover(owner, buildId) {
      const result = await query<{ document: Project }>(
        `SELECT document FROM forge_projects
         WHERE owner = $1 AND document->>'buildId' = $2`,
        [owner, buildId],
        true,
      )
      return result.rows[0]?.document
    },
    async load(owner, id) {
      const result = await query<{ project: Project; snapshot: string }>(
        `SELECT document AS project, revision::text AS snapshot FROM forge_projects
         WHERE owner = $1 AND id = $2`,
        [owner, id],
        true,
      )
      return result.rows[0]
    },
    async save(owner, project, snapshot) {
      const params = [owner, project.id, JSON.stringify(project)]
      const result =
        snapshot === undefined
          ? await query(
              `INSERT INTO forge_projects (owner, id, document) VALUES ($1, $2, $3)
             ON CONFLICT (id) DO NOTHING`,
              params,
            )
          : await query(
              `UPDATE forge_projects SET document = $3, revision = revision + 1,
               updated_at = clock_timestamp()
             WHERE owner = $1 AND id = $2 AND revision = $4`,
              [...params, snapshot],
            )
      return result.rowCount === 1
    },
    async reserveQuota(owner, size, { daily, user }) {
      if (size > daily || size > user) return false
      const day = new Date().toISOString().slice(0, 10)
      const result = await query(reserve, [day, owner, size, daily, user])
      return result.rowCount === 1
    },
  }
}
