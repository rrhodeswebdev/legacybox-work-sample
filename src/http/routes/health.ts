import { Hono } from 'hono'

export const healthRoutes = (): Hono => new Hono().get('/', c => c.json({ ok: true }))
