# Order progress updates — design

Date: 2026-12-15
Status: approved by the candidate, 2026-12-15

## Intent

Legacybox families mail away one-of-a-kind tapes, reels and photos, then wait weeks
while the Chattanooga facility digitizes them. The wait is when they get nervous.
This builds the piece that decides **what a family hears, and when**, from the
facility's event feed: what goes out right away, what waits for a daily digest,
and what they never hear.

This is a hiring work sample (Legacybox, Software Engineer). Hard stop at 4 hours
total; the candidate tracks the time themselves across several evening sessions
(Claude does not). Graders weigh: the choices and why, how the AI's work was checked, the
one-page brief as much as the code, and clear explanation. Not graded: email
looks, infrastructure, finishing everything.

## Goals

- A command that replays `events.json` and produces (a) the list of immediate
  notifications and (b) one HTML digest file per customer per UTC day that has
  something to say.
- Rules that satisfy the four fixed rules (below) and the candidate's decisions.
- Tests for the rules, runnable with `npm test`, using `events.json` plus
  hand-written cases.
- README and one-page brief covering everything the assessment asks for.
- A commit history that shows small steps and the candidate's review of each.

## Non-goals

- Sending real email, HTML styling, deploys, auth, a database, a queue.
- Customer time zones (see Constraints).
- Per-customer notification preferences, unsubscribe, SMS.

## Anti-goals (would be a failure even if it "works")

- A family gets the same news twice, or news that is no longer true.
- A family gets one email per digitized item.
- Sorting the feed by time before deciding, which hides the late-arrival problem
  instead of handling it.
- Inventing new statuses or categories that are not in the data.
- Code the candidate cannot explain line by line on the call.

## Constraints

