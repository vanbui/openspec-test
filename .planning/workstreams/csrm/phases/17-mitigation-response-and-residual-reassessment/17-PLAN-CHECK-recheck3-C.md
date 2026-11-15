# Phase 17 plan check, re-check round 3, lane C

**Lane:** C. **Plans:** 17-11, 17-12, 17-13, 17-14. **HEAD:** `22b87a55` (code = `a3695eb9` plus the j9v spec edit). **Date:** 2026-11-06. Read-only; the only dry run was in a throwaway clone at `$S/rc3C/sim`.

**Verdict: ISSUES FOUND. 3 BLOCKER, 1 WARNING, 1 INFO.** All three blockers have one cause, an lms-owned test that compares the working-tree specification with `HEAD`. Each fix is to the order of steps only. No lms test is edited.

## Probes

- `verify plan-structure`: all four plans are valid, with 0 errors and 0 warnings. Task counts are 3, 3, 3 and 4.
- `frontmatter validate --schema plan`: all four are valid, with nothing missing.
- `extract-automated.cjs` gives 13 lane C commands. `/bin/bash -n` passes 13 of 13.
- `portability-probe.sh` over the 13 commands: 0 in every class (B4, GNU, WC-l, WIN, ZSH).
- Every command opens with the M1 preamble. No command reads `netstat`, uses `sed -i` or uses a bound above 255.
- The acceptance-criteria commands I read (17-11 Task 3: the bearer `node -e` and the lms-count diff) are POSIX. They use `grep -E`, `tr -d '\r'` and `printf`. M6 holds: the base is read anchored, checked with `test -n` and `git cat-file -e`, and always quoted as `"$BASE"`. They are run under bash per decision 19, which is pending.

## Round-2 findings

