import { Hono } from 'hono'
import type { Store } from '../application/ports'
import { customersRoutes } from './routes/customers'
import { digestsRoutes } from './routes/digests'
import { eventsRoutes } from './routes/events'
import { healthRoutes } from './routes/health'

export interface AppDeps {
  readonly store: Store
  /** Where unexpected errors are reported. Defaults to stderr. */
  readonly logError?: (err: Error) => void
}

/** The HTTP API. Routes only translate: every decision is made by the same ingest the replay command uses. */
export const createApp = ({ store, logError = err => console.error(err) }: AppDeps): Hono => {
  const app = new Hono()
  app.route('/events', eventsRoutes(store))
  app.route('/customers', customersRoutes(store))
  app.route('/digests', digestsRoutes(store))
  app.route('/healthz', healthRoutes())
  app.notFound(c => c.json({ error: 'not found' }, 404))
  app.onError((err, c) => {
    logError(err)
    return c.json({ error: 'internal error' }, 500)
  })
  return app
}
