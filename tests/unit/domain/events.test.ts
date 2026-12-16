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

  test.each(['yesterday', '2026-12-01', '2026-12-01T10:00:00+02:00', '2026-12-01T10:00:00.5Z'])(
    'rejects occurred_at %j: only YYYY-MM-DDTHH:MM:SSZ compares correctly as text',
    occurred_at => {
      expect(parseEvent({ ...valid, occurred_at }).ok).toBe(false)
    },
  )

  test('missing data becomes {}', () => {
    const { data: _ignored, ...withoutData } = valid
    const result = parseEvent(withoutData)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.event.data).toEqual({})
  })
})
