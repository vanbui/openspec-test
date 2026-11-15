# Phase 17 plan check, iteration 2: lane D

**Lane:** D (17-15 to 17-19: the analyst editor's response stage, decisions and reassessment, the participant page and response form, My risk assessments with Home and the sidebar count, the journey spec and the gate)
**HEAD:** `861b3010` (branch `csrm`, clean). **Date:** 2026-10-26. **Mode:** read-only. No suite, build or server was run, and no `.env` file was read.
**Verdict:** ISSUES FOUND. **6 BLOCKERs, 9 WARNINGs, 5 INFO.**

## 1. Deterministic probes

- I confirmed brief section 7 for my plans. All five pass structure and frontmatter checks; the one R4 warning is on 17-19 (Task 3). Every one of the 15 `<automated>` commands passes `bash -n` (`$S/17-auto/17-15-1.sh` to `17-19-3.sh`).
- Marker counts (`$S/17-digest.txt`, which I re-checked by grep):
  - Each plan has ProgramData=9 and `e7d0620`=1.
  - `semantic`=0 in every plan, and `PHASE_17_BASE` appears only in 17-19 (3 times).
  - `idp/` appears once, in 17-19 Task 3.
  - Playwright runs: 17-15 to 17-18 each have one Task 3 run, and 17-19 has three (Tasks 1 to 3).
- None of the five plans contains "Long commands" or "background" (grep count 0 in each).

## 2. Settle item 3: 17-19's gate

### 2.1 SC6 at both widths under the Phase 19.1 ruling (W-1)

**Today:**
- `apps/csrm/playwright.config.ts` is a fixed lms visual input. Its mobile project (:203-227) uses an explicit `testMatch` plus `grep: /@journey/`.
- 17-19 Task 1 adds two entries to that list and changes its comment. Its verify then requires `--project mobile` to report `1 passed`, and both its must_haves and its artifacts depend on that edit (17-19-PLAN.md:25, :41-43, :102, :148, :154).
- Under ruling 2 that edit is forbidden, and `scripts/lms/verify-visual-evidence.mjs` `validateInputs` (:90) would fail on it. Without the edit, the mobile run finds no test and fails on "1 passed".

**The pattern to follow:**
- `apps/csrm/e2e/notification-centre.spec.ts:23-25` and :151-162 run in the desktop project only. They write one test per width, and each test calls `page.setViewportSize` (1440x900 or 375x812) before its first step.
- `primaryViewport(testInfo)` (`apps/csrm/e2e/helpers/navigation.ts:84-87`) reads the project's viewport, so in the desktop project it always returns 1440. A 375 journey must not use it for its width.

**Recommended form for the pilot's ruling:**
1. `risk-owner-journey.spec.ts` keeps one describe, `Post-demo risk-owner journey @journey`. It holds exactly two tests, generated from a loop over the widths 1440 and 375 and titled `the risk owner journey at {width} @journey`.
   - Both tests run in the desktop project.
   - Each test gives every actor's context its viewport: width 1440 or 375, height 900 or 812 (`browser.newContext({ viewport })`, or `setViewportSize` on each page).
   - `JourneyContext` gains `viewport`, and slices read `ctx.viewport` instead of `primaryViewport(testInfo)`.
   - "One `@journey` test" then means "one journey function, run once per width". It does not mean one Playwright test.
   - `test.setTimeout` (the sum of `JOURNEY_SLICE_BUDGETS_MS`) applies per test. Records are run-unique per width (a width suffix in place of the project name).
2. `response-stage.spec.ts` follows the same pattern: its desktop-only tests stay as they are, and its "@journey at both widths" test becomes two width tests.
3. The Task 1 verify becomes one run: `test:e2e e2e/risk-owner-journey.spec.ts --project desktop --reporter=list`, with the output captured to a log. It requires `2 passed` and both titles (`at 1440 @journey`, `at 375 @journey`), followed by the canonical clean-tree check. It runs in the background (M6).
4. `playwright.config.ts` is removed from `files_modified`, from the artifacts and from the acceptance criteria. The must_have truth changes to say "run twice in the desktop project, at 1440x900 and at 375x812, each test setting its viewport (Phase 19.1 ruling 2)".
5. **Phase 17.1 continuation (W-9):**
   - 17.1-18 assumes the mobile project lists the spec: 17.1-18-PLAN.md:29 ("run by the one @journey test on the desktop project at 1440px and the mobile project at 375px"), :58, :109, :144 (`--project mobile` "1 passed") and :197 (it edits the mobile `testMatch`).
   - 17.1-CONTEXT.md:587 says the same.
   - The 17.1 check must restate all of these in the form above: two width tests, `2 passed` in desktop, and no config edit. The names `JourneyContext`, `JOURNEY_SLICE_BUDGETS_MS`, the four slices and the `submitFinalAssessment` comment do not change. `JourneyContext` gains `viewport`.

### 2.2 What today's 17-19 Task 3 command lacks or gets wrong, against 19.1-10 Task 3 (`$S/191-auto/19.1-10-3.sh`)

1. **M1.** It hard-codes the host Node path (`/c/ProgramData/nvm/v24.19.0`) in place of the canonical preamble.
2. **M5 and M6, base.**
   - The BASE grep is not anchored, takes no `head -n 1`, and is never followed by `test -n "$BASE"`, `git cat-file -e` or an ancestry check.
   - With an empty BASE, the range `"$BASE"..HEAD` becomes `..HEAD`, which is HEAD..HEAD. The dependency check `test -z "$(git diff "$BASE"..HEAD -- …)"` then passes vacuously. It is also not capture-first, so a failing git passes it too.
3. **Dependencies.**
   - It compares text diffs of only `apps/csrm/package.json`, `apps/backend/package.json` and `pnpm-lock.yaml`.
   - It misses the root `package.json`, `packages/*/package.json` (the new `@idambox/*` packages) and `pnpm-workspace.yaml`.
   - Canonical form: `git diff --quiet "$BASE"..HEAD -- package.json 'apps/*/package.json' 'packages/*/package.json' pnpm-lock.yaml pnpm-workspace.yaml`.
4. **Keycloak path.** It expects `idp/keycloak/import/idambox-realm.json`. `idp/` no longer exists (it moved to `docker/keycloak/import/` in `d32bb257`; W-6), so the check fails on a correct implementation. The file list is the one lane A settles; expected: `apps/backend/src/keycloak/development-fixture-subjects.ts` and `docker/keycloak/import/idambox-realm.json`.
5. **M4, approvals.**
   - It greps `Approved by the pilot on …` case-sensitively, with no `test -f`, no bold stripping and no check that no awaiting line remains.
   - It checks none of the seven amendments.
   - The pilot writes `Status: **approved by the pilot on YYYY-MM-DD** (G-6). …`, which this grep does not match. The form also follows 17-01's executor-written status flow (17-01-PLAN.md:117), which M4 replaces (lane A owns that).
6. **M2.** The clean-tree filter omits the ledger line (` M .planning/workstreams/csrm/.verification-ledger.json`).
7. **Missing checks:**
   - Route bytes measured since T0 against the hard budgets.
   - `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` unchanged since the base.
   - lms's fixed visual inputs unchanged since the base, with no new CSS file under `apps/csrm/app` or `apps/csrm/src` (W-1).
   - The action's R4 note (17-19-PLAN.md:192) says every git output is captured first; the dependency `test -z "$(git diff …)"` breaks that claim.
8. **Direction grep.** `grep -q "Round panel (CSRM extension, 2026-10-01)"` pins a date 17-01 may not write. It should be date-agnostic, `Round panel (CSRM extension, ` (fixed string). Lane A settles the date.
9. **M6, duration.** One foreground command chains `api:check`, typecheck, lint, the web suite, the Strapi suite (about 50 min) and the full Playwright run (about 34 min): about 90 minutes in all. The 10-minute foreground limit kills it. No hard rule says to run it in the background. See D-B4.
10. **Covered correctly:** `api:check` with `update-index`, the freeze list of exactly the four schema files (capture-first), the catalogue `cmp`, the env-flag check (capture-first), the absence of `phase-17-notifications.md`, the glossary greps and `COVERAGE.md`.

### 2.3 How the gate must run (M6; executor rules "Long commands", `.planning/workstreams/csrm/prompts/phase-executor-rules.md:27-35`)

Split Task 3's verify into five steps:

- **(a)** One foreground step: the preamble, BASE, `api:check` with `update-index`, `typecheck`, `node scripts/lms/check-semantic-styles.mjs` and `lint`.
- **(b)** The web suite (`pnpm --dir apps/csrm test`), in the background, logged to `$S/17-19-web.log` followed by an `EXIT=` line.
- **(c)** The Strapi suite, in the background, logged to `$S/17-19-strapi.log`.
- **(d)** First T0 (`node -p Date.now()`) is written to `$S/17-19-t0`, then the full Playwright run starts in the background, logged to `$S/17-19-e2e.log`. It never runs while (c) is running, because the two share `apps/backend/dist`.
- **(e)** The static part below, in the foreground, which also requires `EXIT=0` in each of the three logs and passes the T0 file to the route-bytes check.

Add a hard rule: "Task 3's suites, and every Playwright run in this plan, run in the background per the executor rules' Long commands: a fresh log in `$S`, an `EXIT=` line appended, and foreground polls of at most 9 minutes. The Strapi suite and Playwright never run at once."

### 2.4 Drafted static part (step e)

The draft is the script below, saved as `$S/17-19-gate-static.sh`. Each check is wrapped in `run` here, for the dry run only. In the plan, the checks join with `&&` after the canonical preamble, and BASE comes from `17-01-SUMMARY.md` with no override. It is backslash-free except for the escaped quotes inside S09's `node -e`, and character classes stand in for regex escapes.

Two steps belong to step (e) but are not dry-runnable:
- `grep -qx EXIT=0` on each of `$S/17-19-web.log`, `$S/17-19-strapi.log` and `$S/17-19-e2e.log`.
- The route-bytes `node -e` from 19.1-10, over `apps/csrm/.tmp/performance/baseline-desktop.json`. Each row's `measuredAt` must be at or after T0, with these limits:
  - `/app/review/assessments/{documentId}` (Security Analyst): 460000;
  - `/app/requests/{documentId}` (Requestor): 300000, or 295000 if the pilot extends 19.1's headroom rule to Phase 17 (W-8);
  - `/app` (Requestor), `/app/risks/{documentId}` (Security Analyst) and `/app/notifications` (Requestor): 300000 each.

```bash
# Static part of the replacement 17-19 Task 3 gate (lane D draft). Backslash-free by design.
# In the plan: BASE is read from 17-01-SUMMARY.md; for the dry run, BASE_OVERRIDE stands in.
P=.planning/workstreams/csrm/phases/17-mitigation-response-and-residual-reassessment
run() { if ( eval "$2" ); then echo "PASS $1"; else echo "FAIL $1"; fi; }
run S01-base 'BASE=${BASE_OVERRIDE:-$(grep -oE "^PHASE_17_BASE=[0-9a-f]+" "$P/17-01-SUMMARY.md" | cut -d= -f2 | head -n 1)} && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor "$BASE" HEAD'
BASE=${BASE_OVERRIDE:-$(grep -oE "^PHASE_17_BASE=[0-9a-f]+" "$P/17-01-SUMMARY.md" 2>/dev/null | cut -d= -f2 | head -n 1)}
run S02-clean-tree 'ST="$(git status --short)" && test -z "$(printf "%s\n" "$ST" | grep -v -E "^( M apps/backend/types/generated/(components|contentTypes)[.]d[.]ts|[?][?] example-risk-assessment-questions/| M [.]planning/workstreams/csrm/[.]verification-ledger[.]json)$")"'
run S03-content-type-freeze 'FROZEN=$(git diff --name-only "$BASE"..HEAD -- "apps/backend/src/api/*/content-types/*") && test "$(printf "%s\n" "$FROZEN" | LC_ALL=C sort | tr "\n" " ")" = "apps/backend/src/api/csrm-assessment-round/content-types/csrm-assessment-round/schema.json apps/backend/src/api/csrm-assessment/content-types/csrm-assessment/schema.json apps/backend/src/api/csrm-response-item/content-types/csrm-response-item/schema.json apps/backend/src/api/csrm-round-response/content-types/csrm-round-response/schema.json "'
run S04-catalogue-cmp 'cmp docs/references/idambox-csrm-role-function-api-catalogue.json apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json'
run S05-keycloak-paths 'CHANGED=$(git diff --name-only "$BASE"..HEAD) && test "$(printf "%s\n" "$CHANGED" | grep -i keycloak | LC_ALL=C sort | tr "\n" " ")" = "apps/backend/src/keycloak/development-fixture-subjects.ts docker/keycloak/import/idambox-realm.json "'
run S06-keycloak-flags 'ENVD=$(git diff "$BASE"..HEAD -- "*.env*.example") && test -z "$(printf "%s\n" "$ENVD" | grep -E "^[-+].*(CSRM_AUTH_OIDC_ENABLED|CSRM_DEV_IDENTITY|IDAMBOX_KEYCLOAK_PROVISIONING|IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION)")"'
run S07-dependencies 'git diff --quiet "$BASE"..HEAD -- package.json "apps/*/package.json" "packages/*/package.json" pnpm-lock.yaml pnpm-workspace.yaml'
run S08-perf-budgets 'PERF0=$(git show "$BASE":apps/csrm/e2e/performance.spec.ts) && PERF1=$(git show HEAD:apps/csrm/e2e/performance.spec.ts) && OV0=$(printf "%s\n" "$PERF0" | sed -n "/^const PERFORMANCE_BUDGETS/p;/^const ROUTE_BUDGET_OVERRIDES/,/^};/p") && test -n "$OV0" && test "$OV0" = "$(printf "%s\n" "$PERF1" | sed -n "/^const PERFORMANCE_BUDGETS/p;/^const ROUTE_BUDGET_OVERRIDES/,/^};/p")"'
run S09-visual-fixed-inputs 'FIXED=$(node -e "const m=require(\"./apps/csrm/e2e/phase2-visual.manifest.json\");for(const [p,v] of Object.entries(m.inputs))if(v.kind===\"fixed\"&&!p.includes(\"node_modules\"))console.log(p)") && test -n "$FIXED" && git diff --quiet "$BASE"..HEAD -- $FIXED apps/csrm/e2e/phase2-visual.manifest.json apps/csrm/e2e/phase2-visual.exceptions.json'
run S10-no-new-css 'NEWCSS=$(git diff --name-only --diff-filter=A "$BASE"..HEAD -- "apps/csrm/app/*.css" "apps/csrm/src/*.css") && test -z "$NEWCSS"'
run S11-records 'for R in docs/contract-gaps/phase-17-response-rounds.md docs/contract-gaps/phase-17-participant-read.md; do test -f "$R" && tr -d "*" < "$R" | grep -Eiq "^Status: approved by the pilot on [0-9]{4}-[0-9]{2}-[0-9]{2} [(]G-6[)]" && test -z "$(grep "awaiting the pilot.s approval [(]G-6[)]" "$R")" || exit 1; done'
run S12-amendments '( for f in docs/contract-gaps/phase-04-composite-release-fact.md docs/contract-gaps/phase-12-ai-run-record-and-provenance.md docs/contract-gaps/phase-13-request-assignment.md docs/contract-gaps/phase-13-request-notes.md docs/contract-gaps/phase-16-risk-withdrawal-and-history.md docs/contract-gaps/phase-19-exports-and-export-log.md docs/contract-gaps/phase-19.1-notifications.md; do test -f "$f" || exit 1; SEC=$(sed -n "/^## Phase 17 amendment/,\$p" "$f"); test -n "$SEC" || exit 1; printf "%s\n" "$SEC" | tr -d "*" | grep -Eiq "Phase 17 amendment status: approved by the pilot on [0-9]{4}-[0-9]{2}-[0-9]{2} [(]G-6[)]" || exit 1; test -z "$(printf "%s\n" "$SEC" | grep "awaiting the pilot.s approval [(]G-6[)]")" || exit 1; done; exit 0 )'
run S13-no-notifications-record 'test ! -e docs/contract-gaps/phase-17-notifications.md'
run S14-glossary 'grep -q "^[*][*]Response round[*][*]:" CONTEXT.md && grep -q "^[*][*]Participant[*][*]:" CONTEXT.md'
run S15-direction 'D=docs/design/csrm-design-direction.md && for t in "Round panel (CSRM extension, " ; do grep -qF "$t" "$D" || exit 1; done'
run S16-coverage 'test -f "$P/COVERAGE.md" && grep -q "No external API integration" "$P/COVERAGE.md"'
run S17-strapi-helper-not-in-src 'test -d apps/csrm/src && test -z "$(git grep -n "strapi-api" -- apps/csrm/src)"'
```

**Lane A dependencies:**
- The list of seven amended records is the one 17-01-PLAN.md:33 and :68 name: phase-04, 12, 13-assignment, 13-notes, 16, 19-exports and 19.1. If lane A's list differs (for example, phase-06.8), use lane A's.
- S05's file list follows lane A's settlement.
- S15 should also take X-37 to X-41's labels once lane A fixes their wording and dates.
- If 17-02 still edits `apps/csrm/e2e/helpers/navigation.ts` (a fixed input), S09 fails. That is W-1's point: lane A's alternative must keep `navigation.ts` unchanged.

### 2.5 Dry run (static checks only, stand-in `BASE=861b3010`, today's tree)

| Check | Now | After the phase |
| --- | --- | --- |
| S01 base resolves, is a commit and an ancestor of HEAD | PASS | PASS (17-01-SUMMARY.md does not exist yet, so only the stand-in resolves today) |
| S02 clean tree, canonical filter | PASS | must pass |
| S03 content-type freeze (four files) | FAIL (empty diff) | passes only after 17-03 |
| S04 catalogue `cmp` | PASS | must pass |
| S05 Keycloak paths (two files) | FAIL (empty) | passes only after 17-02 |
| S06 env flags | PASS | must pass |
| S07 dependencies `--quiet` | PASS | must pass |
| S08 `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` unchanged | PASS | must pass |
| S09 fixed visual inputs (9 non-node_modules paths), manifest and exceptions unchanged | PASS | fails if 17-02 edits `navigation.ts` or 17-19 edits `playwright.config.ts` as written |
| S10 no new CSS file | PASS | must pass |
| S11 two records approved | FAIL (absent) | passes after 17-01 and the pilot |
| S12 seven amendments approved | FAIL (no section) | passes after 17-01 and the pilot |
| S13 no `phase-17-notifications.md` | PASS | must pass |
| S14 glossary | FAIL | passes after 17-01 |
| S15 direction | FAIL | passes after 17-01 |
| S16 `COVERAGE.md` | FAIL | passes after 17-19 |
| S17 `strapi-api` not in `src` | PASS | must pass |

Every FAIL is a check that can only pass once the phase has run, so none fails vacuously. Every PASS is a check that must hold throughout. I did not run the route-bytes and suite-log checks (they need suite output).

## 3. M1 to M8 per plan

| Plan | M1 host Node | M2 ledger filter | M3 stale header | M4 approvals | M5 base | M6 hazards and long commands | M7 style check | M8 drift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 17-15 | 3 verifies | 1 (T3) | 1 (:96) | 0 | 0 | 1 (T3: targeted Playwright plus `served-operations:write`, no background rule) | 0 explicit; via `lint` | 2 (D-W4) |
| 17-16 | 3 | 1 (T3) | 1 (:90) | 0 | 0 | 1 (T3 `performance.spec.ts`) | via `lint` | 2 (D-W5) |
| 17-17 | 3 | 1 (T3) | 1 (:89) | 0 | 0 | 1 (T3 `accessibility.spec.ts` and `performance.spec.ts`) | via `lint` | 2 (D-B5, D-W7) |
| 17-18 | 3 | 1 (T3) | 1 (:78) | 0 | 0 | 1 (T3, three specs) | via `lint` | 2 (D-B6) |
| 17-19 | 3 | 3 (T1, T2, T3) | 1 (:83) | 1 (T3: old form, no amendments) | 3 (unanchored BASE, unchecked BASE, text dependency diff) | 4 (T1, T2, T3 long; vacuous `test -z` over git diff) | n/a (no web source) | 4 (D-B1, D-B3 `idp/`, D-W8) |

## 4. Findings

### BLOCKERs

**D-B1. 17-19 Tasks 1 and 2: the Strapi helper must authenticate as a development persona the way Strapi accepts today.**
- **Required property:** every direct Strapi proof in a spec reaches the route as the named persona, so a 404 or 403 reason comes from record scope and not from authentication.
- **Evidence:**
  - Recorded decision "API helper" (17-19-PLAN.md:100) sends `Authorization: Bearer` with `CSRM_E2E_DEVELOPMENT_API_TOKEN` together with `x-csrm-dev-identity`, and key_link :49-52 pins that token.
  - `apps/backend/src/platform/keycloak-auth-strategy.ts:41-49`: when an `authorization` header is present, the development identity is never resolved, and the request ends in `forbidden` (403).
  - The E2E Strapi environment sets `CSRM_DEV_API_TOKEN: ''` (`apps/csrm/playwright.config.ts:241`). The token is now only a leakage sentinel (`apps/csrm/e2e/production-hardening.spec.ts:618`; `phase2-visual.exceptions.json:9`).
  - Every Maya 404, `RESPONSE_NOT_PERMITTED` and `NOT_A_PARTICIPANT` assertion would therefore read a bare 403.
- **Fix:** `strapiRequest` sends only `x-csrm-dev-identity: <email>` to the `CSRM_E2E_STRAPI_ORIGIN` origin plus `/api`, as `apps/csrm/e2e/risk-curation.spec.ts:60-69` (`strapiAs`) does. Drop the token from the decision, the interface (:110) and the key_link pattern (use `x-csrm-dev-identity`). The threat-model row (:214) should read "the guarded development identity header".

**D-B2. 17-19 Task 1 (and Task 2's both-width test): the journey must run at 375 without editing `apps/csrm/playwright.config.ts`.**
- **Required property:** no CSRM plan changes a fixed lms visual input (W-1; Phase 19.1 pilot ruling 2).
- **Evidence:**
  - `files_modified` lists `playwright.config.ts`, and Recorded decision "Config" (:102) edits the mobile `testMatch` (:205-224).
  - The verify requires `--project mobile` to report `1 passed` (:148). The artifact (:41-43) and the acceptance criterion (:154) depend on the edit.
  - `verify-visual-evidence.mjs` `validateInputs` (:90) fails on a changed fixed input. Without the edit, the mobile run lists no test and the verify fails.
- **Fix:** section 2.1's form (two width tests in the desktop project, each setting its viewport; `ctx.viewport` in place of `primaryViewport`), with one desktop run requiring `2 passed` and both titles. Remove the config from the files, artifacts and acceptance criteria. The pilot rules on the form; I recommend section 2.1.

**D-B3. 17-19 Task 3: the gate must take the 19.1-10 Task 3 form.**
- **Required property:** the gate passes on a correct implementation and cannot pass vacuously.
- **Evidence:** section 2.2, items 1 to 8. Two of them make the gate fail on a correct implementation:
  - the `idp/` path (the file is now `docker/keycloak/import/idambox-realm.json`);
  - the case-sensitive `Approved by the pilot on` grep against the pilot's `Status: **approved by the pilot on …**` line.
  - The base and dependency checks can also pass vacuously.
- **Fix:** replace the static part with section 2.4's draft, and run the suites per section 2.3.

**D-B4. 17-15 to 17-19, every Playwright verify and 17-19's gate: no foreground command may exceed 9 minutes.**
- **Required property:** each long verify runs in the background per the executor rules' "Long commands" (`.planning/workstreams/csrm/prompts/phase-executor-rules.md:27-35`).
- **Evidence:**
  - Targeted Playwright runs (5 to 15 minutes each) appear in 17-15 T3 (:232), 17-16 T3 (:218), 17-17 T3 (:220), 17-18 T3 (:186), 17-19 T1 (:148) and T2 (:173).
  - 17-19 T3 (:195) chains the web suite, Strapi suite and full Playwright run, about 90 minutes.
  - None of the five plans mentions background runs. A foreground timeout kills the run, so the verify cannot pass.
- **Fix:** add the brief's M6 hard rule to each plan, and split 17-19 T3 per section 2.3. Each other Playwright verify writes to a fresh `$S` log, and its foreground step checks `EXIT=0` plus the canonical clean tree. `served-operations:write` (17-15 to 17-17) follows the same rule if it can take longer than 9 minutes.

**D-B5. 17-17 Task 3: the report route's not-yet-available copy must be admitted by the interface copy guard.**
- **Required property:** the web suite passes with the report route's new state.
- **Evidence:**
  - `app/(app)/app/assessments/[documentId]/report/page.tsx` is a Phase 19 copy module (`apps/csrm/src/lib/performance/interface-copy-guard.test.ts:722-726`). Every readable literal in it must be admitted by the checked-in contracts in `src/lib/performance/approved-copy/`, which today are only 19, 10 and 06 (:716-719; README :1-15).
  - `This report isn’t available yet` and `You can print it once the risk assessment is released.` appear in none of them. Grep of `approved-copy/` finds only `Back to the risk assessment` (19-UI-SPEC.md:278, :503).
  - The plan's behaviour (:210) and acceptance criterion (:224) put this copy on the report page, yet `report/page.tsx` is not in `files_modified`, and its read path is `released-assessment-report.ts` (:82 onwards).
  - The guard is in `src/lib/performance`, which neither Task 1's verify nor Task 3's `src/features` run includes, but the full web suite in 17-19 does. So the gate would fail, not 17-17.
- **Fix:** add `report/page.tsx` (and any new module that renders the state) to `files_modified`. Admit the copy the way the README prescribes:
  - copy `17-UI-SPEC.md` into `approved-copy/` with a README row;
  - have the guard read it among its contracts;
  - add `src/lib/performance` to Task 3's vitest paths.
- **Owner:** this extends the guard's contract set under the pilot's ruling of 2026-10-17 (R1 part 1), so it is the pilot's decision. I recommend admitting 17-UI-SPEC §6.6 and §13 U7 this way.

**D-B6. 17-18 Task 3: the acceptance grep must be one a correct implementation can satisfy.**
- **Required property:** each acceptance criterion holds on a correct implementation, within the plan's files.
- **Evidence:** the criterion that `git grep -n "My Risk Assessments" -- apps/csrm/e2e apps/csrm/src` prints nothing (:190) matches today in four places:
  - `apps/csrm/src/lib/performance/approved-copy/10-UI-SPEC.md:698`, `:715` and `:1157`. These are checked-in contract copies, which may not be edited only to make a check pass (README :13-15).
  - `apps/csrm/e2e/assessment-release-workflow.spec.ts:425` (`Go to My Risk Assessments`), owned by 17-15 and not in 17-18's files.
  - `apps/csrm/e2e/accessibility.spec.ts:462`, `:499` and `:530` (test surface labels). These are in 17-18's files.
- **Also:** the heading and route title are already `My risk assessments` (`apps/csrm/src/config/navigation/page-headings.ts:12`; `accessibility.spec.ts:61`; `production-hardening.spec.ts:456`), so "the old heading" is drift. The real change is the description and the Home copy.
- **Fix:** exclude `apps/csrm/src/lib/performance/approved-copy` and `assessment-release-workflow.spec.ts` from the grep's pathspecs. Alternatively, list the exact assertions to change (the three `accessibility.spec.ts` labels, and the description and Home copy in `navigation-and-home.spec.ts`). Restate the objective as "the description and Home copy" and drop "heading and title".

### WARNINGs

**D-W1 (M2).** Every clean-tree check must use the canonical filter including the ledger line.
- **Evidence:** 7 checks: 17-15 T3, 17-16 T3, 17-17 T3, 17-18 T3, and 17-19 T1, T2 and T3. The hard rules say "only the three operator items".
- **Fix:** use the brief's M2 filter and hard rule.

**D-W2 (M1).** No verify may name a host Node path.
- **Evidence:** all 15 verifies in 17-15 to 17-19 start by exporting `/c/ProgramData/nvm/v24.19.0` and defining a `pnpm` shell function over it.
- **Fix:** use the canonical preamble and hard rule.

**D-W3 (M3).** Each plan's header and baselines must be stated at today's HEAD.
- **Evidence:**
  - "Written ahead … `e7d0620`" appears at 17-15:96, 17-16:90, 17-17:89, 17-18:78 and 17-19:83.
  - The "relies on plan …" lists cite plans now landed under other names (see D-W8).
- **Fix:** restate as "checked against HEAD `861b3010`" with today's baselines: web 6,777; Strapi 3,298 passed and 17 skipped; Playwright 291 passed and 40 skipped; and the routes. 17-19's gate record compares its counts with those baselines.

**D-W4 (M8; 17-15 Task 1).** The new typed layer must be declared in the contract-parity inventory the way the code registers it today.
- **Evidence:**
  - `apps/csrm/src/features/parser-free-modules.ts:26` onwards registers server-action modules (`features/*/…-actions.ts`), never domain modules. 17-15 (:115) registers `response-domain.ts`.
  - `apps/csrm/src/features/contract-response-parity.test.ts:10-23` imports each service's `responseParserModule`, and :527-555 pins the closed list of module paths.
  - Neither `features/responses/responses-service.ts` nor `response-actions.ts` is added, and the parity test is not in `files_modified`. The new parsers would go unchecked against the specification.
- **Fix:** register `features/responses/response-actions.ts` (delegating to `responses-service`). Add the service's `responseParserModule` and both paths to `contract-response-parity.test.ts`, and list that file.

**D-W5 (M8; 17-16 Task 3).** The heading change must target the file that renders it.
- **Evidence:**
  - `Open AI rewrites` is at `apps/csrm/src/features/risk-curation/ai-proposals-section-client.tsx:159` (and comments :53, :149), not in `ai-proposals-section.tsx`.
  - `ai-proposals-section.test.tsx:240-252` asserts it.
  - Neither file is in `files_modified`, and the acceptance criterion (:222) looks in the wrong file.
  - Phase 16's refusal copy lives in `risk-curation-refusal-copy.ts`, not `refusal-copy.ts`, so U5 (the reassessment refusals) should be placed beside the family it extends.
- **Fix:** list the client file and its test, and point the acceptance at `ai-proposals-section-client.tsx`. State where U5 lives.

**D-W6 (17-15 to 17-17).** The new feature folder must sit under the interface copy guard's internal-terms check, as every earlier feature does.
- **Evidence:** `interface-copy-guard.test.ts:94-99` (`guardedDirectories`) lists `src/features/risk-curation`, `home`, `components/shell` and others, but no plan adds `src/features/responses`. Its copy (the U-family strings, round panel and response form) would go unchecked for `Strapi`, `record scope`, `workspace`, `provenance` and similar terms.
- **Fix:** 17-15 Task 1 adds `src/features/responses` to `guardedDirectories` and lists the guard test.

**D-W7 (D-72; route budgets).** Each plan that adds client JavaScript to a measured route must measure it.
- **Evidence:**
  - 17-18 changes the shell (`navigation.ts`, `navigation-counts.ts`) on every route but runs no `performance.spec.ts`. `/app/requests/{documentId}` is at 291,977 bytes, 8,023 under 300,000 (`apps/csrm/.tmp/performance/baseline-desktop.json`, 2026-10-25; W-8).
  - 17-17 claims "the page's budget", but `/app/assessments/{documentId}` is not a key route in `apps/csrm/e2e/performance.spec.ts` (overrides :74-80), so its verify measures nothing for that page.
  - The editor is at 411,140 bytes of its 460,000 override (48,860 left), and 17-15, 17-16 and 17-17 all add to it.
- **Fix:**
  - 17-18 Task 3 adds `e2e/performance.spec.ts`.
  - 17-17 records the participant page's delivered bytes from a targeted measurement, or says D-72 is proven only through on-demand loading. The pilot decides whether to make it a key route.
  - Each of 17-15 to 17-17 records the editor's figure in its summary.

**D-W8 (M8; 17-19 interfaces).** The cited helpers must exist.
- **Evidence:**
  - `createDraftRequest` (:108) does not exist. `apps/csrm/e2e/helpers/requests.ts:36` and `:46` export `createSubmittedRequest` and `createCompleteDraftRequest`.
  - `signInAs(page, 'Payroll Manager')` depends on 17-02 adding to `SignInRole` (`apps/csrm/e2e/helpers/navigation.ts:4`), a fixed input (W-1).
- **What 17-19 needs from lane A's alternative:** a sign-in for the persona label (`Continue as Payroll Manager`, plus the banner text) that lives outside `navigation.ts`, for example a new `e2e/helpers/personas.ts`. The journey spec, `journey-guards.ts` and `response-stage.spec.ts` import it.
- **Fix:** cite today's names, and take lane A's helper.

**D-W9 (W-1; 17-15 to 17-18).** The plans must keep the visual evidence intact when they add styling.
- **Evidence:** no plan says where any X-36 to X-41 CSS goes. `verify-visual-evidence.mjs` `liveInputs` (:55) fails on any new CSS file under `apps/csrm/app` or `apps/csrm/src`, and `globals.css` is a token input (ruling 4: allowed, recorded for lms).
- **Fix:** add a hard rule: "No new CSS file; component styles use Tailwind utilities over semantic tokens (M7). Any rule that must be CSS goes in `apps/csrm/app/globals.css`, and the plan's summary lists it for the pilot to pass to lms." The gate's S10 check enforces this.

### INFO

- **D-I1 (M7).** `pnpm --dir apps/csrm lint` already runs `node ../../scripts/lms/check-semantic-styles.mjs` (`apps/csrm/package.json:8`), so every web verify runs the style check. The canonical explicit step after `typecheck` is still recommended. No token names appear in my plans, so there is nothing to map.
- **D-I2 (W-9; the 17.1 check).** D-B2's form changes 17.1-18-PLAN.md :29, :58, :109, :144 and :197, and 17.1-CONTEXT.md :587. `JourneyContext` gains `viewport`; no slice name changes.
- **D-I3.** Quick task 261026-9wd's `safeReviewState` and `AI_PROPOSALS_SLOT_KEY` are in `apps/csrm/src/features/questionnaires/questionnaire-review.tsx` (:46, :91). 17-16 touches only risk curation's AI proposals section, so there is no conflict.
- **D-I4 (W-2).** My plans change neither the specification nor a catalogue. The 17-15 to 17-17 regenerations of `docs/references/served-operations.json` change only `webCallers`, which `servedHuman` and the bearer count (`contract-catalogue.integration.test.ts:3093-3110`) do not read. The file is digest-listed in lms's contract-batch record (`docs/contract-gaps/lms-platform-packages-approval.md:428`), which no CSRM gate runs, so the summaries should record the change for lms.
- **D-I5.** `assessment-editor.tsx:1` and `released-assessment.tsx:1` are `'use client'`. 17-15's "server-rendered" `ParticipantsSection` therefore renders inside a client tree. 17-17's page reads on the server and passes data down, which is correct.

```yaml
issues:
  - {plan: "17-19", dimension: key_links_planned, severity: blocker, required_property: "Direct Strapi proofs authenticate as the persona so refusals come from record scope", description: "strapi-api.ts sends a Bearer token with x-csrm-dev-identity; keycloak-auth-strategy.ts:41-49 ignores the dev identity when authorization is present and returns 403", fix_hint: "Send only x-csrm-dev-identity, as risk-curation.spec.ts:60-69"}
  - {plan: "17-19", dimension: context_compliance, severity: blocker, required_property: "No CSRM plan edits a fixed lms visual input (19.1 ruling 2)", description: "Task 1 edits the playwright.config.ts mobile testMatch and verifies that --project mobile reports 1 passed", fix_hint: "Two width tests in the desktop project, each setting its viewport; one desktop run requiring 2 passed"}
  - {plan: "17-19", dimension: task_completeness, severity: blocker, required_property: "The gate passes on a correct implementation and cannot pass vacuously", description: "idp/ path; case-sensitive old approval grep with no amendments; unanchored, unchecked BASE; text dependency diff; no ledger filter, route-bytes, budget-constant, visual-input or CSS checks", fix_hint: "Section 2.4 static part in the 19.1-10 form"}
  - {plan: "17-15..17-19", dimension: task_completeness, severity: blocker, required_property: "No foreground command exceeds 9 minutes", description: "Six targeted Playwright verifies and a 90-minute gate run in the foreground with no Long commands rule", fix_hint: "M6 hard rule; split 17-19 T3 into background suites plus a foreground static step"}
  - {plan: "17-17", dimension: claude_md_compliance, severity: blocker, required_property: "The web suite admits the report route new copy", description: "report/page.tsx is a Phase 19 copy module (interface-copy-guard.test.ts:722-726); the not-yet-available sentences are in no approved-copy contract; page.tsx is not in files_modified", fix_hint: "Pilot decision: add a 17-UI-SPEC copy to approved-copy and the guard; list page.tsx"}
  - {plan: "17-18", dimension: task_completeness, severity: blocker, required_property: "Acceptance criteria are satisfiable within the plan files", description: "git grep for My Risk Assessments over e2e and src hits approved-copy/10-UI-SPEC.md:698,715,1157 and assessment-release-workflow.spec.ts:425; the heading is already My risk assessments", fix_hint: "Narrow the grep or list the exact assertions; restate the objective"}
  - {plan: "17-15..17-19", dimension: task_completeness, severity: warning, required_property: "Clean-tree checks use the canonical filter with the ledger", description: "7 checks omit the ledger line", fix_hint: "Brief M2 filter"}
  - {plan: "17-15..17-19", dimension: claude_md_compliance, severity: warning, required_property: "No verify names a host Node path", description: "15 verifies hard-code /c/ProgramData/nvm/v24.19.0", fix_hint: "Canonical M1 preamble"}
  - {plan: "17-15..17-19", dimension: verification_derivation, severity: warning, required_property: "Headers and baselines are stated at today HEAD", description: "Written ahead against e7d0620", fix_hint: "Restate at 861b3010 with today baselines"}
  - {plan: "17-15", dimension: key_links_planned, severity: warning, required_property: "New typed-layer modules are in the parity inventory", description: "parser-free-modules registers actions modules, not response-domain.ts; contract-response-parity.test.ts:527-555 is neither updated nor listed", fix_hint: "Register response-actions.ts; add responses-service to the parity test"}
  - {plan: "17-16", dimension: task_completeness, severity: warning, required_property: "Changes target the file that renders the copy", description: "Open AI rewrites is in ai-proposals-section-client.tsx:159 and asserted at ai-proposals-section.test.tsx:240-252; neither is listed", fix_hint: "List both; retarget the acceptance criterion"}
  - {plan: "17-15", dimension: pattern_compliance, severity: warning, required_property: "Each feature folder sits under the copy guard term check", description: "src/features/responses is not in guardedDirectories (interface-copy-guard.test.ts:94-99)", fix_hint: "Add it in 17-15 Task 1"}
  - {plan: "17-17, 17-18", dimension: scope_sanity, severity: warning, required_property: "Plans that add client JS to a measured route measure it", description: "17-18 changes the shell with no performance.spec run (/app/requests/{documentId} has 8,023 bytes left); the participant page is not a key route", fix_hint: "Add performance.spec to 17-18 T3; record the participant page bytes"}
  - {plan: "17-19", dimension: dependency_correctness, severity: warning, required_property: "Cited helpers exist", description: "createDraftRequest is missing (requests.ts:36,46); Payroll Manager needs a fixed-input edit", fix_hint: "Cite today names; use the lane A persona sign-in outside navigation.ts"}
  - {plan: "17-15..17-18", dimension: claude_md_compliance, severity: warning, required_property: "No new CSS file; globals.css edits recorded for lms", description: "No plan says where X-36 to X-41 styling goes; liveInputs fails on a new CSS file", fix_hint: "Add the hard rule; gate S10"}
  - {plan: "17-15..17-18", dimension: claude_md_compliance, severity: info, required_property: "Style check after typecheck", description: "Runs via lint (package.json:8)", fix_hint: "Optional explicit step"}
  - {plan: "17.1-18", dimension: dependency_correctness, severity: info, required_property: "The 17.1 continuation follows the ruling", description: "17.1-18 :29,:58,:109,:144,:197 rely on the mobile project", fix_hint: "Restate in the 17.1 check"}
  - {plan: "17-16", dimension: key_links_planned, severity: info, required_property: "No collision with quick task 261026-9wd", description: "safeReviewState and AI_PROPOSALS_SLOT_KEY are questionnaire-side", fix_hint: "None"}
  - {plan: "17-15..17-17", dimension: cross_plan_data_contracts, severity: info, required_property: "lms is told of shared-file changes", description: "served-operations.json is digest-listed in lms-platform-packages-approval.md:428", fix_hint: "Record in summaries"}
  - {plan: "17-15", dimension: architectural_tier_compliance, severity: info, required_property: "Server and client placement is stated truly", description: "assessment-editor.tsx is a use client module", fix_hint: "Call ParticipantsSection a client component"}
```

## 5. What still holds at HEAD

- These modules exist: `owner-combobox.tsx` (props :14-22, with no `suggested` or `notEligible` yet), `assessment-editor.tsx` (a client module, `next/dynamic` at :94), `risk-editor.tsx`, `released-assessment.tsx`, `released-assessment-report.ts` (`loadRequestorReleasedAssessment` :82), `refusal-copy.ts` (`refusalMessage` :203) and `parser-free-modules.ts`.
- These also exist: `risk-curation/*` (`rewrite-form.tsx`, `use-risk-proposal-decisions.ts`, the service exports :71-209), `field-comparison.tsx`, both assessments page routes, `page-headings.ts`, `navigation.ts`, `navigation-counts.ts` (server reads, `countReviewQueue` :46-47), `requestor-home*.tsx`, `assessment-list.tsx`, `confirm-dialog.tsx`, `save-status.tsx`, `navigation-guard.tsx`, `use-answer-autosave.ts` and `control-implementation-editor.tsx`. `src/features/responses/` is new.
- `zod-client-boundary.test.ts`, `interface-copy-guard.test.ts`, `contract-operation-chain.test.ts` (reads `webCallers` :48, :180) and `contract-response-parity.test.ts` exist.
- `served-operations.json` rows carry `webCallers`, and `pnpm --dir apps/backend served-operations:write` exists (`apps/backend/package.json:15`).
- `harness-urls.ts:31` defines `strapiOrigin` without exporting it, so the plan is right to export it.
- These exist: `assessment-release.ts` `completeRiskForRelease` (:36), `request-pick-up.spec.ts`, `ai-context-provenance.spec.ts`, `notification-centre.spec.ts` (one test per width), `assessment-navigation-lifecycle.spec.ts`, `exports-and-imports.spec.ts` and the axe usage (`helpers/request-collaboration.ts:1`, `risk-curation.spec.ts:45-53`).
- Every sampled 17-UI-SPEC string my plans cite is present verbatim (19 checked).
- The changed specs in 17-15 and 17-18 already set their own 375 viewports (`setViewportSize` counts: release workflow 10, accessibility 13, production hardening 3, navigation and home 5), so they need no config edit.
- The 19.1-10 gate's static checks run clean on today's tree with base 861b3010 (S02, S04, S06 to S10, S13 and S17 pass).

## 6. Drifted anchors (old to today)

- `idp/keycloak/import/idambox-realm.json` → `docker/keycloak/import/idambox-realm.json`
- `requests.ts` `createDraftRequest` → `createSubmittedRequest` (:36) and `createCompleteDraftRequest` (:46)
- `CSRM_E2E_DEVELOPMENT_API_TOKEN` as a Strapi bearer → `x-csrm-dev-identity` only (`keycloak-auth-strategy.ts:41-49`; the token is a sentinel, `production-hardening.spec.ts:618`)
- `ai-proposals-section.tsx` list heading → `ai-proposals-section-client.tsx:159` (`Open AI rewrites`)
- Phase 16 refusal families → `risk-curation-refusal-copy.ts`
- `parser-free-modules.ts` entry for `response-domain.ts` → entries are action modules, plus `contract-response-parity.test.ts:527-555`
- The "old heading" `My Risk Assessments` → already `My risk assessments` (`page-headings.ts:12`); only test labels and approved copy keep the capitals
- Mobile `testMatch` journeys → the desktop project with per-test viewports (`notification-centre.spec.ts:151-162`; ruling 2)
- `primaryViewport(testInfo)` for 375 → an explicit width (`navigation.ts:84-87` returns 1440 in desktop)
