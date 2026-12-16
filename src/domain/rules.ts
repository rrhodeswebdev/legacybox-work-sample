import { dataCounts, dataString, type LbEvent } from './events'
import { attentionText, boxText, readyText, shippedText, startedText } from './messages'
import { STAGE, emptyStep, notify, orderFor, thenStep, withOrder, type EngineState, type StageType, type Step } from './state'

type Handler = (state: EngineState, e: LbEvent, now: string) => Step

const ignore: Handler = state => emptyStep(state)

const later = (a: string, b: string): string => (b > a ? b : a)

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
  // "Started" is going out while the arrival message is still held: release it first, so the
  // family hears the box arrived before work began. Never ahead of "ready" or "shipped": by then
  // "we'll let you know as soon as we start" is no longer true (fixed rule 2).
  if (type === 'item_digitized' && order.toldStage < STAGE.box_received && order.boxHeld) {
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
 * Record the item once: a repeat scan under a new event_id is not counted again, but its time
 * is kept, so a repair can tell whether the item was scanned after the problem was reported.
 * Queue the item for the digest only while the order is not yet ready.
 * The first item tells the family work has started.
 */
const itemDigitized: Handler = (state, e, now) => {
  const itemId = dataString(e, 'item_id')
  if (itemId === '') return { ...emptyStep(state), warnings: [`${e.event_id}: item_digitized without an item_id, skipped`] }
  const order = orderFor(state, e)
  const known = order.items[itemId]
  if (known && order.digitized.includes(itemId)) {
    return emptyStep(withOrder(state, { ...order, items: { ...order.items, [itemId]: { ...known, scannedAt: later(known.scannedAt, e.occurred_at) } } }))
  }
  const recorded = withOrder(state, {
    ...order,
    digitized: [...order.digitized, itemId],
    items: { ...order.items, [itemId]: { label: dataString(e, 'label'), format: dataString(e, 'format'), scannedAt: e.occurred_at } },
    newSinceDigest: order.toldStage < STAGE.order_ready ? [...order.newSinceDigest, itemId] : order.newSinceDigest,
  })
  return sendStage(recorded, e.order_id, 'item_digitized', e.event_id, now, startedText())
}

/** The one reason that can wait for the digest: the team is repairing the item and may fix it first. */
const CAN_WAIT = 'tape_broken_repairing'

/**
 * A problem with one item. A repair waits for the daily digest, which may get to say
 * "it's fixed". Anything else (mold, or a reason we have not seen before) goes out right away.
 */
const itemNeedsAttention: Handler = (state, e, now) => {
  const itemId = dataString(e, 'item_id')
  if (itemId === '') return { ...emptyStep(state), warnings: [`${e.event_id}: item_needs_attention without an item_id, skipped`] }
  const reason = dataString(e, 'reason')
  const label = dataString(e, 'label')
  const order = orderFor(state, e)
  const known = order.attention[itemId]
  if (known && known.reason === reason) return emptyStep(state)

  const record = (sentImmediately: boolean) =>
    withOrder(state, {
      ...order,
      attention: {
        ...order.attention,
        [itemId]: { reason, label, reportedAt: e.occurred_at, sentImmediately, toldRepairing: known?.toldRepairing ?? false, toldFixed: false },
      },
    })

  if (reason === CAN_WAIT) return emptyStep(record(false))
  return notify(record(true), {
    key: `${e.order_id}:item_needs_attention:${itemId}`,
    customer_id: order.customer_id,
    order_id: e.order_id,
    type: 'item_needs_attention',
    event_id: e.event_id,
    sent_at: now,
    text: attentionText(label, reason, dataString(e, 'format')),
  })
}

/** A lifecycle event whose only effect is its message. */
const stageMessage =
  (type: StageType, text: () => string): Handler =>
  (state, e, now) =>
    sendStage(withOrder(state, orderFor(state, e)), e.order_id, type, e.event_id, now, text())

/** One handler per event type in the feed. */
const handlers: Readonly<Record<string, Handler>> = {
  box_received: boxReceived,
  items_counted: itemsCounted,
  item_digitized: itemDigitized,
  item_needs_attention: itemNeedsAttention,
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
