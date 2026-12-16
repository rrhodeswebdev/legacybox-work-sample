import { dataCounts, type LbEvent } from './events'
import { boxText } from './messages'
import { STAGE, emptyStep, notify, orderFor, withOrder, type EngineState, type StageType, type Step } from './state'

type Handler = (state: EngineState, e: LbEvent, now: string) => Step

const ignore: Handler = state => emptyStep(state)

/**
 * Sends a lifecycle message unless the family already knows this stage or a later one
 * (fixed rule 2: nothing that is no longer true). Records the stage as told.
 */
export const sendStage = (
  state: EngineState,
  orderId: string,
  type: StageType,
  eventId: string | null,
  now: string,
  text: string,
): Step => {
  const order = state.orders[orderId]
  if (!order || STAGE[type] <= order.toldStage) return emptyStep(state)
  const told = withOrder(state, { ...order, toldStage: STAGE[type], boxHeld: type === 'box_received' ? false : order.boxHeld })
  return notify(told, {
    key: `${orderId}:${type}`,
    customer_id: order.customer_id,
    order_id: orderId,
    type,
    event_id: eventId,
    sent_at: now,
    text,
  })
}

/** Hold the arrival message until the count comes in, unless the family already knows. */
const boxReceived: Handler = (state, e) => {
  const order = orderFor(state, e)
  return emptyStep(order.toldStage >= STAGE.box_received ? withOrder(state, order) : withOrder(state, { ...order, boxHeld: true }))
}

/** The count completes the arrival message: send it now, with the counts. */
const itemsCounted: Handler = (state, e, now) => {
  const counts = dataCounts(e)
  const counted = withOrder(state, { ...orderFor(state, e), counts })
  return sendStage(counted, e.order_id, 'box_received', e.event_id, now, boxText(counts))
}

/** One handler per event type in the feed. Tasks 4–5 fill in the rest. */
const handlers: Readonly<Record<string, Handler>> = {
  box_received: boxReceived,
  items_counted: itemsCounted,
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
