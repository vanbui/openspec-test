---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 06
subsystem: backend (risk write path, reads, fingerprints) and web (server-only parse, the risk editor's save)
tags: [risk-scale, rating-override, compare-and-set, fingerprint-v2, field-set-v2, readiness, contract]
status: complete
requires: ["18-02", "18-04", "18-05"]
provides:
  - the one rating rule (resolveRatingWrite) in both inner risk functions, through validateWritableRiskFields
  - the risk PATCH's optional bases, with 409 RISK_CHANGES_CONFLICT naming each stale field, who changed it and when
  - latestFieldChangeAuthors in the risk history service
  - RiskUpdateResponse with overridesCleared
  - publishedRiskScale and RISK_SCALE_DESCRIPTIONS (the record's 35 texts verbatim), riskScale on the analyst detail
  - each analyst risk's control summary (RiskControlSummary) and both override reasons on every risk read
  - decision and review scope v2 with v1 computable, reviewFingerprintsMatching
  - field set 2 with field set 1 frozen, FINGERPRINT_TO_FIELD_SET { 1: 1, 2: 2 }, CONTEST_FIELD_SET_VERSION 2
  - the submission readiness key ratingsFollowScale
  - PHASE18_CONTRACT_DELTA's RiskUpdateResponse, RiskScale, RiskControlSummary and AssessmentRiskListItem's before-image
  - the risk editor takes the served (derived) rating before it confirms a save
affects: ["18-07", "18-08", "18-09", "18-12", "18-13", "18-15", "18-18", "18-19"]
tech-stack:
  added: []
  patterns:
    - "Every single-risk write resolves both rating stages through applyRatingRules (validateWritableRiskFields, then resolveRatingWrite per stage) against the stored risk read inside the transaction"
    - "A stored decision, review or contest point compares under its own version: decision and review scopes and field sets are tables keyed by version"
    - "A read addition is parsed in assessment-server-schema.ts and typed only in the client-loaded assessment-schema.ts"
    - "A form whose save the server may rewrite takes the served values into the form before it confirms the save"
key-files:
  created:
    - apps/backend/tests/risk-scale-rules.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
    - apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts
    - apps/backend/src/csrm/risk-history-changes.ts
    - apps/backend/src/csrm/risk-scale.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-review.ts
    - apps/backend/src/csrm/decision-fingerprint.ts
    - apps/backend/src/csrm/contest-targets.ts
    - apps/backend/src/csrm/contest-snapshot.ts
    - apps/backend/src/csrm/snapshot-comparison.ts
    - apps/backend/src/csrm/acceptance/readiness.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase18-contract-before.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/risk-editor.tsx
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
decisions:
  - "18-06: the single PATCH answers RiskUpdateResponse ({ data, overridesCleared }), a new delta schema, because RiskResponse is shared with the create and GET and no fixture restores it"
  - "18-06: the reasons join RISK_HISTORY_FIELDS (the approved Phase 16 amendment), so a reason's change and its clearing are in the write's own history row"
  - "18-06: the six scale fields reach the rule untrimmed, so ' Rare ' is SCALE_VALUE_INVALID as the record says, and a rating that is not a label is SCALE_VALUE_INVALID rather than the generic 400"
  - "18-06: ratingsFollowScale is not evaluated (no row) on a released assessment, rather than reported met"
  - "18-06: D-29 fixture corrections in six backend test files whose stored ratings the matrix does not derive"
  - "18-06: the risk editor takes the served inherent and residual ratings into the form before Risk saved, so the derived rating never clears the save's confirmation (Task 3 run 1's 21 journeys)"
metrics:
  duration: 157min (2026-11-19T08:49:56Z to 11:26:25Z wall-clock, to the end of Task 3's verify run 2; the plan was closed on 2026-11-21 after ruling E-7's rebase)
  completed: 2026-11-21
actuals:
  tokens: 59300
  tasks: 3
  commits: 9
---

# Phase 18 Plan 06: The scale rules, the derived rating and its override, PATCH bases, and the reads at version 2 Summary

Every single-risk write now takes exactly the scale labels, derives each stage's rating from likelihood times consequence, needs a 1 to 500 character reason for a rating that departs from the matrix, and clears that reason, reporting it, when an input changes. A legacy value off the scale is never rewritten and never refused when resent unchanged. The risk PATCH takes optional `bases` and refuses a stale edit with 409 `RISK_CHANGES_CONFLICT`, naming each field, its stored value, who changed it and when. The analyst detail publishes the scale with the record's default descriptions, each risk's control summary and both reasons; the participant and released reads gain the reasons. 17.1's decision and review scopes and 17.2's field sets take version 2 with version 1 still computable, so no stored act reads differently. Submission readiness gains `Ratings follow the scale`. Task 3's first full Playwright run found that the served derived rating cleared the risk editor's save confirmation in 21 journeys; a test-first fix in `risk-editor.tsx` closed it, and the rerun passed in full.

Plan: `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-06-PLAN.md`. Started 2026-11-19T08:49:56Z. The base: `b33e46cbeb01503035b4131b8be6169cb908099d`, read from 18-01-SUMMARY (form 5).

## Commits (branch `csrm`)

These are the rebased SHAs (execution ruling E-7, below).

| Commit | Task | Gate | Subject |
| --- | --- | --- | --- |
| `1172bbd8` | Task 1 | RED | test(18-06): pin the scale rules and the PATCH bases in the API |
| `bf0f151b` | Task 1 (tracer) | GREEN | feat(18-06): enforce the scales, derive and override ratings, and refuse stale single edits |
| `197ecec0` | Task 2 | RED | test(18-06): require the scale, control summary and override reasons, and version 2 beside version 1 |
| `c408473b` | Task 2 | GREEN | feat(18-06): publish the scale, each risk's controls and the override reasons, at fingerprint and field set version 2 |
| `6c67364c` | Task 3 | RED | test(18-06): require the scale readiness item |
| `48ad435f` | Task 3 | GREEN | feat(18-06): add the scale readiness item |
| `3d9223ce` | Task 3 fix (run 1) | RED | test(18-06): keep the save confirmation when the server derives a rating |
| `206fa5ac` | Task 3 fix (run 1) | RED (test correction) | test(18-06): read the save confirmation from its status region |
| `0f371c9b` | Task 3 fix (run 1) | GREEN | fix(18-06): take the served rating into the risk form before confirming the save |

**Execution ruling E-7 (2026-11-21): the rebase.** `origin/csrm` gained `e60eb20c` (PR #58), a merge whose tree is byte-identical to `2344afc5`, the last pushed Phase 18 commit. On the operator's instruction the pilot rebased 18-06's nine commits onto it, conflict-free. The map, original → rebased, checked here against `git log` subjects and with `git diff --quiet <original> <rebased>` (empty for all nine pairs, so every tree is byte-identical and the verifies and their counts below stand):

| Original | Rebased | Subject |
| --- | --- | --- |
| `95c41dce` | `1172bbd8` | test(18-06): pin the scale rules and the PATCH bases in the API |
| `caff158a` | `bf0f151b` | feat(18-06): enforce the scales, derive and override ratings, and refuse stale single edits |
| `b83c29b1` | `197ecec0` | test(18-06): require the scale, control summary and override reasons, and version 2 beside version 1 |
| `9d234d0f` | `c408473b` | feat(18-06): publish the scale, each risk's controls and the override reasons, at fingerprint and field set version 2 |
| `703b4643` | `6c67364c` | test(18-06): require the scale readiness item |
| `fa921c4b` | `48ad435f` | feat(18-06): add the scale readiness item |
| `06be591f` | `3d9223ce` | test(18-06): keep the save confirmation when the server derives a rating |
| `9267efd7` | `206fa5ac` | test(18-06): read the save confirmation from its status region |
| `56f1fc58` | `0f371c9b` | fix(18-06): take the served rating into the risk form before confirming the save |

`e60eb20c` is the only merge after the resume base (`git rev-list --merges 8d4b00c4..HEAD`), and `git diff --quiet 2344afc5 e60eb20c` holds, so E-5's `segments` check passes as written, as the ruling says.

## What was built

- **Task 1 (tracer).** `validateWritableRiskFields(fields, current)` in `assessment-workflow.ts` collects each stage's cell error from `resolveRatingWrite`; `ratingRefusal` makes the first a 400 naming its reason. `risk-workflow.ts`'s `applyRatingRules` runs it, then merges each stage's write and collects `overridesCleared`, in `createRiskWithinMutation` (against an empty record; with the `generateRiskNumber` seam) and in `updateRiskWithinMutation` (against the risk re-read in the transaction). Before that, a non-empty `bases` is compared with `compareCellBases` and a stale one throws 409 `RISK_CHANGES_CONFLICT` with `conflicts` enriched by `latestFieldChangeAuthors`. `splitRiskBases` takes `bases` off the flat body (an object whose keys the body carries and whose values are scalars or null, else 400); the create refuses `bases` with 400 `CSRM Risk mutation data is invalid.`. The controller serves `{ data, overridesCleared }` and names the rating 400s' and the conflict's details. The executive approver rule now reads the derived residual rating.
- **Task 2.** `publishedRiskScale()` with `RISK_SCALE_DESCRIPTIONS` (generated from the record by `$S/18-06-scale-gen.js`, 35 texts, verbatim). `riskScale` on the analyst detail; `controlImplementations` (`projectRiskControlSummary`: documentId, controlNumber, title, status) and both reasons on each analyst risk; both reasons on `projectAssessmentRiskListItem`, so on the released and participant items (masked with the rest while a risk is being prepared). `DECISION_SCOPE_V2`, `REVIEW_SCOPE_V2`, both versions 2, version-keyed scope tables, `reviewFingerprints(input, version)` and `reviewFingerprintsMatching(stored, input)`, used by the review state's "changed since review". The rating targets cover their reason; `FIELD_SETS[1]` frozen as literals, `FIELD_SETS[2]` the covered keys; `parseContestSnapshot` keeps a stored version 1 or 2; `compareSnapshot` compares within the stored snapshot's own field set. The web parses the additions in `assessment-server-schema.ts` (`releasedRiskListResponseSchema` for the released list) and types them in `assessment-schema.ts`. `RISK_FIELD_LABELS` gains amendment 8's two labels. `HistoryWindowView.between`'s description follows the 17.2 record's amendment of 2026-11-18.
- **Task 3.** `ratingsFollowScale` after `residualRating`, label `Ratings follow the scale`, destination `riskDestination(documentId)`, outstanding when `ratingsFollowScale(values).follows` is false, absent once released. The facts carry both reasons. The key joins `AcceptanceReadinessOutstandingItem.key`. `completeRiskForRelease` writes ratings the matrix derives (Likely × Major is High, left as drafted; Possible × Moderate is Moderate, selected), so it is unchanged.
- **Task 3's fix (after verify run 1).** Strapi now writes each stage's derived rating, so a save that changes a likelihood or consequence can answer with a rating the form did not send. The editor took that rating through its in-place sync of a newer Risk, and that sync's field change cleared `Risk saved at …`. `RiskEditor` now sets `inherentRating` and `residualRating` from the served Risk before it confirms, so the sync changes no field and the confirmation stays (`risk-editor.tsx`, 5 lines). `risk-editor.test.tsx` pins it: the save answers `High` for both stages, the form shows `High` and keeps the status `Risk saved at …`, read from the `status` region as the journeys read it.

## Verifies

How they were run: each `<automated>` was extracted byte for byte by `$S/18-06-make-verifies-e5.js` into `$S/18-06-T<k>-verify.plan.sh`, copied to `-verify.sh`, checked with `bash -n`, and run detached through setsid from the root after `source "$S/node24.sh"`. The listener probe was empty before every run, and again when this plan was closed (no playwright, strapi, next or vitest process alive).

| Run | Log | Window (UTC, 2026-11-19) | Exit | What it showed |
| --- | --- | --- | --- | --- |
| Task 1 | `18-06-T1.log` | 09:04:57 to 09:05:56 | **0** | `api:check` clean; Strapi 92 passed, 0 failed, 0 skipped (55.0 s; risk-scale-rules, risk-curation, contract-catalogue); both write paths call `resolveRatingWrite`; no update or delete in the history service; tree clean |
| Task 1, tracer gate | `18-06-T1-tracer-gate.log` | 09:06:11 to 09:07:10 | **0** | the same, 92 passed (54.6 s) |
| Task 2 | `18-06-T2.log` | 09:23:18 to 09:26:18 | **0** | two-segment base check; `api:check`; vitest 670 passed (3 files); typecheck; style 0; Strapi 189 passed, 0 failed, 0 skipped (171.1 s; 11 files); the versions, scopes and delta keys; 129 and both digests unchanged; earlier deltas and fixtures unchanged since the base; the fixture's `AssessmentRiskListItem` entry with no `PHASE18_BEFORE_DRIFT` or `PHASE18_AFTER_DRIFT`; tree clean |
| Task 3, run 1 | `18-06-T3.run1.log` | after the GREEN at 09:48:53, to 10:34:36 | **1** | everything before Playwright passed (below); Playwright 299 passed, **21 failed**, 0 flaky, 40 skipped, 1 did not run (44.0 min); `E2E expected=299 unexpected=21 flaky=0 skipped=41 allowed=0 listed=0`, every failure `NOT_ALLOWED` against the empty allow-list |
| Task 3, run 2 | `18-06-T3.log` | 10:41:13 to 11:26:25 | **0** | two-segment base check; `api:check`; vitest 80 passed (1 file, 574 ms); typecheck; style; `grading:build`; tests tsc; Strapi 162 passed, 0 failed, 0 cancelled, 0 skipped (86.0 s; 8 files); the readiness order grep; Playwright, both projects: **321 passed, 0 failed, 0 flaky, 40 skipped (43.6 min)**, `E2E expected=321 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`; form 14's route bytes all within their limits; tree clean |

**Task 3 run 1's failure.** All 21 failures were the same assertion, `ASSESS06_RISK_SAVE_CONFIRMED risk N confirms the save with its time` (`e2e/helpers/assessment-release.ts:94`, `getByRole('status').filter({ hasText: /^Risk saved at / })`, not found in 15 s): 20 desktop journeys (ai-context-provenance, assessment-release-workflow, ten in contest-points, two in notification-centre, five in review-and-acceptance, risk-curation) and the mobile ai-context-provenance journey. Each saves a risk whose inputs derive a rating other than the one the form held, so the server answered with the derived rating and the save's confirmation was cleared (see "Task 3's fix"). Run 1's earlier steps matched run 2's: vitest 80 passed (585 ms), Strapi 162 passed, 0 failed, 0 skipped (83.5 s). The fix landed test-first (`3d9223ce`, `206fa5ac`, then `0f371c9b`), E-1's three routes were measured before its GREEN (below), and the whole verify reran from scratch as run 2.

The Next server logged `Error: The destination stream closed early.` (531 times in run 2, 366 in run 1). It is not scored and predates this plan: 18-05's Task 5 full run logged it 515 times.

**Ruling E-5's substitution.**
- **Task 1:** its `<automated>` holds no base read and no `segments` check, so it needs no substitution. The copy is byte-identical to the plan text (sha256 `c8130548e9d68b7a…` for both).
- **Tasks 2 and 3:** each copy replaces form 5's tolerant `segments` text (`$S/merge3/old-segments.txt`, 306 bytes) with the two-segment check (`$S/merge3/new-segments.txt`, 1,219 bytes), by an exact node string replace after a check that the new text is ruling E-5's quoted line. Task 2: plan sha256 `6479c931d9662e5e…`, copy `40ae96aeca3e7635…`. Task 3: plan `ce64d6e27223f56f…`, copy `5f6f41c517bad8d8…`.
- **The diffs** of each copy against its plan text, split on ` && ` (`$S/18-06-T2-ruling-E5.diff` and `$S/18-06-T3-ruling-E5.diff`), show only that change. Below their two header lines the two files are identical. Task 3's, verbatim:

```diff
--- 18-06-T3-verify.plan.sh.split	2026-11-19 20:00:09
+++ 18-06-T3-verify.sh.split	2026-11-19 20:00:09
@@ -7,8 +7,19 @@
 git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE"
 git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md"
 git merge-base --is-ancestor "$BASE" HEAD
-MR="$(git rev-list --merges "$BASE"..HEAD)"
-( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
+PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$PAUSE"
+git cat-file -e "$PAUSE^{commit}"
+RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$RESUME"
+git cat-file -e "$RESUME^{commit}"
+git merge-base --is-ancestor "$BASE" "$PAUSE"
+test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
+test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
+test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
+git merge-base --is-ancestor "$RESUME" HEAD
+MR="$(git rev-list --merges "$RESUME"..HEAD)"
+( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
 git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )
 pnpm --dir apps/csrm api:check
 { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null || true; }
```

Task 2's header lines read `--- 18-06-T2-verify.plan.sh.split	2026-11-19 20:00:09` and `+++ 18-06-T2-verify.sh.split	2026-11-19 20:00:09`.

## Suite runs

| Run | Log | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- | --- |
| T1 RED (risk-scale-rules) | `18-06-T1-red.log` | 2 | 6 | 0 | 17.3 s | the 2 that pass pin today's behaviour (an unknown `bases` key is already 400; a legacy value is kept) |
| T1 GREEN pre-commit 1 | `18-06-T1-green-pre.log` | 91 | 1 | 0 | 54.7 s | the 17.1 conflict pin: the spec edit had hit the create's 409, corrected |
| T1 GREEN pre-commit 2 | `18-06-T1-green-pre2.log` | 91 | 1 | 0 | 54.2 s | the risk mutation field list pin, moved |
| T1 GREEN pre-commit 3 | `18-06-T1-green-pre3.log` | 92 | 0 | 0 | 54.2 s | |
| Task 1 verify (Strapi) | `18-06-T1.log` | 92 | 0 | 0 | 55.0 s | |
| Task 1 tracer gate (Strapi) | `18-06-T1-tracer-gate.log` | 92 | 0 | 0 | 54.6 s | |
| T2 RED (5 backend files) | `18-06-T2-red.log` | – | – | – | 3 s | tsc refused the missing v2 exports (8 errors); web 2 of 329 failed |
| T2 GREEN pre-commit | `18-06-T2-green-pre.log` | 187 | 2 | 0 | 172.1 s | two 17.2 cover pins in contest-targets, moved; rerun of the three unit files 37 passed |
| E-1 measurement before T2 GREEN | `18-06-E1-T2-measure.log` | 15 | 0 | 0 | 1.5 min | performance.spec.ts, desktop |
| Task 2 verify (vitest, 3 files) | `18-06-T2.log` | 670 | 0 | 0 | – | |
| Task 2 verify (Strapi, 11 files) | `18-06-T2.log` | 189 | 0 | 0 | 171.1 s | |
| T3 RED (2 files) | `18-06-T3-red.log` | – | – | – | 3 s | tsc refused the facts' missing reasons |
| T3 GREEN pre-commit 1 (21 files) | `18-06-T3-green-pre.log` | 320 | 10 | 0 | 336.2 s | readiness and read pins, a v1 allowlist, a D-29 fixture; cascades |
| T3 GREEN pre-commit 2 (13 files) | `18-06-T3-green-pre2.log` | 284 | 2 | 0 | 272.0 s | a unit case needing an approver; the released item key pin |
| T3 GREEN pre-commit 3 | `18-06-T3-green-pre3.log` | 75 | 1 | 0 | 27.0 s | the analyst risk key pin |
| T3 GREEN pre-commit 4 | `18-06-T3-green-pre4.log` | 58 | 0 | 0 | 26.7 s | |
| Web, full (before T3 GREEN) | `18-06-web-full.log` | 8,669 | 6 | 0 | 36.6 s | two released-view test files lacked riskScale and the reasons |
| Web, full | `18-06-web-full2.log` | 8,675 | 0 | 0 | 36.7 s | |
| E-1 measurement before T3 GREEN | `18-06-E1-T3-measure.log` | 15 | 0 | 0 | 1.5 min | |
| Task 3 verify run 1 (vitest, 1 file) | `18-06-T3.run1.log` | 80 | 0 | 0 | 585 ms | |
| Task 3 verify run 1 (Strapi, 8 files) | `18-06-T3.run1.log` | 162 | 0 | 0 | 83.5 s | |
| Task 3 verify run 1 (Playwright, both projects) | `18-06-T3.run1.log` | 299 | 21 | 40 | 44.0 min | 0 flaky, 1 did not run; the save confirmation, above |
| E-1 measurement before the fix's GREEN | `18-06-E1-fix-measure.log` | 15 | 0 | 0 | 1.5 min | ended 10:40:52Z, before `0f371c9b` |
| Task 3 verify run 2 (vitest, 1 file) | `18-06-T3.log` | 80 | 0 | 0 | 574 ms | |
| Task 3 verify run 2 (Strapi, 8 files) | `18-06-T3.log` | 162 | 0 | 0 | 86.0 s | |
| Task 3 verify run 2 (Playwright, both projects) | `18-06-T3.log` | **321** | **0** | 40 | **43.6 min** | 0 flaky, 0 did not run, allow-list empty |

Form 6's targeted runs replace the old full Strapi suite (ruling 5). Beyond the verifies' lists, the pre-commit runs added the suites a change to every write path and to submission readiness reaches: conflict-reasons, ai-proposal-decisions, risk-proposal-decisions, residual-reassessment, response-decisions, executive-approvers, risk-owner-nomination, release-and-close, acceptance-reads, review-withdrawal, send-back, assessment-history, assessment-ai-values-after-gate, acceptance-rounds, risk-decisions, assessment-review, contest-points, notification-events, risk-curation and my-requests. Each passed in its last run.

**The fix's unit run.** No log of `risk-editor.test.tsx`'s RED or GREEN run survives in `$S`; the commit bodies record that the case failed on the shipped editor and passes with the fix. The full web suite last ran before the fix (`18-06-web-full2.log`, 8,675 passed). The fix's behaviour is proven end to end by run 2's 321 Playwright passes, including all 21 journeys run 1 failed; the full web suite runs again at the phase gate.

## Route bytes

**E-1, measured on the working tree before each GREEN that touches a module the three routes share** (`performance.spec.ts`, desktop):

| Route | Limit | Before T2 GREEN | Before T3 GREEN | Before the fix's GREEN |
| --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` (Requestor) | 300,000 | 282,555 | 282,557 | 282,552 |
| `/app/risks` (Security Analyst) | 300,000 | 294,882 | 294,881 | 294,883 |
| The Risks route `/app/review/assessments/{documentId}/risks` | 300,000 | 277,787 | 277,786 | 277,788 |
| The editor `/app/review/assessments/{documentId}` | 455,000 | 402,073 | 402,070 | 402,107 |

Task 1's GREEN touched only the server-only `assessment-service.ts` and the generated types on the web, so it was not measured. Task 2's GREEN added two labels to `risk-curation-domain.ts`; Task 3's added a type to `assessment-schema.ts`; the fix changed `risk-editor.tsx`, on the editor's and the Risks route's tree. Every runtime parse of the new shapes is in the server-only `assessment-server-schema.ts`; no client-side parse of these payloads exists. `/app/risks` has 5,117 bytes left; it is not in form 14's list, so E-1's measuring rule is what watches it.

**Form 14, from Task 3's verify run 2** (the `ROUTE_BYTES` lines; run 1 stopped before them):

| Route | Limit | Bytes | Left |
| --- | --- | --- | --- |
| `/app/risks/{documentId}` (Security Analyst) | 295,000 | 270,758 | 24,242 |
| `/app/requests/{documentId}` (Requestor) | 300,000 | 282,549 | 17,451 |
| `/app` (Requestor) | 300,000 | 233,813 | 66,187 |
| The editor `/app/review/assessments/{documentId}` (Security Analyst) | 455,000 | 402,094 | 52,906 |
| `/app/assessments/{documentId}` (Requestor) | 300,000 | 280,877 | 19,123 |
| `/app/assessments/{documentId}/history` (Requestor) | 300,000 | 240,893 | 59,107 |
| The Risks route `/app/review/assessments/{documentId}/risks` (Security Analyst) | 300,000 | 277,786 | 22,214 |

## The contract

- **Delta** (`PHASE18_CONTRACT_DELTA.schemas`): `RiskUpdateResponse` (Task 1), `RiskScale`, `RiskControlSummary` (Task 2). No path, parameter, response, Function, FunctionApi or grant.
- **`USER_BEARER_OPERATION_COUNT` 129 and both digests (`e8435422…`, `e3545476…`)** are byte-identical; the 19.1, 17, 17.1 and 17.2 deltas, fixtures and strips are unchanged since the base (Task 2's verify).
- **lms's transport counts** are unchanged (settings 133, non-SCIM served 161): no route changed, and `served-operations.json` was not regenerated.
- **Before-image decision for every key this plan modifies:**

| Key | Decision |
| --- | --- |
| `/components/schemas/AssessmentRiskListItem` | Before-image in `phase18-contract-before.json`, `after` `RiskResponse`, written by `$S/18-06-before-image.js` from the base's specification and checked by Task 2's verify |
| `RiskMutationRequest` (the reasons and `bases`) | None: `phase17-1-contract-before.json` restores it whole |
| `/paths/~1v1~1risks~1{riskId}` (the PATCH's 200 and 409) | None: `phase17-1-contract-before.json` restores it whole |
| `AnalystRiskDetail` | None: `phase17-1-contract-before.json` |
| `AnalystAssessmentDetail` | None: `phase17-contract-before.json` |
| `ParticipantRiskListItem` | None: stripped whole by `PHASE17_CONTRACT_DELTA` |
| `HistoryWindowView` | None: stripped whole by `PHASE17_2_CONTRACT_DELTA` |
| `AcceptanceReadinessOutstandingItem` | None: stripped whole by `PHASE17_1_CONTRACT_DELTA` |

- **Earlier-phase assertions a Phase 18 addition broke, each moved with its value kept for what it pinned:**
  - `contract-catalogue.integration`: the 17.1 risk mutation 409 `oneOf` (the update alone adds `RiskChangesConflictErrorResponse`) and the risk mutation field list (the two reasons and `bases`).
  - `conflict-reasons.unit`: `AcceptanceReadinessOutstandingItem.key`'s enum.
  - `assessment-workflow.integration`: the analyst detail's key list (`riskScale`), the analyst risk's key list, the released list item's keys and the two released rows.
  - `participant-read.integration`: `PARTICIPANT_RISK_KEYS`.
  - `acceptance-reads.integration`: the participant projection now equals `DECISION_SCOPE_V2`.
  - `contest-targets.unit`: the residual and inherent covers.
  - `decision-fingerprint.unit`: the golden value is version 1's, asserted explicitly; the default is version 2.
- **Generated Strapi types:** no content type changed and no regeneration appeared.

## Fixtures changed (D-29)

| Test | Fixture | Why |
| --- | --- | --- |
| `assessment-workflow.integration` | the release regression risk: inherent consequence `Moderate` to `Minor` | Likely × Moderate derives High, not the stored Moderate |
| `assessment-review.integration` | `criticalRisk`: both stages `Almost certain` × `Major` | Likely × Major derives High, not the stored Critical |
| `contest-points.integration` | the critical fixture update: the same | the same |
| `notification-events.integration` | inherent consequence `Moderate` to `Minor` | as the first |
| `risk-curation.integration` | `ratedRisk`: inherent `Almost certain` × `Major`; each residual rating's own inputs | the stored ratings were not derived |
| `assessment-service.test.ts`, `released-assessment-route.test.ts`, `analyst-acceptance-fixtures.ts` (web) | the reasons, the control summary and `riskScale` | the served shapes |

`completeRiskForRelease` (`e2e/helpers/assessment-release.ts`) needed no change, and no e2e spec changed: the 21 journeys run 1 failed pass unchanged once the editor keeps its confirmation.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The PATCH's response.** `RiskUpdateResponse` (`{ data, overridesCleared }`, `overridesCleared` always present, empty when nothing cleared), a new delta schema, because `RiskResponse` is shared with the create and GET and no fixture restores it. The web's update parse (server-only) accepts it. The plan expected Task 1 to add no delta key; its own escape clause allows a new component in the same commit.
2. **The reasons in the history** (`RISK_HISTORY_FIELDS`), per the approved Phase 16 amendment ("The override reasons in change lists").
3. **The scale fields reach the rule as sent.** The parser no longer trims or type-checks the six scale fields, so ` Rare ` and a rating that is not a label are `SCALE_VALUE_INVALID`, as the record requires.
4. **The rating 400s name their reason** in the risk controller's details (`SCALE_VALUE_INVALID`, `RATING_SCALE_VALUES_REQUIRED`, `RATING_OVERRIDE_REASON_REQUIRED`), so the editor can show the cell's message. A single write's `VALUE_TOO_LONG` is the generic 400, as it is a cell reason of the bulk body only. (The content type's 500 bound also holds.)
5. **The base compare precedes the rule**, so a stale edit is refused for being stale before its values are judged.
6. **`latestFieldChangeAuthors(strapi, { riskDocumentIds, fields })` takes no transaction argument:** the document service joins the caller's transaction, as every history read does. It pages 100 rows at a time until each asked field is found.
7. **`RiskControlSummary`'s number and title are null** when the control cannot be read, never another control's; its status is the implementation's `controlStatus`.
8. **The web bounds the scale's arrays from above only** (five, five, four), because the parity test's instance generator does not honour `minItems`; the contract pins them exactly.
9. **`ratingsFollowScale` on a released assessment is absent**, not reported met: the record says its risks are not evaluated.
10. **`reviewFingerprintsMatching`** keeps each section's version-1 fingerprint when it equals the stored one, the assessment section included (its scope is the same in both versions).
11. **`compareSnapshot` compares within the stored snapshot's own field set** (the intersection with the current set), so the omission rule for a narrowed set still holds.
12. **Wider pre-commit runs** than form 6's lists, over every suite the write path and readiness reach, with the D-29 corrections above.
13. **`AnalystAssessmentDetail` gains `riskScale` as a type**, and `AssessmentRiskListItem` keeps its base client schema; the released list is parsed server-side with the reasons (`releasedRiskListResponseSchema`).
14. **The editor's fix is in the form, not the journeys.** Run 1's 21 failures were a real product defect, not a test defect: a user who saved a risk lost the confirmation that it was saved whenever the server derived a different rating. The fix takes the served `inherentRating` and `residualRating` into the form before confirming, so the editor shows what Strapi stored (D-22: the server owns the rating) and keeps `Risk saved at …`. No journey and no allow-list entry changed. It adds no copy: both strings already ship.

## Deviations from Plan

1. **[Rule 1 - Bug] The first spec edit hit the create's 409.** An `indexOf` found the risk create's identical 409 first; the contract-catalogue pre-commit run caught it, and the edit was redone on the update's 409 before the commit.
2. **[Rule 3 - Blocking] Files outside `files_modified`:** `risk-history-changes.ts` (decision 2), `assessment-service.ts` and its test (the update and released-list parses), `participant-read.integration`, `conflict-reasons.unit`, `acceptance-reads.integration`, `assessment-review.integration`, `contest-points.integration`, `notification-events.integration`, `risk-curation.integration`, `analyst-acceptance-fixtures.ts` and `released-assessment-route.test.ts` (the pins and fixtures above), and `risk-editor.tsx` with `risk-editor.test.tsx` (deviation 5). Two listed files needed no change: `csrm-assessment.ts` (the controller; `riskScale` is served from the workflow service's projection) and `e2e/helpers/assessment-release.ts`.
3. **RED shapes.** Task 1's RED had 2 of 8 cases passing (they pin behaviour that already held). Tasks 2's and 3's backend REDs failed at compile on the missing exports and facts. Task 3's web parse case passes at RED by design (the parser takes `key` as a free string).
4. **Task 3's RED edits were parked during Task 2's verify.** They were written to the tree while that run was in flight; they were copied to `$S/18-06-T3-park/` and the files restored before its clean-tree check, then copied back after its `EXIT=0`. The run's compile predated them.
5. **[Rule 1 - Bug] Task 3 verify run 1 failed (`EXIT=1`, 21 unexpected): the derived rating cleared the risk editor's save confirmation.** Found by the plan's own full Playwright run. Fixed test-first in three commits: `3d9223ce` (RED), `206fa5ac` (the RED case's text matcher could not see `Risk saved` across its `time` element, so it now reads the `status` region as the journeys do, and fails on the shipped editor), `0f371c9b` (GREEN). E-1's routes were measured before the GREEN. The whole verify reran from scratch to `EXIT=0` (run 2). The draft SUMMARY of 2026-11-19 listed six commits; with the fix the plan has nine.
6. **The SHAs are the rebased ones** (ruling E-7). Every 18-06 commit was first made as the original in E-7's map; the trees are unchanged.

## Known Stubs

None. The reasons, the scale and the control summary are served and parsed; the web shows them from 18-12 and 18-15 on, as planned.

## Threat Flags

None beyond the plan's register: T-18-13 (the bases compare inside the locked transaction, nothing written on a conflict), T-18-14 (one closed rule on every write path), T-18-15 (the reason required in the same write, its changes in the history), T-18-16 (only the two reasons join the participant projection, masked while being prepared, proven in `risk-scale-rules` and `participant-read`) and T-18-63 (version 1 of both scopes and the field set stays computable, proven test-first). The editor's fix reads only the Risk the authorised PATCH returned.

## Self-Check: PASSED

- `apps/backend/tests/risk-scale-rules.integration.test.ts` exists.
- All nine commits exist on `csrm` with the subjects above (`git log`), each tree-identical to its original in E-7's map.
- `18-06-T1.log`, `18-06-T2.log` and `18-06-T3.log` end `EXIT=0`; `18-06-T3.run1.log` ends `EXIT=1`, recorded above.
