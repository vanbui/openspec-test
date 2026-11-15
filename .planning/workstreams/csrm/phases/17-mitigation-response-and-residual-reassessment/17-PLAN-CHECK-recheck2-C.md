# Phase 17 plan check, iteration 2, re-check round 2: lane C (17-11 to 17-14)

**Lane:** C (re-check, round 2). **Plans:** 17-11, 17-12, 17-13 (value 2 only), 17-14. **HEAD:** `ee08dc69` (code still `861b3010`; `git diff --stat 861b3010 HEAD -- apps` is empty). **Date:** 2026-10-26. Read-only check; the only dry runs used a throwaway copy in `$S/rc2C-r2`.

**Verdict: ISSUES FOUND (advisory only). 0 BLOCKER, 0 WARNING, 2 INFO.** Every round-1 lane C finding is resolved, and round 2 introduced no regression. No revision is required.

## 1. Deterministic probes (`--ws csrm`)

- **`verify plan-structure`:** all four plans valid, 0 errors, 0 warnings; tasks 3, 3, 3, 4.
- **`frontmatter validate --schema plan`:** all four valid, nothing missing or invalid.
- **`bash -n`:** I re-extracted the 13 lane `<automated>` commands to `$S/17-auto-rc2C-r2/`, and all pass. Compared with round 1 (`$S/17-auto-rcC/`), only `17-14-1.sh` changed. The one difference adds `.tmp/tests-dist/tests/risk-proposal-envelope.unit.test.js` to the node run.
- **`check verify-failure-directions 17`:** ok (57 commands, 0 issues).
- **`check verify-command-paths 17`:** not_applicable.
- **Output path:** `tests/tsconfig.json` (outDir `../.tmp/tests-dist`, rootDir `..`, includes `./**/*.test.ts`) emits the added file at exactly that path.
- **Estimate:** `estimate-check --tokens 185000 --calibrated` gives 1.85 times the 100000 budget. This is already covered by decision 11 (worker decision, pending the pilot), so it is not raised again.
- **Size:** `files_modified` for 17-14 counts 30, matching the restated scope note ("30 files").

## 2. Resolution of the round-1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| RC-B1 (envelope pin) | RESOLVED | The test file is at 17-14 frontmatter :34 and in Task 1 `<files>` (:173). Read-first (:178), behaviour (:186), RED (:189), quick run (:194), acceptance (:200) and artifacts (:167) all cite it. The plan's values match the test exactly; see the RC-B1 proof below. |
| RC-W1 (17-01 Phase 12 amendment) | RESOLVED (lane A) | 17-01 :33, :145 and :228 name `residual-reassessment` in `AI_RUN_OPERATIONS` and `RISK_PROPOSAL_OPERATIONS`, the fourteenth code `residual-above-inherent-dropped`, and `plannedControlsCounted` "on each residual proposal item". Task 1's verify (:237) loops over exactly those six tokens inside the Phase 12 `## Phase 17 amendment (` section, and its `fails_when` (:238) names them. This matches 17-14 :125 and :127, where the item field is on `RiskAiProposalItem` and the code is on `RiskAiRunFacts.adjustments`. |
| RC-I1 (17-01 wording) | RESOLVED (lane A) | 17-01 :146 now cites `notification-kinds.ts:174-179`. It attributes `#participants` to `response-submitted`'s analyst page and says it is "not a risk-owner destination". |
| RC-I2 (decision 10 reach) | No change asked | Still the pilot's to weigh under decision 10. |
| RC-I3 (rounds read) | RESOLVED | 17-11 :112 now reads "The rounds read admits human Security Analysts (decided from the same fixed analyst read) and participants; everyone else gets 404". A parenthesis follows: the service identity and a caller with no identity are refused 403 by the policy first. This matches the matrix (analyst 200, other 404, serviceAgent 403, noIdentity 403). VALIDATION row 17-11-02 (:164) carries the same wording. |
| RC-I4 (`PHASE_17_BASE`) | Unchanged, expected | Recorded by the worker at the end of the check. |
| RC-I5 (the two unions) | RESOLVED | 17-12 :113 names `NotificationAct` at `notification-kinds.ts:128` and `NotificationReversal` at :151, quoting today's members exactly. I confirmed each line holds that union at HEAD. It also cites `satisfies Record<NotificationAct, NotificationActingRead>` (:148) and `satisfies Record<NotificationReversal, NotificationReversalRead>` (:194), both confirmed at HEAD. Task placement matches the reads: `open-response-round` in Task 1; `submit-response` and `close-response-round` in Task 2. |
| RA-W1 / value 2 (parameters) | RESOLVED | See the value 2 proof below. |

