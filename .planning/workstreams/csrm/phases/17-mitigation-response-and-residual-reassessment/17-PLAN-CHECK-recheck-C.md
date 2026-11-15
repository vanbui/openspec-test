# Phase 17 plan check, iteration 2, re-check round 1: lane C (17-11 to 17-14)

**Lane:** C (re-check). **Plans:** 17-11, 17-12, 17-13, 17-14. **HEAD:** `8efb6ac8` (the code is still `861b3010`; the commits since then change only `.planning/`). **Date:** 2026-10-26. This was a read-only check: no suite, build or server was run. The dry runs used only a throwaway git repository in `$S`.

**Verdict: ISSUES FOUND. 1 BLOCKER, 1 WARNING, 5 INFO.**

- The revision resolves every finding the iteration-2 check raised against these plans.
- It introduces one blocker. 17-14 widens two closed lists that a unit test pins, and the plan does not list that test.

## 1. Deterministic probes (`--ws csrm`)

- **`verify plan-structure`:** all four plans are valid, with 0 errors and 0 warnings. Task counts are 3, 3, 3 and 4.
- **`frontmatter validate --schema plan`:** all four are valid, with nothing missing or invalid.
- **`bash -n`:** all 13 `<automated>` commands pass. They were re-extracted with `17-extract-automated.cjs` to `$S/17-auto-rcC/17-1[1-4]-*.sh`.
- **`check verify-failure-directions 17`:** ok (57 commands, 0 blockers, 0 warnings).
- **`check verify-command-paths 17`:** not_applicable (57).
- **Marker counts:** `ProgramData`, `e7d0620` and "written ahead" (case-insensitive) are 0 in every plan. `grep -F` combined with `-i` is 0. `! grep` is 1 per plan, and that one is the hard rule's own text, not a check.
- **Long commands:** every Strapi-suite verify is covered by the "Long commands" hard rule, and its action names the background run.

## 2. Resolution of the iteration-2 findings

