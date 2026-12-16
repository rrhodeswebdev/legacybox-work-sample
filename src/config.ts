export interface Config {
  readonly port: number
  readonly dataPath: string
  readonly outDir: string
}

const portFrom = (raw: string | undefined): number => {
  if (raw === undefined || raw === '') return 3000
  const port = Number(raw)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT must be a whole number from 1 to 65535, got "${raw}"`)
  return port
}

/** Settings from the environment, with defaults. An edge: throws on a bad PORT so startup fails loudly. */
export const loadConfig = (env: Readonly<Record<string, string | undefined>>): Config => ({
  port: portFrom(env['PORT']),
  dataPath: env['DATA_PATH'] || 'data/events.json',
  outDir: env['OUT_DIR'] || 'out',
})
