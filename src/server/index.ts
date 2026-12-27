import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from './app.ts'
import { readModelKey } from './agents/credentials.ts'
const {
  DATA_DIR = 'data',
  DATABASE_URL,
  HOST = '127.0.0.1',
  PORT = '4173',
  FORGE_MODEL,
  FORGE_URL,
  FORGE_ENABLE,
} = process.env
async function openDatabase() {
  if (DATABASE_URL !== undefined) {
    const { openPostgres } = await import('./db/postgres.ts')
    return openPostgres(DATABASE_URL.trim())
  }
  mkdirSync(DATA_DIR, { recursive: true })
  return join(DATA_DIR, 'forge.sqlite')
}
const key = FORGE_ENABLE === '1' ? readModelKey(process.env) : undefined
const engine =
  key && FORGE_MODEL && FORGE_URL
    ? (await import('./agents/pi-adapter.ts')).adapter(
        FORGE_URL,
        FORGE_MODEL,
        key,
      )
    : undefined
console.log(
  await app(await openDatabase(), engine).listen({
    host: HOST,
    port: Number(PORT),
  }),
)
