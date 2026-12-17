---
phase: 04-architecture
plan: 07
status: complete
completed: 2026-12-17
requirements: [ARCH-05]
---

# Plan 04-07 summary: One request-body module

**Every request body limit is in one table, and one module reads, bounds and refuses bodies. The answers didn't change.**

- `tests/request-body.unit.test.ts` came first: 80 cases through the configured chain, on both sides of each limit. They pass on the old code and on the new code.
- The seven middlewares keep their names and their order, with a few lines each. ADR 0015 has the decision. R-08-04, the proxy's own limits, stays open.

## Deviations

- The limits of Strapi's own parser are in a file of their own (`shared-body.ts`), because the configuration loads before the application.
- The ADR is named `0015-request-body-limits-in-one-module.md`.

## Checks

- `request-body.unit.test.ts`: 81 cases pass on the old code and on the new code.
- The integration tests for hardening, risk import, attachments and media upload: 82 pass.
- The full backend run after 04-01 covered every route with a body limit.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
