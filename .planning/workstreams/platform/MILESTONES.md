# Milestones

## v1.0 Codebase health (Shipped: 2026-12-17)

**Phases completed:** 4 phases, 35 plans
**Delivered:** less code with no change in behaviour: unused code removed, the security review's seven findings fixed, and the backend's layers made to import in one direction, with checks that keep them so.
**Git range:** `44e7f9767` (milestone start, 2026-12-16) → `329d7f645` (audit, 2026-12-17)
**Audit:** `milestones/v1.0-MILESTONE-AUDIT.md`, tech debt only, 27 of 30 requirements satisfied
**Closeout:** override_closeout. All four phases passed verification; three requirements are partial (below).

### Known Gaps

All three wait on one CI run; GitHub isn't running jobs because of an account billing or spending limit (D-16).

- **CLEAN-08** (Phase 1): `pnpm unused` in CI.
- **HARD-07** (Phase 3): the dependency audit step and the pinned actions in CI.
- **ARCH-03** (Phase 4): `pnpm boundaries` in CI.

Known verification overrides: 0 newly acknowledged, 0 carried forward. The open-artifact audit was clear. Deferred items (the Demo deploy, Phase 1's database counts, R-08-04, R-08-50, the LMS 429 question, quiet-machine timing) are in the audit's tech debt.


**Key accomplishments:**
- The LMS has no unused file, export, type, import or dependency left except the ui toolkit's `select.tsx`, which waits for its owner (R-7).
- CSRM has no unused file, export, type, import or dependency left except the shadcn/ui parts that wait for their owner (R-6).
- The backend has no unused file, export, type or dependency left. Every one that looks unused and stays says what loads it.
- There was little to prune. The suites repeat almost nothing word for word.
- The committed Demo edge refuses administrator registration and SCIM, and gates every console sign-in. Nothing is deployed.
- Both web applications run on `next` 16.4.6 with `sharp` 0.35.6. The images and the setup script use Node 24.24.0.
- A multipart body is refused before any parser reads it, unless its route takes files and it fits that route's limit. A Word document can no longer hang the backend with white space.
- The backend runs on Strapi 5.66.0 with no critical advisory left. 23 high ones remain, each accepted by id in `scripts/audit-accepted.json`.
- The committed realm locks an account for 1 to 15 minutes after 10 failed sign-ins and refuses a password under 12 characters. The local stack, the showcase and the Demo all import that realm.
- On PostgreSQL, a claim now waits only for other claims on the same bucket. Budgets, windows and answers are unchanged.
- A new high or critical advisory fails the CI step "Known vulnerabilities in dependencies". Accepted ones don't.
- Every finding is fixed, and the accepted-risk records match the code. The full suites give the Phase 1 results.
- A test run compiles the backend once, and each harness start copies a seeded database instead of seeding one. The same tests give the same results in less time.
- The repository now describes four contexts, and every architecture candidate has one entry with its evidence and decision. A6 was approved for Dylan on 2026-12-17.
- `pnpm boundaries` checks every import in the apps and packages against the layer rules, and CI runs it.
- Code that more than one layer uses now lives in `platform`, and LMS imports nothing from CSRM.
- Platform imports no product, and the identity layer imports no product. Van's E4 removed the last identity import against the direction.
- All five kinds of CSRM AI job run on `platform/jobs`. A job that a restart cuts off runs again once, and a job that fails on its own waits for an analyst.
- Every request body limit is in one table, and one module reads, bounds and refuses bodies. The answers didn't change.
- The LMS schemas are generated from the specification, and one check compares the contract with one register of approvals. CI runs it before every typecheck.
- The risk table's view logic, the performance arithmetic, the Next.js compiler settings and the rule for a usable access token each have one copy.
- The two import flows, the two generation job views and the two approver sheets share their state, polling and validation. Their markup stays as it was, for v3.0. Every export has one name, and `pnpm unused` now fails on a second one.
- The three full suites ran once on the final code, with nothing failing that passed in Phase 3. The documents, requirements, roadmap and the other workstreams' notices match the code.

---
