# Phase 17 plan check, iteration 2, re-check round 2: lane A (17-01 to 17-05)

- **Lane:** A (re-check round 2), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-01, 17-02, 17-03, 17-04, 17-05 (round 2 changed 17-01, 17-03 and 17-05)
- **HEAD:** `ee08dc69` (code at `861b3010`)
- **Date:** 2026-10-26
- **Verdict: ISSUES FOUND, advisory only: 0 blockers, 0 warnings, 3 info.** Every round-1 finding against lane A is resolved. RA-B1's fix is proven by a dry run: the edit passes, and every wider edit fails. No round-2 edit broke a verify.

## 1. Probes (`--ws csrm`)

- `verify plan-structure`: 17-01 to 17-05 are valid, with 0 errors and 0 warnings (tasks 3, 2, 3, 3, 3).
- `frontmatter validate --schema plan`: all five are valid.
- `check verify-failure-directions 17`: ok, 57 commands, all `ok/none`.
- `check verify-command-paths 17`: not_applicable.
- `bash -n`: all 13 lane-A `<automated>` commands pass. They were re-extracted to `$S/rc2A/auto/`.
  - Compared byte for byte with round 1's extraction (`$S/recheckA/auto/`), only 17-01-1, 17-03-3 and 17-05-2 changed, which are exactly the three that round 2 meant to change.
- Hygiene of the changed commands:
  - no `! grep`;
  - no `grep -F` combined with `-i`;
  - git output is captured before it is tested (`OLDF="$(git show ...)"`).
- Markers: `ProgramData`, `e7d0620` and `Written ahead` occur 0 times in 17-01, 17-03 and 17-05.
- Line endings: 339, 301 and 302 lines all end in CR; no line is LF-only.
- 17-05's `files_modified` count is 26, which matches its restated scope note.

