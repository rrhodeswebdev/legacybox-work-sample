import { parseEvent } from './events'
import { flushDay } from './digest'
import { applyEvent } from './rules'
import { emptyStep, initialState, thenStep, type EngineState, type Step } from './state'

/** The UTC calendar date of an ISO timestamp. */
const day = (iso: string): string => iso.slice(0, 10)

const later = (a: string | null, b: string): string => (a === null || b > a ? b : a)

/**
 * Processes one raw event, in arrival order:
 * validate → drop duplicates → close the previous day if this event starts a new one
 * → advance the watermark → apply the rule for its type.
 */
export const decide = (state: EngineState, raw: unknown): Step => {
  const parsed = parseEvent(raw)
  if (!parsed.ok) return { ...emptyStep(state), warnings: [`skipped event: ${parsed.error}`] }
  const e = parsed.event
  if (state.seenEventIds.includes(e.event_id)) return emptyStep(state)

  const seen: EngineState = { ...state, seenEventIds: [...state.seenEventIds, e.event_id] }
  const closed =
    seen.watermark !== null && day(e.occurred_at) > day(seen.watermark)
      ? flushDay(seen, day(seen.watermark), e.occurred_at)
      : emptyStep(seen)

  return thenStep(closed, s => {
    const watermark = later(s.watermark, e.occurred_at)
    return applyEvent({ ...s, watermark }, e, watermark)
  })
}

/** Closes the last open day. Call once the feed is done. */
export const finish = (state: EngineState): Step =>
  state.watermark === null ? emptyStep(state) : flushDay(state, day(state.watermark), state.watermark)

/** Replays events in arrival order: a fold over `decide`. Does not call `finish`. */
export const replay = (raws: readonly unknown[], start: EngineState = initialState()): Step =>
  raws.reduce<Step>((acc, raw) => thenStep(acc, s => decide(s, raw)), emptyStep(start))
