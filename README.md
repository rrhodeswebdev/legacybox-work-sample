# Order progress updates

Decides what a family hears, and when, as their order moves through the
facility: what goes out right away, what waits for the daily digest, and what
they never hear. Built for the Legacybox Software Engineer work sample.

The one-page brief is in [BRIEF.md](BRIEF.md).

## How to run

Tested on Node 26.

```bash
npm install
npm test             # 138 tests: the rules, the real file, the HTTP API, the architecture
npm run typecheck
npm run replay       # reads data/events.json, writes out/
```

`npm run replay` prints `11 notifications, 6 digests` and writes:

- `out/notifications.json`: every message sent right away, with the event that
  triggered it and the time it went out;
- `out/digests/<date>_<customer>.html`: one daily digest per customer per day.

The output for `data/events.json` is committed in [`examples/`](examples/), so
you can read the messages and open the six digests without running anything.
`OUT_DIR=examples npm run replay` regenerates it.

Another feed: `npm run replay -- path/to/events.json`.

The same rules also run behind an HTTP API:

```bash
npm run dev          # listens on PORT (default 3000)
curl -s localhost:3000/healthz
curl -s -X POST localhost:3000/events -H 'content-type: application/json' --data @data/events.json
curl -s localhost:3000/customers/cus_77/notifications
open http://localhost:3000/digests/cus_77/2026-12-03
```

Settings come from `PORT`, `DATA_PATH` and `OUT_DIR`, with the defaults above.

## What I built, what I cut, and why

**Built:**

- The rules: a pure function that takes the current state and one event and
  returns what the family should hear. `events.json` is replayed through it in
  the order the events arrived.
- From the real file: 11 messages sent right away
  ([`examples/notifications.json`](examples/notifications.json)) and 6 daily
  digests rendered as HTML ([`examples/digests/`](examples/digests/)).
- 138 tests, run with `npm test`, including checks of the four fixed rules and
  of each trap in the file against `events.json` itself.
- A small HTTP API (Hono) that runs the same rules, so the logic could sit
  behind a live feed instead of a file.

**Cut, most important first:**

- **Time zones.** Right now the service is missing localization: digest days are UTC days, so an email can't go out at a
  sensible time for where the customer actually lives. A family in California
  gets "today's" digest at 4 pm, and one evening's work is split across two
  emails. Doing it properly means storing each customer's time zone, closing
  each customer's day at their own midnight, and sending the digest at a set
  morning hour local to them.
- **Persistence.** State lives in memory. A restart forgets everything,
  including which messages already went out, so replaying the feed after a
  restart would send them again. The store is already an interface
  (`load` / `save`), so a database-backed store replaces the in-memory one
  without touching the rules.
- **Real email.** Nothing is sent, as the assessment asks: no delivery, retries,
  bounces or unsubscribe.
- **A timer to close the day.** In the API, a day closes when the next day's
  first event arrives, so a quiet day's digest waits. A real service needs a
  scheduled flush at the end of each day.
- **A friendly order name.** The digest says "Order ord_1043". Families don't
  know their order ids.

## How the rules work

Events are replayed in the order they arrived. The engine's clock is the latest
`occurred_at` it has seen (the watermark); nothing reads the wall clock. When an
event from a later UTC day arrives, the day before closes and its digests go out.

| Event | What the family hears |
|---|---|
| `box_received` + `items_counted` | **Right away**, one message: "your box arrived" with the counts by format |
| first `item_digitized` for an order | **Right away**: "we've started digitizing your memories" |
| later `item_digitized` | **Daily digest**: progress ("38 of 142 done") and labels where present |
| `item_needs_attention`, `tape_broken_repairing` | **Daily digest**, told together with the fix if the item has been scanned since it was reported |
| `item_needs_attention`, `cannot_play_mold` (or any other reason) | **Right away** |
| `order_quality_checked` | **Never**: an internal step |
| `order_ready` | **Right away** |
| `box_shipped_back` | **Right away** |
| a duplicate, or anything no longer true | **Never** |

How the four fixed rules hold:

1. **Nobody gets the same update twice.** Three separate guards: a repeated
   `event_id` is dropped; every message has a key (`ord_1042:order_ready`) that
   is sent once; and a stage the family already knows is never sent again.