## 3. Proofs

### RC-B1: the pin and the acceptance check

**What the test asserts today.** I read `apps/backend/tests/risk-proposal-envelope.unit.test.ts` in full (259 lines, LF). The test "the envelope's closed lists are the amendment's" (:115-135) makes these assertions:
- the operations equal `["risk-suggestions","risk-rewrite"]` (:117);
- the 13 codes, in order, ending `"no-change",` (:119-133);
- the length is 13 (:134).

**No other test in the file blocks the change.** The malformed list uses `operation: "assessment-draft"` (:182) and a rewrite with `operation: "risk-suggestions"` (:183). Neither is `residual-reassessment`, so widening the operations list leaves those cases refused. The plan says the title and the other tests stay unchanged (:125).

**The plan's three values are exactly what a correct implementation needs.** 17-14 :125 places `residual-above-inherent-dropped` last, after `no-change`.

**The acceptance check (:200), dry-run.** I ran `$S/17-rc2C-accept.sh` (byte-equal to :200) in my own copy `$S/rc2C-r2`:

| Case | Exit |
| --- | --- |
| Today's file | 1 |
| Correctly updated pin | 0 |
| Count left at 13 | 1 |
| New code placed before `no-change` | 1 |
| Operations not widened | 1 |
| Whole pin test deleted | 1 |
| File missing | 1 |

