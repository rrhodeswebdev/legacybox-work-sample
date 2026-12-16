import { dataCounts, dataString, type LbEvent } from './events'
import { boxText, readyText, shippedText, startedText } from './messages'
import { STAGE, emptyStep, notify, orderFor, thenStep, withOrder, type EngineState, type StageType, type Step } from './state'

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
  // A later stage is going out while the arrival message is still held: release it first,
  // so the family never misses it and the stage check never drops it.
  if (STAGE[type] > STAGE.box_received && order.toldStage < STAGE.box_received && order.boxHeld) {
    return thenStep(sendStage(state, orderId, 'box_received', null, now, boxText(order.counts)), s =>
      sendStage(s, orderId, type, eventId, now, text),
    )
  }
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

/**
 * Record the item once (duplicates under new event_ids are ignored). Queue it for the digest
 * only while the order is not yet ready. The first item tells the family work has started.
 */
const itemDigitized: Handler = (state, e, now) => {
  const itemId = dataString(e, 'item_id')
  if (itemId === '') return { ...emptyStep(state), warnings: [`${e.event_id}: item_digitized without an item_id, skipped`] }
  const order = orderFor(state, e)
  if (order.digitized.includes(itemId)) return emptyStep(state)
  const recorded = withOrder(state, {
    ...order,
    digitized: [...order.digitized, itemId],
    items: { ...order.items, [itemId]: { label: dataString(e, 'label'), format: dataString(e, 'format') } },
    newSinceDigest: order.toldStage < STAGE.order_ready ? [...order.newSinceDigest, itemId] : order.newSinceDigest,
  })
  return sendStage(recorded, e.order_id, 'item_digitized', e.event_id, now, startedText())
}

/** A lifecycle event whose only effect is its message. */
const stageMessage =
  (type: StageType, text: () => string): Handler =>
  (state, e, now) =>
    sendStage(withOrder(state, orderFor(state, e)), e.order_id, type, e.event_id, now, text())

/** One handler per event type in the feed. Task 5 fills in item_needs_attention. */
const handlers: Readonly<Record<string, Handler>> = {
  box_received: boxReceived,
  items_counted: itemsCounted,
  item_digitized: itemDigitized,
  item_needs_attention: ignore,
  order_quality_checked: ignore, // internal step: families never hear about it
  order_ready: stageMessage('order_ready', readyText),
  box_shipped_back: stageMessage('box_shipped_back', shippedText),
}

export const applyEvent = (state: EngineState, e: LbEvent, now: string): Step => {
  const handler = handlers[e.type]
  return handler
    ? handler(state, e, now)
    : { ...emptyStep(state), warnings: [`${e.event_id}: unknown event type "${e.type}", not sent to anyone`] }
}
