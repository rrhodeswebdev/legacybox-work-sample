import { describe, expect, test } from 'vitest'
import { decide, replay } from '../../../src/domain/decide'
import { attentionText } from '../../../src/domain/messages'
import { initialState } from '../../../src/domain/state'
import { ev, play } from '../../fixtures/builders'

const attention = (item_id: string, reason: string, label = '', format = 'VHS') =>
  ev('item_needs_attention', { data: { item_id, reason, label, format } })

describe('items that need attention', () => {
  test('cannot_play_mold goes out right away', () => {
    const r = play([attention('x', 'cannot_play_mold', 'Wedding')])
    expect(r.notifications).toHaveLength(1)
    expect(r.notifications[0]).toMatchObject({ type: 'item_needs_attention', key: 'ord_1:item_needs_attention:x' })
  })

  test('a reason not in the data also goes out right away', () => {
    expect(play([attention('x', 'water_damage')]).notifications).toHaveLength(1)
  })

  test('tape_broken_repairing does not go out right away', () => {
    expect(decide(initialState(), attention('x', 'tape_broken_repairing')).notifications).toEqual([])
  })

  test('a repairing item is recorded for the digest with nothing told yet', () => {
    const order = replay([attention('x', 'tape_broken_repairing', 'Wedding')]).state.orders['ord_1']!
    expect(order.attention['x']).toEqual({
      reason: 'tape_broken_repairing', label: 'Wedding', reportedAt: '2026-12-01T10:00:00Z',
      sentImmediately: false, toldRepairing: false, toldFixed: false,
    })
  })

  test('the same report again (new event_id) changes nothing and sends nothing', () => {
    const once = play([attention('x', 'cannot_play_mold')])
    const twice = play([attention('x', 'cannot_play_mold'), attention('x', 'cannot_play_mold')])
    expect(twice.notifications).toHaveLength(1)
    expect(twice.state.orders['ord_1']!.attention).toEqual(once.state.orders['ord_1']!.attention)
  })

  test('a repair that turns into "cannot play" goes out right away', () => {
    const r = play([attention('x', 'tape_broken_repairing'), attention('x', 'cannot_play_mold')])
    expect(r.notifications.map(n => n.key)).toEqual(['ord_1:item_needs_attention:x'])
    expect(r.state.orders['ord_1']!.attention['x']!.sentImmediately).toBe(true)
  })

  test('bad news still goes out after the order is ready', () => {
    const r = play([ev('order_ready'), attention('x', 'cannot_play_mold')])
    expect(r.notifications.map(n => n.type)).toEqual(['order_ready', 'item_needs_attention'])
  })

  test('without an item_id: one warning, nothing sent', () => {
    const r = play([ev('item_needs_attention', { data: { reason: 'cannot_play_mold' } })])
    expect(r.warnings).toHaveLength(1)
    expect(r.notifications).toEqual([])
  })
})

describe('attentionText', () => {
  test('mold names the cause gently, the item, and what happens next', () => {
    const text = attentionText('Wedding', 'cannot_play_mold', 'VHS')
    expect(text).toContain("We found mold on your tape 'Wedding'")
    expect(text).toContain("We're so sorry")
    expect(text).toContain('coming home')
  })

  test('without a label it still reads naturally', () => {
    expect(attentionText('', 'cannot_play_mold', 'VHS')).toContain('We found mold on one of your tapes')
  })

  test('film is called a film reel, not a tape', () => {
    expect(attentionText('Lake trip', 'cannot_play_mold', '8mm film')).toContain("your film reel 'Lake trip'")
  })

  test('an unfamiliar reason gets an honest, general message', () => {
    const text = attentionText('Wedding', 'water_damage', 'VHS')
    expect(text).toContain("'Wedding'")
    expect(text).not.toContain('mold')
  })
})
