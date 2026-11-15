# Phase 17 plan check, iteration 2, re-check round 3: lane D

**Lane:** D (17-15 to 17-19, `17-gate-static.sh`, 17-19 Task 3's wrapper, `prompts/phase-executor-rules.md`, VALIDATION's gate rows)
**HEAD:** `22b87a55` (code `a3695eb9` plus `4fcf5a6d`). **Date:** 2026-11-06. **Mode:** read-only. No suite, build, server or Playwright run. Dry runs only in `$S/rc3D/gate-sim`.
**Verdict:** ISSUES FOUND. **1 BLOCKER, 3 WARNINGs, 4 INFO.**

## 1. Probes (`--ws csrm`)

- `verify plan-structure`: 17-15 to 17-19 valid, 3 tasks each, 0 errors, 0 warnings. `frontmatter validate --schema plan`: all five valid, nothing missing.
- `extract-automated.cjs` to `$S/rc3D/auto`: 57 commands. `/bin/bash -n` (3.2.57): my 15 plus the gate, 16 of 16 pass.
- `portability-probe.sh` over my 15, the gate and the executor rules: every bash-4-only, GNU-only and Windows-only class is 0 in the plans and the gate. The only hits are in `phase-executor-rules.md` lines 14 and 17 to 36, the prose that lists the forbidden constructs. The one `ZSH-unquoted-list-param` is the gate's `$FIXED`, which runs under `bash -c`; its 9 paths hold no glob character or space. Acceptance-criteria commands (`git grep` with `:(exclude)` pathspecs, `cmp`, `grep -qF`) are portable.
- Wrapper: the `<automated>` of 17-19 Task 3 extracted byte for byte, then `cmp` against `$S/17-19-gate-wrapper.sh`: **identical** (2,442 bytes plus a newline, no `&amp;` or `&lt;`).

## 2. Round-2 findings (lane D)

- R2D-I1 (middleware files): RESOLVED. Both are in the gate's `git diff --quiet` line. Dry run: appending to either file makes the gate exit 1.
- R2D-I2 (17-18 should name the five contract-unbounded fields): STILL OPEN as info. `grep -c "65,535\|70,000\|generatedBy" 17-18-PLAN.md` gives 0.
- R2D-I3 (colour codes): RESOLVED. Tasks 1 and 2 capture output with `FORCE_COLOR=0`.
- R2D-I4 (Node v22 in Git Bash): RESOLVED. The preamble fails closed, and the executor rules' "Node" section sets up `$S/node24.sh`.

## 3. Dry runs

- `gate-dryrun.sh`, `/bin/bash` 3.2 with BSD tools: the planned end state passes (exit 0). All 17 of the worker's mutations exit 1.
- `wrapper-dryrun.sh` (with the extracted wrapper copied to `$S/rc3D/`): clean 0, CRLF 0, working-tree edit 1, committed edit 1, empty base line 1, restored 0. The listener probe passed because 1337 and 3000 were free.
- My 22 added mutations (`$S/rc3D/extra.sh`, gate under `bash -x` to find the failing step). Each of the following exits 1 at the expected check:
  - Riley with a second credential; Riley with `temporary: true`; Riley with an extra attribute; a realm setting added (`KEYCLOAK_EXCEPTION_SCOPE`);
  - the fixture comment also changed elsewhere; a whitespace-only fixture edit; a trailing newline added; Riley's id wrong (fixture text compare);
  - the lms people count lowered to 6; the count left at 7 (OWNED list); a line appended (`LMS_PEOPLE_COUNT_SCOPE`);
  - a non-count line of the lms transport test changed; its served count lowered (`LMS_COUNT_SCOPE`);
  - an `.planning/workstreams/iam` file; a new file under `docker/midpoint`; a `docs/contract-gaps/iam-*` record; a `scripts/lms` file (the one `git diff --quiet`);
  - a new file under `docker/keycloak` (keycloak path list); a changed `PERFORMANCE_BUDGETS` value (OV0 compare).
- Three of my mutations pass the gate (exit 0):
  - A CRLF fixture: passes correctly. `core.autocrlf=input` normalises the blob, so there is no defect.
  - `docker/showcase/lib.mjs` touched: see I4.
  - **iam's `iam-human-selectors.integration.test.ts` edited outside its owner test: see B1.**

## 4. Delta check, plan by plan