| Finding (merged / lane) | Status | Evidence |
| --- | --- | --- |
| X1 / C-B1 (contract digest) | RESOLVED | 17-11 :116 and 17-13 :120 list exactly the keys they add and state "no base key modified". I confirmed none of their paths, schemas or Functions exists at HEAD (node over the spec and catalogue: all empty; 15 design notes). 17-14 :128 lists five whole-schema before-images (proved in section 4). 17-12 :115 states that its two changes sit in `PHASE19_1_CONTRACT_DELTA.schemas` (`contract-catalogue.integration.test.ts:2953-2955` holds `NotificationKind` and `Notification`). Each contract task lists the test file and the fixture, and runs `contract-catalogue.integration.test.js` by file. |
| B9 / C-B2 (`NOT_A_PARTICIPANT`) | RESOLVED | 17-11 :112, :200 and :214 decide the 403 with `isHumanSecurityAnalyst(strapi, ctx.state.idamboxUser, CSRM_ASSESSMENT_OPERATIONS.findOne)`. Section 4 proves the outcomes. |
| B10 / C-B3 (`change-assignee`) | RESOLVED | 17-12 :107 and its Task 1 behaviour and acceptance. `NOTIFICATION_REVERSAL_READS["change-assignee"].kinds` is at `notification-kinds.ts:176` today. The test at `notification-kinds.unit.test.ts:443` passes once `response-submitted` joins, and the test at :422 holds for it (part `security-analyst`, subject `request`). |
| B11 / C-B4 (web closed parser) | RESOLVED | `notifications-domain.ts` is now in Task 3 and in the frontmatter. The regex is proved in section 4. |
| W17 / C-W1 (read order) | RESOLVED | 17-12 :113-114: the `open-response-round` read runs before `notify`, and the plan adds the case "opening round 2 leaves round 2's new notifications unread" (in the truths, Task 1's behaviour and its acceptance). |
| W18 / C-W2 (actor-class exception) | RESOLVED (pending the pilot, decision 10) | 17-12 :112 names the flag's source, the controller's `list` (`controllers/notifications.ts:148`, where `projectNotification` is called at :156). The policy computes it as `hasHumanAnalystOperation(…, operation)` (`csrm-authorization.ts:578`). `GET:/api/v1/notifications` is granted to `role.security_analyst` and `role.requestor` (checked in the catalogue). The assumption-delta extension is at :123. |
| W19 / C-W3 (19.1 pins and seams) | RESOLVED | 17-12 :116-126 names each pin by title and line; each matches the test file today (:72, :78, :89, :100, :307, :345, :387, :401, :408, :443, :449). The `SentenceForms` facts argument, the projection options and the third `readableQuery` branch with `assessmentOfRequest` (repository :210, :278-296) are all stated. |
| W3 / C-W4 (refusal sentences) | RESOLVED (pending the pilot, decision 5) | 17-11 :115: `RESPONSE_READ_OPERATIONS` holds four literals and is spread into `SERVICE_IDENTITY_REFUSED_OPERATIONS`. A branch sits ahead of the export fallback (`csrm-authorization.ts:221-224`), and the oracle `serviceIdentityRefusal` (`authorization-policy.unit.test.ts:853-856`) gains a closed list. 17-13 :118 joins 17-09's `RESPONSE_ROUND_CONTROL_OPERATIONS`. 17-14 :126 joins `RISK_AI_PROPOSAL_OPERATIONS` (:75-81, spread at :151, sentence at :246). |
| W20 / C-W5, X5 (analog, shared bearer) | RESOLVED | `ASSIGNMENT_CHANGED` is cited (`request-assignment.ts:35`). Each plan states the route form and `security`, and each contract task's acceptance has the `BEARER_OK` node check. |
| W21 / C-W6 (within-mutation path) | RESOLVED | 17-13 :89 and :108-115 name the right helpers, each at the cited line (`control-implementation-workflow.ts:220, 272, 293, 308, 331`, with the outer `createRiskControlImplementation` at :348). `InnerHistoryInput` (:182) is `{ actorDocumentId, source: HistorySource }`, as the plan passes it. `withdrawRisks`' `mutate` is at `risk-curation.ts:176`. `HistorySource` (`risk-workflow.ts:164`) today has no `response` member, and 17-13 now owns that change. 17-05 does not touch `HistorySource` (grep: 0 hits in 17-05 and 17-09). |
| W22 / C-W7 (missing files) | RESOLVED, with a new blocker | All four files are added, and the adjustment code is moved onto `RiskAiRunFacts.adjustments`. Widening `RISK_PROPOSAL_OPERATIONS` and `RISK_PROPOSAL_ADJUSTMENT_CODES` breaks an unlisted pin (RC-B1). |
| M1 / C-W8 | RESOLVED | Every verify uses the canonical preamble. |
| X2 / C-W9 | RESOLVED | The hard rule is present, and each action names the background run. |
| M2, M3 / C-W10 | RESOLVED | The canonical hard rules and ledger line are present, along with a "Checked against HEAD" paragraph. |
| M7 / C-W11 | RESOLVED | 17-12 Task 3 and 17-14 Task 4 run `node scripts/lms/check-semantic-styles.mjs` right after `typecheck`. |
| C-I1 to C-I6 | Unchanged, no action | C-I5 is carried by 17-13 :110 (`ai-run` keeps its optional `proposalItem`). |

## 3. New findings

### BLOCKER

**RC-B1 (17-14 Task 1 and Task 4). Required property: every pin on a list the plan widens is in the plan and its verify, so the Task 4 Strapi suite can pass on a correct implementation.**

Evidence:
- `apps/backend/tests/risk-proposal-envelope.unit.test.ts:114-135` is the test "the envelope's closed lists are the amendment's". It asserts:
  - `deepEqual([...RISK_PROPOSAL_OPERATIONS], ["risk-suggestions", "risk-rewrite"])` (:117);
  - the thirteen `RISK_PROPOSAL_ADJUSTMENT_CODES` in order (:119-133);
  - `RISK_PROPOSAL_ADJUSTMENT_CODES.length === 13` (:134).
- 17-14 Task 1 adds `residual-reassessment` to `RISK_PROPOSAL_OPERATIONS` (`risk-proposal-envelope.ts:22`) and `residual-above-inherent-dropped` to the codes (:28-42, "fourteen codes"), as its acceptance at :197 requires.
- The test file is in neither the frontmatter nor any `<files>`, and no lane C verify names it before the suite. Task 1's quick run is `residual-reassessment`, `risk-proposals` and `risk-proposal-decisions`, so Task 1 passes. Task 4's `pnpm --dir apps/backend test` then fails on the pin.
- The `17-VALIDATION.md` row 17-14-01 mirrors the gap.

Minimal fix:
- Add `apps/backend/tests/risk-proposal-envelope.unit.test.ts` to Task 1's `<files>` and to `files_modified` (30 files; restate the scope note under decision 11).
- Update the pin: three operations, the fourteen codes in order, and length 14.
- Add `.tmp/tests-dist/tests/risk-proposal-envelope.unit.test.js` to Task 1's quick run, and update row 17-14-01.

### WARNING

**RC-W1 (17-01 Task 1, the Phase 12 amendment; for 17-14). Required property: a change to a closed stored format is named in the G-6 amendment that approves it.**

Evidence:
- The pin's title and the envelope's comment ("The thirteen approved adjustment codes", `risk-proposal-envelope.ts:27`) tie the code list to an approved record. `accept-with-planned-control` appears only in `docs/contract-gaps/phase-12-ai-run-record-and-provenance.md`.
- 17-14 adds a fourteenth stored code, `residual-above-inherent-dropped`, and a new item field, `plannedControlsCounted`, to the run's closed proposal envelope.
- 17-01 :228 says only "the run operation, the run-scoped units and their decisions". Task 1's verify checks no token for the Phase 12 amendment.

Minimal fix (lane A, 17-01):
- The Phase 12 amendment names `residual-reassessment` in `AI_RUN_OPERATIONS` and `RISK_PROPOSAL_OPERATIONS`, the fourteenth adjustment code and `plannedControlsCounted`.
- Optionally, add those tokens to Task 1's Phase 12 section check.

### INFO

- **RC-I1 (17-01 :146, lane A).** Two small inaccuracies in 17-01's text:
  - It cites `change-assignee` at `notification-kinds.ts:149-154`; today it is :174-179, and 17-12 cites :176.
  - It lists `#participants` among the `risk-owner` destinations. `#participants` is `response-submitted`'s analyst-page anchor (`/app/review/assessments/{id}#participants`, 17-12 :112).

  The fix is wording only. 17-01's tokens still pass.
- **RC-I2 (17-12, decision 10).** The flag is true for *any* recipient who holds the list through the human Security Analyst role. That includes an analyst who raised the request and is told in the `requestor` part, who would open the analyst page. The analyst read (`findOne`) admits them, and `OWN_REQUEST` applies only to decisions and assignment (`ai-proposal-decisions.ts:171`, `request-assignment.ts:246`), so the link works. The pilot should know this when ruling on decision 10. Separately, `assessment-released` in the `risk-owner` part opens the participant page even for an analyst owner. That route belongs to 17-07 and 17-17.
- **RC-I3 (17-11 :112).** "The rounds read decides the same way" is loose. The rounds read admits every human analyst (matrix: analyst 200), so `NOT_A_PARTICIPANT` never applies there. Only non-participant, non-analyst callers get 404 (matrix: other 404, which matches 17-19's Maya 404). Recommend: "the rounds read admits analysts and participants; others 404".
- **RC-I4.** `17-PLAN-CHECK.md` holds no `PHASE_17_BASE=` line yet. This is expected (the worker records it at the end of the check). 17-01's precondition requires it, and 17-14's before-image check reads it from `17-01-SUMMARY.md`.
- **RC-I5 (17-12).** The `NotificationAct` (`notification-kinds.ts:128`) and `NotificationReversal` (:151) unions must widen for `submit-response`, `close-response-round` and `open-response-round`, and the plan does not say so. `satisfies Record<…>` forces the change at `tsc`, and the pin at :401 and :408 is named, so this cannot slip through.

```yaml
issues:
  - plan: "17-14"
    dimension: task_completeness
    severity: blocker
    required_property: "Every pin on a list the plan widens is in the plan and its verify, so the Task 4 Strapi suite can pass"
    description: "risk-proposal-envelope.unit.test.ts:114-135 deepEquals RISK_PROPOSAL_OPERATIONS (2) and the 13 adjustment codes, with length 13; Task 1 adds residual-reassessment and residual-above-inherent-dropped; the file is not in files_modified and not in any verify before the suite"
    fix_hint: "Add the test to Task 1 files and its quick run; pin 3 operations and 14 codes; restate the scope note; update the VALIDATION row 17-14-01"
  - plan: "17-01 (for 17-14)"
    dimension: context_compliance
    severity: warning
    required_property: "A change to a closed stored format is named in the G-6 amendment that approves it"
    description: "The Phase 12 amendment (17-01:228) names the run operation and units only, not the 14th adjustment code or plannedControlsCounted in the closed run envelope"
    fix_hint: "Name both, and the operation in RISK_PROPOSAL_OPERATIONS, in the Phase 12 amendment; optionally add tokens to Task 1's check"
  - plan: "17-01"
    dimension: verification_derivation
    severity: info
    required_property: "Cited lines and destinations match the code and 17-12"
    description: "change-assignee cited at notification-kinds.ts:149-154 (today :174-179); #participants listed as a risk-owner destination"
    fix_hint: "Correct the line and attribute #participants to response-submitted"
  - plan: "17-12"
    dimension: context_compliance
    severity: info
    required_property: "The pilot rules decision 10 knowing its full reach"
    description: "The flag is true for any human SA recipient, including an analyst who raised the request (requestor part)"
    fix_hint: "State it in the decision-10 record"
  - plan: "17-11"
    dimension: task_completeness
    severity: info
    required_property: "The rounds read's caller rule is unambiguous"
    description: "'The rounds read decides the same way' conflicts with analysts' 200 on that read"
    fix_hint: "Say: analysts and participants read; others 404"
  - plan: "17-12"
    dimension: task_completeness
    severity: info
    required_property: "The plan names every type it widens"
    description: "The NotificationAct (:128) and NotificationReversal (:151) unions widen for the three new reads; the plan does not say so, though tsc forces it"
    fix_hint: "Name both unions in Recorded planning decisions"
```

## 4. Dry runs and their results

1. **The planned closed destination regex** (`$S/17-rc-regex.cjs`, node 24.19). I rebuilt today's `REQUEST_PAGE` and `QUESTIONNAIRE_PAGE` with the widened `ASSESSMENT_PAGE`, built from the existing `ID` fragment.

   **Accepted (as required):**
   - `/app/assessments/a3`, then the same with `#your-response` and with `#participants`;
   - `/app/review/assessments/a3`, then the same with `#your-response` and with `#participants`;
   - every destination 19.1's five kinds build today: `/app/review/requests/{id}`, `/app/questionnaires/{id}`, `/app/requests/{id}` (the fallback), `/app/review/questionnaires/{id}` and the request pages with `#note-{id}`;
   - 19.1's own `ACCEPTED_DESTINATIONS` (`notifications-service.test.ts:93-101`).

   **Refused (as required):**
   - `#note-n1` on both assessment pages;
   - an empty `#` on both;
   - `#overview`;
   - two anchors, in both orders;
   - `#your-responsex` and `#Your-Response`;
   - a doubled `review/`, a trailing `/` and a trailing newline;
   - 19.1's six `REFUSED_DESTINATIONS` (`:84-91`), including `/app/assessments/x#note-y`.

   **The specification pattern.** Replacing the assessment alternative of today's `Notification.destination.pattern` with 17-12's string matches exactly once and gives the same accept and refuse results. Result: `RESULT_OK`. No backend test pins that pattern (grep: none).
2. **17-12 against 19.1's registry (static).**
   - `KIND_SPECS` (:53-101) and `namesActor` (:48) take a `risk-owner` key.
   - The test "every security-analyst kind names its analyst read …" (:137) holds for both new rows (`response-requested`: analyst read null, no analyst part; `response-submitted`: `CSRM_ASSESSMENT_OPERATIONS.findOne`, part `security-analyst`).
   - The wording-form test (:274) iterates every kind with `factsFor`, which the plan updates (:124).
   - `SUBJECT_LINKS` (repository :426-430) already has `assessment`, so the new reads by subject `assessment` resolve.
   - `notify` writes `assessmentRequest` on every row (service :251), so the reassignment read reaches `response-submitted`.
   - `assignedAnalystOf` re-locks the request row inside the caller's transaction (service :158-178); 19.1 designed that lock as a no-op under the submit's `withRequestLock`.
   - The facts shape `actor-round` fits `SHAPE_KEYS`, the closed parser (facts :68-71, :110-122) and `factsOf` (service :120-130), with `roundNumber` added.
3. **The human-only count across lanes.**
   - The mirror literals counted at HEAD: 41 (`authorization-matrix.ts:83-148`, the literals before the insight spread), matching `41 + insightOperations.size` (`authorization-matrix.integration.test.ts:287`).
   - The chain: 17-05 states 42 (:245); 17-09 says "two higher" (44; :248, :253); 17-13 states 45 (:117, :119, the :253 grep); 17-14 states 46 (:126, :127, the :289 grep).
   - Each policy literal lands in Task 1. Each mirror literal, its row and the count land in the last task, the one that serves the operation and runs the suite. No verify in between runs `authorization-matrix.integration.test.js`.
   - The mirror tests require only that the literal appear quoted in the policy source (`:291`, `:323`). Literals inside `RESPONSE_READ_OPERATIONS`, `RESPONSE_ROUND_CONTROL_OPERATIONS` and `RISK_AI_PROPOSAL_OPERATIONS` all satisfy that.
   - Both acceptance greps (`HUMAN_ANALYST_ONLY_OPERATIONS.length, 45 + insightOperations.size`; `… 46 …`) match today's line format.
   - 17-11's `RESPONSE_READ_OPERATIONS` adds 3 literals in Task 1 and 1 in Task 2, the mirror (:151) in Task 3, and the sentence branch with the oracle's closed list in Task 1.
   - These members are not human-only, so the export-wording test (`authorization-policy.unit.test.ts:952-968`, which iterates the intersection of the two sets) skips them.
4. **The before-images (X1).**
   - Walking the whole HEAD specification for the risk operation values and the adjustment codes finds them only in:
     - `AiRun.operation`;
     - `AiRunContextSummary.operation`;
     - `RiskProposalJob.operation`;
     - `RiskAiRunFacts.operation` and `.adjustments.items.code`;
     - `RiskAiProposalItem.acceptBlocked` (the code `accept-with-planned-control`, unchanged by 17-14).
   - These are exactly 17-14's five schemas, so nothing is missed.
   - Each pointer exists, and each `after` key is the preceding sibling today: `AiRunResponse`, `AiRun`, `RiskProposalJobResponse`, `RiskAiOpenByRisk` and `RiskAiDecisionFacts`, all OK.
   - No earlier Phase 17 plan modifies these schemas (grep over 17-01 to 17-13: none).
   - The csrm-ai-run content type's `operation` is a string with max 64, so the freeze holds.
   - **The acceptance check, run in a throwaway one-file git repository in `$S`** (`17-rcC-sim`, the HEAD spec committed as the base):
     - with a fixture built from the base: five `BEFORE_OK`, exit 0;
     - with the `before` of `RiskAiRunFacts` mutated: `BEFORE_FAIL RiskAiRunFacts`, exit 1;
     - with base `deadbeef`: exit 1.
   - The repository's `git status --short` is still empty.
5. **`NOT_A_PARTICIPANT` (B9).**
   - `isHumanSecurityAnalyst` (`csrm-authorization.ts:445-449`) is true only for a non-source-service user who holds the operation through the role named `Security Analyst` in `explicitRoles`. The birthright sits in `requestorRoles` (`effective-grants.ts:20-22`, :95).
   - `GET:/api/v1/risk_assessments/{assessmentId}` is granted to `role.security_analyst` (named `Security Analyst`) and the agent through `…risk_assessment_details.api.01`, and to `role.requestor` through `…_read_only.api.01`.
   - So Bob gets 403. Maya, the other Requestor and a risk owner who is not a participant, who hold it only through the birthright, get 404. The agent was refused earlier, by the service-identity set.
   - This matches 17-11's matrix and 17-19 :26 and :103.
6. **17-01's Phase 19.1 amendment** (:146, :232; verify :237) says what 17-12 builds:
   - the read before `notify`;
   - the widened web parser and the `Notification.destination` pattern string, byte-equal to 17-12 :115;
   - the actor-class exception with the assumption-delta test;
   - `change-assignee`, `actor-round`, the third branch with TE-03;
   - the stripped `PHASE19_1_CONTRACT_DELTA` keys.

   Its token loop includes `open-response-round`, `Notification.destination`, `PHASE19_1_CONTRACT_DELTA`, `/app/review/assessments/` and `#your-response`.
7. **`17-VALIDATION.md` rows 17-11-01 to 17-14-04** (:162-174) match each plan's `<automated>` command and behaviour. The one exception is the gap RC-B1 leaves in 17-14-01.

## 5. What holds

- These identifiers exist at the lines the plans cite: `withRequestLock` (`request-lock.ts:49`), `withMutableAssessmentMutation` (`assessment-workflow.ts:592`), `assertAssessmentEditable` (:170), `recordRiskHistory` (`risk-history.ts:183`, `proposalItem` admitted for `ai-run` only, :135), `AI_RUN_OPERATIONS` (`ai-run-record.ts:11`), `AiRunOperation` (`assessment-context.ts:14`), the loader's list (`assessment-context-loader.ts:330`) and `RISK_PROPOSAL_RUN_OPERATIONS` (`risk-proposal-workflow.ts:105`).
- No new response, decision or reassessment path, schema or Function exists at HEAD. The catalogue has 15 design notes.
- The scripts the verifies call exist: `api:check`, `typecheck`, `scripts/lms/check-semantic-styles.mjs`, and `phase-executor-rules.md` "Long commands" (:27).
- No plan in this lane edits a fixed visual input of lms or adds a CSS file. None renames a name that Phase 17.1 cites.
