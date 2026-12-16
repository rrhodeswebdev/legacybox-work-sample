import { expect, test } from 'vitest'
import { emptyStep, initialState, thenStep, type Step } from '../../../src/domain/state'

test('thenStep runs the next step on the new state and concatenates outputs', () => {
  const a: Step = { ...emptyStep(initialState()), warnings: ['first'] }
  const r = thenStep(a, s => ({ ...emptyStep({ ...s, watermark: '2026-12-01T00:00:00Z' }), warnings: ['second'] }))
  expect(r.warnings).toEqual(['first', 'second'])
  expect(r.state.watermark).toBe('2026-12-01T00:00:00Z')
})
