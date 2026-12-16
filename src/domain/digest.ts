import { emptyStep, type EngineState, type Step } from './state'

/** Closes a UTC day: builds each customer's digest. Implemented in Task 6. */
export const flushDay = (state: EngineState, _date: string, _now: string): Step => emptyStep(state)
