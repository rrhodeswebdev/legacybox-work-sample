import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { close, digestFor, ingest, notificationsFor } from '../../src/application/ingest'
import { loadConfig } from '../../src/config'
import { readEventsFile } from '../../src/infrastructure/files/events-file'
import { digestFileName, writeOutputs } from '../../src/infrastructure/files/write-output'
import { createMemoryStore } from '../../src/infrastructure/memory/store'

const raws = readEventsFile('data/events.json')

describe('ingest', () => {
  test('ingest in two batches equals ingest in one', () => {
    const a = createMemoryStore()
    ingest(a)(raws)
    close(a)()
    const b = createMemoryStore()
    ingest(b)(raws.slice(0, 60))
    ingest(b)(raws.slice(60))
    close(b)()
    expect(b.load()).toEqual(a.load())
  })

  test('each call returns only what that batch sent', () => {
    const s = createMemoryStore()
    const first = ingest(s)(raws.slice(0, 60))
    const second = ingest(s)(raws.slice(60))
    const last = close(s)()
    expect(first.notifications.length + second.notifications.length + last.notifications.length).toBe(11)
    expect(first.digests.length + second.digests.length + last.digests.length).toBe(6)
  })

  test('closing twice sends nothing more', () => {
    const s = createMemoryStore()
    ingest(s)(raws)
    close(s)()
    expect(close(s)()).toEqual({ notifications: [], digests: [], warnings: [] })
  })

  test('queries read what was sent', () => {
    const s = createMemoryStore()
    ingest(s)(raws)
    close(s)()
    expect(notificationsFor(s)('cus_88').map(n => n.type)).toEqual(['box_received', 'item_digitized', 'order_ready', 'box_shipped_back'])
    expect(notificationsFor(s)('nobody')).toEqual([])
    expect(digestFor(s)('cus_77', '2026-12-03')).toBeDefined()
    expect(digestFor(s)('cus_77', '2026-11-01')).toBeUndefined()
  })
})

describe('config', () => {
  test('loadConfig defaults and overrides', () => {
    expect(loadConfig({})).toEqual({ port: 3000, dataPath: 'data/events.json', outDir: 'out' })
    expect(loadConfig({ PORT: '8080' }).port).toBe(8080)
    expect(loadConfig({ DATA_PATH: 'x.json', OUT_DIR: 'o' })).toMatchObject({ dataPath: 'x.json', outDir: 'o' })
  })

  test('a PORT that is not a port number fails loudly', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/)
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/PORT/)
  })
})

describe('writing out/', () => {
  let dir = ''
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

  test('writes notifications.json and one HTML file per digest', () => {
    dir = mkdtempSync(join(tmpdir(), 'lb-out-'))
    const s = createMemoryStore()
    ingest(s)(raws)
    close(s)()
    const { notifications, digests } = s.load()
    writeOutputs(dir, notifications, digests)
    expect(JSON.parse(readFileSync(join(dir, 'notifications.json'), 'utf8'))).toHaveLength(11)
    expect(readdirSync(join(dir, 'digests')).sort()).toEqual([
      '2026-12-01_cus_88.html',
      '2026-12-02_cus_77.html',
      '2026-12-03_cus_77.html',
      '2026-12-04_cus_77.html',
      '2026-12-05_cus_77.html',
      '2026-12-06_cus_77.html',
    ])
  })

  test('a customer id cannot steer the file outside the digests folder', () => {
    expect(digestFileName({ customer_id: '../../etc/x', date: '2026-12-01', orders: [] })).toBe('2026-12-01_.._.._etc_x.html')
    dir = mkdtempSync(join(tmpdir(), 'lb-out-'))
    writeOutputs(dir, [], [{ customer_id: '../escape', date: '2026-12-01', orders: [] }])
    expect(existsSync(join(dir, 'escape.html'))).toBe(false)
    expect(readdirSync(join(dir, 'digests'))).toEqual(['2026-12-01_.._escape.html'])
  })
})
