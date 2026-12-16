import { expect, test } from 'vitest'
import { emptyStep, initialState, notify, orderFor, thenStep, withOrder, type Notification, type Step } from '../../../src/domain/state'
import { ev } from '../../fixtures/builders'

test('thenStep runs the next step on the new state and concatenates outputs', () => {
  const a: Step = { ...emptyStep(initialState()), warnings: ['first'] }
  const r = thenStep(a, s => ({ ...emptyStep({ ...s, watermark: '2026-12-01T00:00:00Z' }), warnings: ['second'] }))
  expect(r.warnings).toEqual(['first', 'second'])
  expect(r.state.watermark).toBe('2026-12-01T00:00:00Z')
})

const note = (key: string): Notification => ({
  key, customer_id: 'cus_1', order_id: 'ord_1', type: 'order_ready', event_id: 'e', sent_at: '2026-12-01T00:00:00Z', text: 'hi',
})

test('notify sends once per key', () => {
  const first = notify(initialState(), note('ord_1:order_ready'))
  expect(first.notifications).toHaveLength(1)
  expect(first.state.sentKeys).toEqual(['ord_1:order_ready'])
  expect(notify(first.state, note('ord_1:order_ready')).notifications).toEqual([])
})

test('orderFor gives a fresh order the first time, then the stored one', () => {
  const fresh = orderFor(initialState(), ev('box_received'))
  expect(fresh).toMatchObject({ order_id: 'ord_1', customer_id: 'cus_1', toldStage: 0, boxHeld: false, counts: null, digitized: [] })
  const s = withOrder(initialState(), { ...fresh, toldStage: 2 })
  expect(orderFor(s, ev('order_ready')).toldStage).toBe(2)
})
