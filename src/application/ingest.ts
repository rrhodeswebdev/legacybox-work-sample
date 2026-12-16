import { finish, replay } from '../domain/decide'
import type { Digest, Notification, Step } from '../domain/state'
import type { IngestResult, Store } from './ports'

/** Saves a step's new engine state and appends what it sent; returns only what it sent. */
const commit = (store: Store, step: Step): IngestResult => {
  const current = store.load()
  store.save({
    engine: step.state,
    notifications: [...current.notifications, ...step.notifications],
    digests: [...current.digests, ...step.digests],
  })
  return { notifications: step.notifications, digests: step.digests, warnings: step.warnings }
}

/** Runs a batch of raw events, in arrival order, through the rules, continuing from the stored state. */
export const ingest =
  (store: Store) =>
  (raws: readonly unknown[]): IngestResult =>
    commit(store, replay(raws, store.load().engine))

/** The feed is done: close the last open day so its digests go out. */
export const close = (store: Store) => (): IngestResult => commit(store, finish(store.load().engine))

export const notificationsFor =
  (store: Store) =>
  (customerId: string): readonly Notification[] =>
    store.load().notifications.filter(n => n.customer_id === customerId)

export const digestFor =
  (store: Store) =>
  (customerId: string, date: string): Digest | undefined =>
    store.load().digests.find(d => d.customer_id === customerId && d.date === date)