- **Language:** TypeScript (candidate's daily language). Node + `tsx` to run,
  Vitest for tests.
- **Framework (candidate's decision):** Hono, on Node via `@hono/node-server`.
  Chosen over Fastify (built-in validation/logging we would barely use), Express
  (needs `supertest` and separate types) and NestJS (too much setup for 4 hours).
  The rules stay in plain TypeScript with no HTTP knowledge; Hono is a thin layer
  over them. No other runtime dependencies.
- **Time:** all event times are used as UTC exactly as given. A "day" is a UTC
  calendar date. No time zone handling (candidate's decision). Named as a cut in
  the README and as an open question in the brief.
- **No new statuses:** rules key directly on the event `type` and on the
  `data.reason` values present in the file.
- **Storage:** in-memory only. State is a plain value passed through the replay;
  the server keeps it behind a two-function store (`load` / `save`).
- **Code style (candidate's decision): functional.** No classes anywhere in our
  code (Hono's own `new Hono()` is the one library object). Pure functions,
  `readonly` types, no mutation in the domain: every rule returns new state and
  its messages. Replay is a fold (`reduce`) over the events. Validation returns
  a value (`{ ok: true, event } | { ok: false, error }`) instead of throwing.
  I/O only at the edges (CLI, server, file adapters). No FP libraries.
- **Layout (candidate's decision): a layered backend service**, functional core /
  imperative shell. See "Code layout" below.
- **Work split:** Claude writes all code; the candidate verifies every step against
  their decisions. Small commits, one rule or piece per commit, no squashing.
  *Claude's call on how review is recorded:* the plan stops after every task for
  the candidate's review. Anything the candidate catches is fixed in its own
  follow-up commit whose message starts `review:` and says what was wrong, so the
  history shows the checking. Claude writes `AGENTS.md` (project rules: stack,
  rules table, commit conventions) as the first commit after the spec.

## Fixed rules (from the assessment)

1. Nobody gets the same update twice.
2. Nobody gets an update that's no longer true.
3. At most one digest email per order per day.
4. If something's wrong with one of their items, they hear about it without
   waiting days.

## The data (facts from `events.json`)

- 134 events, 3 orders, 2 customers. `cus_77` has `ord_1042` (6 items, runs to
  shipped) and `ord_1043` (142 items counted, 96 unique digitized, still in
  progress when the file ends). `cus_88` has `ord_2001` (10 items, runs to shipped).
- 8 duplicate events; every duplicate reuses the same `event_id` (no same-content,
  different-id duplicates).
- Arrival order is not time order. Notably: `ord_2001`'s `order_ready`
  (`evt_0125`) arrives before its `order_quality_checked` (`evt_0124`);
  `ord_1042`'s `items_counted` (`evt_0002`) arrives long before its
  `box_received` (`evt_0001`), which arrives after that order's `order_ready`
  (`evt_0011`). Tests refer to events by `event_id`, never by file position.
- Two `item_needs_attention` events: `ord_1042` itm_3 "Wedding",
  `tape_broken_repairing`, Dec 3 04:12, digitized later Dec 3 20:05; `ord_1043`
  itm_88, `cannot_play_mold`, never resolves.

## Approaches considered

- **A. Replay in arrival order, one event at a time (chosen).** Events are read in
  file order, as a queue would deliver them. A pure function
  `decide(state, event) → { state, messages }` updates the order's state and
  decides what to send. Mirrors the real system; late events are handled, not
  hidden; tests are short; the live change on the call has an obvious place to go.
  Trade-off: an event that arrives after its day's digest has gone out lands in
  the next digest.
- **B. Recompute from scratch on every event.** Derive what the family should know
  from everything seen so far, diff against what they were told. Easy to reason
  about, but re-processes all history per event — first to break at 100x.
- **Rejected: sort by `occurred_at` first, then decide.** Simpler, but sorting
  silently fixes the late `box_received`, so fixed rule 2 is never really
  exercised.

The candidate chose **A**.

## Rules (candidate's decisions)

| Event | What the family hears |
|---|---|
| `box_received` + `items_counted` | **Right away**, one message: "we've got your box" with the counts by format |
| first `item_digitized` for an order | **Right away**: "we've started on your memories" |
| later `item_digitized` | **Daily digest**: progress ("38 of 142 done") and labels where present |
| `item_needs_attention`, reason `tape_broken_repairing` | **Daily digest**, told together with the fix if the item has been digitized again since the report |
| `item_needs_attention`, reason `cannot_play_mold` | **Right away** |
| `order_quality_checked` | **Never** (internal step) |
| `order_ready` | **Right away** |
| `box_shipped_back` | **Right away** |
| duplicate, or anything no longer true | **Never** |

Message voice (candidate's decision): plain and warm, written as "we". Bad news
names the cause gently and says what happens next, e.g. for `cannot_play_mold`:
"We found mold on your tape 'Wedding', and we weren't able to play it safely.
We're so sorry. Your original is coming home with the rest of your box." All
wording lives in `src/domain/messages.ts`.

Digest grouping (candidate's decision): **one digest per customer per day**,
with a section per order. This still satisfies fixed rule 3 and a test asserts it.

## How it works

### Replay and the clock

- Events are processed in file (arrival) order.
- The program's "now" is the **watermark**: the latest `occurred_at` seen so far.
  There are no arrival timestamps in the file, so this is the stand-in.
- When the watermark crosses into a new UTC day, every customer's pending digest
  items are flushed into a digest dated the day just closed. At end of file, the
  remaining pending items are flushed too ("the days in the file").
- Digest items are bucketed by when they were processed, not by `occurred_at`:
  a late event lands in the next digest to go out.

### State per order

- `seen` event ids (fixed rule 1 for raw duplicates).
- Stage reached: the furthest lifecycle point the family has been told about, in
  this order: box received → work started → ready → shipped back.
- Counts by format (from `items_counted`), set of digitized `item_id`s,
  attention items with their reasons.
- Messages already sent, keyed by what they say (e.g. `ord_1042:box_received`),
  as a second guard on fixed rule 1.

### "No longer true" (fixed rule 2)

A message is dropped if the family has already been told about a later stage.
Examples: `box_received` after `order_ready`; "we've started" after "ready".
Digest progress for an order already ready or shipped is dropped (the ready
message already said it is all done). *Claude's call:* the same applies to a
pending "being repaired" line, because it is no longer true; a "needed a repair,
now done" line is still true and stays.

### Box arrival + count

- `box_received` alone is held until `items_counted` arrives, then one message
  goes out with the counts.
- If `items_counted` arrives first, the arrival message goes out then (a count
  implies the box arrived). A later `box_received` is a duplicate of that news
  and is dropped.
- *Claude's call:* if the count has not arrived by the next digest flush, the
  plain "we've got your box" message goes out at that flush, as an immediate
  message in `notifications.json` stamped with the flush time. A count arriving
  after that sends nothing new; the total shows up in digest progress
  ("12 of 142 done").
- *Claude's call:* if "we've started" is about to go out while the box message
  is still held, the held box message is released first, with whatever count is
  known, so the family never misses it and the stage rule never drops it.
  *Changed at the final review:* it is never released ahead of "ready" or
  "shipped". By then "we'll let you know as soon as we start" is no longer true
  (fixed rule 2), so the held message is dropped, as it is when `order_ready` is
  an order's first event.

### Attention items

- `tape_broken_repairing` goes into the pending digest. At flush, if that item
  has since been digitized, the digest says it needed a repair and is now done;
  otherwise it says it is being repaired.
- *Candidate's decision (Task 6 review):* "since" is strict. Only a scan whose
  `occurred_at` is later than the repair report's counts as the fix. A scan from
  before the report does not count, even if it arrives late. Comparing event
  times, not arrival order, also lets a report that arrives late still see a
  scan made after it. In the real file `ord_1042`'s Wedding tape (`itm_3`) is
  reported on Dec 3 04:12 (`evt_0005`) and scanned once, Dec 3 20:05
  (`evt_0009`), so the file never exercises the stricter case; unit tests do.
  Item ids repeat across orders (`itm_1`–`itm_7` appear in more than one
  order), so items are always keyed within their order.
- *Claude's call:* if "being repaired" went out and the item is digitized later,
  the next digest says it is fixed, so the worry is closed rather than left open.
- `cannot_play_mold` goes out right away.
- *Claude's call:* any other reason value goes out right away (the safe side of
  fixed rule 4). One line of code, no new status, noted in the README.

### Unknown event types

*Claude's call:* ignored, with a warning on stderr. Not sent to families.

## Outputs

### HTTP API (Hono)

- `POST /events`: accepts one event or an array of events, in arrival order, and
  runs each through the same `decide` function. Returns the immediate messages
  produced and any digests flushed.
- `GET /customers/:id/notifications`: every immediate message sent to that
  customer.
- `GET /digests/:customerId/:date`: the rendered digest HTML for that customer
  and UTC date (404 if none).
- `GET /healthz`: `{ ok: true }`.
- Errors share one JSON shape, `{ error: string }`. Config (`PORT`, `DATA_PATH`,
  `OUT_DIR`) comes from environment variables with defaults. The server shuts
  down cleanly on SIGINT/SIGTERM.
- State lives in memory in the server process. Route tests use Hono's
  `app.request()` (no running server), through a small helper that always sets
  `Content-Type: application/json` (without it Hono parses an empty body).

### Command

- `npm run replay` (name is Claude's call): sends `data/events.json` through the
  same `decide` path in file order (no HTTP needed for the command), writes
  - `out/notifications.json`: every immediate message, with customer, order,
    the event that triggered it, and the watermark time it went out;
  - `out/digests/<YYYY-MM-DD>_<customer_id>.html`: one per customer per day with
    content;
  - a short summary to stdout.
- `npm test`: Vitest suite.

## Tests (what they must prove)

- Each fixed rule, checked against the full `events.json` replay:
  no duplicate messages; no message for a stage earlier than one already sent;
  at most one digest per order per day; the mold item produces an immediate
  message at its own processing step.
- Each candidate decision, with small hand-written event lists: count merged
  into arrival message; first digitized → "started", later ones → digest only;
  repair told together with the fix; quality check never sent; 142-item order
  produces progress, not 142 messages.
- Specific traps from the file: late `box_received` for `ord_1042` is dropped;
  duplicate `order_ready` for `ord_2001` sends once; `order_ready` arriving before
  `order_quality_checked` is handled.

## Deliverables besides code

- **README** covering: what was built, cut, and why; how the rules work and one
  rule almost picked instead; what breaks first at 100x volume; how the AI's work
  was checked, with a transcript excerpt where it got something wrong; one idea
  for making the wait easier; honest hours.
- **Brief** (`BRIEF.md` at the repo root, one page): who it's for and the problem in their
  words; build first / leave out; rollout, widening, kill switch; support day-one
  notes; one number to move and one to watch; questions for the floor or a
  customer.
- **Who writes them (candidate's decision):** the README and the brief are written
  together, section by section. For each section Claude asks the candidate
  questions and drafts from the answers; the candidate decides the content and
  edits it into their own voice. Parts only the candidate can supply (honest
  hours, the AI-got-it-wrong excerpt, rollout and kill switch, the two numbers,
  questions for the floor) are never filled in by Claude without asking.
- **AI artifacts:** commit `AGENTS.md` (with `CLAUDE.md` as a one-line
  `@AGENTS.md` pointer, candidate's decision), this spec, the implementation plan, and
  the Claude Code session transcripts (or at minimum an excerpt).
  *Claude's call:* transcripts are copied from Claude Code's local session files
  (`~/.claude/projects/...`) into `docs/ai-transcripts/` near the end, and the
  candidate reviews them for anything private before committing.
- **Assessment text:** saved locally as `docs/assessment.md` for reference and
  listed in `.gitignore`, so Legacybox's prompt never lands in a public repo.

## Code layout

```
src/
  domain/          pure rules: events.ts (types, parseEvent), state.ts, messages.ts,
                   rules.ts, digest.ts, decide.ts (decide, finish, replay)
  application/     ports.ts (Store = { load, save }, ServiceState), ingest.ts
  infrastructure/  memory/store.ts, files/ (read events, write out/), render/digest-html.ts
  http/            app.ts (createApp), routes/ (events, customers, digests, health)
  cli/replay.ts    config.ts    server.ts (wires everything, serves)
tests/             unit/domain/, integration/, fixtures/builders.ts,
                   events-file.test.ts, architecture.test.ts
```

Import rule: `domain` imports only from `domain`; `application` only from
`domain` and `application`; the edges (`infrastructure`, `http`, `cli`,
`server.ts`) may import inward. `tests/architecture.test.ts` enforces the rule
for `domain` and `application`, and fails on any `class` declaration under `src/`.

### Agent guidance (ICM, candidate's decision)

The repo carries the Interpretable Context Methodology's routing layer, adapted
to a code repo:

- `AGENTS.md` (under 60 lines): where things live, where to go for each task,
  the rules that always apply. It points to this design for the rules; it never
  copies them. `CLAUDE.md` is one line: `@AGENTS.md`.
- One `CONTEXT.md` in each of `src/domain`, `src/application`,
  `src/infrastructure`, `src/http`: its one job, what it may import, what to read
  first, what not to load, and its check (a test command, then candidate review).
- Status lives on disk: the plan's checkboxes and the git history.
- No `stages/` or `_shared/` folders: the work does not repeat, and a backend repo
  has conventional homes for everything.

## Left to the builder

- Type names beyond those in the plan, exact message wording, HTML markup.
- Exact test-case construction.
- Script names.
