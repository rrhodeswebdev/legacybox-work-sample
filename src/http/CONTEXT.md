# http: the Hono API

One job: turn HTTP requests into calls to `src/application` and results into JSON or HTML.

## May import
`src/application`, `src/domain` (types), `src/infrastructure/render`, `hono`.

## Read first
[../../docs/specs/2026-12-15-order-updates-design.md](../../docs/specs/2026-12-15-order-updates-design.md): HTTP API (Hono).

## Do NOT load
`src/domain/rules.ts`, `src/domain/digest.ts`: routes never decide anything.

## Check
`npx vitest run tests/integration` passes, then candidate review.
