---
phase: 20-oversight-registers-and-post-release-tracking
plan: 23
subsystem: the post-demo journey's final slice, the phase spec, the populated history's budget, the shared mailer's coverage matrix, and the phase gate
tags: [e2e, gate, D-01, D-06, D-19, D-21, D-29, D-30, SC1-SC7, RISK-03, RISK-04, RISK-05, RISK-06, ADMIN-06, NOTIFY-02]
status: complete
metrics:
  completed: 2026-12-03
actuals:
  tasks: 3
---

# 20-23 Summary: the whole post-demo journey to Complete, the phase spec, and Phase 20's gate

## Commits

**Task 1:** the journey's final slice, the guards' `tracking` stage and R11's Phase 18 probes.
- `a5efaf7e` (the plan's subject).
- Then `0540eb7a` RED and `b3973174` GREEN: a product defect. The completion form's empty-statement error cleared on blur and moved the button under the pointer.
- Spec fixes `0b14cdbe`, `3991c028`, `0de8e0d5` and `30a379bd`.

**The operator's rulings carried in from 20-21:**
- (a) `No resolve date` in both export vocabularies: `49c6f2ec` RED, `5d053d5f` GREEN.
- (b) the Risk assessments export's type, division and business-unit columns: `475f8e01` RED, `95a2dc28` GREEN. This adds three extractor lines in `export-views.ts`.

**Task 2:**
- `69fc920a`: the populated history's `KEY_ROUTES` entry, committed alone.
- `55fa4b8a`: `post-release-tracking.spec.ts`.

**Task 3:**
- `967f3d4b`: `COVERAGE.md`.
- The gate (below).

**Gate fixes, each at its source:**
- `720a6330`: the operator's `dd34b66b` failed the active-risk-readers guard; now fixed.
- `aeaafd65`: the UI-SPEC status line, as the frozen `ui-spec-amendments` group reads it.
- The frozen gate's amendments: `b887a37b` (P20-E5), `e77992b2` (P20-E7, P20-E7a) and `d72e7cd0` (P20-E7b, now `PHASE_20_GATE`).
- `658c87dc` RED, `baae9dd5` GREEN: the reminder email sender failed lms's `lms-grant-revocation` teardown.
- `434ee158`: the Query Engine delivery-row test the pilot asked for.
- `1f2889a2`: SC3 and SC5 made to hold in the full run's shared database.

**The code review and verify:post:**
- `35931384..434ee158`, about 200 commits. Each is listed in `20-REVIEW-DISPOSITION.md`, `20-SECURITY.md`, `20-UI-REVIEW.md` and `20-VALIDATION.md`.

## What now exists

**The journey.** `risk-owner-journey.spec.ts` ends with `sliceTrackTreatment`, `PD20-01` to `PD20-07`:
- Jane tracks the treated risk to Complete on evidence. She has no date control. She gets 403 `TREATMENT_FIELD_NOT_PERMITTED` and 400 `TREATMENT_EVIDENCE_REQUIRED`.
- Riley sees Complete.
- Bob finds the risk through `View: Project`, records a residual review and closes it with a reason.
- The released reads deep-equal their values from before the slice.
- The owner history lists the seven events with who and when. The release baseline names no one (ruling 13).

**The negatives:**
- Maya gets the not-found page and fabricated-id parity, before and after the closure (E2E-10). The status is pinned per act: 404 by record scope, 403 by grant (E2E-01).
- Maya and Riley are refused every Phase 18 write (R11).
- Bob gets 403 `DECISION_NOT_PERMITTED` and has no `Review acceptance` control.

**The plumbing.**
- `JOURNEY_SLICE_BUDGETS_MS = [600_000, 480_000, 600_000, 300_000]`.
- The `tracking` stage in `journey-guards.ts`, with the guards' private probes (`expectTrackingRefusals`, `expectPhase18Refusals`, `rawStrapi`, `expectReadsAsFabricated`).

**The phase spec.** `post-release-tracking.spec.ts` covers SC1 and SC3 to SC6 in the desktop project, with SC3 at 1440 and 375.
- SC5 reads the capture mailbox through `waitForCapturedMail`, with exactly one message since `since`, checking its wiring and identity (E2E-13).
- SC5 finds each reminder by its sentence and number, paging the notification centre.

**Performance and coverage.**
- `performance.spec.ts` gains the populated history entry: `ASM-E2E-P20-HISTORY-001` as Secondary Requestor, populated by `Acceptance round 1`.
- `COVERAGE.md` holds the shared mailer's decided matrix: `send (plain text)` INTEGRATE, and seven OPT-OUT rows with their reasons.

## Identifiers that differ from the plan's written-ahead names

- **The close step is an `alertdialog`.**
- **The residual review sheet opens on its matrix.**
- **Below 768px the register draws no views menu.** At 375, Bob opens `View: Project` by its address.
- **The owner history writes the analyst's acts `by Security Analyst`, by part.**
- **Maya's `/app/risks/{id}` is the register's permission page,** proven to read exactly as a fabricated id's (executor decision 2), not the in-shell not-found page.
- **The fixture's due date reads `5 Dec 2026`.**
- **`strapi-api.ts` has no DELETE,** so `journey-guards.ts` gained the private `rawStrapi`.

## The gate record

**Final full gate: green (attempt 3).** The run is 20-23 Task 3's wrapper, byte for byte apart from P20-E3's `--first-parent` form 5. It ran at `434ee158` on 2026-12-03 from 06:10:33 to 08:23:37 and ended `EXIT=0`. Log: `20-final-gate.log` in the worker's scratchpad.

| Gate | Result |
|---|---|
| Forms 1, 3, 5 | Node 24.22.2 and pnpm; no listener; the base `482463e9`; the merge walk on the first-parent line |
| `COVERAGE.md` | committed, with its INTEGRATE row |
| `20-gate-static.sh` | equal to `PHASE_20_GATE`'s copy (`d72e7cd0`). The allow-list is the base's (empty). **`GATE_STATIC_PASSED`**, every group, with nine `EXCLUDED_MERGE` lines (lms PRs #61 to #68 and #71) and two `REVIEWED_EXCEPTION` lines (`d53602b7` and `97fed8ee`). This covers lms's counts (settings 133, served 195), the bearer count 129 and both digests unchanged, the human-only count 73, the freeze of exactly 20-03's three schemas, and no dependency or Keycloak change. |
| `api:check` | clean (`schema.d.ts` unchanged) |
| Typecheck, the style check, lint | clean |
| Web (Vitest) | 359 files, **10,106 / 10,106** |
| Strapi (full suite) | **7,657 tests: 7,594 passed, 0 failed, 63 skipped** (78.7 min) |
| Playwright (full, detached) | **`E2E expected=370 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`** (52.9 min). Desktop 292 passed and 40 skipped; mobile 78 passed. |
| Form 4 | the tree clean |

**Form 14, the 16 `ROUTE_BYTES` lines** (every one within its limit):

| Route | Actor | Bytes | Limit |
|---|---|---|---|
| `/app/risks/{documentId}` | Security Analyst | 274,160 | 295,000 |
| `/app/requests/{documentId}` | Requestor | 283,359 | 300,000 |
| `/app` | Requestor | 234,657 | 300,000 |
| `/app` | Security Analyst | 234,657 | 300,000 |
| `/app/review/assessments/{documentId}` | Security Analyst | 415,195 | 455,000 |
| `/app/review/assessments/{documentId}/risks` | Security Analyst | 299,735 | 460,000 (P20-E5) |
| `/app/review/assessments/{documentId}/risks/import` | Security Analyst | 259,766 | 300,000 |
| `/app/assessments/{documentId}` | Requestor | 284,808 | 300,000 |
| `/app/assessments/{documentId}/history` | Requestor | 241,804 | 300,000 |
| `/app/risks` | Security Analyst | 289,867 | 300,000 |
| `/app/reports/risk-exposure` | Security Analyst | 280,232 | 300,000 |
| `/app/admin/controls` | Security Analyst | 265,956 | 300,000 |
| `/app/notifications` | Requestor | 246,918 | 300,000 |
| `/app/my-risks` | Secondary Requestor | 278,796 | 300,000 |
| `/app/my-risks/{documentId}` | Secondary Requestor | 286,289 | 300,000 |
| `/app/assessments/{documentId}/history` (populated) | Secondary Requestor | 241,804 | 300,000 |

**The earlier attempts.** Each failed on a different cause, each fixed once at its source; under the pilot's reading of the stop rule they are separate failures.
- **Attempt 1** (`0f7fcc89`): Strapi 7,590 passed, 1 failed. lms's `lms-grant-revocation.integration` failed at teardown. The cause was csrm's reminder email sender, fixed in `658c87dc` RED and `baae9dd5` GREEN.
- **Attempt 2** (`baae9dd5`): Strapi 7,593 passed, 0 failed. Playwright had 368 expected and 2 unexpected: post-release-tracking's SC3 and SC5 assumed a database no other spec had touched. Fixed in `1f2889a2`, spec only.

**Before Task 3.** Task 1's verify ended `EXIT=0` with `JOURNEY expected=2 unexpected=0 flaky=0 skipped=0`. Task 2's ended `EXIT=0` with `PHASE_SPEC expected=5 unexpected=0 flaky=0`, all 16 routes within their limits and form 17 `FORM17_OK`.

## Executor decisions (pending the pilot unless ruled)

1. SC5's due-in-three-days email is found from the notification's `notifiedAt` minus 60 s. The start-up run sends it before any test starts.
2. Maya on the register detail gets fabricated-id parity, not the not-found page (above).
3. The Phase 18 and analyst-act probes accept 403 or 404, each pinned per act (E2E-01) and equal to the fabricated id's.
4. Ruling (b)'s column order and extractors.
5. SC3, SC4 and SC6's choices, as the executor's return lists them.

## Accepted by the pilot (2026-12-03)

- **F4 (`1f2889a2`) is a spec-only hardening for the full run's shared database, with no product change.**
  - SC3 searches Morgan's and Maya's lists by the fixture prefix, and still asserts exactly Morgan's three treatments and none of Maya's.
  - SC5 pages Morgan's notification centre to find each reminder by its sentence and number, never by unread counts.
  - The cause: `contest-points.spec.ts` runs earlier in the same database and makes Morgan the executive approver on 28 risks, with 42 notifications.
- **H4 (`434ee158`) is evidence for the delivery rows.** A delivery settled through the Query Engine keeps the `id`, `documentId` (non-null and unique), `reminder_key`, `publishedAt`, `locale` and `createdAt` the Document Service wrote. Its `updatedAt` advances. Every reader still finds it: the claim's `ON CONFLICT` dedupe, the pending-retry flush, and the Document Service `findOne`, `findMany` and `count`.
  - **The pilot's ruling on `publishedAt`:** under the Query Engine it stays at the link time. It is non-null and nothing reads it. **Nothing may read a delivery's `publishedAt` as its settlement time;** the settlement time is `emailSentAt` or `emailLastAttemptAt`. (Under the old Document Service path, `publishedAt` moved to each settlement's time.)
  - **The claim's `documentId`** comes from a `randomUUID` hex cut to 24 characters, not Strapi's cuid2. It is unique and valid, and the pilot accepts it.

## Notes for the operator

- **Strapi 5.51's Document Service** runs an async deep-populate read after each commit (`onCommit(() => emitEvent(...))`) and never awaits it. An instance destroyed straight after a write can therefore abort that read, and Strapi has already removed its process listeners, so the rejection is unhandled. CSRM's reminder sender now settles deliveries through the Query Engine (`baae9dd5`). Any other code that writes through the Document Service just before a destroy can hit the same abort.
- **The Playwright harness takes `IDAMBOX_MAIL_FROM` from the local backend `.env`.** `playwright.config.ts` is an lms fixed input, so it can't pin it.
- **P20-E5's 460,000 budget for the Risks route** waits on the operator's approval.
- **`text-body` and `text-caption` produce no CSS anywhere in the app** (U20-11). The fix is in lms-owned token inputs.
- **BT-18:** confirm that the `.env.example` reminder rule, if there is one, fires.
- **S3-U-3:** a showcase stack must keep the `stub` mail provider.
