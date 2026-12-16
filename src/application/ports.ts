import { initialState, type Digest, type EngineState, type Notification, type Step } from '../domain/state'

/** Everything the service keeps between calls: the engine, and everything it has sent. */
export interface ServiceState {
  readonly engine: EngineState
  readonly notifications: readonly Notification[]
  readonly digests: readonly Digest[]
}

/** Where ServiceState lives. Implementations are in infrastructure (in memory today). */
export interface Store {
  readonly load: () => ServiceState
  readonly save: (s: ServiceState) => void
}

/** What one call sent: its immediate messages, the digests it closed, and any skipped events. */
export type IngestResult = Pick<Step, 'notifications' | 'digests' | 'warnings'>

export const emptyServiceState = (): ServiceState => ({ engine: initialState(), notifications: [], digests: [] })
