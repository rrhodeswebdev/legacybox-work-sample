import { close, ingest } from '../application/ingest'
import { loadConfig } from '../config'
import { readEventsFile } from '../infrastructure/files/events-file'
import { writeOutputs } from '../infrastructure/files/write-output'
import { createMemoryStore } from '../infrastructure/memory/store'

/** npm run replay [events.json]: runs the whole feed through the rules and writes out/. */
const main = (): void => {
  const config = loadConfig(process.env)
  const path = process.argv[2] ?? config.dataPath
  const store = createMemoryStore()
  const run = ingest(store)(readEventsFile(path))
  const last = close(store)()
  const { notifications, digests } = store.load()
  writeOutputs(config.outDir, notifications, digests)

  console.log(`${notifications.length} notifications, ${digests.length} digests`)
  console.log(`wrote ${config.outDir}/notifications.json and ${config.outDir}/digests/`)
  for (const w of [...run.warnings, ...last.warnings]) console.log(`warning: ${w}`)
}

try {
  main()
} catch (err) {
  console.error(`replay failed: ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
}
