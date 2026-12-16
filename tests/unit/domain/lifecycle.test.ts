import { describe, expect, test } from 'vitest'
import { replay } from '../../../src/domain/decide'
import { readyText, shippedText, startedText } from '../../../src/domain/messages'
import { ev, play } from '../../fixtures/builders'

const digitized = (item_id: string, over = {}) => ev('item_digitized', { data: { item_id, label: '', format: 'VHS' }, ...over })

describe('lifecycle messages', () => {
  test('only the first digitized item sends "started"', () => {
    const r = play([digitized('a'), digitized('b')])
    expect(r.notifications.filter(n => n.type === 'item_digitized')).toHaveLength(1)
  })

  test('quality check is never sent', () => {
    expect(play([ev('order_quality_checked')]).notifications).toEqual([])
  })

  test('order whose first event is order_ready: nothing earlier is ever sent', () => {
    const r = play([ev('order_ready'), digitized('a'), ev('box_received'), ev('order_ready')])
    expect(r.notifications.map(n => n.type)).toEqual(['order_ready'])
  })

  test('a held box message is not released ahead of "ready": nothing earlier than ready goes out', () => {
    const r = play([ev('box_received'), ev('order_ready'), ev('box_shipped_back')])
    expect(r.notifications.map(n => n.type)).toEqual(['order_ready', 'box_shipped_back'])
  })

  test('a held box message is released before "started"', () => {
    const r = play([ev('box_received'), digitized('a')])
    expect(r.notifications.map(n => n.type)).toEqual(['box_received', 'item_digitized'])
    expect(r.notifications[0]!.event_id).toBeNull()
  })

  test('happy path in order', () => {
    const r = play([
      ev('box_received'),
      ev('items_counted', { data: { counts: { VHS: 1 } } }),
      digitized('a'),
      ev('order_quality_checked'),
      ev('order_ready'),
      ev('box_shipped_back'),
    ])
    expect(r.notifications.map(n => n.type)).toEqual(['box_received', 'item_digitized', 'order_ready', 'box_shipped_back'])
  })
})

describe('digitized items', () => {
  test('the same item under two event_ids counts once', () => {
    const order = replay([digitized('a'), digitized('a')]).state.orders['ord_1']!
    expect(order.digitized).toEqual(['a'])
    expect(order.newSinceDigest).toEqual(['a'])
  })

  test('label, format and scan time are kept for the digest', () => {
    const order = play([ev('item_digitized', { data: { item_id: 'a', label: 'Christmas 1994', format: 'VHS' } })]).state.orders['ord_1']!
    expect(order.items['a']).toEqual({ label: 'Christmas 1994', format: 'VHS', scannedAt: '2026-12-01T10:00:00Z' })
  })

  test('a repeat scan of the same item keeps the latest scan time, in event time', () => {
    const order = replay([
      ev('item_digitized', { data: { item_id: 'a' }, occurred_at: '2026-12-01T10:00:00Z' }),
      ev('item_digitized', { data: { item_id: 'a' }, occurred_at: '2026-12-01T15:00:00Z' }),
      ev('item_digitized', { data: { item_id: 'a' }, occurred_at: '2026-12-01T12:00:00Z' }),
    ]).state.orders['ord_1']!
    expect(order.items['a']!.scannedAt).toBe('2026-12-01T15:00:00Z')
    expect(order.digitized).toEqual(['a'])
  })

  test('an item finished after "ready" is counted but not queued for the digest', () => {
    const order = play([ev('order_ready'), digitized('late')]).state.orders['ord_1']!
    expect(order.digitized).toEqual(['late'])
    expect(order.newSinceDigest).toEqual([])
  })

  test('item_digitized without an item_id warns and changes nothing', () => {
    const r = play([ev('item_digitized', { data: {} })])
    expect(r.warnings).toHaveLength(1)
    expect(r.notifications).toEqual([])
  })
})

describe('lifecycle wording', () => {
  test('each stage has its own message', () => {
    const texts = [startedText(), readyText(), shippedText()]
    expect(new Set(texts).size).toBe(3)
    texts.forEach(t => expect(t.length).toBeGreaterThan(0))
  })
})
