# Order Progress Updates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replay the Legacybox event feed in arrival order and decide what each family hears right away, what goes in one daily digest per customer, and what they never hear; expose it as a command and a small Hono API.

**Architecture:** Functional core, imperative shell. `src/domain` is pure functions over `readonly` data: `decide(state, raw)` parses, drops duplicates, advances a UTC watermark (flushing the previous day's digests when the day changes) and applies one handler per event type, returning new state plus messages; replay is a `reduce`. `src/application` wraps that in `ingest(store)`, where a store is two functions (`load`, `save`). Files, HTML, HTTP and the CLI are edges that import inward. No classes.

**Tech Stack:** TypeScript, Node, `tsx`, Vitest, Hono + `@hono/node-server`.

**Spec:** `docs/specs/2026-12-15-order-updates-design.md`

## Global Constraints

- TypeScript; Node + `tsx` to run; Vitest for tests; Hono on Node via `@hono/node-server`. No other runtime dependencies, no FP libraries.
- **Functional:** no `class` declarations in `src/`. Domain types are `readonly`; domain functions never mutate their inputs and return new values. Validation returns `{ ok: true, … } | { ok: false, error }`; only edges (CLI, server, file adapters) may throw.
- **Import rule:** `domain` → `domain` only; `application` → `domain`, `application`; edges import inward. Enforced by `tests/architecture.test.ts`.
- No `Date.now()` or `new Date(` in `src/domain`: "now" is the watermark. A day is `occurred_at.slice(0, 10)` (UTC). No time zones.
- No new statuses: rules key only on event `type` and `data.reason`.
- At most one digest per customer per UTC day, one section per order.
- Tests refer to events by `event_id`, never by file position.
- Each task's commit also ticks that task's checkboxes in this plan (candidate's decision): a checked task means built and tested; candidate approval shows as the next task starting, or as `review:` commits.
- **Every task ends by stopping for the candidate's review.** Fixes the candidate asks for go in their own commit whose message starts `review:` and says what was wrong. Never squash, never amend a reviewed commit.
- Commits carry no `Co-Authored-By` or other AI attribution trailer (candidate's decision). `AGENTS.md` states this under its commit conventions.
- Time: the candidate tracks total working time themselves, across several evening sessions; Claude does not track or report time. Priority order if time runs short: Tasks 1–9 are the core slice, Task 10 (HTTP) next, Tasks 11–13 the writing. The candidate decides when to stop coding and move to the writing; the README says what was cut.

## Review Focus

- **Malformed event** (not an object, or missing `event_id`, `order_id`, `customer_id`, `type` or `occurred_at`): a warning, never a crash, state unchanged. Test in Task 2.
- **First event for an order is `order_ready`** (no box, no count): ready message sends, no box message ever, a later `box_received` is dropped. Test in Task 4.
- **`items_counted` with empty counts** (`{}`): digest section has `total: null`, renders "N done" with no "of 0". Tests in Tasks 6 and 8.
- **Labels with `<`, `>`, `&`, quotes**: escaped in digest HTML. Test in Task 8.
- **`POST /events` body that is neither an object nor an array**: 400 `{ error }`, store unchanged. Test in Task 10.

---

## File Structure

```
AGENTS.md  CLAUDE.md  README.md  BRIEF.md
package.json  tsconfig.json  vitest.config.ts  .gitignore
data/events.json
docs/specs/…-design.md   docs/plans/…md   docs/assessment.md (gitignored)   docs/ai-transcripts/
src/domain/        CONTEXT.md  events.ts  state.ts  messages.ts  rules.ts  digest.ts  decide.ts
src/application/   CONTEXT.md  ports.ts  ingest.ts
src/infrastructure/CONTEXT.md  memory/store.ts  files/events-file.ts  files/write-output.ts  render/digest-html.ts
src/http/          CONTEXT.md  app.ts  routes/events.ts  routes/customers.ts  routes/digests.ts  routes/health.ts
src/cli/replay.ts  src/config.ts  src/server.ts
tests/fixtures/builders.ts  tests/architecture.test.ts  tests/events-file.test.ts
tests/unit/domain/*.test.ts  tests/unit/infrastructure/*.test.ts  tests/integration/*.test.ts
```

---

### Task 1: Scaffold, agent guidance, event parsing

**Files:**
- Create: `.gitignore`, `package.json`, `tsconfig.json`, `vitest.config.ts`, `AGENTS.md`, `CLAUDE.md`, `src/{domain,application,infrastructure,http}/CONTEXT.md`, `src/domain/events.ts`, `src/infrastructure/files/events-file.ts`, `tests/architecture.test.ts`, `tests/unit/domain/events.test.ts`, `tests/unit/infrastructure/events-file.test.ts`

**Interfaces:**
- Produces (`src/domain/events.ts`):

```ts
export interface LbEvent {
  readonly event_id: string; readonly order_id: string; readonly customer_id: string
  readonly type: string; readonly occurred_at: string
  readonly data: Readonly<Record<string, unknown>>
}
export type ParseResult = { readonly ok: true; readonly event: LbEvent } | { readonly ok: false; readonly error: string }
export const parseEvent: (raw: unknown) => ParseResult
export const dataString: (e: LbEvent, key: string) => string      // '' if missing or not a string
export const dataCounts: (e: LbEvent) => Readonly<Record<string, number>> | null
```

- Produces (`src/infrastructure/files/events-file.ts`): `readEventsFile(path: string): readonly unknown[]` — throws (edge) if the file's top level is not an array.

- [x] **Step 1: Ignore first, then init git and commit the planning docs**

`docs/assessment.md` (the assessment text) already exists from planning. `.gitignore`: `node_modules/`, `out/`, `docs/assessment.md`. Then:

```bash
cd ~/Projects/legacybox-work-sample && git init
git add .gitignore docs data && git status --short   # confirm docs/assessment.md is NOT listed
git commit -m "docs: add design spec, implementation plan and assessment data"
```

- [x] **Step 2: Scaffold**

`package.json`: `"type": "module"`; scripts `test: vitest run`, `typecheck: tsc --noEmit`, `replay: tsx src/cli/replay.ts`, `dev: tsx src/server.ts`.

```bash
npm install hono @hono/node-server
npm install -D typescript tsx vitest @types/node
```

`tsconfig.json`: `strict`, `target: ES2022`, `module: ESNext`, `moduleResolution: Bundler`, `noEmit`, include `src`, `tests`.

- [x] **Step 3: Agent guidance files**

`AGENTS.md` (under 60 lines, routes, never copies the rules): one-line identity; "Where things live" table (design = single source of truth for rules; plan = status via checkboxes; `src/<layer>/CONTEXT.md`; `tests/`, `data/`, `out/`); "Route by task" table (building → next unchecked plan task, stop at candidate review; changing a rule → design Rules table, then `src/domain/CONTEXT.md`; README/BRIEF → plan Task 11/12); "Always" list: functional rules, import rule, UTC only, no new statuses, tests by `event_id`, commit conventions (small commits, `review:` prefix for review fixes, never squash, no `Co-Authored-By` trailer).
`CLAUDE.md`: exactly `@AGENTS.md`.
Each `src/<layer>/CONTEXT.md`, five short sections: one job · May import · Read first · Do NOT load · Check (test command, then candidate review). Import lines as in Global Constraints.

- [x] **Step 4: Write failing tests**

```ts
// tests/unit/domain/events.test.ts
test('parses a valid event', () => {
  expect(parseEvent({ event_id: 'e1', order_id: 'o', customer_id: 'c', type: 'box_received', occurred_at: '2026-12-01T00:00:00Z', data: {} }).ok).toBe(true)
})
test.each([null, 'x', [], { event_id: 'e1' }, { event_id: 'e1', order_id: 'o', customer_id: 'c', type: 'box_received' }])(
  'rejects %j without throwing', raw => { expect(parseEvent(raw).ok).toBe(false) })
test('missing data becomes {}', () => { /* valid event without data → ok, event.data equals {} */ })

// tests/unit/infrastructure/events-file.test.ts
test('reads all 134 events in file order', () => {
  const raws = readEventsFile('data/events.json')
  expect(raws).toHaveLength(134); expect((raws[0] as any).event_id).toBe('evt_0112')
})

// tests/architecture.test.ts — walk src/ with fs.readdirSync({ recursive: true })
test('domain imports only from domain', () => { /* every import specifier in src/domain/**.ts starts with './' */ })
test('application imports only from domain and application', () => { /* specifiers start with './' or '../domain/' */ })
test('no classes in src', () => { /* no file in src/ matches /^\s*(export\s+)?(abstract\s+)?class\s/m */ })
test('domain never reads the wall clock', () => { /* no src/domain file contains 'Date.now(' or 'new Date(' */ })
```

- [x] **Step 5: Run** `npm test` → events/file tests FAIL (modules missing); architecture tests PASS (nothing to violate yet).
- [x] **Step 6: Implement** `parseEvent`, `dataString`, `dataCounts`, `readEventsFile`.
- [x] **Step 7: Run** `npm test && npm run typecheck` → all PASS.
- [x] **Step 8: Commit** `chore: scaffold service, agent guidance, event parsing and architecture checks`
- [x] **Step 9: Stop for candidate review**

---

### Task 2: Domain core — state, dedupe, watermark, replay fold

**Files:** Create `src/domain/state.ts`, `src/domain/rules.ts` (only the unknown-type warning for now), `src/domain/digest.ts` (`flushDay` returns `emptyStep(state)` until Task 6), `src/domain/decide.ts`, `tests/fixtures/builders.ts`, `tests/unit/domain/decide.test.ts`

**Interfaces:**
- Produces (`src/domain/state.ts`) — every field `readonly`, every array `readonly T[]`:

```ts
export type StageType = 'box_received' | 'item_digitized' | 'order_ready' | 'box_shipped_back'
export type NotifyType = StageType | 'item_needs_attention'
export const STAGE: Readonly<Record<StageType, number>>   // { box_received: 1, item_digitized: 2, order_ready: 3, box_shipped_back: 4 }
export interface Notification { key: string; customer_id: string; order_id: string; type: NotifyType; event_id: string | null; sent_at: string; text: string }
export interface AttentionItem { reason: string; label: string; sentImmediately: boolean; toldRepairing: boolean; toldFixed: boolean }
export interface OrderState {
  order_id: string; customer_id: string
  toldStage: number                       // highest STAGE the family has been told
  boxHeld: boolean                        // box_received seen, message not sent yet
  counts: Readonly<Record<string, number>> | null
  digitized: readonly string[]            // unique item_ids
  items: Readonly<Record<string, { label: string; format: string }>>
  newSinceDigest: readonly string[]
  attention: Readonly<Record<string, AttentionItem>>
}
export interface EngineState { seenEventIds: readonly string[]; sentKeys: readonly string[]; watermark: string | null; orders: Readonly<Record<string, OrderState>> }
export interface DigestOrder { order_id: string; done: number; total: number | null; newItems: readonly { item_id: string; label: string; format: string }[]; attention: readonly { item_id: string; label: string; reason: string; fixed: boolean }[] }
export interface Digest { customer_id: string; date: string; orders: readonly DigestOrder[] }
export interface Step { state: EngineState; notifications: readonly Notification[]; digests: readonly Digest[]; warnings: readonly string[] }

export const initialState: () => EngineState
export const emptyStep: (state: EngineState) => Step
export const thenStep: (a: Step, f: (s: EngineState) => Step) => Step   // runs f on a.state, concatenates outputs
export const orderFor: (state: EngineState, e: LbEvent) => OrderState   // existing or a fresh one
export const withOrder: (state: EngineState, order: OrderState) => EngineState
export const notify: (state: EngineState, n: Notification) => Step   // adds n.key to sentKeys; emptyStep if key already sent
```

- Produces (`src/domain/rules.ts`): `applyEvent(state: EngineState, e: LbEvent, now: string): Step`
- Produces (`src/domain/digest.ts`): `flushDay(state: EngineState, date: string, now: string): Step`
- Produces (`src/domain/decide.ts`): `decide(state: EngineState, raw: unknown): Step`; `finish(state: EngineState): Step`; `replay(raws: readonly unknown[], start?: EngineState): Step` (= `raws.reduce` over `decide` with `thenStep`, then **not** finished — callers call `finish` explicitly).
- Test builder (`tests/fixtures/builders.ts`): `ev(type: string, over?: Partial<LbEvent>): LbEvent` — auto-increments `event_id`; defaults `order_id: 'ord_1'`, `customer_id: 'cus_1'`, `occurred_at: '2026-12-01T10:00:00Z'`, `data: {}`. `play(events) = thenStep(replay(events), finish)`.

`decide` order of operations:

```
parse raw → not ok: warning, state unchanged
event_id in seenEventIds → emptyStep
seenEventIds + event_id
if watermark && day(occurred_at) > day(watermark): step = flushDay(state, day(watermark), occurred_at)
watermark = max(watermark, occurred_at)
then applyEvent(state, event, watermark)
```

`finish`: `watermark ? flushDay(state, day(watermark), watermark) : emptyStep(state)`.

- [x] **Step 1: Write failing tests** `tests/unit/domain/decide.test.ts`

```ts
test('a repeated event_id produces nothing and leaves state unchanged', () => {
  const e = ev('order_quality_checked'); const first = decide(initialState(), e)
  const second = decide(first.state, e)
  expect(second.notifications).toEqual([]); expect(second.state).toEqual(first.state)
})
test('decide does not mutate its input state', () => {
  const s = initialState(); const before = structuredClone(s)
  decide(s, ev('items_counted', { data: { counts: { VHS: 1 } } })); expect(s).toEqual(before)
})
test('a late event does not move the watermark backwards', () => {
  const r = play([ev('order_quality_checked', { occurred_at: '2026-12-02T10:00:00Z' }), ev('order_quality_checked', { occurred_at: '2026-12-01T09:00:00Z' })])
  expect(r.state.watermark).toBe('2026-12-02T10:00:00Z')
})
test('unknown event type: one warning, nothing sent', () => {
  const r = play([ev('box_lost')]); expect(r.warnings).toHaveLength(1); expect(r.notifications).toEqual([])
})
test('malformed input: one warning, no throw, state unchanged', () => {
  const r = decide(initialState(), { event_id: 'x' }); expect(r.warnings).toHaveLength(1); expect(r.state).toEqual(initialState())
})
```

- [x] **Step 2: Run** `npx vitest run tests/unit/domain/decide.test.ts` → FAIL
- [x] **Step 3: Implement** the files above. Immutable updates by spread (`{ ...state, orders: { ...state.orders, [id]: next } }`).
- [x] **Step 4: Run** `npm test && npm run typecheck` → PASS (architecture tests included)
- [x] **Step 5: Commit** `feat: pure domain core with dedupe, UTC watermark and replay fold`
- [x] **Step 6: Stop for candidate review**

---

### Task 3: Box arrival message (`box_received` + `items_counted`)

**Files:** Create `src/domain/messages.ts`, `tests/unit/domain/box.test.ts`; Modify `src/domain/rules.ts`

**Interfaces:**
- Produces (`src/domain/messages.ts`, all pure `→ string`): `boxText(counts: Readonly<Record<string, number>> | null)` (with counts, lists them: `"4 VHS, 1 8mm film, 1 photos"`; without, plain "we've got your box"), `startedText()`, `readyText()`, `shippedText()`, `attentionText(label: string, reason: string)`.
- Produces (`src/domain/rules.ts`): `sendStage(state: EngineState, orderId: string, type: StageType, eventId: string | null, now: string, text: string): Step` — `emptyStep` if `STAGE[type] <= order.toldStage`. If `STAGE[type] > 1 && toldStage < 1 && boxHeld`, first sends the held box message (`boxText(order.counts)`, `event_id: null`) via `thenStep`. Sends through `notify` with key `${order_id}:${type}`, sets `toldStage`.

Rules: `box_received` → `toldStage >= 1` ? nothing : `boxHeld = true`. `items_counted` → store counts; if `toldStage < 1`: `boxHeld = false`, `sendStage('box_received', event_id, now, boxText(counts))`.

- [x] **Step 1: Write failing tests**

```ts
test('box message waits for the count and includes it', () => {
  const r = play([ev('box_received'), ev('items_counted', { data: { counts: { VHS: 4, photos: 1 } } })])
  expect(r.notifications).toHaveLength(1)
  expect(r.notifications[0]).toMatchObject({ type: 'box_received', key: 'ord_1:box_received' })
  expect(r.notifications[0].text).toContain('4 VHS')
})
test('count before box_received sends the message; the late box_received sends nothing', () => {
  const r = play([ev('items_counted', { data: { counts: { VHS: 2 } } }), ev('box_received')])
  expect(r.notifications.map(n => n.type)).toEqual(['box_received'])
})
```

- [x] **Step 2: Run** `npx vitest run tests/unit/domain/box.test.ts` → FAIL
- [x] **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → PASS
- [x] **Step 5: Commit** `feat: box arrival message waits for the item count`
- [x] **Step 6: Stop for candidate review**

---

### Task 4: Lifecycle messages (started, ready, shipped, quality check)

**Files:** Modify `src/domain/rules.ts`; Create `tests/unit/domain/lifecycle.test.ts`

Rules: `item_digitized` → `item_id` already in `digitized`: nothing. Else add to `digitized` and `items`; add to `newSinceDigest` only if `toldStage < STAGE.order_ready`; then `sendStage('item_digitized', …, startedText())`. `order_ready` / `box_shipped_back` → `sendStage`. `order_quality_checked` → nothing.

- [x] **Step 1: Write failing tests**

```ts
test('only the first digitized item sends "started"', () => {
  const r = play([ev('item_digitized', { data: { item_id: 'a' } }), ev('item_digitized', { data: { item_id: 'b' } })])
  expect(r.notifications.filter(n => n.type === 'item_digitized')).toHaveLength(1)
})
test('quality check is never sent', () => { expect(play([ev('order_quality_checked')]).notifications).toEqual([]) })
test('order whose first event is order_ready: nothing earlier is ever sent', () => {
  const r = play([ev('order_ready'), ev('item_digitized', { data: { item_id: 'a' } }), ev('box_received'), ev('order_ready')])
  expect(r.notifications.map(n => n.type)).toEqual(['order_ready'])
})
test('a held box message is released before "started"', () => {
  const r = play([ev('box_received'), ev('item_digitized', { data: { item_id: 'a' } })])
  expect(r.notifications.map(n => n.type)).toEqual(['box_received', 'item_digitized'])
})
test('happy path in order', () => {
  const r = play([ev('box_received'), ev('items_counted', { data: { counts: { VHS: 1 } } }), ev('item_digitized', { data: { item_id: 'a' } }),
    ev('order_quality_checked'), ev('order_ready'), ev('box_shipped_back')])
  expect(r.notifications.map(n => n.type)).toEqual(['box_received', 'item_digitized', 'order_ready', 'box_shipped_back'])
})
```

- [x] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → PASS
- [x] **Step 5: Commit** `feat: started, ready and shipped messages; drop anything no longer true`
- [x] **Step 6: Stop for candidate review**

---

### Task 5: Attention items that go out right away

**Files:** Modify `src/domain/rules.ts`; Create `tests/unit/domain/attention.test.ts`

Rules: `item_needs_attention` with `reason === 'tape_broken_repairing'` → record in `attention` (all flags false); the digest handles it. Any other reason → `notify` with key `${order_id}:item_needs_attention:${item_id}`, text `attentionText(label, reason)`, record with `sentImmediately: true`. Not gated by stage.

- [ ] **Step 1: Write failing tests**

```ts
test('cannot_play_mold goes out right away', () => {
  const r = play([ev('item_needs_attention', { data: { item_id: 'x', reason: 'cannot_play_mold', label: 'Wedding' } })])
  expect(r.notifications).toHaveLength(1)
  expect(r.notifications[0]).toMatchObject({ type: 'item_needs_attention', key: 'ord_1:item_needs_attention:x' })
})
test('a reason not in the data also goes out right away', () => {
  expect(play([ev('item_needs_attention', { data: { item_id: 'x', reason: 'water_damage' } })]).notifications).toHaveLength(1)
})
test('tape_broken_repairing does not go out right away', () => {
  expect(decide(initialState(), ev('item_needs_attention', { data: { item_id: 'x', reason: 'tape_broken_repairing' } })).notifications).toEqual([])
})
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → PASS
- [ ] **Step 5: Commit** `feat: problem items that cannot wait go out right away`
- [ ] **Step 6: Stop for candidate review**

---

### Task 6: Daily digest (`flushDay`)

**Files:** Modify `src/domain/digest.ts`; Create `tests/unit/domain/digest.test.ts`

Algorithm per order (one `Digest` per customer with ≥ 1 non-empty section, orders in first-seen order):

```
if boxHeld && toldStage < 1 → box notification boxText(null), event_id null, sent_at now; toldStage 1; boxHeld false
newItems = toldStage < STAGE.order_ready ? newSinceDigest : []
done = digitized.length; total = counts ? (sum(counts) || null) : null
for attention items not sentImmediately and not toldFixed:
  fixed = digitized includes item_id
  fixed → line { fixed: true }, toldFixed = true
  else if !toldRepairing && toldStage < STAGE.order_ready → line { fixed: false }, toldRepairing = true
newSinceDigest = []
section empty ⇔ no newItems and no attention lines
```

- [ ] **Step 1: Write failing tests** (`D1 = '2026-12-01T10:00:00Z'`, `D2 = '2026-12-02T10:00:00Z'`, `D3 = '2026-12-03T10:00:00Z'`)

```ts
test('one digest per customer per day, a section per order', () => {
  const r = play([
    ev('items_counted', { order_id: 'o1', data: { counts: { VHS: 3 } }, occurred_at: D1 }),
    ev('item_digitized', { order_id: 'o1', data: { item_id: 'a', label: 'Xmas' }, occurred_at: D1 }),
    ev('items_counted', { order_id: 'o2', data: { counts: { VHS: 1 } }, occurred_at: D1 }),
    ev('item_digitized', { order_id: 'o2', data: { item_id: 'b' }, occurred_at: D1 }),
    ev('order_quality_checked', { occurred_at: D2 })])
  expect(r.digests).toHaveLength(1)
  expect(r.digests[0]).toMatchObject({ customer_id: 'cus_1', date: '2026-12-01' })
  expect(r.digests[0].orders.map(o => [o.order_id, o.done, o.total])).toEqual([['o1', 1, 3], ['o2', 1, 1]])
})
```

Write each of these out in full with the setup and assertion named:
- `repair told with the fix when both happen the same day` — D1 attention `tape_broken_repairing` on `x` + D1 `item_digitized` `x`, D2 event → D1 digest attention `[{ item_id: 'x', fixed: true }]`.
- `open repair says repairing, then the next digest says fixed` — D1 attention; D2 digitized `x`; D3 event → D1 `fixed: false`, D2 `fixed: true`.
- `"being repaired" is dropped once the order is ready` — D1 attention + D1 `order_ready`, D2 event → no attention line for `x`.
- `progress is dropped once the order is ready` — D1 digitized + D1 `order_ready`, D2 event → no digest dated 2026-12-01.
- `box with no count by the flush goes out plain at the flush` — D1 `box_received`; D2 event → one `box_received` notification, `event_id: null`, `sent_at: D2`.
- `empty counts give total null` — `items_counted` `{}` + digitized, D2 event → `total: null`.
- `finish flushes the last day` — single-day input → `play` yields 1 digest.

- [ ] **Step 2: Run** `npx vitest run tests/unit/domain/digest.test.ts` → FAIL
- [ ] **Step 3: Implement** `flushDay` (pure; build the new orders record with spreads).
- [ ] **Step 4: Run** `npm test && npm run typecheck` → PASS
- [ ] **Step 5: Commit** `feat: one daily digest per customer with progress and repairs`
- [ ] **Step 6: Stop for candidate review**

---

### Task 7: The fixed rules against the real file

**Files:** Create `tests/events-file.test.ts`

Expected values come from a throwaway simulation of the approved rules run during planning. If the code disagrees, find out which is wrong before changing either; never edit a number to make a test pass.

- [ ] **Step 1: Write the tests** — all on `const r = thenStep(replay(readEventsFile('data/events.json')), finish)`

```ts
test('rule 1: nobody gets the same update twice', () => {
  const keys = r.notifications.map(n => n.key); expect(new Set(keys).size).toBe(keys.length)
})
test('rule 2: stage messages per order only move forward', () => { /* per order, STAGE of non-attention notifications strictly increasing */ })
test('rule 3: at most one digest per order per day', () => { /* no (date, order_id) pair appears twice across digests */ })
test('rule 4: the mold item (evt_0111) goes out right away, not in a digest', () => {
  expect(r.notifications.find(n => n.event_id === 'evt_0111')?.type).toBe('item_needs_attention')
  expect(r.digests.flatMap(d => d.orders).flatMap(o => o.attention).some(a => a.item_id === 'itm_88')).toBe(false)
})
test('late box_received for ord_1042 (evt_0001) sends nothing', () => {
  expect(r.notifications.filter(n => n.order_id === 'ord_1042').map(n => n.type)).toEqual(['box_received', 'item_digitized', 'order_ready', 'box_shipped_back'])
  expect(r.notifications.find(n => n.order_id === 'ord_1042' && n.type === 'box_received')?.event_id).toBe('evt_0002')
})
test('duplicate order_ready for ord_2001 (evt_0125) sends once', () => {
  expect(r.notifications.filter(n => n.order_id === 'ord_2001' && n.type === 'order_ready')).toHaveLength(1)
})
test('the 142-item order gets progress, not 142 messages', () => {
  expect(r.notifications.filter(n => n.order_id === 'ord_1043').map(n => n.type)).toEqual(['box_received', 'item_digitized', 'item_needs_attention'])
  expect(r.digests.flatMap(d => d.orders).filter(o => o.order_id === 'ord_1043').map(o => o.done)).toEqual([40, 78, 96])
})
test('the Wedding tape is told broken-and-fixed together on Dec 3', () => {
  const d = r.digests.find(d => d.date === '2026-12-03' && d.customer_id === 'cus_77')!
  expect(d.orders.find(o => o.order_id === 'ord_1042')!.attention).toEqual([expect.objectContaining({ item_id: 'itm_3', fixed: true })])
})
test('totals: 11 notifications, 6 digests', () => {
  expect(r.notifications).toHaveLength(11)
  expect(r.digests.map(d => `${d.date} ${d.customer_id}`)).toEqual(['2026-12-01 cus_88', '2026-12-02 cus_77', '2026-12-03 cus_77', '2026-12-04 cus_77', '2026-12-05 cus_77', '2026-12-06 cus_77'])
})
```

- [ ] **Step 2: Run** `npm test` → PASS with no new implementation. A failure means a bug in Tasks 2–6 or in the simulation: investigate.
- [ ] **Step 3: Commit** `test: check the four fixed rules and the file's traps against events.json`
- [ ] **Step 4: Stop for candidate review**

---

### Task 8: Application layer, store, rendering, replay command

**Files:** Create `src/application/ports.ts`, `src/application/ingest.ts`, `src/infrastructure/memory/store.ts`, `src/infrastructure/render/digest-html.ts`, `src/infrastructure/files/write-output.ts`, `src/config.ts`, `src/cli/replay.ts`, `tests/integration/ingest.test.ts`, `tests/unit/infrastructure/digest-html.test.ts`

**Interfaces:**

```ts
// src/application/ports.ts
export interface ServiceState { readonly engine: EngineState; readonly notifications: readonly Notification[]; readonly digests: readonly Digest[] }
export interface Store { readonly load: () => ServiceState; readonly save: (s: ServiceState) => void }
export type IngestResult = Pick<Step, 'notifications' | 'digests' | 'warnings'>
export const emptyServiceState: () => ServiceState

// src/application/ingest.ts — curried, no classes
export const ingest: (store: Store) => (raws: readonly unknown[]) => IngestResult   // replay from store's engine, append outputs, save
export const close: (store: Store) => () => IngestResult                           // finish(): flush the last day, save
export const notificationsFor: (store: Store) => (customerId: string) => readonly Notification[]
export const digestFor: (store: Store) => (customerId: string, date: string) => Digest | undefined

// src/infrastructure/memory/store.ts
export const createMemoryStore: (initial?: ServiceState) => Store   // closure over one `let`

// src/infrastructure/render/digest-html.ts
export const escapeHtml: (s: string) => string
export const renderDigest: (d: Digest) => string   // full HTML doc; per order "N of TOTAL done" or "N done"; first 10 labelled new items then "and K more"; repair lines; every interpolation escaped

// src/infrastructure/files/write-output.ts
export const writeOutputs: (outDir: string, notifications: readonly Notification[], digests: readonly Digest[]) => void
// writes outDir/notifications.json (pretty) and outDir/digests/<date>_<customer_id>.html

// src/config.ts
export interface Config { readonly port: number; readonly dataPath: string; readonly outDir: string }
export const loadConfig: (env: Readonly<Record<string, string | undefined>>) => Config   // defaults 3000, 'data/events.json', 'out'
```

`src/cli/replay.ts`: `loadConfig(process.env)` → `createMemoryStore()` → `ingest(store)(readEventsFile(argv[2] ?? dataPath))` → `close(store)()` → `writeOutputs` → print `N notifications, M digests` and each warning.

- [ ] **Step 1: Write failing tests**

```ts
// tests/integration/ingest.test.ts
test('ingest in two batches equals ingest in one', () => {
  const raws = readEventsFile('data/events.json')
  const a = createMemoryStore(); ingest(a)(raws); close(a)()
  const b = createMemoryStore(); ingest(b)(raws.slice(0, 60)); ingest(b)(raws.slice(60)); close(b)()
  expect(b.load()).toEqual(a.load())
})
test('queries read what was sent', () => {
  const s = createMemoryStore(); ingest(s)(readEventsFile('data/events.json')); close(s)()
  expect(notificationsFor(s)('cus_88').map(n => n.type)).toEqual(['box_received', 'item_digitized', 'order_ready', 'box_shipped_back'])
  expect(digestFor(s)('cus_77', '2026-12-03')).toBeDefined(); expect(digestFor(s)('cus_77', '2026-11-01')).toBeUndefined()
})
test('loadConfig defaults and overrides', () => {
  expect(loadConfig({})).toEqual({ port: 3000, dataPath: 'data/events.json', outDir: 'out' })
  expect(loadConfig({ PORT: '8080' }).port).toBe(8080)
})

// tests/unit/infrastructure/digest-html.test.ts
test('renders progress per order', () => {
  const html = renderDigest({ customer_id: 'c', date: '2026-12-01', orders: [{ order_id: 'o1', done: 38, total: 142, newItems: [], attention: [] }] })
  expect(html).toContain('38 of 142')
})
test('null total renders without "of"', () => { /* total null, done 5 → contains '5 done', not ' of ' */ })
test('escapes labels', () => {
  const html = renderDigest({ customer_id: 'c', date: '2026-12-01', orders: [{ order_id: 'o', done: 1, total: null, newItems: [{ item_id: 'i', label: '<b>Mom & Dad</b>', format: 'VHS' }], attention: [] }] })
  expect(html).toContain('&lt;b&gt;Mom &amp; Dad&lt;/b&gt;'); expect(html).not.toContain('<b>Mom')
})
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → PASS
- [ ] **Step 5: Run** `npm run replay` → prints `11 notifications, 6 digests`; `ls out/digests` lists 6 files.
- [ ] **Step 6: Commit** `feat: ingest service, memory store, HTML digests and replay command`
- [ ] **Step 7: Stop for candidate review** (candidate opens the six HTML files in a browser)

---

### Task 9: Checkpoint — core slice complete

- [ ] **Step 1:** `npm test && npm run typecheck && npm run replay` → all pass, `11 notifications, 6 digests`.
- [ ] **Step 2:** Ask the candidate whether to continue with Task 10 or go straight to Task 11 (they track the time).

---

### Task 10: Hono API

**Files:** Create `src/http/app.ts`, `src/http/routes/{events,customers,digests,health}.ts`, `src/server.ts`, `tests/integration/http.test.ts`; add `post(app, path, body)` to `tests/fixtures/builders.ts` (always sets `Content-Type: application/json`; without it Hono parses an empty body)

**Interfaces:**
- Each route module exports a function of its dependencies returning a sub-app: `eventsRoutes(store: Store): Hono`, `customersRoutes(store)`, `digestsRoutes(store)`, `healthRoutes()`.
- `createApp(deps: { store: Store }): Hono` — mounts `/events`, `/customers`, `/digests`, `/healthz`; `app.onError` → 500 `{ error: 'internal error' }`; `app.notFound` → 404 `{ error: 'not found' }`.
  - `POST /events`: body `object | object[]`, else 400 `{ error }` and nothing ingested. Returns `ingest(store)(array)`.
  - `GET /customers/:id/notifications` → JSON array.
  - `GET /digests/:customerId/:date` → `c.html(renderDigest(d))`, 404 `{ error }` if none.
  - `GET /healthz` → `{ ok: true }`.
- `src/server.ts` (edge): `loadConfig(process.env)`, `serve({ fetch: createApp({ store: createMemoryStore() }).fetch, port })`, close the server on SIGINT/SIGTERM.

- [ ] **Step 1: Write failing tests**

```ts
test('POST /events returns what that event caused', async () => {
  const res = await post(createApp({ store: createMemoryStore() }), '/events', [ev('items_counted', { data: { counts: { VHS: 1 } } })])
  expect(res.status).toBe(200); expect((await res.json()).notifications).toHaveLength(1)
})
test('healthz', async () => { /* GET /healthz → 200 { ok: true } */ })
```

Write each of these out in full:
- `posting the same event twice sends once` — second POST → `notifications: []`.
- `GET notifications for a customer` — after the POST above, `/customers/cus_1/notifications` → length 1.
- `digest is 404 until its day closes, then HTML` — POST D1 digitized → 404; POST D2 event → 200, `content-type` includes `text/html`, body contains `done`.
- `bad body is a 400 and changes nothing` — POST `"hello"` → 400 `{ error }`; then `store.load()` equals `emptyServiceState()`.

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run typecheck` → PASS
- [ ] **Step 5: Smoke test** `npm run dev` in the background, then `curl -s localhost:3000/healthz` and `curl -s -X POST localhost:3000/events -H 'content-type: application/json' --data @data/events.json | head -c 300`; stop the server.
- [ ] **Step 6: Commit** `feat: Hono API for posting events and reading what families were told`
- [ ] **Step 7: Stop for candidate review**

---

### Task 11: README (written together)

**Files:** Create `README.md`

For each section Claude asks the listed question, drafts from the answer, and the candidate edits. Claude never fills a candidate-only item without asking.

- [ ] **How to run** (Claude drafts): `npm install`, `npm test`, `npm run replay`, `npm run dev` + curl examples.
- [ ] **What I built, what I cut, why** — ask: which cut matters most to you (time zones, persistence, real email)?
- [ ] **Architecture** (Claude drafts): functional core / imperative shell, the layers, the import rule and the test that enforces it.
- [ ] **How the rules work** (Claude drafts from the design's Rules table) **+ one rule I almost picked** — ask: which alternative did you seriously consider (repairs right away, per-order digests, quiet hours)?
- [ ] **What breaks first at 100x** — Claude lists candidates (immutable copy of state per event; `includes` scans over growing arrays; one in-memory process; one global watermark, so a single new-day event flushes every customer); candidate picks the lead.
- [ ] **How I checked the AI's work + the excerpt** — ask which moment to show (the empty Notion fetch; off-by-one arrival positions caught by the reviewer; the candidate overriding invented "repairing/final" statuses; simulation vs code agreement).
- [ ] **One idea to make the wait easier** — ask for the candidate's own first.
- [ ] **Hours** — candidate fills.
- [ ] **Commit** `docs: README`; **Stop for candidate review**

---

### Task 12: One-page brief (written together)

**Files:** Create `BRIEF.md`

- [ ] **Who it's for, the problem in their words** — ask: "What would a nervous customer write in a support email?"
- [ ] **Build first / leave out** — Claude proposes from the design; candidate edits.
- [ ] **Rollout, widening, off switch** — ask: who sees it first (staff's own orders? new orders only?) and what turns it off?
- [ ] **Support day one** — Claude drafts what families now receive and when; candidate adds what support says about mold and repair messages.
- [ ] **One number to move, one to watch** — ask; Claude may suggest ("where's my order" contacts per order; complaints or unsubscribes after an attention message).
- [ ] **Questions before starting** — Claude seeds (customer time zones; how often repairs fail; can a "ready" order reopen); candidate adds.
- [ ] Check it fits on one printed page.
- [ ] **Commit** `docs: one-page brief`; **Stop for candidate review**

---

### Task 13: Transcripts, final check, hours

**Files:** Create `docs/ai-transcripts/` (contents chosen by the candidate)

- [ ] **Step 1:** Copy this work's Claude Code session files from `~/.claude/projects/` into `docs/ai-transcripts/`. The candidate reads them for anything private before staging.
- [ ] **Step 2:** In a fresh clone: `npm install && npm test && npm run typecheck && npm run replay` → all pass, `11 notifications, 6 digests`.
- [ ] **Step 3:** `git status` shows `docs/assessment.md` untracked-and-ignored, never committed (`git log --all -- docs/assessment.md` is empty).
- [ ] **Step 4:** Candidate confirms hours in the README.
- [ ] **Step 5: Commit** `docs: add AI session transcripts`; candidate pushes and sends the repo link.
