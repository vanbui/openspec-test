---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "02"
subsystem: auth
tags: [strapi, authorization, contract-gaps, role, keycloak, jdl, openapi]

requires:
  - phase: 01-platform-authorization-and-the-go-no-go-gate (plan 01-01)
    provides: "Operator GO recorded 2026-10-21 by vanbui in docs/performance/lms-go-no-go.md (measured revision d50b7dd3, evidence digest 96e0d30f), on four conditions"
provides:
  - "Ten lms- contract-gap proposals covering every shared Phase 1 change, approved as a whole batch by operator vanbui on 2026-10-21 (reviewed revision d523e974)"
  - "Digest-bound approval manifest docs/contract-gaps/lms-platform-authorization-approval.md, Decision: APPROVE"
  - "Plan-coverage table naming files the records require that plans 01-04..01-10 do not yet list"
affects: [01-03, 01-04, 01-05, 01-06, 01-07, 01-08, 01-09, 01-10, 01-11, csrm, iam]

actuals:
  tokens: 31000
  tasks: 1
  commits: 1

tech-stack:
  added: []
  patterns:
    - "Whole-batch, digest-bound contract approval: SHA-256 of committed content (git show REV:path | sha256sum), so working-tree line endings do not matter"
    - "Server-derived private unique key for invariants that span a column and a link table (Role.birthrightApplicationKey, after the IdamBoxUser.sourceIdentityKey precedent)"

key-files:
  created:
    - docs/contract-gaps/lms-role-application.md
    - docs/contract-gaps/lms-role-birthright.md
    - docs/contract-gaps/lms-one-birthright-per-application.md
    - docs/contract-gaps/lms-requestor-migration.md
    - docs/contract-gaps/lms-grants-generation.md
    - docs/contract-gaps/lms-effective-access.md
    - docs/contract-gaps/lms-token-audiences.md
    - docs/contract-gaps/lms-application-slugs.md
    - docs/contract-gaps/lms-application-flags.md
    - docs/contract-gaps/lms-route-policy-inventory.md
    - docs/contract-gaps/lms-platform-authorization-approval.md
  modified: []

key-decisions:
  - "Proposed: one birthright per application enforced by an application-row lock inside the existing identity transaction, plus a private unique Role.birthrightApplicationKey. A find-then-write lifecycle check is refused."
  - "Proposed: canonical slugs csrm/iam/lms replace persisted idambox-csrm/idambox-iam/idambox-lms by in-place migration (documentIds and Function links preserved; collisions block). The compatibility map is documented as the unproposed alternative."
  - "Proposed: /api/v1/me/access stays the only public URL; optional application query defaults to csrm; the migration inputs' current_user/effective_access is a logical name only."
  - "Proposed: route policy option A keeps every CSRM route config and the authorization-matrix inputs byte-identical. csrm-authorization becomes the composite of the generic gate and csrm-record-scope. The only inventory change is the /me/access row's policyConfig."
  - "Added two records beyond the planned eight (application flags; route policy and served-operations inventory), as the plan requires for newly discovered shared deltas"

patterns-established:
  - "Each lms- record: gap and domain check, affected workstreams (csrm, lms, iam), current evidence, proposed delta, defaults/backfill, migration order, compatibility, failure/rollback, required verification, exact affected files"

requirements-completed: []

coverage:
  - id: D1
    description: "Complete Phase 1 shared-change batch written as Pending lms- records with a digest-bound manifest; no schema, JDL, specification, catalogue or shared configuration changed"
    requirement: "PLAT-04"
    verification:
      - kind: other
        ref: "git diff --check HEAD (exit 0); git diff --cached --check (exit 0); digest re-verification of all ten records at cd2597a6 against the manifest (10/10 MATCH); git diff --stat fff4131f cd2597a6 -- apps docs/references docker docs/adr docs/migration (empty)"
        status: pass
    human_judgment: true
    rationale: "Whole-batch contract approval is reserved to the operator (P1-03, P1-04). A passing check or this run cannot approve it."

