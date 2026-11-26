# Phase 18 plan check, iteration 2: lane C (tests and gates)

P = `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability`; Q = `.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds`. HEAD `48fd2a42`. Everything here was a read. The repository was not written to, and `git status --short` was empty after the run.

## 1. Scope and method

- **Read:** the common brief and the probes; Q/17.2-PLAN-CHECK.md :275 to :406 (forms 1 to 16), :800 to :866 (the gate), :1497 to :1557 (the base and rulings 22 to 28); P/18-VALIDATION.md in full; P/18-05 :14 to :17, :34, :107 to :151, :158 to :236; P/18-16 :1 to :60, :79, :101 to :173; P/18-17 :1 to :40, :95 to :104, :134, :174 to :186; P/18-19 :30 to :40, :176 to :200; P/18-01 :140 to :144.
- **Code read:** `apps/csrm/playwright.config.ts` :159 and :216 to :242; `apps/csrm/e2e/` (every file that names `review/assessments` or `Identified Risks`); `performance.spec.ts` :55 to :129.
- **Commands:** a feature scan of all 57 extracted commands (`probe/lane-C/feat.sh`); the form 5 read, the gate tail and the segments loop written under `probe/lane-C/` and passed through `bash -n`. The segments loop was also dry-run read-only against the real history:
  - it prints `SEGMENTS_OK` with 17.2's base `cd9362e4`, so it tolerates the no-op merge `8554e884`;
  - it prints `SEGMENT_MERGE 3c544605…` and exits 1 with a base before the lms merge, so it refuses a merge that brings content.
- **The probes are confirmed.** The scan reproduces their counts: 7 foreground full Strapi suites, 15 foreground Strapi file runs, 26 foreground Playwright runs, 0 `grading:build`, 0 `check-semantic-styles`, 0 form 1 preambles. One correction to the probes: `cmd-06-2` runs a typecheck too, which makes 15 typecheck runs where the probes count 14.

## 2. Findings

