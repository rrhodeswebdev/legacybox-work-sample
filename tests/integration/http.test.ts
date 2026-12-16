import { describe, expect, test } from 'vitest'
import { emptyServiceState, type IngestResult } from '../../src/application/ports'
import { createApp } from '../../src/http/app'
import { createMemoryStore } from '../../src/infrastructure/memory/store'
import { ev, post } from '../fixtures/builders'

const D1 = '2026-12-01T10:00:00Z'
const D2 = '2026-12-02T10:00:00Z'

/** The body of a POST /events response. */
const result = (res: Response): Promise<IngestResult> => res.json() as Promise<IngestResult>

const setup = () => {
  const store = createMemoryStore()
  return { store, app: createApp({ store }) }
}

describe('HTTP API', () => {
  test('POST /events returns what that event caused', async () => {
    const { app } = setup()
    const res = await post(app, '/events', [ev('items_counted', { data: { counts: { VHS: 1 } } })])
    expect(res.status).toBe(200)
    expect((await result(res)).notifications).toHaveLength(1)
  })

  test('POST /events also takes a single event object', async () => {
    const { app } = setup()
    const res = await post(app, '/events', ev('items_counted', { data: { counts: { VHS: 1 } } }))
    expect(res.status).toBe(200)
    expect((await result(res)).notifications).toHaveLength(1)
  })

  test('posting the same event twice sends once', async () => {
    const { app } = setup()
    const e = ev('items_counted', { data: { counts: { VHS: 1 } } })
    await post(app, '/events', [e])
    const res = await post(app, '/events', [e])
    expect(res.status).toBe(200)
    expect((await result(res)).notifications).toEqual([])
  })

  test('an invalid event in a batch is skipped with a warning; the rest go through', async () => {
    const { app } = setup()
    const res = await post(app, '/events', [{ type: 'box_received' }, ev('items_counted', { data: { counts: { VHS: 1 } } })])
    expect(res.status).toBe(200)
    const body = await result(res)
    expect(body.notifications).toHaveLength(1)
    expect(body.warnings).toHaveLength(1)
  })

  test('GET notifications for a customer', async () => {
    const { app } = setup()
    await post(app, '/events', [ev('items_counted', { data: { counts: { VHS: 1 } } })])
    const res = await app.request('/customers/cus_1/notifications')
    expect(res.status).toBe(200)
    expect(await res.json()).toHaveLength(1)
    expect(await (await app.request('/customers/nobody/notifications')).json()).toEqual([])
  })

  test('digest is 404 until its day closes, then HTML', async () => {
    const { app } = setup()
    await post(app, '/events', [ev('item_digitized', { data: { item_id: 'a' }, occurred_at: D1 })])
    const before = await app.request('/digests/cus_1/2026-12-01')
    expect(before.status).toBe(404)
    expect(await before.json()).toEqual({ error: expect.any(String) })

    await post(app, '/events', [ev('order_quality_checked', { occurred_at: D2 })])
    const after = await app.request('/digests/cus_1/2026-12-01')
    expect(after.status).toBe(200)
    expect(after.headers.get('content-type')).toContain('text/html')
    expect(await after.text()).toContain('done')
  })

  test('a late event for a closed day never makes a second digest for that day', async () => {
    const { app, store } = setup()
    await post(app, '/events', [ev('item_digitized', { data: { item_id: 'a' }, occurred_at: D1 })])
    await post(app, '/events', [ev('order_quality_checked', { occurred_at: D2 })])
    await post(app, '/events', [ev('item_digitized', { data: { item_id: 'b' }, occurred_at: '2026-12-01T23:00:00Z' })])
    await post(app, '/events', [ev('order_quality_checked', { occurred_at: '2026-12-03T10:00:00Z' })])
    expect(store.load().digests.map(d => d.date)).toEqual(['2026-12-01', '2026-12-02'])
  })

  test('bad body is a 400 and changes nothing', async () => {
    const { app, store } = setup()
    const res = await post(app, '/events', 'hello')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: expect.any(String) })
    expect(store.load()).toEqual(emptyServiceState())
  })

  test('malformed JSON is a 400, not a 500', async () => {
    const { app, store } = setup()
    const res = await app.request('/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: expect.any(String) })
    expect(store.load()).toEqual(emptyServiceState())
  })

  test('healthz', async () => {
    const res = await setup().app.request('/healthz')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  test('unknown paths share the error shape', async () => {
    const res = await setup().app.request('/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not found' })
  })

  test('an unexpected failure is a 500 with the shared shape and no internals', async () => {
    const broken = { load: () => { throw new Error('disk on fire') }, save: () => {} }
    const res = await createApp({ store: broken, logError: () => {} }).request('/customers/cus_1/notifications')
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'internal error' })
  })
})