2. **Nothing that is no longer true.** The lifecycle stages are ranked (box,
   started, ready, shipped). A stage at or below what the family already knows
   is never sent, so a late `box_received` after "ready" says nothing. Once an
   order is ready, its digest drops progress and "being repaired" lines.
3. **At most one digest per order per day.** One digest per customer per day,
   with a section per order. Days only close forward, so a late event for a
   closed day lands in the next digest instead of making a second one.
4. **Bad news without waiting days.** Mold goes out right away. So does any
   reason the feed hasn't sent before: when in doubt, tell the family. A tape
   being repaired waits for the morning digest, which can often say "it needed a
   repair, and it's fixed" in one go.

Details that came up along the way:

- **The arrival message waits for the count**, so the family gets one message
  with what's in the box instead of two. If the count never comes before the day
  closes, or work starts first, the plain arrival message goes out on its own.
- **A repair counts as fixed only when the item is scanned after the repair was
  reported**, comparing event times, not arrival order. A late-arriving older
  scan can't fake a fix.
- **Unknown event types and malformed events** are skipped with a warning and
  never reach a family.
- **All wording lives in one file**, `src/domain/messages.ts`. Voice: plain and
  warm, written as "we". Bad news names the cause gently and says what happens
  next.

### One rule I almost picked instead

**Telling the family about a broken tape right away.** Fixed rule 4 says
they hear about a problem without waiting days, and the simplest reading is
"every problem goes out the moment it happens." I almost did that. I didn't,
because a tape we're repairing often gets fixed the same day. Holding it until
the morning digest gives us the chance to fix it first before causing concern, and
then the family reads "it needed a repair, and it's fixed" in one go, instead of
a worrying message followed by a relieved one. Mold is different: once we've
determined the item is irreplaceable, waiting can't change anything, so the
family hears right away. In the real file, the Wedding tape is reported broken
at 04:12 on Dec 3 and scanned at 20:05 the same day, and the Dec 3 digest tells
both together.

Two other rules I weighed:

- **One digest per order instead of per customer.** Fixed rule 3 allows either.
  `cus_77` has two orders running at once; per customer, they get one email a
  day with a section for each order, instead of two.
- **Sending "we got your box" the moment it arrives.** Waiting for the count
  makes it one message with what's inside, instead of two back to back. If the
  count doesn't come before the day ends, or work starts first, the plain
  arrival message still goes out.

## Architecture

A functional core with an imperative shell. No classes.

```
src/
  domain/          the rules, as pure functions: (state, event) → new state + what it caused
  application/     ingest: load state from a store, run the rules, save, return what was sent
  infrastructure/  the edges: in-memory store, reading events.json, writing out/, digest HTML
  http/            the Hono API: routes only translate, they never decide
  cli/replay.ts    config.ts    server.ts
```

- Every domain function takes read-only state and returns a new `Step`: the new
  state plus the messages, digests and warnings it caused. Replaying a feed is a
  `reduce` over events. Validation returns a result instead of throwing; only
  edge code throws.
- The import rule: `domain` imports only `domain`; `application` only `domain`
  and `application`; the edges import inward. `tests/architecture.test.ts` fails
  the build on a wrong import, on any `class`, or on the domain reading the
  wall clock.
- The command and the API run the same `ingest`, so there is one path through
  the rules. The store is an interface (`load` / `save`); in memory today.
- Agent guidance: `AGENTS.md` routes an AI agent to the right layer, and each
  layer has a `CONTEXT.md` saying what it may import, what to read first and
  how it's checked. `CLAUDE.md` is a one-line pointer to `AGENTS.md`.

## What breaks first at 100× the volume

`npm run scale` copies `events.json` 100 times over (200 customers, 300 orders,
each with their own ids, interleaved the way a real feed arrives) and times a
replay.

| Volume | Events | Total time | Per event |
|---|---|---|---|
| 1× | 134 | 2 ms | 17 µs |
| 10× | 1,340 | 9 ms | 7 µs |
| 100× | 13,400 | 0.5 s | 35 µs |
| 1000× | 134,000 | about 2 min | about 860 µs |

Nothing falls over at 100×. What breaks first is correctness, not speed:

**1. One shared clock.** The service decides a day is over when it sees any
event from the next day, from any customer. With two customers that's fine.
With hundreds of customers and many facility systems sending events, one event
with a wrong date ends "today" for every family at once. `npm run scale` shows
it on the real file: one unrelated event dated Dec 9, arriving 11th, turns six
digests into two. `cus_77`'s whole week (Dec 2–6) collapses into one digest
dated Dec 9, and `cus_88`'s Dec 1 digest shows 7 of 10 done instead of 9. More
volume means more chances for that one bad event. The fix is a clock per
customer, closing each customer's day on their own events, which is also what
time zones need.

