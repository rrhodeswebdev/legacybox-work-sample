import { readFileSync } from 'node:fs'

/** Reads the raw event feed. An edge: throws if the file is unreadable or not a JSON array. */
export const readEventsFile = (path: string): readonly unknown[] => {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(parsed)) throw new Error(`${path}: expected a JSON array of events`)
  return parsed
}
