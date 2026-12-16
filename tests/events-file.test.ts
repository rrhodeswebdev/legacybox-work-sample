import { describe, expect, test } from 'vitest'
import { finish, replay } from '../src/domain/decide'
import { STAGE, thenStep, type StageType } from '../src/domain/state'
import { readEventsFile } from '../src/infrastructure/files/events-file'

/**
 * The whole real feed, replayed in arrival order. Expected values come from a throwaway
 * simulation of the approved rules run during planning: if one disagrees, find out which
 * side is wrong before changing either.
 */
const r = thenStep(replay(readEventsFile('data/events.json')), finish)

describe('the four fixed rules, on events.json', () => {
  test('rule 1: nobody gets the same update twice', () => {
    const keys = r.notifications.map(n => n.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  test('rule 2: stage messages per order only move forward', () => {
    const stagesByOrder = new Map<string, number[]>()
    for (const n of r.notifications) {
      if (n.type === 'item_needs_attention') continue
      stagesByOrder.set(n.order_id, [...(stagesByOrder.get(n.order_id) ?? []), STAGE[n.type as StageType]])
    }
    for (const [order, stages] of stagesByOrder) {
      expect(stages, order).toEqual([...stages].sort((a, b) => a - b))
      expect(new Set(stages).size, order).toBe(stages.length)
    }
  })

  test('rule 3: at most one digest per order per day', () => {
    const pairs = r.digests.flatMap(d => d.orders.map(o => `${d.date} ${o.order_id}`))
    expect(new Set(pairs).size).toBe(pairs.length)
  })

  test('rule 4: the mold item (evt_0111) goes out right away, not in a digest', () => {
    expect(r.notifications.find(n => n.event_id === 'evt_0111')?.type).toBe('item_needs_attention')
    expect(r.digests.flatMap(d => d.orders).flatMap(o => o.attention).some(a => a.item_id === 'itm_88')).toBe(false)
  })
})

describe('the traps in events.json', () => {
  test('late box_received for ord_1042 (evt_0001) sends nothing', () => {
    expect(r.notifications.filter(n => n.order_id === 'ord_1042').map(n => n.type)).toEqual([
      'box_received',
      'item_digitized',
      'order_ready',
      'box_shipped_back',
    ])
    expect(r.notifications.find(n => n.order_id === 'ord_1042' && n.type === 'box_received')?.event_id).toBe('evt_0002')
  })

  test('duplicate order_ready for ord_2001 (evt_0125) sends once', () => {
    expect(r.notifications.filter(n => n.order_id === 'ord_2001' && n.type === 'order_ready')).toHaveLength(1)
  })

  test('the 142-item order gets progress, not 142 messages', () => {
    expect(r.notifications.filter(n => n.order_id === 'ord_1043').map(n => n.type)).toEqual([
      'box_received',
      'item_digitized',
      'item_needs_attention',
    ])
    expect(r.digests.flatMap(d => d.orders).filter(o => o.order_id === 'ord_1043').map(o => o.done)).toEqual([40, 78, 96])
  })

  test('the Wedding tape is told broken-and-fixed together on Dec 3', () => {
    const d = r.digests.find(d => d.date === '2026-12-03' && d.customer_id === 'cus_77')!
    expect(d.orders.find(o => o.order_id === 'ord_1042')!.attention).toEqual([expect.objectContaining({ item_id: 'itm_3', fixed: true })])
  })

  test('ord_2001 shows 9 of 10 done in its Dec 1 digest', () => {
    const d = r.digests.find(d => d.date === '2026-12-01' && d.customer_id === 'cus_88')!
    expect(d.orders.map(o => [o.order_id, o.done, o.total])).toEqual([['ord_2001', 9, 10]])
  })

  test('every event in the file is understood: no warnings', () => {
    expect(r.warnings).toEqual([])
  })

  test('totals: 11 notifications, 6 digests', () => {
    expect(r.notifications).toHaveLength(11)
    expect(r.digests.map(d => `${d.date} ${d.customer_id}`)).toEqual([
      '2026-12-01 cus_88',
      '2026-12-02 cus_77',
      '2026-12-03 cus_77',
      '2026-12-04 cus_77',
      '2026-12-05 cus_77',
      '2026-12-06 cus_77',
    ])
  })
})
