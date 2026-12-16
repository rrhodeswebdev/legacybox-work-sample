import { expect, test } from 'vitest'
import { readEventsFile } from '../../../src/infrastructure/files/events-file'

test('reads all 134 events in file order', () => {
  const raws = readEventsFile('data/events.json')
  expect(raws).toHaveLength(134)
  expect((raws[0] as { event_id: string }).event_id).toBe('evt_0112')
})