## 2. Resolution of round-1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| RA-B1 (iam's owner test) | RESOLVED, pending the pilot's decision 14 | See section 3.1. 17-05:113 (D-20 row), :121 (recorded decision), :153 (hard rule), Task 2 `<files>`, `<behavior>`, RED action, verify, `fails_when` and acceptance (:207-234). 17-01:144 restates position (2) as the disclosed edit, citing the 19.1-04 precedent and the alternative. "stays green unchanged" now applies only under (1). 17-01 Task 1's R2 token loop requires `OWNER_IS_ASSIGNED_ANALYST` and `lms-role-migration.integration.test.ts`. |
| RA-W1 (`components.parameters`) | RESOLVED | See section 3.2. 17-03:122-126 and :262-263. Each of 17-05, 17-09, 17-11, 17-13 and 17-14 adds no component parameter. |
| RA-W2 (row 17-05-02) | RESOLVED | The row reads "the assigned analyst refused as risk owner on both paths ... with `treatmentOwner` and `controlOwner` through `isEligiblePerson`". Its command cell matches the new verify. |
| RC-W1 (Phase 12 amendment) | RESOLVED | 17-01-1 has a block, scoped to the section from `## Phase 17 amendment (` to the end of `docs/contract-gaps/phase-12-ai-run-record-and-provenance.md`, that requires all six tokens: `residual-reassessment`, `AI_RUN_OPERATIONS`, `RISK_PROPOSAL_OPERATIONS`, `RISK_PROPOSAL_ADJUSTMENT_CODES`, `residual-above-inherent-dropped` and `plannedControlsCounted`. The doc exists and has no `Phase 17 amendment` today, so the block cannot pass vacuously. The anchors hold at HEAD: `ai-run-record.ts:11`, `risk-proposal-envelope.ts:22` and `:27`, where `:26` reads "The thirteen approved adjustment codes". |
| RC-I1 (wording) | RESOLVED | 17-01:146 cites `notification-kinds.ts:174-179`, which is `"change-assignee": { ... }` at HEAD, lines 174 to 179. It says "`#participants` is `response-submitted`'s analyst-page anchor, not a risk-owner destination"; the risk-owner destination is `#your-response`. |
| RA-I1 (`PHASE_17_BASE=` line) | OPEN (worker's task, unchanged) | `17-PLAN-CHECK.md` still has no `^PHASE_17_BASE=` line. It is carried as R2A-I1. |
| RA-I2 | No change needed | - |
| RA-I3 (`after` drift) | RESOLVED | 17-03-3 has a loop that reads the base specification through `git show "$BASE"`. It is dry-run in section 4.2. |

## 3. The points to prove

### 3.1 RA-B1: iam's file under Phase 17's rules

I read iam's file in full (172 lines; the tests run in order within the file, sharing module state).

**The other six tests stay green with the planned edit:**

- **Test 1 (:72-80), the search.** It runs before test 4 creates `Selector 22 Protected Owner`, so its count of 20 and its last row `Selector 20 Human` hold. 17-04's search rules were checked in round 1.
- **Tests 2 and 3 (:82-114).** Neither is touched. Test 3 searches `Boundary`.
- **Test 5 (:130-140), `controlOwner: protectedId` gets 200.** `controlOwner` gets no assigned-analyst check (17-05:120).
- **Test 6 (:142-155), the information-system owner.** This path is outside Phase 17.
- **Test 7 (:157-172).** `?search=Selector%2000%20Service` still matches nothing, because the new display name does not contain that substring. The labels and `resolvePeople` calls use `serviceId` and `protectedId` only.

**The edited test proves value 1** (17-05:121 and :219):
- `riskOwner: protectedId` gets 409 `OWNER_IS_ASSIGNED_ANALYST`, with `getRisk` unchanged.
- A protected human who is not the analyst gets 200. That person is created inside the test, the way `before` (:32-38) creates `protectedId`: an active Security Analyst, then `runManualProtection`.
- `ordinaryId` gets 200.
- For `treatmentOwner`, `protectedId` keeps its 200.
- The registered-service 400 and its message come first.

**The new user is eligible.** The new user is active and not an agent-role holder, so `isEligiblePerson` accepts them. D-20 admits analysts. The assessment is in draft with no open round, so the editable guard admits the PATCH.

**Dry run of the region check** (`$S/rc2A/`): a throwaway git repository, with base = iam's file at HEAD (CRLF). The written edit is in `$S/rc2A/t4.txt`. I ran the verify's prefix exactly as extracted, from the base read up to the token loop. Exit codes:

| Case | Exit |
| --- | --- |
| Correct edit, CRLF | 0 |
| Correct edit, LF | 0 |
| File unchanged | 1 |
| Edit plus a change in test 1 | 1 |
| Test retitled | 1 |
| Line added in `before` | 1 |
| A new top-level test before test 4 | 1 |
| An early closing line with a smuggled test inside the region | 1 |
| No `OWNER_IS_ASSIGNED_ANALYST` | 1 |
| No `selector-protected-owner` | 1 |
| Bad base | 128 |

**17-01's participant-read position (2)** (17-01:144) states the break (:91 with :116-128), the disclosed edit, the 19.1-04 precedent (lms's `lms-role-migration.integration.test.ts`, 2026-10-24) and the alternative. It says "green unchanged" only under (1).

**No other check conflicts with the edit.** No other plan's `<automated>`, and not `$S/17-19-gate.sh`, asserts that iam's file is unchanged. 17-04-1 only runs it, before the refusal exists.

### 3.2 RA-W1: `parameters` in the delta

**17-03 declares, checks and strips `parameters`:**
- It declares `parameters` (:122).
- `phase17DeltaMissing` checks every listed parameter (:124).
- `withoutPhase17Specification` removes the delta's "paths, schemas, parameters and responses" by key (:126).
- Task 3's acceptance holds `.parameters` at `[]` (:262-263).

**No contract plan adds a component parameter:**
- **17-05:** reuses `#/components/parameters/AssessmentId`.
- **17-09:** both operations reuse `AssessmentId`, and `{roundNumber}` is inline. Its acceptance has a `PARAMETERS_FAIL` check.
- **17-11:** all four operations take `AssessmentId`, so it has no `parameters` key.
- **17-13:** takes `AssessmentId`, so it has no `parameters` key.
- **17-14:** takes `AssessmentId`, so it has no `parameters` key.
- **17-08 and 17-10:** both modify existing `my_*` paths, whose query parameters are already inline at HEAD.
- `components.parameters` at HEAD holds 7 keys, `AssessmentId` among them. The released export's path already uses the `$ref`-plus-inline form.

