import { describe, expect, test } from 'vitest'
import { decide } from '../../../src/domain/decide'
import { initialState } from '../../../src/domain/state'
import { ev, play } from '../../fixtures/builders'

describe('decide', () => {
  test('a repeated event_id produces nothing and leaves state unchanged', () => {
    const e = ev('order_quality_checked')
    const first = decide(initialState(), e)
    const second = decide(first.state, e)
    expect(second.notifications).toEqual([])
    expect(second.state).toEqual(first.state)
  })

  test('decide does not mutate its input state', () => {
    const s = initialState()
    const before = structuredClone(s)
    decide(s, ev('items_counted', { data: { counts: { VHS: 1 } } }))
    expect(s).toEqual(before)
  })

  test('a late event does not move the watermark backwards', () => {
    const r = play([
      ev('order_quality_checked', { occurred_at: '2026-12-02T10:00:00Z' }),
      ev('order_quality_checked', { occurred_at: '2026-12-01T09:00:00Z' }),
    ])
    expect(r.state.watermark).toBe('2026-12-02T10:00:00Z')
  })

  test('unknown event type: one warning, nothing sent', () => {
    const r = play([ev('box_lost')])
    expect(r.warnings).toHaveLength(1)
    expect(r.notifications).toEqual([])
  })

  test('malformed input: one warning, no throw, state unchanged', () => {
    const r = decide(initialState(), { event_id: 'x' })
    expect(r.warnings).toHaveLength(1)
    expect(r.state).toEqual(initialState())
  })

  test('a known event type produces no warning', () => {
    expect(play([ev('order_quality_checked')]).warnings).toEqual([])
  })
})
