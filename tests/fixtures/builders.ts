import type { LbEvent } from '../../src/domain/events'
import { finish, replay } from '../../src/domain/decide'
import { thenStep, type Step } from '../../src/domain/state'

let counter = 0

/** A valid event with sensible defaults; each call gets a fresh event_id. */
export const ev = (type: string, over: Partial<LbEvent> = {}): LbEvent => {
  counter += 1
  return {
    event_id: `t_${counter}`,
    order_id: 'ord_1',
    customer_id: 'cus_1',
    type,
    occurred_at: '2026-12-01T10:00:00Z',
    data: {},
    ...over,
  }
}

/** Replays events from an empty state and closes the last day. */
export const play = (events: readonly unknown[]): Step => thenStep(replay(events), finish)
