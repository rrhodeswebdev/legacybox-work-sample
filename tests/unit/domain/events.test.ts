import { describe, expect, test } from 'vitest'
import { dataCounts, dataString, parseEvent, type LbEvent } from '../../../src/domain/events'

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

describe('dataCounts', () => {
  const withData = (data: Record<string, unknown>): LbEvent => ({ ...valid, data })

  test('reads format counts', () => {
    expect(dataCounts(withData({ counts: { VHS: 4, photos: 1 } }))).toEqual({ VHS: 4, photos: 1 })
  })

  test('null when counts is missing or not an object', () => {
    expect(dataCounts(withData({}))).toBeNull()
    expect(dataCounts(withData({ counts: 'lots' }))).toBeNull()
  })

  test('drops non-number entries', () => {
    expect(dataCounts(withData({ counts: { VHS: 2, photos: 'some' } }))).toEqual({ VHS: 2 })
  })
})

describe('dataString', () => {
  const withData = (data: Record<string, unknown>): LbEvent => ({ ...valid, data })

  test('reads a string field', () => {
    expect(dataString(withData({ item_id: 'itm_1' }), 'item_id')).toBe('itm_1')
  })

  test("'' when missing or not a string", () => {
    expect(dataString(withData({}), 'item_id')).toBe('')
    expect(dataString(withData({ item_id: 7 }), 'item_id')).toBe('')
  })
})
