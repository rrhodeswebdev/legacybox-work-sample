import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Digest, Notification } from '../../domain/state'
import { renderDigest } from '../render/digest-html'

/** `<date>_<customer_id>.html`, with anything but letters, digits, '.', '_' and '-' replaced, so an id can't leave the folder. */
export const digestFileName = (d: Digest): string => `${d.date}_${d.customer_id.replace(/[^A-Za-z0-9._-]/g, '_')}.html`

/** Writes out/notifications.json and one HTML file per digest. An edge: throws if the disk refuses. */
export const writeOutputs = (outDir: string, notifications: readonly Notification[], digests: readonly Digest[]): void => {
  const digestDir = join(outDir, 'digests')
  mkdirSync(digestDir, { recursive: true })
  writeFileSync(join(outDir, 'notifications.json'), `${JSON.stringify(notifications, null, 2)}\n`)
  for (const d of digests) writeFileSync(join(digestDir, digestFileName(d)), renderDigest(d))
}
