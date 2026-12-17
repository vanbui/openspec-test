---
phase: 04-architecture
plan: 10
status: complete
completed: 2026-12-17
requirements: [CLEAN-05]
---

# Plan 04-10 summary: Shared web modules

**The risk table's view logic, the performance arithmetic, the Next.js compiler settings and the rule for a usable access token each have one copy.**

| Candidate | Outcome |
|---|---|
| Risk table view (Task 2) | `packages/risk-table-view` holds the filters, the sort and the view definition. The grid, the export and the saved views import it. The shared cases are the package's tests, and the test that compared two copies is gone |
| B2 performance metrics | `packages/performance-metrics`, with CSRM's `percentile`. The LMS copy and its tests are gone |
| B3 compiler settings | Both apps extend `@idambox/typescript-config/nextjs.json`. `tsc --showConfig` gives the same options before and after |
| B5 session modules | `usableAccessToken` in `web-auth` decides for both apps whether a stored token may still be sent |
| B1 transports | Rejected, apart from that token rule |

## Rejected, with reasons

- **No-store headers (B1).** Only the LMS sets them on its requests to Strapi. Sharing them would change CSRM's requests, which this phase doesn't do.
- **The development identity header, the refusal details and the base-address message (B1).** Each app has its own.
- **`session-adapter`, the access services and the return-to routes (B5).** They share a name. CSRM's adapter is an interface and the LMS's an implementation, the access services read different answers, and `return-to` already shares its validator.

## Notes

- The web module `risk-table-view.ts` re-exports the package, so the grid still loads all of the view logic on demand.
- The backend script `grading:build` is now `packages:build`, because it builds two packages. Older records in `docs/contract-gaps/` keep the old name.
- `risk-table-parity.json` keeps the conversions, derivations and projections that both sides still test.

## Checks

- `risk-table-view`: 28 package tests. `performance-metrics`: 20. `web-auth`: 108, with the new token rule's tests.
- CSRM: 11,110 unit tests. LMS: 2,419. Both typecheck and lint, and both production builds pass.
- `tsc --showConfig` gives the same options and files before and after the shared configuration, apart from the moved helper.
- The risk table and saved view integration tests: 30 pass. Both apps' performance specs load the new package (listed, not timed).

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
