import type { LbEvent } from './events'
import { emptyStep, type EngineState, type Step } from './state'

type Handler = (state: EngineState, e: LbEvent, now: string) => Step

const ignore: Handler = state => emptyStep(state)

/** One handler per event type in the feed. Filled in by Tasks 3–5. */
const handlers: Readonly<Record<string, Handler>> = {
  box_received: ignore,
  items_counted: ignore,
  item_digitized: ignore,
  item_needs_attention: ignore,
  order_quality_checked: ignore,
  order_ready: ignore,
  box_shipped_back: ignore,
}

export const applyEvent = (state: EngineState, e: LbEvent, now: string): Step => {
  const handler = handlers[e.type]
  return handler
    ? handler(state, e, now)
    : { ...emptyStep(state), warnings: [`${e.event_id}: unknown event type "${e.type}", not sent to anyone`] }
}
