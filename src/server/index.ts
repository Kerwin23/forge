import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from './app.ts'
const {
  DATA_DIR = 'data',
  HOST = '127.0.0.1',
  PORT = '4173',
  FORGE_MODEL,
  FORGE_URL,
  FORGE_KEY,
  FORGE_ENABLE,
} = process.env
mkdirSync(DATA_DIR, { recursive: true })
const engine =
  FORGE_ENABLE === '1' && FORGE_MODEL && FORGE_URL && FORGE_KEY
    ? (await import('./agents/pi-adapter.ts')).adapter(FORGE_URL, FORGE_MODEL, FORGE_KEY)
    : undefined
console.log(
  await app(join(DATA_DIR, 'forge.sqlite'), engine).listen({
    host: HOST,
    port: Number(PORT),
  }),
)