### 3.3 RC-W1, RC-I1 and RA-I3

See the table in section 2 and the dry run in section 4.2.

### 3.4 No regression

- Only the three intended commands changed.
- `bash -n` passes on all of them.
- The changed acceptance checks were dry-run: section 3.1 and section 4.2.
- 17-01-1's Phase 12 block cannot pass vacuously (section 2, RC-W1).
- The 17-VALIDATION rows 17-01-01, 17-03-03, 17-05-02 and 17-05-03 carry round 2's tokens. They contain `lms-role-migration` and `plannedControlsCounted`, `AFTER_DRIFT` and `parameters`, the new region check, and `AssessmentId` respectively. The requirement-map row at :84 restates iam's position.

## 4. Dry runs (in `$S/rc2A/`; the repository is untouched)

### 4.1 17-05 Task 2's region check

See section 3.1.

### 4.2 17-03 Task 3's fixture check

I took the `node -e` body from 17-03-3 and ran it with `$BASE` set to a throwaway commit holding today's specification and catalogue. Results:

| Fixture | Exit and output |
| --- | --- |
| The plan's two entries | 0 |
| Plus a `~1`-escaped path entry (`/v1/users` after `/v1/controls`) | 0 |
| Plus a first key with `after: null` | 0 |
| Wrong `after` | 1, `AFTER_DRIFT ...AssessmentWorkflowErrorResponse` |
| `null` on a key that is not first | 1, `AFTER_DRIFT ...QuestionnaireWorkflowErrorResponse` |
| Wrong `after` on a path | 1, `AFTER_DRIFT /paths/~1v1~1users` |
| `after` omitted on a first key | 1, `AFTER_DRIFT` |
| Wrong `before` | 1, `BEFORE_DRIFT` |

## 5. New findings (info only)

- **R2A-I1 (17-01, 17-02, 17-03 to 17-05; the worker).** This carries RA-I1 forward. `PHASE_17_BASE=` is still absent from `17-PLAN-CHECK.md`. The 17-01 verifies, and 17-02 Task 2's verify, exit 1 until it is recorded after the last plan-check commit.
- **R2A-I2 (17-01:144, 17-05:113, :121 and :153; the worker).** The plans cite "17-PLAN-CHECK.md iteration 2, decision 14". That file's "Decisions for the pilot's ruling (iteration 2)" list still ends at 13. The worker should add decision 14 so the pilot rules on the edit (or the alternative) before 17-05 executes.
- **R2A-I3 (17-05 Task 2 verify).** The token loop's `treatmentOwner` and `protectedId` are already in the base test, so those two checks pass trivially. The behaviour itself is proven by the node test run, which asserts the 409 and the 200s. This is acceptable as is. Optionally, the loop could also require a token tying the new id to riskOwner.

```yaml
issues:
  - {plan: "17-01,17-02,17-03,17-04,17-05", dimension: dependency_correctness, severity: info, required_property: "The base line exists before wave 1", description: "17-PLAN-CHECK.md has no PHASE_17_BASE= line yet", fix_hint: "Worker records it after the last plan-check commit"}
  - {plan: "17-01,17-05", dimension: context_compliance, severity: info, required_property: "Every pilot decision a plan cites exists in the decision list", description: "Plans cite iteration-2 decision 14; 17-PLAN-CHECK.md lists 1 to 13", fix_hint: "Worker adds decision 14 (iam's owner-test edit, or the alternative)"}
  - {plan: "17-05", dimension: verify_command_sanity, severity: info, required_property: "Static tokens distinguish the edited test from the base", description: "treatmentOwner and protectedId already exist in the base test; the node test run carries the proof", fix_hint: "Optional: no change needed"}
```

## 6. What holds

- RA-B1's fix keeps D-20 (locked) exactly.
- iam's file changes in one test only, and the verify enforces that.
- The 17-04 to 17-05 order is consistent: 17-04 runs iam's file unchanged, before the refusal exists.
- The `parameters` rule is uniform across the five contract plans.
- No locked decision changed, no lms fixed input is in lane A's files, and no CSS file was added.
