# ADR 0015: Request body limits are in one table and one module

- **Status:** Accepted (2026-12-17, platform Phase 4 discussion, D-04)
- **Date:** 2026-12-17
- **Decision:** D-04 in `.planning/workstreams/platform/phases/04-architecture/04-CONTEXT.md`
- **Related:** R-08-04 (the reverse proxy's own limits), which stays open

## Context

Strapi's body parser has one limit for every path, and it runs before authentication. So seven middlewares stood around it, to refuse an upload, lower a limit or raise one. Each had its own numbers, paths and refusal text. Two had the same reader, and three repeated the same trick to carry a parsed body past Strapi's parser. A change to one limit meant reading all seven.

## Decision

| Part | Where |
|---|---|
| Every limit, with the paths it is for | `apps/backend/src/bootstrap/request-bodies.ts` |
| The limits of Strapi's own parser | `src/platform/http-body/shared-body.ts`. It is apart because the configuration loads before the application |
| How a body is read, bounded, refused and handed on | `src/platform/http-body/` |
| The registered middlewares | `src/middlewares/`, a few lines each |

- The names and the order in `config/middlewares.ts` stay as they were. The order matters: the upload boundary comes first, and the restore step and the cleanup come after Strapi's parser.
- `platform/http-body` knows no product. Its functions are given their limits.
- `tests/request-body.unit.test.ts` sends each case through the configured chain with Strapi's parser, on both sides of each limit, with and without a declared length. It was written before the change, and its answers didn't change.

## Alternatives

- **One middleware in place of seven.** Rejected: some must run before Strapi's parser and some after it, and other documents name them.
- **Raise Strapi's limit and check the size in each route.** Rejected: the parser runs before authentication, so a stranger could send a large body to any path.
- **Set the limits only in the reverse proxy.** Rejected: development has no proxy, and Strapi must not rely on one. The proxy's limits come on top (R-08-04).

## Consequences

- A new upload route or a new limit is one entry in the table. A test fails when code reads an uploaded file on a route that the table doesn't have.
- SCIM keeps its own boundary. It authenticates first and answers in SCIM's error format.