**2. Cost grows with history.** To avoid duplicates, every event is checked
against, and copied into, a list of every event id and message key ever seen.
That is flat up to about 100× and then climbs: 1000× takes two minutes, and in a
long-running server the list never stops growing. The fix is a lookup that
stays fast at any size (a set, or a unique index in a database) and a retention
window for old ids.

Behind those: everything lives in one process's memory, so it can't run as two
copies and a restart forgets what was sent; and `POST /events` has no size
limit.

## How I checked the AI's work

I used Claude Code for the design, the plan, the code and the first drafts of
these documents. How I kept it honest:

- **I made the product decisions; Claude wrote the code.** Every rule that
  shapes what a family hears (what waits, what goes out right away, the message
  voice) was my call, written into the design before any code existed.
- **One task at a time, with a stop after each.** Claude stopped after every
  task with a summary of what changed, which tests prove it, and every judgment
  call it made on its own, so I could accept or overturn each one. The
  stricter repair rule came out of one of those stops.
- **Tests first, then checked against the real file.** Each rule was written as
  a failing test before the code. The expected numbers for `events.json` (11
  messages, 6 digests, 40/78/96 done) came from a separate simulation done
  during planning, before the code was written, so the code had to agree with
  something it didn't produce.
- **Proving the tests can fail.** The real-file tests pass on the first run by
  design, so we broke each rule in the code on purpose and watched the matching
  test fail.
- **Everything is in the history.** Small commits, never squashed. The design,
  the plan, `AGENTS.md` and the session transcripts (`docs/ai-transcripts/`)
  are committed.

### Where it got something wrong

During planning, Claude filled in the rules for the event types I hadn't
discussed yet, and slipped two statuses into the table that don't exist in the
data. I asked whether the events were actually in the file:

> **Claude:**
>
> | Event | What the family hears |
> |---|---|
> | `item_needs_attention`, repairing | **Digest**, together with the fix if it's already done |
> | `item_needs_attention`, final or unknown | **Right away** |
>
> […]
>
> **Me:** are these events present in the json file?
>
> **Claude:** Yes, all seven event types are in the file. […] The rows in my
> table that aren't straight from the data are the split of
> `item_needs_attention` into "repairing" and "final." The file only has two
> reason codes, `tape_broken_repairing` and `cannot_play_mold`. I grouped them
> by name, and the "unknown reason → treat as final" rule is a guard I added for
> codes we haven't seen.
>
> **Me:** I do not want to create any new status's just use what is present
>
> **Claude:** Understood. I'll drop the "repairing / final" grouping. The rules
> will key directly on the event types and the two `data.reason` values in the
> file.

What I did about it: the rules key only on what the feed actually sends. The
one place the code needs a default, a reason value it has never seen, goes out
right away (the safe side of "don't make them wait days"), and that is one line
in `src/domain/rules.ts`, not a new status. An invented status is a second
vocabulary that the facility and support would have to keep in sync with the
real one.

## One idea to make the wait easier

**Show them a snapshot of their memories as they're digitized.** Alongside the
progress in each digest, include a still frame from a few of the items finished
that day: a moment from "Christmas 1994", a photo from the shoebox. "38 of 142
done" tells a family we're working. A frame from their own tape is reassurance
they can see, and it lets them relive those moments as they become digitized.

It fits what's already built: the digest already lists each day's finished
items, so each one would carry a link to a thumbnail. A few things to get right:
the snapshot should link to their private online library rather than attach
the memory to an email; it should pick a frame with something in it, not the
blank lead-in of a tape; and an item that needed a repair, like the Wedding
tape, is a good one to show, because the frame shows the fix worked.

## Hours

About **4 hours** of on-screen time, spread over several evenings:

- **About 2 hours planning:** working through the specification and the
  implementation plan with Claude, and setting up the development guidelines
  for Claude Code to follow (`AGENTS.md` and the per-layer `CONTEXT.md` files).
- **About 1 hour building, give or take:** letting the agent implement the plan
  task by task, with about 5 minutes of review after each task.
- **About 1 hour writing:** this README and the brief.
