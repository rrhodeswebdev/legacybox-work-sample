# application: run the rules against a store

One job: `ingest(store)(events)` loads state, replays the events through the domain, saves, and returns what was sent; plus read-only queries.

## May import
`src/domain` and `src/application` only. The store is a type here (`{ load, save }`); its implementations live in infrastructure.

## Read first
[../../docs/specs/2026-12-15-order-updates-design.md](../../docs/specs/2026-12-15-order-updates-design.md): Code layout, Outputs.

## Do NOT load
`src/http`, rule internals in `src/domain/rules.ts` unless a test fails there.

## Check
`npx vitest run tests/integration tests/architecture.test.ts` passes, then candidate review.
