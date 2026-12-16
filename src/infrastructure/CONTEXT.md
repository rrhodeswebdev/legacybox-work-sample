# infrastructure: the outside world

One job: adapters at the edge: the in-memory store, reading `events.json`, writing `out/`, rendering digest HTML.

## May import
`src/domain`, `src/application` (types), Node built-ins. Edge code may throw on I/O failure.

## Read first
[../../docs/specs/2026-12-15-order-updates-design.md](../../docs/specs/2026-12-15-order-updates-design.md): Outputs.

## Do NOT load
`src/http`.

## Check
`npx vitest run tests/unit/infrastructure tests/integration` passes, then candidate review.
