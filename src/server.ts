import { serve } from '@hono/node-server'
import { loadConfig } from './config'
import { createApp } from './http/app'
import { createMemoryStore } from './infrastructure/memory/store'

/** npm run dev: the API on PORT, state in memory for the life of the process. */
const config = loadConfig(process.env)
const server = serve({ fetch: createApp({ store: createMemoryStore() }).fetch, port: config.port }, info =>
  console.log(`listening on http://localhost:${info.port}`),
)

const shutdown = (signal: string): void => {
  console.log(`${signal}: closing`)
  server.close(err => {
    if (err) console.error(err)
    process.exit(err ? 1 : 0)
  })
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
