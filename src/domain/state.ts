import type { LbEvent } from './events'

/** Lifecycle points a family is told about, in order. */
export type StageType = 'box_received' | 'item_digitized' | 'order_ready' | 'box_shipped_back'
export type NotifyType = StageType | 'item_needs_attention'

export const STAGE: Readonly<Record<StageType, number>> = {
  box_received: 1,
  item_digitized: 2,
  order_ready: 3,
  box_shipped_back: 4,
}

/** A message that goes out right away. */
export interface Notification {
  readonly key: string
  readonly customer_id: string
  readonly order_id: string
  readonly type: NotifyType
  readonly event_id: string | null
  readonly sent_at: string
  readonly text: string
}

export interface AttentionItem {
  readonly reason: string
  readonly label: string
  /** When the problem was reported (event time). A repair is fixed only by a scan after this. */
  readonly reportedAt: string
  readonly sentImmediately: boolean
  readonly toldRepairing: boolean
  readonly toldFixed: boolean
}

export interface OrderState {
  readonly order_id: string
  readonly customer_id: string
  /** Highest STAGE the family has been told about; 0 = nothing yet. */
  readonly toldStage: number
  /** box_received seen, message held until the count arrives. */
  readonly boxHeld: boolean
  readonly counts: Readonly<Record<string, number>> | null
  /** Unique item_ids digitized so far. */
  readonly digitized: readonly string[]
  /** Per item: label, format, and the latest time it was scanned (event time). */
  readonly items: Readonly<Record<string, { readonly label: string; readonly format: string; readonly scannedAt: string }>>
  /** item_ids digitized since the last digest. */
  readonly newSinceDigest: readonly string[]
  readonly attention: Readonly<Record<string, AttentionItem>>
}

export interface EngineState {
  readonly seenEventIds: readonly string[]
  readonly sentKeys: readonly string[]
  /** Latest occurred_at seen: the engine's "now". */
  readonly watermark: string | null
  readonly orders: Readonly<Record<string, OrderState>>
}

export interface DigestOrder {
  readonly order_id: string
  /** Items done so far; null once the order is ready (the ready message already said it's all done). */
  readonly done: number | null
  readonly total: number | null
  readonly newItems: readonly { readonly item_id: string; readonly label: string; readonly format: string }[]
  readonly attention: readonly { readonly item_id: string; readonly label: string; readonly reason: string; readonly fixed: boolean }[]
}

/** One daily email for one customer, a section per order. */
export interface Digest {
  readonly customer_id: string
  readonly date: string
  readonly orders: readonly DigestOrder[]
}

/** The result of any domain function: new state plus everything it caused. */
export interface Step {
  readonly state: EngineState
  readonly notifications: readonly Notification[]
  readonly digests: readonly Digest[]
  readonly warnings: readonly string[]
}

export const initialState = (): EngineState => ({ seenEventIds: [], sentKeys: [], watermark: null, orders: {} })

export const emptyStep = (state: EngineState): Step => ({ state, notifications: [], digests: [], warnings: [] })

/** Runs `f` on the state `a` produced and concatenates both steps' outputs. */
export const thenStep = (a: Step, f: (s: EngineState) => Step): Step => {
  const b = f(a.state)
  return {
    state: b.state,
    notifications: [...a.notifications, ...b.notifications],
    digests: [...a.digests, ...b.digests],
    warnings: [...a.warnings, ...b.warnings],
  }
}

/** The order this event belongs to: the stored one, or a fresh one if this is its first event. */
export const orderFor = (state: EngineState, e: LbEvent): OrderState =>
  state.orders[e.order_id] ?? {
    order_id: e.order_id,
    customer_id: e.customer_id,
    toldStage: 0,
    boxHeld: false,
    counts: null,
    digitized: [],
    items: {},
    newSinceDigest: [],
    attention: {},
  }

/** A new state with this order stored (added or replaced). */
export const withOrder = (state: EngineState, order: OrderState): EngineState => ({
  ...state,
  orders: { ...state.orders, [order.order_id]: order },
})

/** Sends a notification unless one with the same key already went out (fixed rule 1). */
export const notify = (state: EngineState, n: Notification): Step =>
  state.sentKeys.includes(n.key)
    ? emptyStep(state)
    : { ...emptyStep({ ...state, sentKeys: [...state.sentKeys, n.key] }), notifications: [n] }
