# lms: the administrator operations publish 429 without Retry-After (gap, no change proposed yet)

**Status:** Open. Found on 2026-12-17 by the platform workstream (Phase 4, plan 04-08). Nothing is changed or approved here.
**Affected workstreams:** `lms`. `csrm` doesn't use these operations.

## Gap

`docs/references/specification.json` publishes a 429 answer for every LMS operation. For the first LMS operations that answer has a `Retry-After` header. The 49 administrator operations of `lms-phase-21-admin-operations.md` were approved without it, so a client can't rely on the header there.

The contract check requires the header on every LMS operation except those 49 (`scripts/contract/lms-operations.mjs`).

## Decision needed

The LMS owner chooses: publish the header on the 49 operations, or take the 429 answer off the operations that have no limit of their own. Either one changes the published contract, so it needs an approval here first. Then the exception in the check goes.
