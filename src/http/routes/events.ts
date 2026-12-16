import { Hono } from 'hono'
import { ingest } from '../../application/ingest'
import type { Store } from '../../application/ports'

/** One event or an array of events; anything else is not a batch. */
const asBatch = (body: unknown): readonly unknown[] | null =>
  Array.isArray(body) ? body : typeof body === 'object' && body !== null ? [body] : null

/** POST /events: run a batch, in arrival order, through the same rules as the replay command. */
export const eventsRoutes = (store: Store): Hono =>
  new Hono().post('/', async c => {
    const body: unknown = await c.req.json().catch(() => undefined)
    const batch = asBatch(body)
    if (batch === null) return c.json({ error: 'body must be a JSON event or an array of events' }, 400)
    return c.json(ingest(store)(batch))
  })
