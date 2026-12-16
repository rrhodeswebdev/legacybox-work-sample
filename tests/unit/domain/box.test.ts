import { describe, expect, test } from 'vitest'
import { replay } from '../../../src/domain/decide'
import { boxText } from '../../../src/domain/messages'
import { ev, play } from '../../fixtures/builders'

describe('box arrival', () => {
  test('box message waits for the count and includes it', () => {
    const r = play([ev('box_received'), ev('items_counted', { data: { counts: { VHS: 4, photos: 1 } } })])
    expect(r.notifications).toHaveLength(1)
    expect(r.notifications[0]).toMatchObject({ type: 'box_received', key: 'ord_1:box_received' })
    expect(r.notifications[0]!.text).toContain('4 VHS')
  })

  test('count before box_received sends the message; the late box_received sends nothing', () => {
    const r = play([ev('items_counted', { data: { counts: { VHS: 2 } } }), ev('box_received')])
    expect(r.notifications.map(n => n.type)).toEqual(['box_received'])
  })

  test('box_received alone is held: nothing goes out on that event', () => {
    const r = replay([ev('box_received')]).state.orders['ord_1']
    expect(r?.boxHeld).toBe(true)
    expect(r?.toldStage).toBe(0)
  })

  test('the message carries the triggering event and the time it went out', () => {
    const r = play([ev('items_counted', { event_id: 'evt_c', occurred_at: '2026-12-01T18:40:05Z', data: { counts: { VHS: 1 } } })])
    expect(r.notifications[0]).toMatchObject({ event_id: 'evt_c', sent_at: '2026-12-01T18:40:05Z', customer_id: 'cus_1', order_id: 'ord_1' })
  })
})

describe('boxText', () => {
  test('lists every format and its count', () => {
    expect(boxText({ VHS: 4, '8mm film': 1, photos: 1 })).toContain('4 VHS, 1 8mm film, 1 photos')
  })

  test('without counts says the box arrived, with no list', () => {
    const text = boxText(null)
    expect(text).toMatch(/arrived/)
    expect(text).not.toMatch(/\d/)
  })
})
