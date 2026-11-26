# Phase 18 plan check: the re-check at 17.2's close (lane RC, 2026-11-19)

> The lane's report as it went to the pilot. The pilot ruled on its 14 decisions on 2026-11-19, all (a). The rulings and the closing verdicts are at the end of `18-PLAN-CHECK.md` ("The re-check at 17.2's close", then "The pilot's rulings on the re-check at 17.2's close"). Scratch paths are omitted: the lane's probes, tools and worktree lived outside the repository.

GSD workstream `csrm` (`--ws csrm`). Iteration 2's ruling 3: one fresh read-only lane re-reads Phase 18's revised plan text against Phase 17.2's final code before the pilot records `PHASE_18_BASE`.

## 1. Scope and method

**The tree.** HEAD `3ec4ff13` on `csrm`: the pilot's merge of `origin/csrm` (lms Phases 8 and 9, PRs #51 to #53). Its first parent `4e87b168` is Phase 17.2's close. 17.2's code is final at `4f4f0d75`, and its final gate passed at `844d4156`.

**What I read** (by range, at HEAD):
- `18-PLAN-CHECK.md`: :86 to :846 (findings, carried items, the base, the gate, decisions, the 14 items at :425 to :443, rulings, forms, the revision, the resolution table, the seven decisions, "Left for the re-check", the pilot's review);
- `18-PLAN-CHECK-iter2-chunk-D.md` §3 (:192 to :229) and §4;
- the reliance lists and re-check markers of all 19 plans;
- `18-UI-SPEC.md` :818 to :859 (pilot amendments 1 to 12), `18-VALIDATION.md`, `18-CONTEXT.md` :560 to :599, `18-gate-static.sh` (all 73 lines) and the allow-list;
- `STATE.md` :355 to :391;
- `17.2-PLAN-CHECK.md` :1497 to :1854 (the base, rulings 22 to 45);
- `17.2-VERIFICATION.md` (frontmatter and "Final full gate", :449 on), `17.2-UI-SPEC.md` :794 to :859 (amendments 6 to 11), and `17.2-REVIEW.md` TE-06 and TE-10 (:1747 to :1795);
- the code each item names.

**What I ran** (read-only):
- `git` read commands; `grep`; `sed -n`;
- small node scripts:
  - a read-only replica of `route-boundary-client-imports.test.ts`'s transitive walk with configurable roots;
  - specification lookups;
  - the lms fixed-input hashes;
  - an all-or-nothing applier of the plan-text edits, whose dry run passed before its write;
- form 5's base checks, dry-run with the candidate base `3ec4ff13`.

**What I did not run:** no build, test, lint, typecheck, server or Playwright, anywhere. I launched no helper agent.

**Writes:**
- A detached worktree at `3ec4ff13` was edited under Phase 18's directory only, with nothing committed.
- Everything else the lane wrote stayed outside the repository.
- The main checkout's `git status --short` was empty before and after.

Severity follows the lane brief of iteration 2 (17.2's merge rules):
- a carried item is a blocker until a plan owns it or the pilot re-defers it;
- a plan text that, executed as written, fails its own verify or does the wrong thing is a blocker;
- a fact the executor would find by identifier is a warning.

## 2. One row per item

### 2a. "Findings that depend on 17.2's final code" (18-PLAN-CHECK :425 to :443)

| # | Item | Outcome | Evidence at `3ec4ff13` |
| --- | --- | --- | --- |
| 1 | 17.2-12's first step | **closed** | Neither `review/assessments/[documentId]/loading.tsx` nor `review/assessments/loading.tsx` is in `knownBoundaryImports` (`route-boundary-client-imports.test.ts` :17 to :42). They import `assessment-editor-skeleton` and `assessment-list-skeleton`, both without `'use client'` (ruling 26's case, :149 to :160). 18-05's precondition holds. |
| 2 | The guard's final exception list | **changed** (RC-B1) | 18-03's three remain (:23, :24, :26). 17.2's review added WD-07's six (:36 to :41, `51114186`) and made the scan transitive (`firstClientModules` :85). |
| 3 | The editor's final bytes; WL-04 | **closed** | 393,972 of the 455,000 ceiling at 17.2's final gate (`17.2-VERIFICATION.md` :471). WL-04 was fixed in 17.2-13 (17.2-PLAN-CHECK ruling 37, decision 8). The 460,000 override is unchanged (`performance.spec.ts` :80). |
| 4 | Participant and requests bytes; the history entry | **closed** (RC-W3 on headroom) | Requests 297,943 against 300,000 (ruling 28); participant 280,509; history 241,664 (:471). The history entry is `/app/assessments/{documentId}/history`, as the Requestor, at the default budget with `suffix: '/history'` (:139 to :150). Every form 14 list in the plans matches it. |
| 5 | `ContestMarker`, `RaiseContestPoint`, the card's `Contest` | **changed** (RC-W1, fixed) | See the list below this table. |
| 6 | 17.2-14's analyst history route | **closed** | `app/(app)/app/review/assessments/[documentId]/history/` sits beside `report/` (no `(record)` group exists yet). Its `loading.tsx` renders `HistorySkeleton` from a server module (`history-skeleton.tsx`, no directive), and the walk finds no client module behind it. |
| 7 | `contest-points.spec.ts` and the journey's third slice | **closed** (18-16 text fixed) | Neither is mobile-matched (`playwright.config.ts` :221 to :241). Both import `helpers/response-journey.ts` and `helpers/assessment-release.ts`. `contest-points.spec.ts` also reads the Overview's `Identified Risks` forms directly (:97, :132). The slices are `contestRoundOne` :793, `reworkAndResubmit` :916, `decideRoundTwo` :997 and `readHistory` :1079. |
| 8 | The participant page as 17.2 left it | **closed** (RC-W9 fixed; the grid is RC-B9) | `Show` offers `All risks`, `Your risks` and `Awaiting your decision`, with `stackBelowMd` (`released-assessment.tsx` :901 to :911). Each card carries its roll-up with `targetRisk` (:199) and its field and control markers. The card already has `id` `risk-{documentId}` (:192, `8ef35e1d`). Amendment 10's rows are present (:184 to :190). |
| 9 | 17.2's contract and pins | **closed** | See the list below this table. |
| 10 | 17.2's snapshot seams | **closed** (18-06 text fixed) | `snapshot-comparison.ts` (:26, :38), `contest-snapshot.ts` (:23), `decision-fingerprint.ts` and `review-currency.ts` are unchanged since `48fd2a42` (git log empty). `contest-targets.ts` gained only the four contest-fact exclusions (`20e28641`, :91 to :92). |
| 11 | Readiness key order; web parser | **closed** | `SUBMISSION_RISK_KEYS` is unchanged (`readiness.ts` :41), as is `riskDestination` (:152 to :155). `releaseReadinessRequirementSchema` (`assessment-schema.ts` :516) is unchanged in shape. |
| 12 | 17.2's final gate script, wrapper and allow-list | **closed** | `17.2-gate-static.sh` was never edited. The final gate used rulings 28's and 29's run-time substitutions only (`17.2-VERIFICATION.md` :455 to :460), and `18-gate-static.sh` carries both natively. The 18 gate holds every 17.2 group and adds `ui-spec-amendments`, `residual-risk`, `migrations` and `boundaries`. Both allow-lists are empty. |
| 13 | 17.2's `segments` resolution (`8554e884`) | **closed** | Ruling 29's tolerant check is byte-identical in `18-gate-static.sh` :12, 18-01 :228, 18-02 :247, 18-19 :241 and every verify that reads the base (26 commands). Wave 1 reads `18-PLAN-CHECK.md`; the rest read `18-01-SUMMARY.md`. |
| 14 | The baselines | **listed** (§2h) | The pilot fills them from the post-merge gate on `3ec4ff13`. |

**Item 5, what changed:**
- The roll-up `ContestMarker` now takes `targetRisk` (`assessment-editor.tsx` :1371, ruling 32).
- `RiskEditor` takes `contestMarker` (:1432).
- The `Contest {risk}` control is at :1375.
- `RaiseContestPoint` is loaded through `next/dynamic` (:239) and rendered at page level (:1699).
- Amendment 11's read-only rows: the statement's marker (:1340), the narrative rows (:1486) and the released ownership rows (:1346 to :1353, :1487).
- No link from a point to its target was added.
- `ContestMarker`'s props are `counts`, `targetKey`, `targetLabel` and `targetRisk` (`contest-marker.tsx` :38).

**Item 9, what holds:**
- `PHASE17_2_CONTRACT_DELTA` is closed at note 17 (`designNoteIndex` :3499; `PHASE17_2_NOTE_17_IS_LAST` :3602), with a fixture holding `ReleaseReadinessAssessmentRequirement` alone.
- lms's pins: settings 133 (`lms-transport-identity.unit.test.ts` :187) and served 161 (:192).
- The matrix's `55 + insightOperations.size` (`authorization-matrix.integration.test.ts` :351).
- `USER_BEARER_OPERATION_COUNT` 129 (`contract-catalogue.integration.test.ts` :4272) and both digests (:4283, :4294).
- The merge changed none of these files.

### 2b. Chunk D §3's markers (one per plan)

| Plan | Marker | Outcome |
| --- | --- | --- |
| 01 :107 | record anchors; 133, 161, 55, 129, digests | Pins closed. The 17.2 record has two later approved amendments (:480, :521), so the "no record file" claim was false (RC-W5, fixed). |
| 02 | form 9 only | closed |
| 03 :141 | guard list; `assessment-list-skeleton.tsx`; form 14 | The skeleton module is still 17.2-12's server module. The guard's list and scan changed (RC-B1). Form 14 holds. |
| 04 :113 | contract anchors; 17.2 delta at note 17 | Closed. The anchors moved by +62 (fixed). |
| 05 :121 | editor boundaries; history route; form 14; editor bytes; zod guard | Closed. `resolve.suffix` already exists (RC-W4, fixed). Zod guard anchors fixed. |
| 06 :127, :247, :282 | snapshot files; key order; web parser | Closed (fixed: the exclusions and the parser anchor). |
| 07 :130 | 133, 161, 55, 129, digests, the eight pins | Closed. The pins' lines moved (fixed). |
| 08 :94, :117 | `ContestFacts.byRisk`; `markers.contestByRisk` | Closed: `[{ riskId, open, answered, closed }]` (`assessment-scope.ts` :772, :787; web `contestFactsSchema` :221). |
| 09 :96, :111 | contest facts; pins | Closed (controller :513). |
| 10 :89 | pins | closed |
| 11 :108 | `TransportError`'s details; `refusal-copy.ts` importers; form 14 | Closed. The importers number 23 client modules, not "about ten" (fixed). `servedDetails` :328. |
| 12 :102, :121 | `Contest points` source | closed |
| 13 :104, 14 :102 | form 14 | closed |
| 15 :118 | contest pieces; closures' lines; editor bytes | Changed (RC-W1, fixed). Bytes closed. |
| 16 :97, :124 | 17.2-15's spec and slice | Closed (text fixed). |
| 17 :154, :193 | markers; history route; guard; bytes; later contest links | Closed, with two changes. The analyst history adds a `#risk-` producer (RC-B3, fixed). The header's `History` link was dropped in plan text (RC-W2, fixed). |
| 18 :97 | the participant page and bytes | Closed (RC-W9, fixed). The grid is RC-B9. |
| 19 :109 | 17.2-15's wrapper and script; form 14; history line | Closed (item 12). Anchors fixed. |
| CONTEXT items 8 and 9 | the same | Result lines added (fixed). |

### 2c. The findings marked for this lane

| Finding | Outcome at `3ec4ff13` |
| --- | --- |
| F-B6 (the gate) | Closed: item 12. |
| F-B7 (the delta) | Closed: item 9. Anchors fixed in 18-04 and 18-07. |
| F-B8 (lms's pins) | Closed: 133 and 161 hold. The expected served counts are 162, 167 and 171. The merge touched neither `served-operations.json` nor lms's 20 counted route files. |
| F-B9 (:351) | Closed: 55 at :351. |
| F-B12 (snapshot seams) | Closed: item 10. 18-06 must keep the four new exclusions (text fixed). |
| F-B17 (boundaries) | **Changed:** RC-B1. |
| F-B19 (the card) | **Changed:** RC-W1, fixed in 18-15's text. |
| F-B20 (budgets) | Closed: every route is within its form 14 line. RC-W3: the requests route has 2,057 bytes of headroom. |
| F-B21 (`[documentId]/loading.tsx`) | Closed: item 1. |
| F-B23 (links into risks) | **Changed:** RC-B3 (17.2-14's history producer; 18-18's grid links), fixed. |
| F-B24 (specs) | Closed: item 7 (18-16 text fixed). |
| F-W6 (readiness) | Closed: item 11. |
| F-W8 (export sources) | Closed: 18-08 :94. |
| F-W9 (review scope v2) | Closed: `REVIEW_SCOPE_V1` is unchanged (`decision-fingerprint.ts` :40). |
| F-W16 (baselines; `nyquist_compliant`) | Baselines: §2h. VALIDATION's source, runtimes and reference were stale (RC-W8, fixed). `nyquist_compliant` stays `false` (D-13). |
| Chunk D's two drifts | **Reversed by 17.2-14.** It added a `KeyRoute` member (:64), so the 460,000 override is now at :80. 18-03's and 18-05's ":80" are right. 18-19's ":79" and 18-17's ":79" were off by one (both fixed). `ROUTE_BUDGET_OVERRIDES` now starts at :76 (fixed). |

### 2d. The 18-UI-SPEC pilot amendments 1 to 12 against 17.2's final code

| # | Outcome |
| --- | --- |
| 1 to 3 | Hold. The `Source:` form already exists in `risk-curation-domain.ts` for the AI cases. No 17.2 string collides. |
| 4 | Holds for the review panel (`review-panel.tsx` :383 is "today's form"). **Collision:** 17.2-14's analyst history renders the same log with 17.2 amendment 7's line `{name} changed {what}, which withdrew the review.`, with `{what}` the risk number. Its event serves no edit kind, so a table save or import would read as one risk changed (RC-B2). The amendment's sentences should be reused there without `{at}`, as 17.2 amendment 7 drops the instant. |
| 5 | Holds. The `Show` filter ends the heading row (:901 to :911), and nothing else sits there. Amendment 10 is scoped to the card ("for the participant's card only"); the grid's markers are RC-B9. |
| 6 | Holds: `assignedToColumn` on Requests only. |
| 7 | Holds: `approved-copy/10-UI-SPEC.md` :692; `analyst-route-gate.test.tsx` :375 and :377. 17.2-14's history pages keep `History \| IdamBox CSRM`; they are not record routes. |
| 8 | Holds. The comparison rows fall back to the raw key (`snapshot-comparison-rows.ts` :25 to :28), so the labels should land with 18-06's field set 2, not 18-15 (RC-W10). |
| 9 | Holds (`components/states/states.tsx` :114). |
| 10 | Holds and is stronger: 23 client modules import `refusal-copy.ts`. 17.2's family W rows (ruling 24) stay there. |
| 11 | Holds. |
| 12 | Holds. 17.2's `Keep round open` is another dialog. |

The approval mechanics are unchanged: the gate's `ui-spec-amendments` group (`18-gate-static.sh` :18) requires exactly one `## Pilot amendments (` section. Any item that D-2, D-8 or D-10 adds (13 to 15) is appended inside it before the approval line.

### 2e. Phase 17.2's carried items (STATE.md :374 to :383; rulings 40 to 45)

| Item | Owned today? | Disposition | Finding |
| --- | --- | --- | --- |
| TE-06, `/app as the Requestor` (ruling 40; R13 "must make a plan own it") | no | D-3: **18-16** recommended | RC-B4 |
| R14, the history's populated budget | no | D-4: **re-defer to Phase 20 (20-23)** recommended | RC-B5 |
| N2, `Contest points: Open` in the filter bar | no | D-5: **re-defer to Phase 20 (20-18's check)** recommended | RC-B6 |
| WD-07's six pre-17.2 pairs | n/a | **18-03 takes none.** No pair is on its routes (reports, the two report routes, My requests and the Risk Register). Four run through `app-shell.tsx`'s `PageHeader` → `file-store.tsx`, on every route's shell. They stay in the operator's report (ruling 42). | RC-I8 |
| `HistoryWindowView.between` description and `toRoundNumber` | **no**: not folded into any plan (grep of 18-01: none). The spec still reads `Between rounds {fromRoundNumber} and {toRoundNumber}`, against the record's 2026-11-18 amendment (:538 to :541). | D-6: 18-01's 17.2 amendment and 18-06's contract commit | RC-B7 |
| `useHashLanding` after `preventDefault` | no. `samePageFragment` (`use-hash-landing.ts` :36 to :44) ignores `event.defaultPrevented`. | D-7: **18-17 Task 3** recommended | RC-B8 |
| Amendment 10's rows against 18-15 and `Show as table` | 18-15's half is fixed: its card carries amendment 11's rows, and amendment 10 is the participant card, which 18-15 does not touch. The grid half is open. | D-8: the grid's roll-up marker | RC-B9 |
| `treatmentResolveDate` on the released participant risk | no | D-9: **re-defer to Phase 20** recommended | RC-B10 |
| The analyst's in-round `Executive approver` and `Treatment resolve date` rows (ruling 45; `assessment-editor.tsx` :1347 gates them on `released`) | no | D-10: **18-15 Task 1** recommended | RC-B11 |

### 2f. The merge `3ec4ff13`

It brings no csrm file (`git diff 4e87b168 3ec4ff13 --stat`: 187 files, all lms, docker, infra, scripts/lms or shared backend).

- **Ruling 6 as corrected by decision 1.**
  - `config/middlewares.ts` gains `global::lms-authoring-body` (:23) and `global::lms-authoring-body-restore` (:34) around an unchanged `strapi::body` (:24 to :33).
  - `lms-authoring-body.ts` acts only when lms is enabled, on POST or PUT to `/lms/online-tests[/{id}[/reset]]` with JSON and an Authorization header (:9, :28 to :33). It calls `next()` for every other request, and its comment says those keep "the shared parser and its 1 MiB JSON limit".
  - The restore step acts only on its own state (:10 to :15).
  - So `risk_changes` still meets koa-body's 1,048,576-byte default. 18-07 Task 2's proof (1,048,577 refused with 413; 1,000,000 and 1,048,576 parse) stands.
  - iam's deep-equal of `strapi::body` (`iam-scim-boundary.unit.test.ts` :81) still holds.
  - Only the anchors moved by +2 (fixed in 18-01, 18-04 and 18-07).
- **Pins.**
  - lms: settings 133 and served 161.
  - csrm: 129 and both digests.
  - The merge touched none of these test files.
  - Its specification change is one property in `LmsAdminApproveEnrolmentResponse`. That schema is listed in `docs/contract-gaps/lms-endpoint-contract.md`'s ledger, which the digest strips (`contract-catalogue.integration.test.ts` :4183, :4236 to :4238), so the csrm digest should hold. The post-merge gate confirms it.
- **The other shared files.**
  - The generated types gain two lms relations.
  - `schema.d.ts` gains one lms property.
  - `idambox-app-enabled.ts`, `index.ts`, `seed-plan.ts`, `keycloak/admin-client.ts` and the mailer change on lms-only branches.
  - The `.env` examples change too.
  - Every gate group compares from the base, so with a base at or after `3ec4ff13` none of this reaches a Phase 18 check.
  - Phase 18's `files_modified` meets the merge only in `contentTypes.d.ts` (18-04's form 10 diff runs from the base), `schema.d.ts` (`api:check`) and `specification.json`.
- **lms fixed inputs (F-I9).** No commit since `48fd2a42` touches them (git log empty), so their drift is unchanged. It stays with the operator.

### 2g. The base

- **The reads.**
  - 18-01 :228 and 18-02 :247 (wave 1) read `^PHASE_18_BASE=` from `18-PLAN-CHECK.md`.
  - 18-03 to 18-19, `18-gate-static.sh` :10 and 18-19 :241's wrapper read it from `18-01-SUMMARY.md`.
  - Each read then runs `test -n`, `git cat-file -e "$BASE^{commit}"`, descent from `48fd2a42aee2…`, `17.2-15-SUMMARY.md` at the base, `merge-base --is-ancestor "$BASE" HEAD`, and ruling 29's tolerant loop, byte-identical (§2a item 13).
  - No file in the directory holds a `^PHASE_18_BASE=` line yet (grep: none), so every read fails closed today.
- **Dry run with `3ec4ff13` as the candidate base** (read-only): all five conditions are true and `MR` is empty.
- **No earlier merge can reach the check.** `8554e884`, `b80e3ee0`, `3c544605` and `3ec4ff13` are all ancestors of any base at or after `3ec4ff13`, so `git rev-list --merges "$BASE"..HEAD` cannot list them.
- **Diff-based groups only.** Every gate group compares from the base and walks no commit.

### 2h. The baselines the plans and the gate need (item 14; form 9)

I invent none. The pilot fills them from the post-merge gate on `3ec4ff13`. 17.2's final gate (`844d4156`) is cited as the reference only.

| Figure | Where it is written |
| --- | --- |
| `PHASE_18_BASE=<full sha>`, the only line starting so | `18-PLAN-CHECK.md`, a new "The base" section at the end (the pilot's marker commit, `.planning/` only). 18-01 copies it bare into `18-01-SUMMARY.md` (18-01 :181, :326). |
| `api:check`, typecheck and lint clean | "The base" |
| Web suite passed (and files) | "The base"; `18-VALIDATION.md` "Baselines" row 1 |
| Strapi: tests, passed, failed, skipped, minutes | "The base"; VALIDATION row 2 |
| Playwright: tests, passed, failed, flaky, skipped, did not run, minutes | "The base"; VALIDATION row 3 |
| Route bytes for form 14's six routes: `/app/risks/{documentId}`, `/app/requests/{documentId}`, `/app`, the editor, `/app/assessments/{documentId}` and its `/history` | "The base"; VALIDATION row 4 |
| lms's settings and non-SCIM served (expected 133 and 161) | "The base"; VALIDATION row 5 |
| `git status` clean apart from the ledger | "The base" |
| (Later, not at the base) the Risks route's first figure (18-05) and the Overview's new figure for the pilot's tighter line (18-17, decision 17) | their summaries |

**The form 9 headers** (all 19 plans) now point to "The base". They cite 17.2's final gate as the reference (fixed: web 8,500; Strapi 6,571 tests, 6,516 passed, 55 skipped, 59.5 min; Playwright 355, 315 passed, 40 skipped, 42.9 min; route bytes 234,621, 297,943, 271,326, 393,972, 280,509 and 241,664). No check compares them (17.1's ruling 25).

## 3. Findings

| Id | Severity | Plans | Finding (evidence) | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| RC-B1 | blocker | 03 (05, 17, 19, CONTEXT) | Ruling 14's wider scan cannot pass. See "RC-B1 in detail" below. | D-1 (a) | **open (ruling)** |
| RC-B2 | blocker | 01, 07 (UI-SPEC 4) | 17.2-14's analyst history would misdescribe a table save or import. See "RC-B2 in detail" below. | D-2 (a) | **open (ruling)** |
| RC-B3 | blocker | 17, 18 | 18-17's grep test fails on a 17.2-14 producer and on 18-18's grid links. See "RC-B3 in detail" below. | Applied in the worktree. | closed in worktree |
| RC-B4 | blocker (carried) | 05, 16 | TE-06 has no owner. R13 requires a Phase 18 plan (17.2-PLAN-CHECK :1735 to :1737). | D-3 | **open (ruling)** |
| RC-B5 | blocker (carried) | — | R14 (TE-10): the history entry budgets the first-use state only (`performance.spec.ts` :140 to :149). | D-4 | **open (ruling)** |
| RC-B6 | blocker (carried) | 03 | N2 has no owner or re-deferral. | D-5 | **open (ruling)** |
| RC-B7 | blocker (carried) | 01, 06 | Ruling 43 folds `HistoryWindowView.between` and `toRoundNumber` into Phase 18's 17.2 amendment, but no plan text carries it. The specification still says `Between rounds {fromRoundNumber} and {toRoundNumber}`; the record's 2026-11-18 amendment (:538 to :541) withdrew that wording. | D-6 | **open (ruling: contract text)** |
| RC-B8 | blocker (carried) | 15, 17 | `useHashLanding` acts on a same-page fragment click whose default another handler prevented (`use-hash-landing.ts` :36 to :44: no `event.defaultPrevented` check). No plan owns it. | D-7 | **open (ruling)** |
| RC-B9 | blocker (carried) | 18 (UI-SPEC 5) | Amendment 10 against `Show as table`. The grid shows contest targets' values with no marker, while the cards below keep them. | D-8 | **open (ruling: UI-SPEC)** |
| RC-B10 | blocker (carried) | 06 | `treatmentResolveDate` on the released participant risk (ruling 44, U2 decision 1). A release from before 17.1 reads `Not recorded`. | D-9 | **open (ruling)** |
| RC-B11 | blocker (carried) | 15 | Ruling 45: the analyst's read-only `Executive approver` and `Treatment resolve date` rows show only `if (currentAssessment.released)` (`assessment-editor.tsx` :1347). During an open acceptance round, a point on either has no row. | D-10 | **open (ruling: UI-SPEC)** |
| RC-W1 | warning | 15 | 18-15's extraction was read at `7567789c`. It misses what 17.2-13 to 17.2-15 and group V added to the card. See "RC-W1 in detail" below. | Applied: reliance bullet, props (`contestTargetVocabulary`, `contestFieldMarker`), the helpers move with the card, and Task 1's cases. | closed in worktree |
| RC-W2 | warning | 17 | 18-17's header lists the Overview's actions as `Print report` and `Export` only. 17.2-14's `History` link sits in the editor's `PageHeader` fallback from the gate on (`assessment-editor.tsx` :1538 to :1542) and in the released actions (`page.tsx` :175). Followed literally, it is dropped. | Applied: the shared header keeps it once per route, with no new words. | closed in worktree |
| RC-W3 | warning | 03 | 18-03 adds to `data-table.tsx` (the chooser loader, `column-choice-storage.ts` read by DataTable). The requests route had 2,057 bytes left at 17.2's final gate (297,943 against 300,000). 18-03 measured only at its end. | Applied: measure the requests route before each GREEN that changes `data-table.tsx`, and stop above 300,000 (rulings 28 and 41). | closed in worktree |
| RC-W4 | warning | 05, 19 | 18-05 "gains an optional `suffix`" and 18-19 cites "18-05's `resolve.suffix`", but 17.2-14 added it (`performance.spec.ts` :89, :232; `8ef35e1d`). The verify still holds, since it greps `suffix: '/risks'`. | Applied: 18-05 :115, :145, :177, :233; 18-19 :104, :109, :130. | closed in worktree |
| RC-W5 | warning | 01 | "17.2-11 to 17.2-15 list no record file" is false at the close. `phase-17.2-contest-points.md` gained the approved amendments of 2026-11-17 (:480) and 2026-11-18 (:521, now the last section, ending :558). | Applied: 18-01 :101, :107. | closed in worktree |
| RC-W6 | warning | 01, 03, 04, 05, 06, 07, 11, 15, 17, 18, 19 | Anchor drift from 17.2's last plans and the merge: the contract test +62; `middlewares.ts` +2; the guard, the zod guard, `performance.spec.ts`, the editor and the participant page; and chunk D's ":80" reversed. Executors locate by identifier. | Applied for every cited anchor in the reliance lists and markers. | closed in worktree |
| RC-W7 | warning | 03 | Ruling 36 made the Risk assessments list's `Contest points` column always on and last (`assessment-list.tsx` :481; `review-lists.spec.ts`). 18-03 predates it. | Applied (fact): offered last and checked by default. Whether it may be unchecked is D-11. | **open (ruling)** |
| RC-W8 | warning | VALIDATION | The baselines' source was "17.2-15's final gate", but the pilot fills them from `3ec4ff13`. The runtimes (51.8 and 36.8) and the reference line were stale. | Applied. `nyquist_compliant` stays `false` with an updated reason (D-13). | closed in worktree |
| RC-W9 | warning | 18 | "`ReleasedRisk`'s card gains `id` `risk-{documentId}`": 17.2-14 already gave it that id (`released-assessment.tsx` :192). The anchors, the bytes (280,509) and the boundary case lines are updated. | Applied: 18-18 :90, :91, the card's anchor. | closed in worktree |
| RC-W10 | warning | 06, 15 | Amendment 8's labels land in 18-15. 18-06's field set 2 and decision and review scope v2 make the reasons comparable 9 plans earlier, and the comparison rows fall back to the raw key (`snapshot-comparison-rows.ts` :25 to :28), so `inherentRatingOverrideReason` would read as is in between. | Proposed: 18-06's web task adds the two `RISK_FIELD_LABELS` entries test-first; 18-15 keeps the history lines. Moves work between plans (D-14). | **open (ruling)** |
| RC-I1 | info | all | The merge changes nothing Phase 18 relies on (§2f). | — | — |
| RC-I2 | info | 01, 04, 07, 09, 10 | 17.2's contract is final; every pin holds (§2a item 9). | — | — |
| RC-I3 | info | 06, 08, 09, 12 | The snapshot seams, the readiness order, the parser and `ContestFacts.byRisk` hold (items 10 and 11; 18-08 :94). | — | — |
| RC-I4 | info | 19 | The 18 gate holds every 17.2 group, with ruling 28's and 29's substitutions native (item 12). | — | — |
| RC-I5 | info | 01, 19, gate | The base reads match ruling 29. The dry run with `3ec4ff13` passes, and no earlier merge is reachable (§2g). | — | — |
| RC-I6 | info | 03 to 19 | Every form 14 route is within its line at 17.2's final gate. The participant route's headroom is now 19,491 (it was about 3.4 KB when decision 16 was taken); decision 16 stands. | — | — |
| RC-I7 | info | 05, 16, 17 | Items 1, 6 and 7 are closed. | — | — |
| RC-I8 | info | 03 | WD-07's six pairs are not taken (§2e). | — | — |
| RC-I9 | info | UI-SPEC | Amendments 1 to 3 and 5 to 12 are unchanged by 17.2's final code (§2d). | — | — |
| RC-I10 | info | — | F-I9's drift is unchanged since `48fd2a42`. | — | — |
| RC-I11 | info | CONTEXT | WL-04 was fixed in 17.2-13 (CONTEXT item 13, updated). | — | — |
| RC-I12 | info | 05, 17 | TE-06's exposure inside Phase 18 before its fix. See "RC-I12 in detail" below. | — | — |

**RC-B1 in detail.**
- Ruling 14 says the guard's scan "also covers `src/components/`", and 18-03 :55, :169, :284, :305 (the verify greps `clientModuleRoots` and `'src/components'`), :309 and :343 carry it.
- 18-03 :134's premise ("no boundary imports a client module from `src/components/`… so the wider scan adds no exception") was read on 2026-11-17, before 17.2's review made the walk transitive (WD-07, `51114186`; `firstClientModules` :85).
- At HEAD, the walk rooted in `src/components/` as well finds **16 new pairs** (the lane's read-only replica of the walk):
  - `assessments/[documentId]/report` and `review/assessments/[documentId]/report` reach `components/csrm/local-time.tsx`;
  - `requests/(my-requests)` and `risks/(register)` reach `local-time.tsx`, `navigation-guard.tsx`, `shell/account-menu.tsx`, `capability-navigation.tsx`, `notification-trigger.tsx`, `quick-find-trigger.tsx` and `role-switcher.tsx` through `app-shell.tsx`.
- The known-list case (:132 to :138) then fails 18-03's own verify.
- Listing the 16 pairs instead fails the frozen gate's `boundaries` group (`18-gate-static.sh` :67: the list only shrinks since the base).

**RC-B2 in detail.**
- Ruling 11 gives a bulk save or import the kinds `table-saved` and `import-committed`. It names truthful lines for the review panel (amendment 4).
- 17.2-14's analyst history reads the same `reviewLog`. It projects a `withdrawn` entry as `reviewAction` plus `riskNumber` only (`assessment-history.ts` :801 to :811; `HistoryEventView` has no kind) and words it `{name} changed {risk}, which withdrew the review.` (`history-domain.ts` :77; 17.2-UI-SPEC amendment 7).
- After Phase 18, a 40-row import reads as one risk changed in the analyst's audit trail. That is exactly what ruling 11 refused.
- No plan lists `assessment-history.ts`, `history-schema.ts` or `history-domain.ts`.

**RC-B3 in detail.**
- 18-17 Task 3's `risk-sheet-links.test.ts` fails on any `#risk-` producer outside three modules, and Task 3 runs the full web suite.
- 17.2-14 added one: `assessment-history/history-timeline.tsx` :79, :84. It is analyst and participant.
- 18-18's grid links ``#{riskCardId(…)}`` (18-18 :115). That fails the same test in 18-18 Task 3's full web suite.
- Neither plan lists the file.

**RC-W1 in detail.** 18-15's extraction text misses:
- `targetRisk` on the roll-up (:1371);
- `RiskEditor`'s `contestMarker` (:1432);
- amendment 11's read-only rows and their module helpers (:174 to :237, :1340 to :1353, :1486 to :1487);
- the served `contestTargetVocabulary` its row gate needs.

**RC-I12 in detail.** Phase 18's targeted runs pair `performance.spec.ts` only with its own new specs (18-05 :229, 18-17 :251), and each Playwright invocation has its own database (`playwright.config.ts` :62 to :63, :255). The hazard only appears if a Phase 18 spec consumes Jane's seeded draft.

## 4. Plan-text fixes

### 4a. Applied in the worktree (no ruling needed)

73 exact-string edits over 21 files, applied all or nothing after a passing dry run.
- No `<automated>`, `<fails_when>`, `<verify>`, `<acceptance_criteria>`, `wave` or `depends_on` line changed. The check over the diff counts 0 such lines.
- 18-17's `files_modified` equals the union of its tasks' `<files>` (58 and 58).

**All 19 plans (form 9 headers):**
- The "re-read at `PHASE_18_BASE`" sentence now records the re-check at `3ec4ff13`.
- The reference figures are now 17.2's final gate (`844d4156`), with the base's own figures from the pilot's gate on `3ec4ff13`.

**18-01:**
- The 17.2 record's two later amendments, with the Phase 18 amendment after :558 (RC-W5).
- `middlewares.ts` at :24 to :33 with lms's two middlewares (§2f).
- 129 and the digests at :4272, :4283 and :4294.
- The marker's result.

**18-03:**
- The guard's anchors and WD-07's walk.
- The false "no exception" premise corrected, with a hold: no `src/components/` pair is added until RC-B1's ruling.
- The requests route's 2,057 bytes, measured before each `data-table.tsx` GREEN (RC-W3).
- `Contest points` always on, offered last and checked (RC-W7).
- The marker's result.

**18-04:** the contract test's anchors (:3501, :3504, :3512, :3540, :3557, :4142, :4176 to :4182, :4236, :4293, :4253 to :4257, :4272, :4283, :4294), `middlewares.ts`, and the marker's result.

**18-05:** the `performance.spec.ts` anchors and 17.2-14's `suffix` (RC-W4), the zod guard's anchors (:129 to :160; :139, :146, :147, :149, :151), the Budget decision, the artifacts, the acceptance (the entry commits alone), and the marker's result.

**18-06:** the `contest-targets.ts` anchors (:29, :36, :38) and the four exclusions to keep, the readiness parser at :516, and the marker's result.

**18-07:** the eight pins' lines (:3602, :3609 with :3608, :3856, :3905, :3978, :4021, :4076), koa-body after the merge, and the marker's result.

**18-08, 18-09, 18-10, 18-12, 18-13, 18-14:** the markers' results.

**18-11:** `contestRefusal` :1122, 23 client importers, `servedDetails` :328, and the marker's result.

**18-15 (RC-W1):**
- The editor's lines at `3ec4ff13`.
- A reliance bullet for what 17.2 added to the card.
- `RiskCard`'s `record` props gain `contestTargetVocabulary` and `contestFieldMarker`.
- Amendment 11's rows and helpers move with the card, with Task 1 cases for them.
- The marker's result.

**18-16:** the "17.2-15's spec and slice" facts, including the direct `Identified Risks` reads at :97 and :132, and the marker's result.

**18-17:**
- The editor's header with 17.2-14's `History`, and the lines :1538, :333, :1034, :1049 and :1156.
- The shared header keeps `History` once per route (RC-W2).
- The history producer in the reliance list and in the link-producer bullet: the analyst branch goes through `riskSheetHref`; the participant branch keeps the card fragment through a participant-card helper beside `riskCardId` (RC-B3).
- `history-timeline.tsx` and `assessment-history.test.tsx` added to `files_modified` and to Task 3's `<files>`.
- The guard and zod-guard lines (:151, :147) and the override at :80.
- The marker's result.

**18-18:**
- The participant page's lines and the card's existing id (RC-W9).
- The route's 280,509 bytes.
- The guard case at :140 to :147.
- The grid's links through 18-17's helper (RC-B3).
- The marker's result.

**18-19:** `ROUTE_BUDGET_OVERRIDES` :76 and the override at :80, `KEY_ROUTES` :97, 17.2-14's `suffix`, and the marker's result.

**VALIDATION:** the `nyquist_reason` (still `false`), `updated`, the runtimes (59.5 and 42.9 min), the baselines' source (`3ec4ff13`), the lms row, and the reference line.

**CONTEXT:** result lines for items 8 and 9, WL-04 fixed (item 13), and a new item 14 recording the nine carried items as pending the pilot's rulings.

### 4b. Proposed, not applied (each needs a ruling; see §5)

| Fix | For |
| --- | --- |
| **18-03:** replace ruling 14's root widening with a `PHASE18_SERVER_BOUNDARIES` case (each listed boundary's `firstClientModules` is empty). Change the verify's two greps at :305 (`grep -q "clientModuleRoots"` and `grep -qF "'src/components'"`) to that constant. Reword :55, :169, :284, :306, :309, :343 and CONTEXT item 8. 18-05, 18-17 and 18-19 add their boundary to the constant. | D-1 |
| **18-01:** a 17.2 amendment bullet adding `reviewEditKind` to `HistoryEventView`. **18-07 Task 3:** `assessment-history.ts` `reviewEvents`, the spec, `history-schema.ts`, `history-domain.ts` `reviewSentence` and `assessment-history.test.tsx`. **18-UI-SPEC amendment 13:** the four history forms, which are amendment 4's sentences without `{at}`. | D-2 |
| **18-16 Task 1:** TE-06's fix (a) and its proof. **18-05:** a constraint that no Phase 18 spec consumes Jane's seeded work. | D-3 |
| **18-CONTEXT item 14:** R14 re-deferred to 20-23, and N2 to 20-18's check. | D-4, D-5 |
| **18-01 17.2 amendment bullet and 18-06 Task 2:** the description of `HistoryWindowView.between` in `specification.json`, with `api:check`. | D-6 |
| **18-17 Task 3:** `use-hash-landing.ts` returns null on `event.defaultPrevented`, test-first (+2 files). | D-7 |
| **18-18 and 18-UI-SPEC amendment 14:** the grid's Risk number cell carries the risk's roll-up marker. | D-8 |
| **18-CONTEXT item 14:** `treatmentResolveDate` re-deferred to Phase 20. | D-9 |
| **18-15 Task 1 and 18-UI-SPEC amendment 15:** the ownership rows while read-only, not only once released. | D-10 |
| **18-03:** the `Contest points` column hideable. | D-11 |
| **18-06:** the two `RISK_FIELD_LABELS` entries move from 18-15. | D-14 |

## 5. Decisions the pilot must make

Each is decided as a second-line function would (Three Lines; ISO/IEC 27005), at the G-4 bar.

**D-1. The boundary guard's wider scan (RC-B1).**
- **(a) Recommended:** keep `clientFeatureImports` on `src/features/`, as 17.2 built it with WD-07's walk. Add a case listing every boundary Phase 18 adds or changes, and assert that each reaches no `'use client'` module at all. Change 18-03's verify greps to that case.
  - Why: it holds ruling 14's purpose (no Phase 18 skeleton pulls a client module into a boundary) more strictly than a root list.
  - It adds no known exception and needs no change to the frozen gate.
  - It leaves WD-07's chains in the operator's backlog (ruling 42). A second line keeps a control precise rather than growing a register of accepted defects.
- (b) Widen as ruled, list the 16 pairs, and amend the gate's `boundaries` group before the base.
- (c) Fix the chains at their source in Phase 18 (`app-shell.tsx` on every route): a re-slice.

**D-2. The analyst history's line after a table save or an import (RC-B2).**
- **(a) Recommended:** serve `reviewEditKind` on the history event and reword the line for the two kinds, through 18-01's 17.2 amendment, 18-07 Task 3 and 18-UI-SPEC amendment 13.
  - `HistoryWindowView` and `HistoryEventView` are 17.2 schemas stripped whole, so no digest, count or before-image moves.
  - Why: ruling 11's reason ("an attestation log must say truthfully what withdrew the review") binds every reader of that log.
- (b) Leave 17.2's generic line and disclose it: two readers of one log then disagree.
- (c) Infer the kind on the web: refused by ruling 9's write-time principle.

**D-3. TE-06's owner (RC-B4).**
- **(a) Recommended: 18-16 Task 1, test-first.**
  - A Jane draft that no spec consumes, in a non-fixed csrm seed, with a static test that no spec names it.
  - The review's proof: `questionnaire-workflow.spec.ts` then `performance.spec.ts`, in one invocation.
  - A constraint in 18-05 that Phase 18's specs never consume Jane's seeded work.
  - Why: 18-16 realigns the specs that lean on shared seeded state, and its full run in both projects shows the seed's effect on Jane's counted lists.
- (b) 18-05 Task 2: earlier, but it loads backend seed work into the spike plan.
- (c) 18-05 with the review's fix (b), a `beforeAll` arrangement: no backend file, but it adds a draft to every later spec in the run.

**D-4. R14 (RC-B5).**
- **(a) Recommended:** re-defer to Phase 20's 20-23, the plan that next edits `performance.spec.ts` and ends the journey. Reasons:
  - Phase 18 changes neither the history read nor its render's weight.
  - The first-use entry keeps measuring the route in every full run.
  - A populated entry needs a seeded record with rounds that no seed builds (17.2 ruling 23).
- (b) 18-16 seeds an assessment with a closed response round and adds a populated entry.

**D-5. N2 (RC-B6).**
- **(a) Recommended:** re-defer to Phase 20's fresh plan check (20-18, as the pilot named). Reasons:
  - The list's Home-row filters (`assigned`, `peer`, `contestPoints`) are all chip-only by approved design, so a filter-bar control is one question for all three.
  - Phase 18 changes the lists' columns, not their filters.
  - The always-on column and the Home row keep the signal visible meanwhile.
- (b) 18-03 adds the control, with new copy in the amendment.

**D-6. `HistoryWindowView.between` and `toRoundNumber` (RC-B7).**
- **(a) Recommended:** 18-01's 17.2 amendment gains the bullet, and 18-06 Task 2 rewrites the description in its contract commit, with `api:check`. It then reads as the round the group follows; `toRoundNumber` is a sequence position.
  - Why: ruling 43 already chose this destination, and the published contract should not contradict the approved record.
- (b) A separate G-6 change outside Phase 18.

**D-7. `useHashLanding` after `preventDefault` (RC-B8).**
- **(a) Recommended:** 18-17 Task 3, test-first (+2 files). It reworks every in-page destination and the forwarding with `router.replace`, which is where a handled click must not also land.
- (b) 18-15 Task 2.
- (c) Re-defer to the operator's backlog with a reason. No current control both prevents default and links to a fragment the hook owns: `ContestMarker` is a button.

**D-8. `Show as table` and amendment 10 (RC-B9).**
- **(a) Recommended:** the grid's Risk number cell carries the risk's roll-up marker, from the grid's dynamic chunk with no first-load cost and no new words. 18-UI-SPEC amendment 14; 18-18 owns it.
  - Why: the cards keep every field marker and never leave. The roll-up keeps the grid from hiding open points from the person asked to accept them.
- (b) No marker: the grid is a copy aid.
- (c) A marker in every cell: heavy.

**D-9. `treatmentResolveDate` on the released participant risk (RC-B10).**
- **(a) Recommended:** re-defer to Phase 20 (the treatment-tracking record and the owner risk read, 20-09). Reasons:
  - Phase 20 makes that date the governed, mutable post-release date with its own history.
  - Serving it now creates a second reading to reconcile.
  - Only releases from before 17.1 are affected.
- (b) 18-06 serves it on the released projection, with `AssessmentRiskListItem`'s before-image and the participant-read amendment.

**D-10. The analyst's in-round ownership rows (RC-B11).**
- **(a) Recommended:** 18-15 Task 1, test-first after the extraction. The two rows show whenever the risk is read-only (an open acceptance round included), under amendment 11's gate and labels, with no new words. 18-UI-SPEC amendment 15 extends 17.2's amendment 11.
  - Why: ruling 45's reason. The analyst answers points on those fields during the round, and 18-15 rebuilds the card.
- (b) Re-defer: the points remain readable in the panel and the sheet.

**D-11. The `Contest points` column in 18-03's chooser (RC-W7).**
- **(a) Recommended:** offered last, checked by default and hideable; `Reset to default` restores it.
  - Why: ruling 36 forbids columns that change with the page's contents, and a person's own choice is not that.
- (b) Fixed, like `Risk number`.

**D-12. The base and the approvals.**
- **Recommended:**
  1. The rulings on D-1 to D-11 and D-14, and this worktree's fixes, land in one commit touching only Phase 18's directory.
  2. The pilot approves the 18-UI-SPEC pilot amendments 1 to 12 and any of 13 to 15 the rulings add, appended inside the one `## Pilot amendments (` section.
  3. `PHASE_18_BASE` is that commit: it descends from `3ec4ff13`, holds `17.2-15-SUMMARY.md` and precedes any 18 commit. Prove `git diff --quiet 3ec4ff13 <base> -- apps docs`, as ruling 45 did for `844d4156` against `9e158103`, so the post-merge gate's figures are the base's.
  4. A marker commit under `.planning/` records the line and the baselines.
- Alternative: base at `3ec4ff13`. The plan text and approvals then sit inside the segment. That is harmless to the diff-based groups, but it splits the record from the base it describes.

**D-13. `nyquist_compliant`.**
- **Recommended:** keep `false` at the base; validate-phase sets it after execution, as for 17.2.
  - Why: no command has run against the base, and D-1's verify change is still to come.

**D-14. Amendment 8's labels (RC-W10).**
- **(a) Recommended:** 18-06's web task adds the two `RISK_FIELD_LABELS` entries test-first, so no comparison shows a raw key between 18-06 and 18-15.
- (b) Leave them in 18-15: the gap is transient inside the phase.

## 6. Counts

| Severity | Total | Open (need a ruling) | Closed in the worktree |
| --- | --- | --- | --- |
| Blockers | 11 | 10 (RC-B1, B2, B4 to B11) | 1 (RC-B3) |
| Warnings | 10 | 2 (RC-W7's choice D-11, RC-W10) | 8 |
| Info | 12 | — | — |

Decisions: 14 (D-1 to D-14).

## 7. The worktree and the main checkout

The worktree's `git status --short` after these fixes (before the rulings):
```
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-01-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-02-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-03-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-04-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-05-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-06-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-07-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-08-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-09-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-10-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-11-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-12-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-13-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-14-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-15-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-16-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-17-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-18-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-19-PLAN.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-CONTEXT.md
 M .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-VALIDATION.md
```
Its `git diff --stat`:
```
 .../18-01-PLAN.md                                   |  8 ++++----
 .../18-02-PLAN.md                                   |  2 +-
 .../18-03-PLAN.md                                   | 10 +++++-----
 .../18-04-PLAN.md                                   | 10 +++++-----
 .../18-05-PLAN.md                                   | 14 +++++++-------
 .../18-06-PLAN.md                                   |  8 ++++----
 .../18-07-PLAN.md                                   |  8 ++++----
 .../18-08-PLAN.md                                   |  4 ++--
 .../18-09-PLAN.md                                   |  4 ++--
 .../18-10-PLAN.md                                   |  4 ++--
 .../18-11-PLAN.md                                   |  8 ++++----
 .../18-12-PLAN.md                                   |  4 ++--
 .../18-13-PLAN.md                                   |  4 ++--
 .../18-14-PLAN.md                                   |  4 ++--
 .../18-15-PLAN.md                                   | 11 ++++++-----
 .../18-16-PLAN.md                                   |  6 +++---
 .../18-17-PLAN.md                                   | 21 ++++++++++++---------
 .../18-18-PLAN.md                                   | 10 +++++-----
 .../18-19-PLAN.md                                   |  8 ++++----
 .../18-CONTEXT.md                                   |  5 ++++-
 .../18-VALIDATION.md                                | 12 ++++++------
 21 files changed, 86 insertions(+), 79 deletions(-)
```
- `18-PLAN-CHECK.md`, `18-UI-SPEC.md`, `18-gate-static.sh` and the allow-list are untouched.
- The main checkout is still at HEAD `3ec4ff13`, and `git status --short` is empty, before and after.
