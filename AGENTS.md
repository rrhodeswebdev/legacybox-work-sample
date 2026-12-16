# Legacybox order updates

Decides what a family hears, and when, from the digitization facility's event feed.

## Where things live

| Path | What it holds |
|---|---|
| [docs/specs/2026-12-15-order-updates-design.md](docs/specs/2026-12-15-order-updates-design.md) | the rules and every decision: the single source of truth |
| [docs/plans/2026-12-15-order-updates.md](docs/plans/2026-12-15-order-updates.md) | the build plan; its checkboxes are the status |
| `src/<layer>/CONTEXT.md` | what each layer does, may import, and how it is checked |
| `tests/` | unit (domain, infrastructure), integration, real-file and architecture tests |
| `data/events.json` | the assessment's event feed |
| `out/` | generated notifications and digest HTML (not committed) |

Layers: [domain](src/domain/CONTEXT.md) · [application](src/application/CONTEXT.md) · [infrastructure](src/infrastructure/CONTEXT.md) · [http](src/http/CONTEXT.md)

## Route by task

| If you are… | Read | Stop at |
|---|---|---|
| building | the first unchecked task in the plan | candidate review |
| changing a rule | the design's Rules table, then `src/domain/CONTEXT.md` | tests pass, then candidate review |
| writing the README or brief | plan Task 11 or 12 | candidate edits |
| asked for status | plan checkboxes and `git log` | report what exists |

## Always

- Functional: no `class` declarations in `src/`; `readonly` types; the domain never mutates its inputs; validation returns a value, only edges throw.
- Imports point inward: `domain` → `domain`; `application` → `domain`, `application`; edges may import inward. `tests/architecture.test.ts` enforces it.
- UTC only: a day is `occurred_at.slice(0, 10)`; the domain never reads the wall clock.
- No new statuses: rules key only on event `type` and `data.reason`.
- Tests name events by `event_id`, never by file position.
- Commits: small; never squash or amend a reviewed commit; review fixes start with `review:`; no `Co-Authored-By` or other AI attribution trailer.
- Review stops: after each plan task, give the candidate a guided summary: what changed and why, key snippets inline, which tests prove what, and every ruling made.
- `docs/assessment.md` is local reference only: never commit it.
