/**
 * npm run scale [-- 1 10 100 1000]
 * Evidence for the README's "what breaks first at 100x":
 *  1. times a replay of events.json copied N times (new ids per copy, interleaved in arrival order);
 *  2. shows what one event with a wrong future date does to everyone's digests.
 */
import { finish, replay } from '../src/domain/decide'
import { thenStep, type Step } from '../src/domain/state'
import { readEventsFile } from '../src/infrastructure/files/events-file'

type Raw = Record<string, unknown>
const base = readEventsFile('data/events.json') as readonly Raw[]
const run = (feed: readonly unknown[]): Step => thenStep(replay(feed), finish)

/** Copy i of the feed gets its own customers, orders and event ids; copies interleave as a real feed would. */
const scaled = (k: number): Raw[] =>
  base.flatMap(e =>
    Array.from({ length: k }, (_, i) => ({ ...e, event_id: `${e['event_id']}_${i}`, order_id: `${e['order_id']}_${i}`, customer_id: `${e['customer_id']}_${i}` })),
  )

const sizes = process.argv.slice(2).map(Number).filter(n => n > 0)
console.log('Volume | events | total | per event | messages | digests')
for (const k of sizes.length > 0 ? sizes : [1, 10, 100]) {
  const feed = scaled(k)
  const start = performance.now()
  const r = run(feed)
  const ms = performance.now() - start
  console.log(`${k}x | ${feed.length} | ${ms.toFixed(0)} ms | ${((ms / feed.length) * 1000).toFixed(0)} µs | ${r.notifications.length} | ${r.digests.length}`)
}

const digestLines = (r: Step): string[] =>
  r.digests.map(d => `  ${d.date} ${d.customer_id}: ${d.orders.map(o => `${o.order_id} ${o.done === null ? 'ready' : `${o.done}/${o.total ?? '?'}`}`).join(', ')}`)

const badClock = { event_id: 'evt_bad_clock', order_id: 'ord_other', customer_id: 'cus_other', type: 'order_quality_checked', occurred_at: '2026-12-09T08:00:00Z', data: {} }
console.log('\nDigests from events.json as it is:')
console.log(digestLines(run(base)).join('\n'))
console.log('\nThe same file with one unrelated event dated Dec 9 arriving 11th:')
console.log(digestLines(run([...base.slice(0, 10), badClock, ...base.slice(10)])).join('\n'))