duration: 15min
completed: 2026-10-21
status: complete
completed: "2026-10-21"
decision: "APPROVE, whole batch, operator vanbui, 2026-10-21, reviewed revision d523e97455545a2dcd64ed6b5eb23ab9d7b2540f, 10/10 digests confirmed"
plan_head_before: fff4131fad29a0d095dc80bb6f5f06c3b5aca19b
plan_head_after: cd2597a6c635f22512f2991f17a3c790c3a3f466
---

# Phase 1 Plan 02: Platform authorization contract-gap batch Summary

**Ten Pending lms- contract-gap records cover Role ownership and birthright, the concurrency-safe birthright invariant, the role migration, grantsGeneration, effective access, token audiences, canonical slugs, flags and the route-policy inventory. A SHA-256-bound manifest goes with them. The operator approved the whole batch on 2026-10-21, which completes the plan.**

## Status: COMPLETE

Both tasks are done. The text below that describes the pause is kept as the record of the executor run. Task 1 is done and committed. Task 2 (`checkpoint:decision`, `gate="blocking"`, "Blocking contract approval") needs the operator's attributable decision in `docs/contract-gaps/lms-platform-authorization-approval.md`. Plans 01-03 onward stay blocked on that approval, and also on GO condition 4 (a green Step 0 CSRM E2E baseline).

## Performance

- **Duration:** about 15 min
- **Started:** 2026-10-20T19:40:37Z (UTC; 2026-10-21 local)
- **Paused:** 2026-10-20T19:55:10Z (UTC)
- **Tasks:** 2 of 2 complete (task 2, the operator checkpoint, approved 2026-10-21)
- **Files created:** 11

## Accomplishments

- Confirmed the precondition: an explicit, attributable `Decision: GO` (operator vanbui, 2026-10-21, measured revision `d50b7dd3…`, evidence digest `96e0d30f…`, four conditions) in `docs/performance/lms-go-no-go.md`.
- Inventoried Role, Application, Function, FunctionApi and IdamBoxUser schemas, identity writes and locks, source-service protection, token configuration and verifier callers, catalogue seeds, effective access, flags, policy and oracle coupling, JDL, specification and generated types, all at revision `fff4131f`.
- Wrote the eight planned proposals and two newly discovered ones. Each names csrm, lms and iam, with current evidence, delta, defaults/backfill, migration order, compatibility, failure/rollback, tests and exact affected files.
- Wrote the manifest. It lists all ten records with committed-content digests, affected workstreams, implementation plans, baseline digests of the shared files, the cross-record boot order, a plan-coverage table and eleven "beyond the brief" points. Its decision block is `PENDING` with every field empty.

## Task Commits

1. **Task 1: Write the complete Phase 1 approval batch** - `cd2597a6` (docs)
2. **Task 2: Blocking contract approval** - not executed; operator checkpoint

**Plan metadata:** this SUMMARY commit (docs)

## Files Created/Modified

- `docs/contract-gaps/lms-role-application.md`: Role.application (one-way manyToOne, required), no mixed-application Roles, catalogue `application` key, seed never reassigns.
- `docs/contract-gaps/lms-role-birthright.md`: Role.birthright (default false), app-scoped implicit grant, source services excluded, no birthright for `iam`.
- `docs/contract-gaps/lms-one-birthright-per-application.md`: application-row lock plus the private unique `birthrightApplicationKey`; covers create, update, reassignment and concurrent writes; SQLite and PostgreSQL gates.
- `docs/contract-gaps/lms-requestor-migration.md`: owner derivation from both catalogues (CSRM copies plus the LMS draft); in-place, all-or-nothing writes that preserve documentIds, memberships, grants and IAM bindings; blocks refuse the boot.
- `docs/contract-gaps/lms-grants-generation.md`: private non-negative `IdamBoxUser.grantsGeneration`, bumped atomically on active-to-inactive inside `register-identity-writes`; admission protocol with pre-check and post-load recheck; JDL and generated-type implications.
- `docs/contract-gaps/lms-effective-access.md`: keeps `GET:/api/v1/me/access`; optional scalar `application` (default `csrm`); 400/403 rules; same shape and ordering; documents the `current_user/effective_access` mismatch.
- `docs/contract-gaps/lms-token-audiences.md`: `KEYCLOAK_TOKEN_CLIENT_IDS` plus `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS`, precedence, legacy single-client fallback to `csrm`, `azp`-in-`aud` binding, ADR 0004 headers preserved, `idambox-lms` realm client.
- `docs/contract-gaps/lms-application-slugs.md`: canonical `csrm`/`iam`/`lms`; idempotent in-place migration; collision and mixed-mapping blocks; four IAM files and the fixtures; Application slug unique index; reverse command.
- `docs/contract-gaps/lms-application-flags.md` (added): `IDAMBOX_APP_<APP>_ENABLED` with the `csrmAppIsEnabled` alias, registry, `iam` always enabled.
- `docs/contract-gaps/lms-route-policy-inventory.md` (added): option A keeps CSRM route configs and the matrix inputs byte-identical; one `served-operations.json` row changes for `/me/access`.
- `docs/contract-gaps/lms-platform-authorization-approval.md`: the manifest.