| Id | Severity | Plans | Finding (evidence) | Proposed plan-text fix |
|---|---|---|---|---|
| C-B1 | BLOCKER | 19 | **The phase gate cannot fail on anything but the clean tree.** In `probe/cmd-19-3.sh`, `… && pnpm --dir apps/csrm test:e2e && git update-index --refresh -- …schema.d.ts >/dev/null 2>&1; GS="$(git status --short)" && test -z …`: the `;` ends the `&&` chain. A failed COVERAGE grep, approval grep, label grep, `api:check`, typecheck, lint, web suite, Strapi suite or Playwright run all exit 0 if the tree is clean. The `<fails_when>` (P/18-19 :190 area) claims "any gate command exits non-zero", which the command does not prove. | Replace 18-19 Task 3's `<automated>` with the wrapper in 17.2-15 Task 3's form (section 4): form 1, form 3, form 5, the integrity check of `18-gate-static.sh`, `bash -c` of the script, then form 16's tail (`probe/lane-C/gate-tail.sh`): `… && { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null \|\| true; } && ST="$(git status --short)" && test -z "$(… form 4 …)"`. The whole command runs in the background (form 6). |
| C-B2 | BLOCKER | 19 | **The gate's static checks are in prose only.** The freeze check (`git diff --name-only PHASE_18_BASE -- 'apps/backend/src/api/*/content-types/*'`, P/18-19 :185) and "lists exactly the two schema files" (acceptance, :194) appear in no `<automated>` command. They also pass the literal word to git (form 5). Nothing checks generated types, dependencies, contract pins, closed deltas, lms's fixed inputs or pins, protected paths, the showcase or the allow-list. | A frozen `P/18-gate-static.sh` with the groups in section 4, committed before `PHASE_18_BASE` with the empty `18-playwright-allow-list.json`. The wrapper (C-B1) runs it. |
| C-B3 | BLOCKER | all but 01 | **Long commands run in the foreground (form 6).** The full Strapi suite is in `cmd-04-3, 06-3, 07-3, 08-3, 09-3, 10-3, 19-3`. Strapi file runs are in `02-1..3, 04-1, 04-2, 06-1, 06-2, 07-1, 07-2, 08-1, 08-2, 09-1, 09-2, 10-1, 10-2`. Playwright runs are in the 26 commands of probes §4. None of them writes `EXIT=0` to a log, and none opens its `<fails_when>` with the log's exit. | Each such verify becomes form 2's third bullet: `source "$S/node24.sh" && bash "$S/<file>" > "$S/<log>" 2>&1; echo "EXIT=$?" >> "$S/<log>"`. Each `<fails_when>` opens with "the background run's recorded exit is not `EXIT=0`". Form 3's probe comes right after form 1 in every one of these. |
| C-B4 | BLOCKER | 02, 04, 06–10 | **No `grading:build` before `tsc -p tests/tsconfig.json`** in the 15 Strapi file commands, so each fails on a fresh checkout (17.2's F-B10; 17.1's R3-B4). VALIDATION's quick run (P/18-VALIDATION.md "Quick run command") has the same defect. | Use form 6's targeted shape: `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && (cd apps/backend && node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<files>)`. |
| C-W1 | WARNING (ruling 28) | 04, 06, 07, 08, 09, 10 | **The whole Strapi suite runs mid-phase** in `cmd-04-3, 06-3, 07-3, 08-3, 09-3, 10-3`; VALIDATION's sampling rule ("the full Strapi suite after a Strapi plan") prescribes it. | Use ruling 5's targeted lists instead (`grading:build` first). The `.test.js` files: **04-3:** `risk-table-schema.integration`, `conflict-reasons.unit`, `participant-read.integration`, `contract-catalogue.integration` (mode in reads, contract change). **06-3:** `risk-scale-rules.integration`, `risk-curation.integration`, `participant-read.integration`, the release-readiness integration file 18-06 extends, `contract-catalogue.integration`. **07-3:** `risk-changes.integration`, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit` (new route and path). **08-3:** `risk-import.unit`, `spreadsheet-reading.unit`, `export-vocabulary.unit`, plus the export unit file it creates. **09-3:** `risk-import.integration`, the export integration file, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, both lms transport files. **10-3:** `saved-views.integration`, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, both lms transport files. Only the gate runs the full suite. |
| C-B5 | BLOCKER | 01, 04, 08, 19 (and every freeze read) | **The base (form 5).** P/18-01 :142 derives `PHASE_18_BASE` from `git log --grep='(18-0[12])'`. The literal word goes to git at 18-01 :177, :180, :207, 18-04 :34, :147, 18-08 :201 and 18-19 :36, :185. The gate reads the summary (18-19 :181) with no `test -n`, no `cat-file` and no segments check. | Use the read in section 5. The pilot records `PHASE_18_BASE=<40-hex>` under "The base" at the end of `18-PLAN-CHECK.md`. 18-01 and 18-02 (wave 1) read it there; 18-03 to 18-19 read it from `18-01-SUMMARY.md`. Every later command uses `"$BASE"`. 18-01 :142's derivation goes. |
| C-B6 | BLOCKER | 01, 19 | **The approval checks are not form 11.** `cmd-01-2` matches case-sensitive `Approved by the pilot on` over the whole file. Form 11's own approval line, `Status: **approved by the pilot on …`, starts lowercase and so fails it. `cmd-01-2` also uses `! grep` twice (form 2, second bullet). `cmd-19-3` re-checks only the three records, never the five amendments. Neither checks that `## Affected Workstreams` comes before `## Approval`. | Write form 11's section-scoped, bold-stripped, case-insensitive checks for the three Phase 18 records and the five `## Phase 18 amendment (` sections (the files listed in `cmd-01-1`). Use them in 18-01 Task 3, as 18-04's precondition, and in the gate's `records` and `amendments` groups. |
| C-B7 | BLOCKER | 05 | **An lms fixed input is changed.** 18-05 lists `apps/csrm/playwright.config.ts` (:17), and its acceptance requires `grep -c "risk-table.spec.ts" apps/csrm/playwright.config.ts` ≥ 1 (:151, the mobile `testMatch`). The file is `fixed` in `apps/csrm/e2e/phase2-visual.manifest.json`, and 17.2's form 15 freezes it. It already drifts with no current exception (probes §8). | Decision C-D2. The recommended fix: drop the config change; `risk-table.spec.ts` runs in the desktop project and sets 375 × 812 itself in its phone describes, as the journey does (`risk-owner-journey.spec.ts` :45, :759 to :760). |
| C-B8 | BLOCKER | 16 | **Projects that do not exist.** 18-16 claims each of its seven specs passes "on both projects" (:26, :51, :131, :150, :173). The mobile `testMatch` (`playwright.config.ts` :221 to :241) includes only `ai-context-provenance` and `risk-curation` of them. `assessment-release-workflow`, `risk-owner-journey`, `response-stage`, `review-and-acceptance` and `contest-points` are desktop-only, and the journey takes 375 inside the desktop project (:45, :760; 17.2's F-B12). Executing the plan as written either fails the truth or edits an lms fixed input. | State the truth per spec: the two mobile-matched specs on both projects; the others in the desktop project; the journey at 1440 and 375 in the desktop project. No `testMatch` change. |
| C-B9 | BLOCKER | 16, 17 | **Specs that break when 18-17 drops the cards, owned by no plan.** All of these use the Overview's `Identified Risks` cards or `Save risk`, and no Phase 18 `files_modified` names them (grep of P/18-*-PLAN.md): <br>• `apps/csrm/e2e/exports-and-imports.spec.ts` :93 to :105 (`Identified Risks` form, `Save risk`; mobile-matched); <br>• `apps/csrm/e2e/notification-centre.spec.ts` :622; <br>• `apps/csrm/e2e/helpers/response-journey.ts` :206 to :259 (`riskForm` and `Save risk`, imported by `response-stage`, `review-and-acceptance` and `risk-owner-journey`); <br>• `apps/csrm/e2e/showcase/02-assessment.spec.ts` :125. <br>18-17 Task 3's full run (`cmd-17-3`) fails on the first two and on the helper's callers. The showcase is `testIgnore`d (:159), so it breaks silently. | Add `exports-and-imports.spec.ts`, `notification-centre.spec.ts` and `helpers/response-journey.ts` to 18-16, through `openRiskSheet`, with the assertion counts recorded. The gate's `e2e-helpers` group allows exactly `assessment-release.ts`, `response-journey.ts` and the new `risk-table-fixtures.ts` and `clipboard.ts`. For the showcase, decision C-D4. |
| C-W2 | WARNING | 17 | **A unit test pins the old title.** `apps/csrm/src/features/assessments/analyst-route-gate.test.tsx` pins `Risk Assessment Review \| IdamBox CSRM`, which 18-17 changes to `{number} overview \| IdamBox CSRM` (:97). Only `record-route-titles.test.ts` is listed, so `cmd-17-3`'s web suite fails. The specs that use only the h1 `Risk assessment review` (kept, :97) still hold: `assessment-navigation-lifecycle.spec.ts` :147, `request-pick-up.spec.ts` :719 (pinned), `design-contract.spec.ts` :18. | List `analyst-route-gate.test.tsx` in 18-17 Task 1, or tell the executor to find it by the title. |
| C-B10 | BLOCKER | 05, 11–19 | **Full Playwright runs without form 12 or form 14.** `cmd-16-3`, `17-3` and `19-3` run the full suite in the foreground with no allow-list comparison and no route check. 18-05, 18-12 to 18-15 and 18-18 change shared web surfaces and run only `risk-table.spec.ts`. | Commit `P/18-playwright-allow-list.json` empty before the base. Form 12's comparison, followed by form 14's route check, goes at the end of the last task of 18-05, 18-12, 18-13, 18-14, 18-15, 18-16, 18-17 and 18-18, in the background. 18-06 T3 too (C-W5). The gate requires the list empty. |
| C-W3 | WARNING | 05 | **The spike allows a budget override that the gate refuses.** 18-05's spike (:197) offers "a budget override by the 1.5 × median rule". 17.2's `route-budgets` group freezes `ROUTE_BUDGET_OVERRIDES` (`performance.spec.ts` :75), and D-24's triage keeps overrides for inherent costs only (ruling 22). | Decision C-D3. |
| C-W4 | WARNING | 05 | **`cmd-05-3` passes vacuously** when Task 3 chose `virtualise` but the install never happened (`else echo "virtualisation not selected"`). | Branch on a recorded line: Task 3 writes `SPIKE_DECISION=pass\|exception\|virtualise` in `18-05-SUMMARY.md`, and the verify does `D=$(grep -oE '^SPIKE_DECISION=[a-z]+' …18-05-SUMMARY.md \| cut -d= -f2) && test -n "$D" && if test "$D" = virtualise; then …pin, aria-rowindex, specs…; else test -z "$(grep '@tanstack/react-virtual' apps/csrm/package.json)"; fi`. |
| C-W5 | WARNING | 06 | **A new readiness row reaches untested release specs.** 18-06 adds the `Ratings follow the scale` readiness row and a fingerprint version, and runs only three specs (`cmd-06-3`). `review-and-acceptance`, `response-stage`, `risk-owner-journey` and `notification-centre` release through `helpers/assessment-release.ts`. | Make 06-3's Playwright step form 12's full run in the background. |
| C-B11 | BLOCKER | every plan | **Preamble and clean tree.** 55 commands use the Windows preamble and none uses form 1. The 13 clean-tree checks lack the ledger exception and tolerate any `types/generated/` change (probes §5). 18-04's two schema changes need form 10 (commit `contentTypes.d.ts`; `git diff --quiet -- apps/backend/types/generated/`). | Form 1 in all 57 commands; form 4 everywhere; form 10 in 18-04. |
| C-W6 | WARNING | 03, 05, 06, 11–19 | **No `check-semantic-styles.mjs` after any of the 15 typechecks** (form 16). | Add `node scripts/lms/check-semantic-styles.mjs` right after each `typecheck`. |
| C-W7 | WARNING | 04, 06, 07, 09, 10, 19 | `api:check` is not in form 16's shape. | Use `pnpm --dir apps/csrm api:check && { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null \|\| true; } &&`. |
| C-W8 | WARNING | VALIDATION | **18-VALIDATION.md is stale.** <br>• It uses the Windows preamble and the old clean-tree filter. <br>• Its quick run has no `grading:build`. <br>• Its runtimes are stale ("full Strapi 15–20 min", "Playwright 25–35"); the latest record is 51.8 and 36.8 min, at Q/17.2-PLAN-CHECK :1509 to :1515. <br>• It names NVDA or Narrator, Windows-only, for the screen-reader pass; the host is macOS (VoiceOver). <br>• Its sampling prescribes the full Strapi suite per plan (C-W1). <br>• Its full Playwright points are only "after 18-16 and 18-17" (C-B10). <br>• `nyquist_compliant: true` rests on commands that cannot fail correctly (C-B1). | Rewrite it after the revision. Every row's command becomes the plan's corrected command, with form 6's background note. Baselines go to "the pilot's figures at `PHASE_18_BASE`" (form 9), which replace 17.2's :1509 to :1515 figures once 17.2 closes. Add the row for 18-01 Task 3's form 11 check. Set `nyquist_compliant: false` until then. |
| C-W9 | WARNING | 05, 17 | **Form 14 has no Phase 18 route list.** The Risks route `/app/review/assessments/{documentId}/risks` joins `KEY_ROUTES` (18-05, 300,000). The Overview keeps the editor's `KEY_ROUTES` entry (`performance.spec.ts` :128) and its 460,000 override (:79). | Phase 18's form 14 list, after 18-05: <br>• `/app/risks/{documentId}` 295,000; <br>• `/app/requests/{documentId}` 300,000 (ruling 28); <br>• `/app` 300,000; <br>• the Overview at 455,000 until 18-17, then a tighter line the pilot sets from 18-17's measurement, in ruling 22's spirit; <br>• `/app/assessments/{documentId}` and `/history` at 300,000; <br>• the Risks route at 300,000. <br>`PERFORMANCE_BUDGETS` and the existing overrides stay frozen. |
| C-W10 | WARNING | 01 | **The base's derivation is executed text.** 18-01's threat model line (:142) instructs the derivation from `git log`, not just describes it. | Delete it with C-B5. |
| C-I1 | INFO | 19 | `test "$(ls apps/backend/database/migrations 2>/dev/null \| wc -l)" -eq 0` is safe: it compares numerically, and the folder does not exist at HEAD. | Keep it, as a gate group. |
| C-I2 | INFO | 01 | `cmd-01-1`'s glossary greps match the root `CONTEXT.md` format (`**Risk owner**:` at :21). | None. |
| C-I3 | INFO | all | `-g "<describe>"` with `--project=desktop` is a valid Playwright 1.58 filter. TanStack names are confirmed in probes §10. | None. |
| C-I4 | INFO | 16 | `request-pick-up.spec.ts` (pinned) touches the Overview only through the kept h1 and the `Originating assessment request` region (:717 to :723). `analyst-insights.spec.ts` (:1093) and `design-system-conformance.spec.ts` (:16, :144, :264, :335, :883) use only list routes and link selectors. All three stay unchanged under 18-17. | The `pinned-specs` group holds them. |

## 3. Re-check at 17.2's close

1. **`apps/csrm/e2e/contest-points.spec.ts`** (17.2-15 creates it; 18-16 modifies it). Re-check:
   - its per-risk steps on the Overview;
   - whether it is mobile-matched (it should not be);
   - whether it imports `response-journey.ts`.
2. **The journey's third slice** (17.2-15): what 18-16 moves to `openRiskSheet`, and that the negatives keep the slice's form.
3. **17.2's final `17.2-gate-static.sh` and allow-list.**
   - Copy them into Phase 18's script, keeping the group order.
   - Confirm 17.2's `PHASE17_2_CONTRACT_DELTA` is closed at note 17 and its fixture is final. These become Phase 18's `closed-deltas` entries.
   - Phase 18's delta goes at note 18.
4. **lms's pins after 17.2** (133 and 161 expected): the `lms-count-scope` base values for Phase 18's raises. The raises themselves belong to the lane that owns the contract (07, 09, 10 add routes).
5. **The editor's final bytes and the loading-boundary guard's exception list** (rulings 22, 26). Re-check:
   - the Overview's line in form 14;
   - whether 18-05's `(record)/risks/loading.tsx` must avoid importing a `'use client'` module (ruling 22's guard);
   - whether 18-17 owns the route's remaining exceptions ("fixed in the phase that next owns each route").
6. **Baselines**: replace 17.2's :1509 to :1515 figures with 17.2-15's gate figures, then with the pilot's figures at `PHASE_18_BASE`.
7. **17.2's segments failure** (probes §6). 17.2-11 to 17.2-15 and 17.2's gate fail closed on `8554e884` today. 17.2's pilot must rule on it, and whatever 17.2 adopts (for example section 5's tolerant read) should be the same form Phase 18 copies.

## 4. The gate: `18-gate-static.sh`, the wrapper and the allow-list

**Groups, in order** (17.2's, adapted):
1. `node`, `base`, `segments`: form 5 per section 5.
2. `records`, `amendments`: form 11 for the three Phase 18 records and the five `## Phase 18 amendment (` sections, plus `SAVEPOINT` in `docs/security/phase-08-residual-risks.md`.
3. `glossary`: `**Derived rating**:` and `**Saved view**:` in `CONTEXT.md`.
4. `direction`: the nine labels X-53 to X-61 of `cmd-01-1`, plus `Apply paste`.
5. `coverage`: `COVERAGE.md` holds `No external API integration`.
6. `freeze`: exactly `csrm-risk/…/schema.json` and `csrm-saved-view/…/schema.json` changed since the base.
7. `generated-types`: only `contentTypes.d.ts` changed, none uncommitted.
8. `catalogue`: `cmp` of both copies.
9. `migrations`: no file under `apps/backend/database/migrations`.
10. `keycloak-paths`, `keycloak-flags`, `development-identity`.
11. `dependencies`. The root manifest, the workspace file and the package manifests are unchanged. `apps/csrm/package.json` and `pnpm-lock.yaml` are unchanged unless `18-05-SUMMARY.md` holds `SPIKE_DECISION=virtualise`. In that case the app manifest's diff since the base is exactly one added line, `"@tanstack/react-virtual": "3.14.13",`, and the lockfile's change mentions only `@tanstack/react-virtual` and `@tanstack/virtual-core`. Any other outcome with a changed manifest fails.
12. `route-budgets`: `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` as at the base (see C-D3). `KEY_ROUTES` may gain only the Risks entry.
13. `contract-pins`: `USER_BEARER_OPERATION_COUNT` 129 and both digests.
14. `closed-deltas`: 19.1's, 17's, 17.1's and 17.2's deltas and fixtures as at the base. `PHASE18_CONTRACT_DELTA` present at note 18.
15. `before-images`: each `phase18-contract-before.json` entry equal to its base value, with its `after` sibling.
16. `lms-fixed-inputs`: every `fixed` and `token` input, the manifest and the exceptions unchanged (`playwright.config.ts` included, per C-D2).
17. `owned-tests`: exactly `lms-transport-identity.unit.test.ts`.
18. `lms-count-scope`: form 8 with Phase 18's exact NS and NV (from the contract lane).
19. `iam-paths`, `protected-paths`: as 17.2, plus `apps/csrm/e2e/showcase` unless C-D4 chooses (b).
20. `showcase`: as 17.2.
21. `pinned-specs`: `request-pick-up.spec.ts`, `analyst-insights.spec.ts`, `design-system-conformance.spec.ts`.
22. `e2e-helpers`: exactly `assessment-release.ts`, `response-journey.ts`, `risk-table-fixtures.ts` (new) and `clipboard.ts` (new); `journey-guards.ts` and `strapi-api.ts` unchanged.
23. `allow-list` (empty), `new-css`, `strapi-helper`.

**The wrapper:** 17.2-15 Task 3's wrapper with Phase 18's paths. In order:
- forms 1, 3 and 5;
- the integrity check of the script and the list at the base;
- `bash -c` of the script;
- `api:check` in form 16;
- typecheck, `check-semantic-styles`, lint and the web suite;
- the full Strapi suite;
- form 12's full run against `18-playwright-allow-list.json`, with `risk-table-performance.spec.ts` at 150 risks included;
- form 14 with C-W9's list;
- form 4.

The whole wrapper runs in the background with `EXIT=0`.

**The allow-list:** `P/18-playwright-allow-list.json` = `{"schemaVersion":1,"entries":[],"skippedWhileListed":[]}`, committed before the base.

## 5. Form 5 for Phase 18 (passes `bash -n`: `probe/lane-C/form5-wave1.sh`, `form5-later.sh`)

- **Who reads it where.** 18-01 and 18-02 (wave 1) read it from `P/18-PLAN-CHECK.md`. 18-03 to 18-19, the script and the wrapper read it from `P/18-01-SUMMARY.md`, which copies the line bare.
- **The anchor.** The base must descend from `48fd2a42…` and must contain `17.2-15-SUMMARY.md`, which proves 17.2 closed at the base. No 17.2 close sha exists yet.

```
BASE=$(grep -oE '^PHASE_18_BASE=[0-9a-f]{40}$' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-01-SUMMARY.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )
```

- **What it accepts.** A merge passes only when one of its parents descends from the base and the merge's tree equals that parent's, so the merge brings nothing. The dry run accepts `8554e884` and refuses `3c544605`.
- **The rule that goes with it.** Checks that walk commits, rather than diff `"$BASE"` against HEAD, use `git rev-list --first-parent`. Otherwise a tolerated merge's other parent drags foreign commits into the walk.

## 6. Decisions the pilot must make

- **C-D1. The `segments` check.**
  - (a) Strict: any merge fails.
  - (b) Tolerate a no-op merge (tree equal to a parent that descends from the base), and record each one in the next summary.
  - (c) No merge check.

  **Recommend (b).** The control exists to prove that nothing entered the segment without being reviewed. Tree equality proves exactly that, and anyone can verify it. The operator's PR flow keeps producing such merges (#45 to #47, `8554e884`). Under (a) every one of them fails closed, the pilot re-rules each time, and the security gains nothing. (c) gives up the control. A second-line function keeps the control and fits it to how the work actually flows.

- **C-D2. The mobile runs of `risk-table.spec.ts`.**
  - (a) Desktop project only, with in-test 375 describes (the journey's form, 17.2's form 15).
  - (b) Add it to the mobile `testMatch` with an lms-coordinated exception.
  - (c) Desktop only, with no 375 coverage.

  **Recommend (a).** It keeps lms's fixed input frozen and keeps the evidence at both widths (G-4), with no change outside csrm's ownership. (b) needs another workstream's sign-off for no gain. (c) fails "all pages must work at mobile".

- **C-D3. The Risks route budget if the spike measures over 300,000.**
  - (a) No override: fix the cause (ruling 22), or split the route.
  - (b) An override by 1.5 × the median (18-05 :197).
  - (c) Re-slice the phase.

  **Recommend (a), with (c) as the escalation.** Overrides are for inherent costs only (D-24). The gate freezes `ROUTE_BUDGET_OVERRIDES`, so (b) would also need the gate weakened.

- **C-D4. `apps/csrm/e2e/showcase/02-assessment.spec.ts` :125**, which 18-17 breaks silently (it is `testIgnore`d).
  - (a) Leave it frozen, and disclose the breakage to the demo workstream in the record's `## Affected Workstreams`.
  - (b) Update it in 18-16 and release the showcase freeze for that file.
  - (c) Ignore it.

  **Recommend (a).** The showcase belongs to demo. Disclosure keeps ownership clean, which is what Three Lines asks for. (c) leaves a broken demo nobody knows about.

## 7. Counts

Blockers 11 (C-B1 to C-B11), warnings 10 (C-W1 to C-W10), info 4 (C-I1 to C-I4).
