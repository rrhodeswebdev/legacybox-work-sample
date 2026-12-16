/** One event from the facility feed, after validation. */
export interface LbEvent {
  readonly event_id: string
  readonly order_id: string
  readonly customer_id: string
  readonly type: string
  readonly occurred_at: string
  readonly data: Readonly<Record<string, unknown>>
}

export type ParseResult =
  | { readonly ok: true; readonly event: LbEvent }
  | { readonly ok: false; readonly error: string }

const REQUIRED = ['event_id', 'order_id', 'customer_id', 'type', 'occurred_at'] as const

/** The feed's timestamp format. Only this exact shape orders correctly as text. */
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

const daysIn = (year: number, month: number): number =>
  month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31

/** The right shape and a moment that exists: no Dec 99, no Feb 29 outside leap years, no 24:00. */
const isUtcTimestamp = (s: string): boolean => {
  if (!UTC_TIMESTAMP.test(s)) return false
  const [y, mo, d, h, mi, se] = s.match(/\d+/g)!.map(Number) as [number, number, number, number, number, number]
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo) && h <= 23 && mi <= 59 && se <= 59
}

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Validates raw input at the edge of the domain. Never throws. */
export const parseEvent = (raw: unknown): ParseResult => {
  if (!isRecord(raw)) return { ok: false, error: 'event is not an object' }
  const missing = REQUIRED.filter(key => typeof raw[key] !== 'string' || raw[key] === '')
  if (missing.length > 0) return { ok: false, error: `event is missing ${missing.join(', ')}` }
  if (!isUtcTimestamp(raw.occurred_at as string)) {
    return { ok: false, error: `occurred_at must be a real UTC time like 2026-12-01T10:00:00Z, got ${String(raw.occurred_at)}` }
  }
  return {
    ok: true,
    event: {
      event_id: raw.event_id as string,
      order_id: raw.order_id as string,
      customer_id: raw.customer_id as string,
      type: raw.type as string,
      occurred_at: raw.occurred_at as string,
      data: isRecord(raw.data) ? raw.data : {},
    },
  }
}

/** A string field from `data`, or '' when it is missing or not a string. */
export const dataString = (e: LbEvent, key: string): string => {
  const value = e.data[key]
  return typeof value === 'string' ? value : ''
}

/** `data.counts` as format → number, or null when absent or malformed. Non-number entries are dropped. */
export const dataCounts = (e: LbEvent): Readonly<Record<string, number>> | null => {
  const counts = e.data.counts
  if (!isRecord(counts)) return null
  return Object.fromEntries(
    Object.entries(counts).filter((entry): entry is [string, number] => typeof entry[1] === 'number'),
  )
}