- **R2C-I1** (17-14's stale comments): resolved. 17-14 :132 handles `risk-proposal-envelope.ts:6`, :27 and the test's :14-17 and :181 in Task 1.
- **R2C-I2** (an `AssessmentId` `$ref` check): still optional. The prose and the "no `parameters` key" delta criterion are unchanged, and the plans cite `#/components/parameters/AssessmentId` (2 hits each in 17-11, 17-13 and 17-14). This is not re-raised.
- **R2B-W2 follow-on** (ownership scan):
  - **17-11 holds.** :116 derives the caller's parts through `participationOf` and `mayRespondOn`, and the person set and order through 17-07's `participantsOf`. It forbids a `.requestorId` or requestor `documentId` compare. Tasks 1 and 2 run `released-read-ownership-scan.unit.test.js` by file, before Task 3's full suite.
  - **17-13 holds.** :118 says the same for `response-decisions.ts` and `round-responses.ts`. Tasks 1 and 2 run the scan, and :195 and :227 make it acceptance criteria.
  - **New: 17-12 also edits two scanned files.** These are `response-rounds.ts` and `round-responses.ts`. Its Tasks 1 and 2 do not run the scan, and it never names `participantsOf` as the source of `NotificationEvent.participants`. See R3C-W1.
  - **17-14** edits only the route, handler and constant under `csrm-assessment` (:133). Its `OWN_REQUEST` reuses Phase 16's check. The scan runs in Task 4's full suite, which is acceptable.

## Delta check

- **Boot steps.** None of the four plans touches `apps/backend/src/index.ts`, a job registry or a boot step.
  - 17-14's new operation sits on Phase 15's process-local `createProposalJobRegistry` under the key `residual:{assessmentId}`, not on `idambox-job` (17-14 :106-130).
  - `ai-run-boot.unit.test.ts` mocks only the job, role and lms steps (:32-42). It pins no AI-run operation. `keycloak-provisioning.unit.test.ts` is unaffected for the same reason.
- **17-14's restated base reference.** `git diff --quiet 861b3010 a3695eb9 -- docs/references/specification.json` and the same diff `a3695eb9..HEAD` are both clean. All five `after` siblings match at HEAD: AiRun after AiRunResponse, AiRunContextSummary after AiRun, RiskProposalJob after RiskProposalJobResponse, RiskAiRunFacts after RiskAiOpenByRisk, RiskAiProposalItem after RiskAiDecisionFacts.
- **lms counts and ruling 15.** At HEAD, `lms-transport-identity.unit.test.ts:160` is `settings, 114` and :165 is the served count `132`.
  - 17-11 Task 3 raises both by exactly 4. Its four routes are in `routes/csrm-assessment.ts`, which is in 02-07's twenty files. That file uses the double-quoted literal 15 of 15 times, so each route adds exactly one match.
  - 17-13 Task 3 raises both by 1, with its route in `csrm-assessment.ts`.
  - 17-14 Task 4 raises both by 1, with its route in `routes/risk-proposals.ts`, which is in the twenty files.
  - 17-12 adds no route.
  - Each raise is relative ("from the value the file holds"), so the counts never fall below the base. Each plan's acceptance criterion allows only the two assertion lines to change since `"$BASE"`.
- **Other lms and iam pins.** I grepped `apps/backend/tests/lms-*.ts` and `iam-*.ts` for the notification kinds, `AiRunOperation`, history sources and `sourceKind`. Nothing matches, apart from `lms-benchmark.unit.test.ts:418-460`, which is self-contained (`/app/notifications` record fixtures).
  - `iam-human-selectors.integration.test.ts:132-136` covers the existing control-implementation POST and PATCH, which 17-13 leaves alone.
  - `lms-domain-model.unit.test.ts:19` pins a JDL line, and no plan edits the JDL.
  - **`lms-transport-contract.unit.test.ts` (lms 02-07, `42db2505`, predates `861b3010`) does pin something these plans change.** See R3C-B1 to B3.

## New findings

**R3C-B1 / B2 / B3 (17-11 Task 3, 17-13 Task 3, 17-14 Task 4): the full Strapi suite fails on a correct implementation if it runs before the contract commit.**
- Required property: a verify passes on a correct implementation, and the plan's own step order produces that.
- Evidence:
  - `lms-transport-contract.unit.test.ts` :15 loads `git show HEAD:docs/references/specification.json` as its baseline.
  - Its test "SCIM scheme and complete operations stay identical to the committed contract" asserts `assert.deepEqual(Object.keys(specification.paths), Object.keys(baseline.paths))`.
  - It is in `pnpm --dir apps/backend test`, which runs `.tmp/tests-dist/tests/*.test.js`.
  - Each of the three tasks adds new path keys: 17-11 adds `/v1/risk_assessments/{assessmentId}/my_response` and `.../my_response/submit`, 17-13 adds `.../response_decisions`, and 17-14 adds `.../residual_reassessments`.
  - Each GREEN step says to run "... lms's test file and the full Strapi suite" and only then "Commit as `feat(...)`" (17-11 :247, 17-13 :253, 17-14 :294).
  - Run on the uncommitted tree, the test fails. Run after the commit, it passes.
  - No Phase 17 plan, the executor rules or VALIDATION names `lms-transport-contract` (grep: 0 hits).
- Dry run (`$S/rc3C/sim`, `$S/rc3C/keys.cjs`, which reproduces the assertion):
  - clean tree: `KEYS_EQUAL`;
  - after adding the `my_response` path to the working-tree spec: `KEYS_DIFFER`;
  - after `git commit`: `KEYS_EQUAL`.
- Ruling 13 forbids editing this lms-owned test, so the fix is ordering only.
- Minimal fix, in each of the three GREEN steps: "Commit the contract change (`feat(...)`) before running the full Strapi suite; run the verify on the committed tree (only the ledger dirty, M2)". Also add one sentence to "Pins of what this plan widens": `lms-transport-contract.unit.test.ts` compares path keys with `HEAD` and is green only after the commit.
- Cross-lane: every other Phase 17 plan that adds a specification path and runs the suite before its commit has the same exposure. Lanes A, B and D should check theirs.

**R3C-W1 (17-12 Tasks 1 and 2): two files in the scan's scope are edited without the scan or a named participant source.**
- Required property: per R2B-W2, a plan writing under `src/api/csrm-assessment` derives participants through the participation module and runs the scan early.
- Evidence:
  - Task 1 edits `response-rounds.ts` (:164) and Task 2 edits `round-responses.ts` (:196), and both files are under the scan's `SCANNED_DIRECTORIES`.
  - Their runs leave out `released-read-ownership-scan.unit.test.js`.
  - `NotificationEvent.participants` (:109) has no stated source. The natural hand-written form, a filter on the requestor's `documentId`, matches predicate 2 or 3.
  - Task 3's full suite still catches it, so a wrong implementation cannot reach the phase end. That is why this is a warning.
- Minimal fix:
  - In Task 1's GREEN, add: "`participants` is 17-09's `participantsOf(facts)` order mapped to parts, never a requestor compare".
  - Add `.tmp/tests-dist/tests/released-read-ownership-scan.unit.test.js` to the `node --test` lists of Tasks 1 and 2.

**R3C-I1 (17-14): the file count differs from ruling 11's text.**
- Ruling 11 approves "27 files". 17-14 :106 lists 31 and explains the four additions.
- The pilot should confirm that 31 is within the ruling, or amend its text.

```yaml
issues:
  - plan: "17-11"
    dimension: verification_derivation
    severity: blocker
    required_property: "Task 3's full-suite run passes on a correct implementation in the plan's step order"
    description: "lms-transport-contract.unit.test.ts asserts Object.keys(spec.paths) equals HEAD's; GREEN (:247) runs the full suite before the feat commit while adding /my_response and /my_response/submit, so the suite fails pre-commit (dry run: KEYS_DIFFER, then KEYS_EQUAL after commit)"
    fix_hint: "Commit the contract change before the full suite and verify; name the lms test in 'Pins of what this plan widens' as green only after the commit; never edit it (ruling 13)"
  - plan: "17-13"
    dimension: verification_derivation
    severity: blocker
    required_property: "Task 3's full-suite run passes on a correct implementation in the plan's step order"
    description: "Same lms-transport-contract path-key check; GREEN (:253) adds /response_decisions and runs the suite before committing"
    fix_hint: "Same ordering fix and sentence"
  - plan: "17-14"
    dimension: verification_derivation
    severity: blocker
    required_property: "Task 4's full-suite run passes on a correct implementation in the plan's step order"
    description: "Same lms-transport-contract path-key check; GREEN (:294) adds /residual_reassessments and runs the suite before committing"
    fix_hint: "Same ordering fix and sentence"
  - plan: "17-12"
    dimension: key_links_planned
    severity: warning
    required_property: "Code under src/api/csrm-assessment derives participants via the participation module and runs the ownership scan early (R2B-W2)"
    description: "Tasks 1-2 edit response-rounds.ts and round-responses.ts, name no source for NotificationEvent.participants, and omit released-read-ownership-scan from their runs; only Task 3's full suite catches a hand-written requestor compare"
    fix_hint: "State participants come from 17-09/17-07 participantsOf(facts) mapped to parts; add released-read-ownership-scan.unit.test.js to Tasks 1 and 2 node --test lists"
  - plan: "17-14"
    dimension: scope_sanity
    severity: info
    required_property: "Plan scope matches the pilot's ruling text"
    description: "Ruling 11 approves 27 files; 17-14 now lists 31 (:106, explained)"
    fix_hint: "Pilot confirms 31 under ruling 11 or amends its wording"
```
