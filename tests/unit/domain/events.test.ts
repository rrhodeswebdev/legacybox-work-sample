import { describe, expect, test } from 'vitest'
import { parseEvent } from '../../../src/domain/events'

const valid = {
  event_id: 'e1',
  order_id: 'o',
  customer_id: 'c',
  type: 'box_received',
  occurred_at: '2026-12-01T00:00:00Z',
  data: {},
}

describe('parseEvent', () => {
  test('parses a valid event', () => {
    expect(parseEvent(valid).ok).toBe(true)
  })

  test.each([
    null,
    'x',
    [],
    { event_id: 'e1' },
    { event_id: 'e1', order_id: 'o', customer_id: 'c', type: 'box_received' },
  ])('rejects %j without throwing', raw => {
    expect(parseEvent(raw).ok).toBe(false)
  })

  test('missing data becomes {}', () => {
    const { data: _ignored, ...withoutData } = valid
    const result = parseEvent(withoutData)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.event.data).toEqual({})
  })
})