**The anchor matches one place only.** The `grep -A1 -F` on the `"no-change",` literal also matches :151 (the no-change envelope's adjustment). Its next line holds no new code, so that match cannot produce a false pass.

**No other pin exists.** I grepped `apps/backend/src`, `apps/backend/tests`, `apps/csrm/src`, `apps/csrm/tests` and `apps/csrm/e2e` for `RISK_PROPOSAL_OPERATIONS`, `RISK_PROPOSAL_ADJUSTMENT_CODES`, `RISK_AI_ADJUSTMENT_CODES` and `RISK_PROPOSAL_RUN_OPERATIONS`. The only test hits are the envelope unit test (:6, :7, :117, :119, :134). The other hits are source lists that 17-14 already widens:
- `assessment-context-loader.ts:330`
- `risk-proposal-workflow.ts:105`
- `risk-proposals-read.ts:39`
- `ai-run-record.ts:123`
- `risk-curation-domain.ts:89`, used by `risk-curation-schema.ts:139`

The web side:
- **Web tests.** None references `RISK_AI_ADJUSTMENT_CODES` or an adjustment-code list (the risk-curation tests use single codes, e.g. `risk-curation-domain.test.ts:205-206`).
- **`LEFT_OUT_LINES`** (`risk-curation-domain.ts:502`) is a `Partial<Record<RiskAiAdjustmentCode,string>>`, so the new code forces no entry and no `tsc` failure.
- **`RiskAiOperation`** (`:61`) is a plain union, already in 17-14 :130.
- **`schema.d.ts:3140`** is generated by `api:check`.

### RC-I3 and RC-I5 against the code

Both checked at HEAD, as shown in the table above:
- `notification-kinds.ts:128` is the two-member `NotificationAct` (`"submit-questionnaire" | "persist-assessment-draft"`).
- `:151` is the three-member `NotificationReversal`.
- `:148` and `:194` are the two `satisfies` lines.

The wording in 17-11 and 17-12 matches.

### Value 2: `#/components/parameters/AssessmentId`

**The parameter at HEAD.** `components.parameters.AssessmentId` exists (`assessmentId`, in path, required, string, minLength 1). The other component parameters are `AssessmentRequestId`, `QuestionId`, `QuestionnaireId`, `AssessmentDraftJobId`, `RiskId` and `ControlImplementationId`. Five paths reference `AssessmentId` today. The two analogs the plans cite use it at the operation level:
- `GET` and `PATCH /v1/risk_assessments/{assessmentId}` both take a one-element list with the `$ref`;
- `POST /v1/risk_assessments/{assessmentId}/ai_proposal_decisions` takes the same.

**Each plan's paths take only `{assessmentId}`, so one `$ref` covers them:**
- 17-11 (:114): `/response_rounds`, `/my_response`, `/my_response/submit`.
- 17-13 (:117): `/response_decisions`.
- 17-14 (:127): `/residual_reassessments`.

**The rounds GET.** 17-11's rounds GET sits on 17-09's `/response_rounds`. 17-09 also places `AssessmentId` at the operation level (its node check at :269 reads each operation's `parameters`). So 17-11's operation-level `$ref` on its own GET is consistent.

**The delta key name.** It is exactly `parameters` in 17-03 :122, :123, :126 and :263, which matches the three plans' "no `parameters` key". VALIDATION rows 17-11-03 (:165), 17-13-03 (:171) and 17-14-04 (:175) carry the wording.

### 17-01's Phase 12 and 19.1 amendments against 17-12 and 17-14

- **Phase 12.** The amendment is as RC-W1 above, token-checked in its section.
- **Phase 19.1** (:146, :232; verify loop: `change-assignee`, `CSRM_ASSESSMENT_OPERATIONS.findOne`, `actor-round`, `risk-owner`, `#your-response`, `/app/review/assessments/`, `open-response-round`, `notifications-domain.ts`, `Notification.destination`, `NotificationKind`, `PHASE19_1_CONTRACT_DELTA`). It still says what 17-12 builds, including:
  - the read before `notify`;
  - the third `readableQuery` branch;
  - `response-submitted`'s `#participants` analyst anchor;
  - the decision-10 destination.

  Nothing in 17-12 changed except RC-I5's sentence.

### No round-2 edit broke a round-1 verify

- **Size of the edits** (`git diff --stat 7ff28aa8 HEAD`): 17-11 8 lines, 17-12 2, 17-13 6, 17-14 35.
- **What the extracted commands show.** Only `17-14-1.sh` changed, and only by the one added file, which `tsc -p tests/tsconfig.json` emits before the run. 17-11, 17-12 and 17-13 changed prose and acceptance wording only.
- **The other round-1 checks.** The 17-14 before-image check and the count greps (`45`/`46 + insightOperations.size`) are byte-unchanged.

## 4. New findings

### INFO

- **R2C-I1 (17-14 Task 1; optional).**
  - Required property: comments describing a closed list match the list.
  - Evidence: after the change, three comments go stale:
    - the envelope module's header on "the two Risk operations";
    - the test header at :14-17, "the two risk operations";
    - the malformed detail at :181, "Not one of the thirteen.".

    They break nothing, and the rev2-C return already reports them to the worker.
  - Example fix: one clause in Task 1's action updating them.
- **R2C-I2 (17-11, 17-13, 17-14; optional).**
  - Required property: the value-2 claim is machine-checked where 17-09 checks it.
  - Evidence: 17-09 :269 has a node check that its operations reuse `AssessmentId`. The three lane C plans state the reuse in prose and in the delta acceptance ("no `parameters` key"), which 17-03's `phase17DeltaMissing` partly backs, but they do not check that each new operation carries the `$ref`. An inline `assessmentId` would still satisfy value 2's rule ("reuse … or inline"), so this cannot cause a wrong result.
  - Example fix: reuse 17-09's node one-liner in each contract task's acceptance.

```yaml
issues:
  - plan: "17-14"
    dimension: task_completeness
    severity: info
    required_property: "Comments describing a closed list match the list after it widens"
    description: "Envelope module header and risk-proposal-envelope.unit.test.ts :14-17 and :181 still say two operations / thirteen codes after Task 1"
    fix_hint: "Name the three comments in Task 1's action"
  - plan: "17-11, 17-13, 17-14"
    dimension: verification_derivation
    severity: info
    required_property: "The value-2 parameter reuse is checked mechanically, as 17-09 does"
    description: "Only 17-09 (:269) checks that its operations carry #/components/parameters/AssessmentId; the lane C plans assert it in prose and in the delta acceptance"
    fix_hint: "Reuse 17-09's node check in each contract task's acceptance"
```

## 5. What holds

- RC-B1's pin, the acceptance check and the quick run are correct. They are proved by mutation, and the round-2 changes leave no other pin open in the backend or the web.
- RC-I3's and RC-I5's sentences match `notification-kinds.ts:128`, `:148`, `:151` and `:194`, and the matrix.
- Every lane C path reuses `#/components/parameters/AssessmentId` the way HEAD's analogs do, and the delta key is `parameters` in every plan.
- 17-01's Phase 12 and 19.1 amendments say what 17-12 and 17-14 build, and token-check it.
- The VALIDATION rows 17-11-02, 17-11-03, 17-13-03, 17-14-01 and 17-14-04 match the plans' commands and behaviours. The 17-14-01 quick-run column lists the four files of the new `<automated>`.

Advisory only. No revision is required.
