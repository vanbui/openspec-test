# Phase 1: Platform authorization and the go/no-go gate - Discussion Log

**Date:** 2026-10-20
**Workstream:** lms
**Method:** Non-interactive context capture expressly requested by the developer. No interactive answers were requested or received. Existing decisions were carried forward; remaining choices were resolved against the migration brief, ADR 0007, shared-workstream rules and AGENTS.md.

This is an audit trail. `01-CONTEXT.md` is the planning input.

## Execution gates

**Alternatives:** Continue automatically after a successful benchmark; or require explicit recorded operator GO and a separate contract approval.

**Selected:** Plan 1 writes the benchmark report and stops. Plans 2+ require operator GO; the batched contract checkpoint precedes plan 2 schema work. Neither approval is granted by this discussion.

**Reason:** The developer explicitly reserved both approvals. Non-interactive context choices cannot supply them.

## Synthetic catalogue and measurement

**Alternatives:** Commit synthetic content types into the normal backend; or generate them at runtime in disposable state.

**Selected:** Commit only the reusable harness and its tests; generate all scale fixtures at runtime inside repository-local isolated state. Run paired catalogue conditions before and after implementation; count actual database queries for each loader call and separate cold/warm/request-memo paths.

**Reason:** The catalogue is benchmark-only, and step 10 requires a defensible per-call database comparison without production schema changes.

**Further choice:** Use the unchanged web performance spec on a quiet machine, without parallel build/test/benchmark activity. Freeze three representative CSRM reads once their current operations and fixtures are confirmed. Report incomplete results as incomplete.

## Shared contract and model changes

**Alternatives:** Approve each change as encountered; or inventory all known Phase 1 schema/contract gaps and approve them together before schema work.

**Selected:** One batch of `lms-` prefixed gap records naming `csrm` and `lms`, identifying IAM effects where relevant, covering Role fields, persistent generation state, effective access and any other required shared changes. Approved schema changes have matching JDL updates.

**Reason:** The requested checkpoint must be reviewable before shared state changes. GO alone cannot authorize it.

**Further choice:** Confirm schema-sync behavior only in disposable state. Keep application content types registered even when the application is disabled; do not reopen D-02 based on the probe.

## Compatibility and refusal behavior

**Alternatives:** Require immediate migration of every caller/configuration; or retain compatible defaults while adding explicit application binding.

**Selected:** Omitted effective-access application remains `csrm`; retain the legacy CSRM flag fallback and existing CSRM response behavior. Explicit new flags take precedence. Unknown/disabled applications and mismatched verified client applications are refused.

**Reason:** Existing CSRM installations and callers must continue to work without creating cross-application access.

**Contract finding:** Current route/controller inspection confirms `/api/v1/me/access` rejects all query keys, while migration inputs name `current_user/effective_access`. Preserve the existing URL and no-query behavior; resolve and approve the additive route/query contract in the single Phase 1 gap batch. This clarifies the compatibility choice without reopening D-01 through D-30.

**Further choices:** Preserve service-identity restrictions and the existing authorization matrix. Use independent cache instances to prove immediate account-disable revocation across nodes. Keep committed Keycloak defaults false and tests independent of a running Keycloak service.

## Implementation discretion and deferred scope

Research and planning choose instrumentation mechanics, generation storage, LRU capacity, isolated layout and sample sizes within the fixed guarantees. These choices and their tests must be explicit before execution. No dependency is added without a concrete reason.

No new scope was added. LMS domain schemas/seeds, packages, job runner, endpoints and journeys remain in their assigned later phases. No benchmark, live service test, schema change, contract approval or GO decision occurred during discussion.
