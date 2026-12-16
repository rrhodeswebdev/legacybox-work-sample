import { boxText } from './messages'
import { sendStage } from './rules'
import { STAGE, emptyStep, thenStep, withOrder, type AttentionItem, type Digest, type DigestOrder, type EngineState, type OrderState, type Step } from './state'

type AttentionLine = DigestOrder['attention'][number]

/** Releases an arrival message still waiting for a count: the day is over, so it goes out plain. */
const releaseHeldBox = (state: EngineState, order: OrderState, now: string): Step =>
  order.boxHeld && order.toldStage < STAGE.box_received
    ? sendStage(state, order.order_id, 'box_received', null, now, boxText(null))
    : emptyStep(state)

const sum = (counts: Readonly<Record<string, number>>): number => Object.values(counts).reduce((a, b) => a + b, 0)

/**
 * The repair lines for one order, and the attention records updated to match.
 * A repair is fixed only by a scan made after it was reported (event time, so a late-arriving
 * old scan never counts). A finished repair is told once as fixed. An open repair is told once
 * as "being repaired", and only while the order is not ready (fixed rule 2: nothing that is no
 * longer true).
 */
const repairLines = (order: OrderState): { lines: AttentionLine[]; attention: Record<string, AttentionItem> } => {
  const lines: AttentionLine[] = []
  const attention: Record<string, AttentionItem> = { ...order.attention }
  for (const [item_id, a] of Object.entries(order.attention)) {
    if (a.sentImmediately || a.toldFixed) continue
    const line = { item_id, label: a.label, reason: a.reason }
    if ((order.items[item_id]?.scannedAt ?? '') > a.reportedAt) {
      lines.push({ ...line, fixed: true })
      attention[item_id] = { ...a, toldFixed: true }
    } else if (!a.toldRepairing && order.toldStage < STAGE.order_ready) {
      lines.push({ ...line, fixed: false })
      attention[item_id] = { ...a, toldRepairing: true }
    }
  }
  return { lines, attention }
}

/** One order's section of today's digest (null when there is nothing new), and the order after it. */
const orderSection = (order: OrderState): { section: DigestOrder | null; order: OrderState } => {
  const ready = order.toldStage >= STAGE.order_ready
  const newIds = ready ? [] : order.newSinceDigest
  const { lines, attention } = repairLines(order)
  const after: OrderState = { ...order, newSinceDigest: [], attention }
  if (newIds.length === 0 && lines.length === 0) return { section: null, order: after }
  return {
    order: after,
    section: {
      order_id: order.order_id,
      done: ready ? null : order.digitized.length,
      total: ready || !order.counts ? null : sum(order.counts) || null,
      newItems: newIds.map(item_id => ({ item_id, label: order.items[item_id]?.label ?? '', format: order.items[item_id]?.format ?? '' })),
      attention: lines,
    },
  }
}

/** Groups sections by customer, keeping the order customers were first seen in. */
const byCustomer = (sections: readonly { customer_id: string; section: DigestOrder }[], date: string): Digest[] =>
  [...new Set(sections.map(s => s.customer_id))].map(customer_id => ({
    customer_id,
    date,
    orders: sections.filter(s => s.customer_id === customer_id).map(s => s.section),
  }))

/**
 * Closes a UTC day: releases any arrival message still waiting for its count, then builds
 * one digest per customer with a section for each order that has something new.
 */
export const flushDay = (state: EngineState, date: string, now: string): Step => {
  const released = Object.values(state.orders).reduce<Step>((acc, order) => thenStep(acc, s => releaseHeldBox(s, order, now)), emptyStep(state))

  const built = Object.values(released.state.orders).map(orderSection)
  const orders = built.reduce<EngineState>((s, b) => withOrder(s, b.order), released.state)
  const sections = built.flatMap(b => (b.section ? [{ customer_id: b.order.customer_id, section: b.section }] : []))

  return { ...released, state: orders, digests: byCustomer(sections, date) }
}