- **17-15.**
  - Anchors re-read at HEAD all hold: `interface-copy-guard.test.ts:94-99` (no `src/features/responses` yet), `parser-free-modules.ts:26`, `contract-response-parity.test.ts:527`/`:555`, `zod-client-boundary.test.ts:95`, `:129`, `:145`, `refusal-copy.ts:31`, `:203`, `:339`, `assessment-editor.tsx:94`.
  - `git diff --stat 861b3010..HEAD -- apps/csrm/src apps/csrm/app` touches only `notification-trigger.test.tsx`.
  - The route check's keys match `performance.spec.ts`: `route`/`actor` at :97, :105, :127, :136; `deliveredJsBytes` :323; `measuredAt` :390; the record written to `baseline-${project}.json` :380. `ROUTE_BUDGET_OVERRIDES` is :74-79.
  - The spec now has eleven routes (`/app/notifications` :153, Requestor, default budget). No plan edits the spec, so the gate's OV0 compare and lms-benchmark's `specDigest` (`cli.mjs:285`) stay unchanged.
  - `phase-08-baseline.md` gained a section only. No plan cites its lines.
- **17-16 and 17-17.**
  - Spot-checked anchors hold: `ai-run-sheet.tsx:225`, `:231`, `:236`; `contract-response-parity.test.ts:736`; `interface-copy-guard.test.ts:716`, `:722`, `:744`, `:789`; `approved-copy/README.md:1-15`.
  - 17-17 Task 3's `cmp` of the two UI-SPEC copies is CRLF-neutral, because both files check out the same way.
  - The participant page stays out of the key routes (17-17:131).
- **17-18.**
  - Its accessibility labels at :462, :499 and :530 and `production-hardening.spec.ts:456` hold.
  - `git grep "My Risk Assessments"` finds only those three labels, `assessment-release-workflow.spec.ts:425` and `approved-copy/10-UI-SPEC.md` (both excluded). The acceptance command is correct.
  - The `navigation-and-home.spec.ts` lines drifted: see W3.
- **17-19.**
  - `playwright.config.ts` checked: :202-228 projects; :206-226 testMatch; :171, :215, :220 and :227 hold `@journey` (comments and `grep`); :241-242 `CSRM_DEV_IDENTITY`/`CSRM_DEV_API_TOKEN`.
  - `requests.ts`: `chooseRelation` :6, `createSubmittedRequest` :39, `createCompleteDraftRequest` :49. The interfaces at :114 are right; the header at :86 is not (W2).
  - `harness-urls.ts:31` (unexported `strapiOrigin`) and `:33-34` hold.
  - "Config" sentence: `playwright.config.ts` sha256 `a71f56c6…` against exception `current` `1feda922…` (`phase2-visual.exceptions.json:7`); `next.config.ts` `f91d12aa…` against manifest `cd33f9c5…` (:278), with no exception entry. All correct.
  - `phase2-visual.spec.ts` loads the lms verifier but runs only with `PHASE2_VISUAL_MODE`, so no CSRM run judges the digests.
  - The baselines match the brief.
  - Showcase: 17-19 modifies neither `helpers/requests.ts` nor `helpers/assessment-release.ts`. No plan of lane D lists them. The showcase specs only import `createSubmittedRequest`, `createCompleteDraftRequest`, `completeRiskForRelease` and two release helpers, so there is no conflict. `tsconfig.json` includes `**/*.ts`, so typecheck reaches them unchanged.
- **Gate and wrapper.**
  - Order: Node and pnpm, then the listener probe, then the anchored base and the integrity checks, then `bash -c`.
  - The listener probe defaults to `1337,3000` when `argv[1]` is undefined, probes IPv4 and IPv6, has a 2 s timeout, and sets `exitCode` only when a port is busy. The Playwright harness uses PID-derived ports (`playwright.config.ts:84-89`, `reuseExistingServer: false`), so the probe guards only the orchestrator's servers, as intended.
  - BSD/GNU-neutral: `git diff --minimal --numstat` with `cut -f2`, the `sed -n` ranges, `tr -d`, `grep -E` with bounds of 4 or fewer, `printf '%s\n'`.
- **Executor rules.**
  - "Where you are", "Node", "Shell", the probe and "Long commands" are correct and agree with the plans' hard rules.
  - The `od -c` note is right: GNU prints a backslash as two characters, BSD as one.
  - Minor mismatches: see I2.
