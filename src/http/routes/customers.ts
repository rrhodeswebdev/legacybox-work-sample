import { Hono } from 'hono'
import { notificationsFor } from '../../application/ingest'
import type { Store } from '../../application/ports'

/** GET /customers/:id/notifications: every message sent right away to this customer. */
export const customersRoutes = (store: Store): Hono =>
  new Hono().get('/:id/notifications', c => c.json(notificationsFor(store)(c.req.param('id'))))
