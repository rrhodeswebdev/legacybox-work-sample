import { Hono } from 'hono'
import { digestFor } from '../../application/ingest'
import type { Store } from '../../application/ports'
import { renderDigest } from '../../infrastructure/render/digest-html'

/** GET /digests/:customerId/:date: the digest as the family would read it, once its day has closed. */
export const digestsRoutes = (store: Store): Hono =>
  new Hono().get('/:customerId/:date', c => {
    const d = digestFor(store)(c.req.param('customerId'), c.req.param('date'))
    return d ? c.html(renderDigest(d)) : c.json({ error: 'no digest for that customer and date' }, 404)
  })