- **VALIDATION.** The "Node and shell" row (:36), the "Phase gate" row (:40) and row 17-19-03 (:190) match the wrapper and the script, LMS_PEOPLE_COUNT_SCOPE and the iam/lms path check included.

## 5. Findings

### B1 (BLOCKER, gate): decision 14's scope is not gate-checked

- **Required property:** ruling 13 (corrected) says each edit to an iam- or lms-owned test is "gate-checked to its scope". Ruling 14 says iam's file takes exactly one edit, to its owner test.
- **What the gate checks:** decisions 15 and 18 have scope checks (`LMS_COUNT_SCOPE`, `LMS_PEOPLE_COUNT_SCOPE`). For iam's file the gate checks only the name, in `OWNED`. The scope is checked once, in 17-05 Task 2's verify (17-05:229), so a later plan (17-06 to 17-18) or a fix-up can edit the file anywhere.
- **Evidence:** the dry run's own positive case appends `// sim: decision 14's edit` at the end of the file, outside the test, and the gate passes it. My mutation that prepends a line passes too (exit 0).
- **Minimal fix:** before the base, add to `17-gate-static.sh` (after the `LMS_PEOPLE_COUNT_SCOPE` node check) a check in 17-05's form:
  - Set `I` to the file path, and `T` to the sed address from the line starting `test("risk and treatment owner creates and updates reject services and keep persisted owners unchanged"` to the next line starting `});`.
  - Capture `I0`/`I1` with `git show "$BASE:$I"` and `git show "HEAD:$I"`.
  - The rest of the file must not change: `O0` and `O1` are `printf '%s\n' "$I0"` (and `"$I1"`), through `tr -d '\r'` and `sed "${T}d"`. Require `test -n "$O0"` and `test "$O0" = "$O1"`.
  - The test must still be there: `T1` is the same pipe on `"$I1"` with `sed -n "${T}p"`. Require it non-empty and holding `OWNER_IS_ASSIGNED_ANALYST`, `runManualProtection` and `selector-protected-owner` (`grep -qF` each).
  - Print `IAM_OWNER_TEST_SCOPE` on failure.
- **Fix dry run** (`$S/rc3D/iamscope.sh`, `/bin/bash` 3.2 with BSD sed): an edit inside the test passes; an edit outside it, an edit in the later `ControlImplementation` test, a changed title and an unchanged file each fail; a CRLF copy passes.
- **Follow-on edits:** name the check in 17-19's gate description, `fails_when` and acceptance criteria (:108, :217, :221-222) and in VALIDATION :40 and :190. Fix `gate-dryrun.sh`'s positive case to edit inside the test. The wrapper does not change, so `cmp` still holds.

### W1 (WARNING, 17-19 must_haves): the truth and the verification omit two of the gate's checks

- **Required property:** the plan's must_haves truth and `<verification>` state what the gate proves, and they are what the verifier reads.
- **Evidence:**
  - Truth :28 says the iam- and lms-owned tests changed are "exactly iam-human-selectors… and lms-transport-identity…". It omits `lms-domain-development-people.integration.test.ts`, `LMS_PEOPLE_COUNT_SCOPE` and the iam/lms records, evidence, tooling and planning check, which the script, :108, :217 and VALIDATION all hold.
  - `<verification>` :250 names only `LMS_COUNT_SCOPE`, and is missing a comma ("the middleware config unchanged the conformance spec's…").
- **Fix:** restate both from :108's list, and add B1's check.

### W2 (WARNING, 17-19 :86, M8): a stale anchor and a false claim in the header

- **Required property:** the header's anchors are today's.
- **Evidence:**
  - :86 cites `createSubmittedRequest` and `createCompleteDraftRequest` at `requests.ts:36`, `:46`. They are at :39 and :49 (the interfaces at :114 say so).
  - :86 also says "there is no `createDraftRequest`", but `requests.ts:103` exports it (since 11-12 `5e870bc1`; it was at :100 at `861b3010`).
- **Fix:** write `:39`, `:49`, and say that `createDraftRequest` (:103, title only) exists and the journey does not use it.

### W3 (WARNING, 17-18 :110, M8): drifted `navigation-and-home.spec.ts` lines

- **Required property:** the cited lines are those at the base.
- **Evidence:** :110 cites `navigation-and-home.spec.ts:365` and `:529` for the `My work` link text. The quick task's `4fcf5a6d` (+12 -4 lines, at :290 onward) moved them to :373 and :537, and those are the lines at the base.
- **Fix:** restate them as `:373`, `:537` (by the identifier `My work`).

### Info

- **I1 (17-18):** R2D-I2 is still open (above).
- **I2 (executor rules):**
  - :64 lists only the ledger and the line-ending files as allowed `git status` items. The plans' canonical filter and POST-DEMO-BRIEF §2 also allow `?? example-risk-assessment-questions/`.
  - :41 gives "about 32 minutes" for a full Playwright run. The plans' hard rules say "about 34".
  - Fix: align both.
- **I3 (gate, decision 18):** the frozen script hard-codes decision 18's recommendation. `OWNED` requires the people test, and `LMS_PEOPLE_COUNT_SCOPE` requires +1. It fails closed. But if the pilot rules otherwise after `PHASE_17_BASE` is recorded, the frozen gate cannot follow, and a re-check and a new base are needed. Record the ruling before the base.
- **I4 (gate):** `docker/showcase/**` (demo's realm renderer and tests, which read the realm) is outside the protected path list, and an edit there passes. No plan touches it. It is not required by rulings 13 to 15; note it for the pilot.

```yaml
issues:
  - {plan: "17-19 (17-gate-static.sh)", dimension: context_compliance, severity: blocker, required_property: "Ruling 13 (corrected) and 14: iam's owner-test edit gate-checked to its one test", description: "The gate checks iam-human-selectors.integration.test.ts only by name; an edit outside its owner test passes (dry run exit 0); only 17-05's verify checks the scope", fix_hint: "Before the base, add an IAM_OWNER_TEST_SCOPE check in 17-05's form (the rest of the file, CR stripped and the owner test's sed range deleted, equals the base's; the test is present with OWNER_IS_ASSIGNED_ANALYST, runManualProtection and selector-protected-owner); name it in 17-19 :108, :217, :221-222 and VALIDATION :40, :190; fix gate-dryrun.sh's positive case; the wrapper is unchanged"}
  - {plan: "17-19", dimension: verification_derivation, severity: warning, required_property: "must_haves and verification state what the gate proves", description: "Truth :28 omits lms-domain-development-people, LMS_PEOPLE_COUNT_SCOPE and the iam/lms path check; <verification> :250 names only LMS_COUNT_SCOPE and is missing a comma", fix_hint: "Restate both from :108's list"}
  - {plan: "17-19", dimension: key_links_planned, severity: warning, required_property: "M8: the header's anchors are current", description: ":86 cites requests.ts:36, :46 (now :39, :49) and says no createDraftRequest exists (it does, at :103)", fix_hint: "Write :39, :49; note createDraftRequest exists and is unused"}
  - {plan: "17-18", dimension: key_links_planned, severity: warning, required_property: "M8: anchors at the base", description: ":110 cites navigation-and-home.spec.ts:365, :529; at the base (after 4fcf5a6d) they are :373, :537", fix_hint: "Restate as :373, :537"}
  - {plan: "17-18", dimension: cross_plan_data_contracts, severity: info, required_property: "The executor knows which client-only bounds the boundary modes reject", description: "R2D-I2 still open: the five contract-unbounded fields are not named", fix_hint: "Name them"}
  - {plan: "phase-executor-rules.md", dimension: claude_md_compliance, severity: info, required_property: "The rules agree with the plans' hard rules", description: ":64 omits ?? example-risk-assessment-questions/ from the allowed git status items; :41 says a full Playwright run takes about 32 minutes, the plans say about 34", fix_hint: "Align both"}
  - {plan: "17-gate-static.sh", dimension: dependency_correctness, severity: info, required_property: "The frozen gate matches the pilot's ruling on decision 18", description: "The script hard-codes decision 18's recommendation; a different ruling after the base needs a re-check and a new base", fix_hint: "Record the decision 18 ruling before PHASE_17_BASE"}
  - {plan: "17-gate-static.sh", dimension: context_compliance, severity: info, required_property: "Other workstreams' realm consumers unchanged", description: "docker/showcase/** (demo) is unprotected; an edit passes the gate; no plan touches it", fix_hint: "Optional: add docker/showcase to the git diff --quiet line"}
```
