import { emptyServiceState, type ServiceState, type Store } from '../../application/ports'

/** A store that lives in this process: one variable behind load and save. */
export const createMemoryStore = (initial: ServiceState = emptyServiceState()): Store => {
  let state = initial
  return {
    load: () => state,
    save: next => {
      state = next
    },
  }
}