## Decisions Made

See `key-decisions`. Every design choice in the records is a **proposal** pending operator approval. Nothing is decided until the manifest's decision block is filled by the operator.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Two newly discovered shared deltas added to the batch**
- **Found during:** Task 1 (inventory)
- **Issue:** Plan 01-04 changes shared deployment configuration (new flags and precedence). Plan 01-08's policy split would change `docs/references/served-operations.json` and the authorization matrix's source-coupled inputs (`authorization-matrix.integration.test.ts` reads `csrm-authorization.ts` source; `served-operations.integration.test.ts` keys on the `global::csrm-authorization` name). Neither was in the planned eight records.
- **Fix:** Added `lms-application-flags.md` and `lms-route-policy-inventory.md` to the same batch and manifest, as the plan's action requires ("Add any newly discovered shared delta to this same approval batch now").
- **Files modified:** the two new records and the manifest (outside the plan's `files_modified` list of nine)
- **Committed in:** `cd2597a6`

**2. [Rule 2 - Missing critical] Other inventory findings folded into the planned records**
- **Found during:** Task 1
- **Issue:** (a) `seed-core-data.ts` seeds an `IdamBox LMS` row with slug `idambox-lms` that would collide by unique name with the Phase 3 `lms` seed. (b) `"idambox-iam"` is hard-coded in four IAM source files, so a slug rename without them stops SCIM. (c) `createAccessTokenVerifier` is called directly by `docker/midpoint/e2e/journey-access.mjs` and the IAM live gate. (d) The CSRM catalogue roles carry no `application`/`birthright`. (e) The LMS draft catalogue's access URL is `GET:/api/v1/current_user/effective_access`. (f) The Application `slug` is a `uid` without a declared unique index.
- **Fix:** Each is covered in the relevant record (slugs, token audiences, role application/birthright, effective access).
- **Committed in:** `cd2597a6`

---

**Total deviations:** 2 (both Rule 2, scope additions inside the plan's own "add newly discovered deltas" instruction)
**Impact on plan:** The batch is larger (ten records instead of eight), but no implementation work was done and no shared file was changed.

## Issues Encountered

- **Plan file-list gaps (needs the planner before execution):** the records require files that plans 01-04, 01-05, 01-07, 01-08, 01-09 and 01-10 do not list. The largest gap is in 01-05: both catalogue copies, `seed-core-data.ts`, four IAM files, slug-migration modules and about 18 IAM, Keycloak and served-operations tests/helpers. The manifest's "Implementation plan coverage to fix before execution" table names every file. Approval does not by itself authorize a plan to edit outside its own list. Revise these plans with `/gsd-plan-phase 1 --ws lms` after approval and before each runs.
- **STATE.md not updated by this executor:** the plan's checkpoint asks to persist the pending checkpoint in the workstream STATE.md. The orchestrator owns STATE.md and ROADMAP.md writes for this run, so this executor left them untouched.
- **Commit attribution:** commit messages carry no attribution trailer, following P1-27 and the plan's commit-message rule.

## Verification

| Check | Command / method | Result |
| --- | --- | --- |
| Formatting | `git diff --check HEAD` (before commit), `git diff --cached --check` | exit 0 |
| No shared change | `git diff --stat fff4131f cd2597a6 -- apps docs/references docker docs/adr docs/migration` | empty: no schema, JDL, specification, catalogue, config, ADR or migration-input change |
| Manifest digests | `git show cd2597a6:docs/contract-gaps/<record>.md \| sha256sum` for all ten, compared with the manifest | 10/10 MATCH |
| Inventory completeness | All 8 items in 01-RESEARCH "Complete approval inventory" have a record; plans 01-04..01-10 `files_modified` compared with the records' "Exact affected files" | covered; gaps listed in the manifest |
| Standing gate (D-21) | Not rerun. This plan is documentation-only, and the application code at `cd2597a6` is identical to the measured revision `d50b7dd3` (`git diff --stat d50b7dd3 HEAD -- apps packages docker scripts config package.json pnpm-lock.yaml` is empty). The Step 0 evidence of `01-STEP0-BASELINE.md` and the `p1-before` web budget pass at `d50b7dd3` remain the applicable evidence. CSRM E2E is still not reliably green (attempt 2: 255 pass / 5 fail), so GO condition 4 is open. | reused, not a new pass |

## User Setup Required

None. No external service configuration.

## Checkpoint: what the operator must do

1. Review the ten records and the manifest (`docs/contract-gaps/lms-*.md`), in particular the manifest's "Points that go beyond the brief" and the plan-coverage table.
2. Confirm the ten digests at the reviewed revision (the command is in the manifest).
3. Edit only the manifest's decision block: `Decision: APPROVE` or `HOLD`, Operator, Decision date, Reviewed revision (the commit containing the manifest and all ten records), digests confirmed, Approved scope, Conditions or exclusions.
4. Resume signal: the named operator, the approval date, every record's revision and digest, and the explicit approved scope recorded in `lms-platform-authorization-approval.md`. Any later change to a proposal invalidates the approval and stops 01-03 onward.

## Next Phase Readiness

- Blocked: 01-03 onward needs (a) APPROVE of this whole batch at a reviewed revision, (b) GO condition 4 (green Step 0 CSRM E2E on a quiet, awake host), and (c) revision of plans 01-04..01-10 for the coverage gaps.
- After approval, 01-03 (disposable schema-sync probe) can run once condition 4 is met. Only 01-04 onward implement the approved records.

## Task 2 result (operator, 2026-10-21)

The operator, vanbui, recorded **`Decision: APPROVE`** in `docs/contract-gaps/lms-platform-authorization-approval.md` on 2026-10-21 for the whole batch:

- **Reviewed revision:** `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f`, with all ten record digests confirmed (10/10 match).
- **Approved scope:** records 1–10 exactly as tabled, including the eleven points beyond the brief.
- **Conditions:** plans 01-04, 01-05, 01-07, 01-08, 01-09 and 01-10 are revised with `/gsd-plan-phase` so their file lists cover the manifest's coverage table before they run; GO condition 4 (a green Step 0 CSRM E2E baseline on a quiet, awake host) still gates 01-03 onward.

Any later change to a record invalidates the approval and stops 01-03 onward until re-approval.

## Revision re-point (2026-10-21)

The operator's GO commit was reworded to drop a trailer that P1-27 forbids, so the commits after it were replayed with new hashes and identical content: `6503f22d` → `fff4131f` (identical tree), `c3f5d200` → `cd2597a6`, `cff71e64` → `22dc598e`. Hashes in this summary use the new values. Every record's evidence revision now names `fff4131f`, which changes each record's content, so the ten digests in the manifest were recomputed from the re-pointed records. The baseline digests of the shared files are unchanged, because the two evidence revisions have the same tree. No proposal's substance changed.

## Self-Check: PASSED

- All eleven created files exist on disk.
- Commit `cd2597a6` exists, and its ten record digests match the manifest.
- After the history rewrite below, the records were re-pointed and the manifest digests recomputed in a later commit; the digests in the manifest now match that commit, not `cd2597a6`.
- STATE.md and ROADMAP.md are untouched by this executor.

---
*Phase: 01-platform-authorization-and-the-go-no-go-gate*
*Completed: 2026-10-21 (whole-batch contract approval recorded by the operator)*
