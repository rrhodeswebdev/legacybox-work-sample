# domain: the rules, as pure functions

One job: given state and one event, return the new state and the messages it causes.

## May import
Only files in `src/domain`. No I/O, no Node built-ins, no Hono, no `Date.now()` or `new Date(`: "now" is the watermark.

## Read first
[../../docs/specs/2026-12-15-order-updates-design.md](../../docs/specs/2026-12-15-order-updates-design.md): Rules table, How it works.

## Do NOT load
`src/http`, `src/infrastructure`, `out/`.

## Check
`npx vitest run tests/unit/domain tests/architecture.test.ts` passes, then candidate review.
