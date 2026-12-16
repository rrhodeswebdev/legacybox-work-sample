import { describe, expect, test } from 'vitest'
import { ev, play } from '../../fixtures/builders'

const D1 = '2026-12-01T10:00:00Z'
const D2 = '2026-12-02T10:00:00Z'
const D3 = '2026-12-03T10:00:00Z'

const repairing = (item_id: string, occurred_at: string) =>
  ev('item_needs_attention', { data: { item_id, reason: 'tape_broken_repairing', label: 'Wedding' }, occurred_at })
const digitized = (item_id: string, occurred_at: string) =>
  ev('item_digitized', { data: { item_id, label: '', format: 'VHS' }, occurred_at })
/** Any event on a later day: it closes the day before. */
const nextDay = (occurred_at: string) => ev('order_quality_checked', { occurred_at })

describe('daily digest', () => {
  test('one digest per customer per day, a section per order', () => {
    const r = play([
      ev('items_counted', { order_id: 'o1', data: { counts: { VHS: 3 } }, occurred_at: D1 }),
      ev('item_digitized', { order_id: 'o1', data: { item_id: 'a', label: 'Xmas' }, occurred_at: D1 }),
      ev('items_counted', { order_id: 'o2', data: { counts: { VHS: 1 } }, occurred_at: D1 }),
      ev('item_digitized', { order_id: 'o2', data: { item_id: 'b' }, occurred_at: D1 }),
      ev('order_quality_checked', { occurred_at: D2 }),
    ])
    expect(r.digests).toHaveLength(1)
    expect(r.digests[0]).toMatchObject({ customer_id: 'cus_1', date: '2026-12-01' })
    expect(r.digests[0]!.orders.map(o => [o.order_id, o.done, o.total])).toEqual([
      ['o1', 1, 3],
      ['o2', 1, 1],
    ])
  })

  test('each customer gets their own digest', () => {
    const r = play([digitized('a', D1), ev('item_digitized', { customer_id: 'cus_2', order_id: 'o9', data: { item_id: 'z' }, occurred_at: D1 })])
    expect(r.digests.map(d => d.customer_id)).toEqual(['cus_1', 'cus_2'])
  })

  test('a day with nothing new for a customer sends them no digest', () => {
    const r = play([digitized('a', D1), nextDay(D2), nextDay(D3)])
    expect(r.digests.map(d => d.date)).toEqual(['2026-12-01'])
  })

  test('new items list what was digitized that day, with label and format', () => {
    const r = play([ev('item_digitized', { data: { item_id: 'a', label: 'Xmas', format: 'VHS' }, occurred_at: D1 }), nextDay(D2)])
    expect(r.digests[0]!.orders[0]!.newItems).toEqual([{ item_id: 'a', label: 'Xmas', format: 'VHS' }])
  })

  test('repair told with the fix when both happen the same day', () => {
    const r = play([repairing('x', D1), digitized('x', '2026-12-01T15:00:00Z'), nextDay(D2)])
    expect(r.digests[0]!.orders[0]!.attention).toEqual([{ item_id: 'x', label: 'Wedding', reason: 'tape_broken_repairing', fixed: true }])
  })

  test('open repair says repairing, then the next digest says fixed', () => {
    const r = play([repairing('x', D1), digitized('a', D1), digitized('x', D2), nextDay(D3)])
    expect(r.digests.map(d => [d.date, d.orders[0]!.attention.map(a => a.fixed)])).toEqual([
      ['2026-12-01', [false]],
      ['2026-12-02', [true]],
    ])
  })

  describe('a repair is fixed only by a scan after it was reported', () => {
    const attentionLines = (r: ReturnType<typeof play>, date: string) =>
      r.digests.filter(d => d.date === date).flatMap(d => d.orders.flatMap(o => o.attention.map(a => [a.item_id, a.fixed])))

    test('a scan from before the report does not count as the fix', () => {
      const r = play([digitized('x', D1), repairing('x', D2), nextDay(D3)])
      expect(attentionLines(r, '2026-12-02')).toEqual([['x', false]])
    })

    test('a new scan after the report counts as the fix', () => {
      const r = play([digitized('x', D1), repairing('x', D2), digitized('x', '2026-12-02T15:00:00Z'), nextDay(D3)])
      expect(attentionLines(r, '2026-12-02')).toEqual([['x', true]])
    })

    test('an old scan that arrives late, after the report, does not count', () => {
      const r = play([repairing('x', '2026-12-02T12:00:00Z'), digitized('x', '2026-12-02T09:00:00Z'), nextDay(D3)])
      expect(attentionLines(r, '2026-12-02')).toEqual([['x', false]])
    })

    test('a report that arrives late still sees a scan made after it', () => {
      const r = play([digitized('x', '2026-12-02T15:00:00Z'), repairing('x', '2026-12-02T09:00:00Z'), nextDay(D3)])
      expect(attentionLines(r, '2026-12-02')).toEqual([['x', true]])
    })
  })

  test('an open repair is told once, not every day', () => {
    const r = play([repairing('x', D1), nextDay(D2), nextDay(D3)])
    expect(r.digests.flatMap(d => d.orders.flatMap(o => o.attention))).toHaveLength(1)
  })

  test('"being repaired" is dropped once the order is ready', () => {
    const r = play([repairing('x', D1), ev('order_ready', { occurred_at: D1 }), nextDay(D2)])
    const lines = r.digests.flatMap(d => d.orders.flatMap(o => o.attention))
    expect(lines.filter(a => a.item_id === 'x')).toEqual([])
  })

  test('a repair fixed on the day the order goes ready is told, without progress', () => {
    const r = play([
      ev('items_counted', { data: { counts: { VHS: 3 } }, occurred_at: D1 }),
      repairing('w', D1),
      digitized('w', '2026-12-01T15:00:00Z'),
      ev('order_ready', { occurred_at: '2026-12-01T18:00:00Z' }),
      nextDay(D2),
    ])
    const section = r.digests[0]!.orders[0]!
    expect(section.attention.map(a => [a.item_id, a.fixed])).toEqual([['w', true]])
    expect([section.done, section.total]).toEqual([null, null])
  })

  test('progress is dropped once the order is ready', () => {
    const r = play([digitized('a', D1), ev('order_ready', { occurred_at: D1 }), nextDay(D2)])
    expect(r.digests.filter(d => d.date === '2026-12-01')).toEqual([])
  })

  test('items sent right away are never repeated in the digest', () => {
    const r = play([
      ev('item_needs_attention', { data: { item_id: 'm', reason: 'cannot_play_mold' }, occurred_at: D1 }),
      digitized('a', D1),
      nextDay(D2),
    ])
    expect(r.digests[0]!.orders[0]!.attention).toEqual([])
  })

  test('box with no count by the flush goes out plain at the flush', () => {
    const r = play([ev('box_received', { occurred_at: D1 }), nextDay(D2)])
    const box = r.notifications.filter(n => n.type === 'box_received')
    expect(box).toHaveLength(1)
    expect(box[0]).toMatchObject({ event_id: null, sent_at: D2 })
    expect(box[0]!.text).not.toMatch(/checked in everything inside:/)
  })

  test('a box released at the flush is not sent again when the count arrives', () => {
    const r = play([
      ev('box_received', { occurred_at: D1 }),
      ev('items_counted', { data: { counts: { VHS: 2 } }, occurred_at: D2 }),
    ])
    expect(r.notifications.filter(n => n.type === 'box_received')).toHaveLength(1)
  })

  test('empty counts give total null', () => {
    const r = play([ev('items_counted', { data: { counts: {} }, occurred_at: D1 }), digitized('a', D1), nextDay(D2)])
    expect(r.digests[0]!.orders[0]!.total).toBeNull()
  })

  test('no count at all gives total null', () => {
    const r = play([digitized('a', D1), nextDay(D2)])
    expect(r.digests[0]!.orders[0]!.total).toBeNull()
  })

  test('finish flushes the last day', () => {
    const r = play([digitized('a', D1)])
    expect(r.digests).toHaveLength(1)
    expect(r.digests[0]!.date).toBe('2026-12-01')
  })
})
