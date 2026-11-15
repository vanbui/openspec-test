# Phase 17 plan check, iteration 2: lane C (17-11 to 17-14)

**Lane:** C. **Plans:** 17-11 (responses), 17-12 (response notification kinds), 17-13 (response decisions), 17-14 (residual reassessment). **HEAD:** `861b3010` (csrm, clean). **Date:** 2026-10-26. Read-only; no suite, build or server run.

**Verdict: ISSUES FOUND: 4 BLOCKERS, 11 WARNINGS, 6 INFO.**

## 1. Deterministic probes

- Brief section 7 confirmed for this lane: 13 `<automated>` commands (`$S/17-auto/17-11-1.sh` to `17-14-4.sh`), all pass `bash -n`; plan-structure and frontmatter valid; waves 10 to 13, a linear chain (17-10 → 17-11 → 17-12 → 17-13 → 17-14), no cycles. Files: 15, 16, 16, 23.
- Every RED step can fail: each adds cases at a seam the plan has not yet built (new files, kinds, routes).
- Every identifier the plans take from Phase 15, 16 and 19.1 code was checked at HEAD. Drift is in section 6.

## 2. Settle item 4: 17-12 against Phase 19.1's real notification centre

| Point | At HEAD | Judgement |
| --- | --- | --- |
| Schema: is "no schema change" still true? | `csrm-notification/content-types/csrm-notification/schema.json`: `kind` is a string with max 64, `recipientPart` a string with max 32, `facts` json, `risk` an optional relation. No enum. | **Holds.** `risk-owner` and the two kinds fit. No content-type file changes. |
| Registry rows | `notification-kinds.ts`: `NOTIFICATION_PARTS` :16, `NOTIFICATION_KINDS` :19, `KIND_SPECS` :52 `satisfies Record<NotificationKind, …>`, `namesActor: Record<NotificationPart, boolean>` :47. | Mechanically sound. The new part forces a `risk-owner` key into every row's `namesActor`, which changes the existing `deepEqual` pins (C-W3). |
| Reversal on reassignment | `NOTIFICATION_REVERSAL_READS["change-assignee"]` :149-154 lists the analyst-part kinds by name; its comment says "A later analyst-part kind joins this list in the plan that adds it". `notification-kinds.unit.test.ts:443-447` requires the list to equal every analyst-part kind. | **Not delivered**: 17-12 adds `response-submitted` (part `security-analyst`) and never adds it here. Task 1's verify fails, and 19.1 D-21 is broken (**C-B3**). |
| Facts | `notification-facts.ts`: shapes `actor` and `actor-note` (:68-80), closed parser (:105-122), `FACTS_SHAPE_BY_KIND` covers every kind. | A third shape `actor-round` (`{ schemaVersion: 1, actorDocumentId, roundNumber }`) fits the pattern. For `response-submitted` the actor is the responder, which matches `named`. No round id needed. Holds. |
| Event and recipients | `notify` :229-261: excludes the actor (:242), one notification per person (`told`), `isEligibleRecipient` with `isRegisteredSourceServiceUser` (:209-222), the request lock before the assignee read (:156-178), refuses to run outside a transaction (:230). | `response-participants` (from `event.participants`) and `release-participants` go in `recipientsOf` (:187-202). Each candidate's part must be in `spec.parts` (:243). Holds. |
| Readability | `readableQuery` (repository :272-288) has two top-level branches. The requestor branch (:224-237) first requires `requestorLinkNames(callerRowId)`. The analyst branch (:262-273) applies TE-03 through `assessmentOfRequest` (:210). | (a) `risk-owner` needs a **third top-level branch**; it cannot sit inside the requestor branch, which requires the requestor link. (b) 17-07's planned `whereAssessmentReadable(builder, { assessmentAlias, viewerId })` takes a numeric viewer id, so it fits `callerRowId`, but it has no `requestAlias`: each new branch must also apply `assessmentOfRequest`, or it loses TE-03 (C-W3). (c) `assessment-released` / `risk-owner` needs the recomposed `whereReleasedAssessmentReadable`; today's version hard-wires the requestor link (`released-assessment-read.ts:120-125`). 17-07 line 116 plans the recomposition. Holds with 17-07. |
| Analyst read for `response-submitted` | `CSRM_ASSESSMENT_OPERATIONS.findOne` = `GET:/api/v1/risk_assessments/{assessmentId}` (`csrm-assessment/operations.ts:9`). The policy derives `notificationAnalystKinds` from the registry (`csrm-authorization.ts:452-455`). | Holds; no policy change. |
| Acting and reversal reads with a round | `NotificationActingRead` and `NotificationReversalRead` (:121-163) and `unreadAbout` (repository :470-490) filter by subject, kind, recipient and part only. Nothing filters by round. | The plan's "matching roundNumber" and "earlier rounds" cannot be expressed in these shapes, and the order "notify … and the open-response-round reversal read" is ambiguous (C-W1). |
| Sentences and destinations | `SENTENCES` :76-117 and `DESTINATIONS` :130-147 both `satisfies` every kind. `SentenceForms.named(actor, record)` and `partNamed(record, requestStatus)` (:69-73) receive no facts. 17-UI-SPEC §12 (:454-462) is verbatim in the plan. | `response-submitted`'s `round {n}` needs the facts in the forms, so the signature must widen (C-W3). The analyst-participant destination is chosen by actor class. 19.1 D-08 and D-17 forbid that ("never the recipient's actor class"), and the assumption-delta test (:449-470) pins the rule (C-W2). |
| Web closed parser | `notifications-domain.ts`: `NOTIFICATION_KINDS` :8-14; `ASSESSMENT_PAGE` = `^/app/assessments/{ID}$` :69 (no anchor, no `/app/review/assessments`). `notificationSchema` (`notifications-schema.ts:29-37`) is strict and is used in `notificationListResponseSchema.data`. | **Not delivered**: 17-12 does not list `notifications-domain.ts`. Every response destination (`#your-response`, `/app/review/assessments/…`, `#participants`) is refused, so the whole list fails to parse for anyone who holds one (**C-B4**). |
| Icons | `notification-item.tsx` `kindIcons` :40-47 is a `Record<NotificationKind, …>`. lucide-react 1.30.0 exports `MessageSquareReply` and `Inbox`. | Holds once the domain kinds are added. |
| Emission ownership | 17-09 (line 70) and 17-11 defer notifications to 17-12. 17-12 owns emission in `openResponseRound`, `closeResponseRound` and `submitMyResponse`, inside their transactions. The release hook stays at `assessment-workflow.ts:719`, and its recipient rule widens inside `notify`. | The three plans agree. |
| W-2 for 17-12 | `NotificationKind` is in `PHASE19_1_CONTRACT_DELTA.schemas` (`contract-catalogue.integration.test.ts:2954`) and is removed by key before hashing (:2992-2998). `phase19_1DeltaMissing` checks presence only. No test pins the spec enum's values. | Adding two enum values does not change the digest, and the presence check passes. 17-12's own spec change does not break the digest test. Its full-suite verify still fails, because of 17-11's earlier additions (C-B1). |
| What 17-01's 19.1 amendment must say | 17-01 line 204 covers the kinds, `roundNumber`, readability through "readable now", `assessment-released` to every participant, and the acting and reversal reads. | It must also say: `response-submitted` joins `change-assignee`; the analyst read `CSRM_ASSESSMENT_OPERATIONS.findOne`; the `risk-owner` readability rows and destinations; the exception to D-08/D-17's "never the recipient's actor class" for the analyst-participant destination; the wider destination shapes in the web parser; that the `NotificationKind` change is inside 19.1's stripped delta key; a `### Affected Workstreams` subsection; and the M4 status line (lane A owns the text). |

## 3. M1 to M8 per plan

| Plan | M1 ProgramData | M2 ledger rule | M3 stale header | M4 | M5 | M6 long commands | M7 style check | M8 drift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 17-11 | 3 | 1 | 1 | 0 | 0 | 1 (T3 Strapi suite) | 0 | 2 |
| 17-12 | 3 | 1 | 1 | 0 | 0 | 1 (T3) | 1 (T3) | 3 |
| 17-13 | 3 | 1 | 1 | 0 | 0 | 1 (T3) | 0 | 2 |
| 17-14 | 4 | 1 | 1 | 0 | 0 | 1 (T4) | 1 (T4) | 4 |

No `! grep`, no `grep -F -i`, no base-relative checks. No plan in this lane edits a W-1 fixed input or adds a CSS file. None renames a name 17.1 cites (W-9).

## 4. Findings

### BLOCKERS

**C-B1 (17-11 T3, 17-12 T3, 17-13 T3, 17-14 T4; W-2). Required property: every verify that runs the full Strapi suite can pass on a correct implementation.**
Evidence: the iam- and lms-owned test (`contract-catalogue.integration.test.ts:3058`) removes only `PHASE19_1_CONTRACT_DELTA` (:2951) before it hashes. It asserts `USER_BEARER_OPERATION_COUNT` 129 (:3110) and that every served human operation carries the bearer (:3096-3109). It pins `e8435422…` (:3121) and `e35454762…` (:3132). No Phase 17 plan defines a `PHASE17_CONTRACT_DELTA` (grep over `17-*-PLAN.md`: none), and none of the four lists `contract-catalogue.integration.test.ts` in its files. Keys per plan:
- 17-11 adds paths `/v1/risk_assessments/{assessmentId}/response_rounds` (GET, unless 17-09 already holds the path), `/my_response`, `/my_response/submit`; schemas `ResponseDraft`, `ResponseDraftRisk`, `ResponseDraftControl`, `MyResponse`, `MyResponseResponse`, `MyResponseSaveRequest`, `MyResponseSubmitRequest`, `ResponseRoundsView`, `ResponseRoundView`, `SubmittedResponse`, `ResponseItemView`, `ResponseItemDecisionView`; Functions `function.response_rounds.read_api` (+ `.api.01`) and `.my_response_api` (+ `.api.01` to `.03`); role-side grants on `role.security_analyst` and `role.requestor`. It modifies no existing key, unless 17-09's `response_rounds` path object counts as Phase 17's own. +4 bearer operations.
- 17-12 modifies only `NotificationKind.enum`, which is inside 19.1's stripped key, so the digest is unaffected.
- 17-13 adds path `/response_decisions`; schemas `ResponseDecisionRequest`, `ResponseDecision`, `ResponseDecisionAccept`, `ResponseDecisionResult`, `ResponseDecisionResponse`; Function `function.response_rounds.decide_api` + `.api.01`; a grant on `role.security_analyst`. It modifies `ResponseItemDecisionView`, a Phase 17 key. +1 bearer operation.
- 17-14 adds path `/residual_reassessments`, schema `ResidualReassessmentRequest`, Function `function.risk_ai_proposals.residual_reassessment_api` + `.api.01`, and a grant on `role.security_analyst`. It **modifies existing keys** `AiRun.properties.operation.enum`, `RiskAiRunFacts.properties.operation.enum`, `RiskAiRunFacts.properties.adjustments.items.properties.code.enum` and `RiskAiProposalItem.properties` (adds `plannedControlsCounted`). Removing those keys cannot restore the digest, so they need before-images. +1 bearer operation.
As written, the first full-suite run (17-11 T3) fails with "existing contract changed", `USER_BEARER_OPERATION_COUNT` and `USER_BEARER_OPERATIONS`, and every later plan inherits the failure.
Minimal fix: in the first plan that changes the contract, add a closed `PHASE17_CONTRACT_DELTA`. Lane B decides which plan; lane A records it in 17-01's records. It follows the 19.1 shape: paths, schemas, responses, Functions, FunctionApis, role-side grants, and a bearer check on its operations before removal. Exclude Phase 17 operations from `servedHuman` as 19.1's are. Restore each modified existing key from a closed before-image fixture copied from `PHASE_17_BASE`. Each plan in this lane extends the delta with exactly its keys and adds `apps/backend/tests/contract-catalogue.integration.test.ts` to its files. The digests and the 129 are never re-pinned (19.1 ruling 3).

**C-B2 (17-11 T1, T2, T3; also 17-19). Required property: on the `my_response` operations, a human Security Analyst who is not a participant gets 403 `NOT_A_PARTICIPANT`, and everyone else 404.**
Evidence: `csrmAuthorization.humanAnalyst` is `hasHumanAnalystOperation(grants.explicitRoles, operation)` (`csrm-authorization.ts:578`; :433-436 needs the route's own operation through the human Security Analyst role). 17-11 grants `function.response_rounds.my_response_api` to `role.requestor` only (line 108). On those three routes `humanAnalyst` is therefore false for Bob. The plan's caller rule ("403 when `csrmAuthorization.humanAnalyst` is true, else 404", line 106) answers 404. That contradicts its own Task 2 behaviour, its matrix row ("analyst (Bob, not a participant) 403") and 17-19's `expectApiRefusals` (Bob 403 on `GET …/my_response`).
Minimal fix (no grant change, so D-64 is kept): in `round-responses.ts`, decide "human Security Analyst" from a fixed analyst read rather than the route's operation. For example, use `isHumanSecurityAnalyst(strapi, identity, CSRM_ASSESSMENT_OPERATIONS.findOne)` (`csrm-authorization.ts:445`), or have the policy expose a flag computed from that read. Pin the 403 in `responses.integration.test.ts` and the matrix.

**C-B3 (17-12 T1). Required property: a reassignment reads every analyst-part notification the former assignee holds on the request (19.1 D-21), and Task 1's verify can pass.**
Evidence: `NOTIFICATION_REVERSAL_READS["change-assignee"].kinds` (`notification-kinds.ts:149-154`). The test "reversal reads: a reassignment reads every analyst-part kind the registry holds, so a later analyst kind fails here until it is covered" (`notification-kinds.unit.test.ts:443-447`) runs in Task 1's verify. 17-12's "Read paths" (line 107) adds `submit-response`, `close-response-round` and `open-response-round`, but leaves `change-assignee` out. `response-submitted` keeps the subject relation `assessmentRequest` on every row (`notification-service.ts:251`), so the request-subject read reaches it.
Minimal fix: in Task 1 GREEN, add `response-submitted` to `change-assignee.kinds`, with a mounted case in `notification-events.integration.test.ts` (reassign after a submission: Bob's `response-submitted` is read). Record it in 17-01's 19.1 amendment.

**C-B4 (17-12 T3). Required property: the web's closed parser accepts every destination the server builds for the new kinds, and only those.**
Evidence: `apps/csrm/src/features/notifications/notifications-domain.ts` holds the kind list (:8-14) and `ASSESSMENT_PAGE = ^/app/assessments/{ID}$` (:69). `isInAppNotificationDestination` (:76-79) is the refinement in `notificationSchema` (`notifications-schema.ts:36`), whose list is a strict array (:49-52). The file is not in 17-12's `files_modified`, and Task 3 adds "the parser values" only. `/app/assessments/{id}#your-response`, `/app/review/assessments/{id}#your-response` and `/app/review/assessments/{id}#participants` all fail it, so the list and panel fail to parse for every participant and assignee who holds one.
Minimal fix: add `notifications-domain.ts` to Task 3. Add the two kinds to `NOTIFICATION_KINDS`. Widen `ASSESSMENT_PAGE` to a closed shape: `/app/assessments/{ID}` or `/app/review/assessments/{ID}`, optionally followed by exactly `#your-response` or `#participants`, with no other anchor. Add web cases that accept the three new shapes and refuse other anchors and `#note-` on an assessment path. State the new shapes in 17-01's 19.1 amendment ("Wording and Destinations", D-17's table).

### WARNINGS

**C-W1 (17-12 T1, T2). Required property: no response-round read marks a notification that still waits; in particular, opening round n never reads round n's own `response-requested`.**
Evidence: the read shapes (`notification-kinds.ts:121-163`) and `unreadAbout` (`notification-repository.ts:470-490`) have no round filter. 17-12 line 107 says "matching `roundNumber`" and "of earlier rounds", and line 108 places "notify … and the `open-response-round` reversal read" with no order. If the read runs after `notify`, the subject-wide read marks round n's new notifications.
Fix: state the order (the `open-response-round` read before `notify`; at close and at submit, every unread notification of the kind on the assessment is the current round's). Otherwise filter by `roundNumber` in JavaScript after `parseNotificationFacts`, as `readNoteNotificationsThrough` does (:630-660, dialect-neutral). Add the case "opening round 2 leaves round 2's new notifications unread".

**C-W2 (17-12 T1). Required property: a departure from an approved 19.1 rule is recorded before it is built.**
Evidence: 17-UI-SPEC §12 (:460-461) sends an analyst-participant's `requestor`- or `risk-owner`-part `response-requested` to `/app/review/assessments/…`. 19.1 D-08 and D-17 say the destination "reads the part told in, never the recipient's actor class" (`phase-19.1-notifications.md:86`), and the assumption-delta test pins it (`notification-kinds.unit.test.ts:449-470`; `DESTINATION_PART_SHAPE` holds only because the test row passes no flag). The plan's `recipientIsHumanAnalyst` comes from `csrmAuthorization.humanAnalyst` on the notification routes, which means "holds `GET /api/v1/notifications` through the human Security Analyst role" (`csrm-authorization.ts:578`).
Fix: 17-01's 19.1 amendment states the exception for these two kind and part pairs (lane A). 17-12 Task 1 extends the assumption-delta test with the flag, and names the flag's source as above. The pilot rules on the exception (recommendation: approve, because it is 17-UI-SPEC copy).

**C-W3 (17-12 T1, T2). Required property: the plan names the 19.1 seams and pins it must change.**
Evidence: Task 1 says "add the unit cases", but these existing pins must change: `notification-kinds.unit.test.ts:80-81` (five kinds, two parts), :90 (`response-requested` refused), :95 (`risk-owner` refused), :101-128 (`namesActor` gains a `risk-owner` key on every row; `assessment-released` gains a part and the rule `release-participants`), and :310, :348 and :388 (which use `risk-owner` as an unknown part). The projection's `SentenceForms` (:69-73) cannot word `round {n}` without the facts. `readableQuery` (:283-286) needs a third `risk-owner` branch, and each new branch needs `assessmentOfRequest` (TE-03; 17-07's `whereAssessmentReadable` has no `requestAlias`).
Fix: list these changes in "Recorded planning decisions": the changed pins named by test title, `SentenceForms` receiving the parsed facts, the third branch, and TE-03 on every new branch with an oracle case (a `response-requested` whose assessment belongs to another request is hidden).

**C-W4 (17-11 T1, T2). Required property: the service identity's refusal on a new refused member reads in its own family's approved sentence (BE2-06).**
Evidence: `serviceIdentityDenialMessage` (`csrm-authorization.ts:221-224`) falls back to `CSRM exports are refused to automation identities.`. Its comment (:217-219) says "Phase 17 next" adds its own branch. 17-11 adds four members and no sentence, and no Phase 17 artefact holds approved copy (grep "refused to automation identities" over the phase directory and `docs/contract-gaps`: only 19.1's and the exports'). The policy unit test's helper (`authorization-policy.unit.test.ts:855`) would pin export wording on response operations.
Fix (the pilot owns the copy): recommend `CSRM responses are refused to automation identities.` as a branch ahead of the export fallback for the four members, recorded in `phase-17-response-rounds.md`, with the helper extended.

**C-W5 (17-11; M8, W-3). Required property: cited patterns exist, and new routes follow the shared-bearer form.**
Evidence: no `expectedSavedAt` exists anywhere in `apps/backend/src/api`, so the "questionnaire autosave compare-and-set" (line 86, read_first line 142) is gone. The nearest analog is `ASSIGNMENT_CHANGED` in `request-assignment.ts:35`. The plan never states the route form (`auth: { strategies: ["idambox-keycloak"] }` plus the two policies, as at `routes/csrm-assessment.ts:34-60`) or `security: [{ idamboxKeycloakBearer: [] }]` on each new operation. The same omission is in 17-13 and 17-14.
Fix: cite the analog, and state both bearer facts in each plan's Contract decision.

**C-W6 (17-13 T1, T2; M8). Required property: accept and restore join the batch's transaction through the inner path, with no nested mutation.**
Evidence: `control-implementation-workflow.ts` exports `createControlImplementationWithinMutation` :220, `removeControlImplementationWithinMutation` :272, `controlImplementationWritableSnapshot` :293 (a ready fingerprint source) and `implementedControlIdsForRisk` :331 (`CONTROL_ALREADY_ON_RISK`). `createRiskControlImplementation` :348, which the key_link pattern admits, is the outer operation. The key_link's other name, `createControlImplementationInner`, does not exist. `withdrawRisks` (`risk-curation.ts:169-209`) runs inside `withMutableAssessmentMutation`, so the lapse belongs inside `mutate`. "Export the inner create if 16-04 left it module-private" is moot. `risk-history.ts:136` today allows `proposalItem` only for `ai-run`; 17-13 relies on 17-05 widening it to `response`.
Fix: name the four exports and the lapse's place in `mutate`, and change the key_link pattern to `createControlImplementationWithinMutation`.

**C-W7 (17-14 T1, T4; M8, scope). Required property: `files_modified` names every module the new operation must change.**
Evidence: the `AiRunOperation` union is in `apps/backend/src/csrm/ai/assessment-context.ts:14`, and `AI_RUN_OPERATIONS` (`ai-run-record.ts:11`) `satisfies` it. `RISK_PROPOSAL_OPERATIONS` (`risk-proposal-envelope.ts:22`) gates the v5 envelope and decision-log parse (`ai-run-record.ts:123, 162, 231, 285`), the loader (`assessment-context-loader.ts:331`) and `riskProposalPolicyRefusal`'s type (`risk-proposal-workflow.ts:126`). On the web, `RiskAiOperation` and the adjustment codes are in `risk-curation-domain.ts:61, 98`. None is listed. The adjustment code lives on `RiskAiRunFacts.adjustments` (spec), not on the item as line 118 says, and `RiskAiRunFacts.operation` changes too. The plan already has 23 files and 4 tasks, with a scope note.
Fix: add the four files and correct the spec keys (they feed C-B1's before-images). Ask the pilot to confirm the 27-file scope, or move the contract (Task 4) into its own plan.

**C-W8 (M1; all 13 verifies).** Each starts with `export PATH="/c/ProgramData/nvm/v24.19.0:$PATH" && pnpm() { … }` (17-11 :157, 188, 215; 17-12 :155, 185, 211; 17-13 :160, 191, 217; 17-14 :167, 197, 227, 254). Fix: the canonical preamble and hard rule (brief M1).

**C-W9 (M6; 17-11 T3, 17-12 T3, 17-13 T3, 17-14 T4).** `pnpm --dir apps/backend test` (about 50 minutes) runs in the foreground, with no hard rule. Fix: a hard rule that the executor runs that verify in the background per `phase-executor-rules.md` "Long commands" (fresh log in `$S`, `echo "EXIT=$?" >> log`, foreground polls of at most 9 minutes).

**C-W10 (M2, M3; all four).** The hard rules say "only the three operator items", with no ledger line (17-11 :125, 17-12 :124, 17-13 :127, 17-14 :135). The "Written ahead … `e7d0620` …" context headers remain (:86, :85, :84, :95). Fix: the canonical M2 rule, and restate at `861b3010` or locate by identifier.

**C-W11 (M7; 17-12 T3, 17-14 T4).** These web verifies run `typecheck` with no `node scripts/lms/check-semantic-styles.mjs` after it. Fix: add it right after `typecheck`.

### INFO

- **C-I1 (17-14).** The job store is neither a CSRM job type nor lms's `idambox-job`. It is Phase 15's process-local `createProposalJobRegistry` (`proposal-job-registry.ts:126`), one instance per Strapi (`risk-proposal-workflow.ts:89-93`), single flight per key, with Phase 16's keys `suggestions:{assessmentId}` and `rewrite:{riskId}` (:400). `residual:{assessmentId}` fits. `idambox-job` serves Keycloak sync only.
- **C-I2 (cross-lane B, 17-07).** 17-07 builds `whereViewerMayReadAssessment` from `strapi.db.metadata`, but the notification repository holds only a knex `db`. 17-07 must keep `whereAssessmentReadable` callable from it.
- **C-I3 (17-12).** A former owner who is still the Requestor keeps a `risk-owner`-part notification readable through "readable now". That is acceptable, since one notification per person is written in the requestor part first.
- **C-I4 (W-8).** 17-12's two icons load in the on-demand panel chunk (`notification-item.tsx` header); no shell route grows.
- **C-I5 (cross-lane B, 17-05).** "`proposalItem` exactly when the source is `response`" (17-05 line 104) would refuse today's optional `proposalItem` on `ai-run` rows (`risk-history.ts:136`).
- **C-I6 (17-14).** The advisory AI rule holds: units apply only through Phase 12's decision operation (`RISK_UNIT_DEFINITIONS` has `u-residual-rating` and `u-residual-rating-rationale`, `field-units.ts:47-48`); ratings come from `deriveRating` (`risk-scale.ts:35`); the wire never carries a rating.

```yaml
issues:
  - plan: "17-11, 17-12, 17-13, 17-14"
    dimension: verify_command_sanity
    severity: blocker
    required_property: "Every verify running the full Strapi suite can pass on a correct implementation"
    description: "contract-catalogue.integration.test.ts:3058 strips only PHASE19_1_CONTRACT_DELTA, pins digests :3121/:3132 and bearer count 129 :3110; no PHASE17_CONTRACT_DELTA exists; 17-14 modifies existing AiRun.operation, RiskAiRunFacts.operation/adjustments, RiskAiProposalItem"
    fix_hint: "Closed PHASE17_CONTRACT_DELTA extended per plan, before-image fixture for modified keys, Phase 17 ops excluded from servedHuman; never re-pin"
  - plan: "17-11"
    dimension: requirement_coverage
    severity: blocker
    required_property: "A non-participant human Security Analyst gets 403 NOT_A_PARTICIPANT on my_response"
    description: "humanAnalyst = hasHumanAnalystOperation(explicitRoles, operation) (csrm-authorization.ts:578); my_response_api granted to role.requestor only, so Bob gets 404"
    fix_hint: "Decide analyst-ness from a fixed analyst read, e.g. isHumanSecurityAnalyst(strapi, identity, CSRM_ASSESSMENT_OPERATIONS.findOne)"
  - plan: "17-12"
    dimension: context_compliance
    severity: blocker
    required_property: "A reassignment reads every analyst-part kind (19.1 D-21); Task 1 verify passes"
    description: "change-assignee kinds (notification-kinds.ts:149-154) omit response-submitted; notification-kinds.unit.test.ts:443-447 fails"
    fix_hint: "Add response-submitted to change-assignee in Task 1 with a mounted case"
  - plan: "17-12"
    dimension: key_links_planned
    severity: blocker
    required_property: "The web closed parser accepts exactly the new destinations"
    description: "notifications-domain.ts (kinds :8-14, ASSESSMENT_PAGE :69) not in files; anchored and review-assessment destinations fail the strict list parse"
    fix_hint: "Add the file; closed widening to assessments or review/assessments with only #your-response or #participants"
  - plan: "17-12"
    dimension: task_completeness
    severity: warning
    required_property: "Opening round n never reads round n's own notifications"
    description: "Read shapes and unreadAbout have no round filter; order of notify vs open-response-round read unstated"
    fix_hint: "Read before notify, or filter roundNumber after parseNotificationFacts"
  - plan: "17-12"
    dimension: context_compliance
    severity: warning
    required_property: "Departures from approved 19.1 rules are recorded before they are built"
    description: "Analyst-participant destination chosen by actor class vs 19.1 D-08/D-17 and the assumption-delta test :449"
    fix_hint: "Record the exception in 17-01's 19.1 amendment; extend the test"
  - plan: "17-12"
    dimension: task_completeness
    severity: warning
    required_property: "The plan names the 19.1 pins and seams it changes"
    description: "Pins :80-81, :90, :95, :101-128, :310, :348, :388; SentenceForms lacks facts; risk-owner needs a third branch; TE-03 on new branches"
    fix_hint: "List them in Recorded planning decisions"
  - plan: "17-11"
    dimension: claude_md_compliance
    severity: warning
    required_property: "A new refused member reads in its own family's approved sentence"
    description: "serviceIdentityDenialMessage (csrm-authorization.ts:221-224) falls back to export wording; no approved Phase 17 sentence"
    fix_hint: "Pilot approves a response sentence and branch"
  - plan: "17-11, 17-13, 17-14"
    dimension: pattern_compliance
    severity: warning
    required_property: "Cited analogs exist; routes and spec use the shared bearer"
    description: "No expectedSavedAt in apps/backend/src/api; bearer route and security not stated"
    fix_hint: "Cite request-assignment.ts ASSIGNMENT_CHANGED; state the bearer facts"
  - plan: "17-13"
    dimension: key_links_planned
    severity: warning
    required_property: "Accept and restore use the inner within-mutation path"
    description: "Inner path is createControlImplementationWithinMutation :220 / removeControlImplementationWithinMutation :272; key_link names a non-existent inner and the outer :348"
    fix_hint: "Name the exports; lapse inside withdrawRisks' mutate"
  - plan: "17-14"
    dimension: scope_sanity
    severity: warning
    required_property: "files_modified names every module the operation changes"
    description: "assessment-context.ts:14, risk-proposal-envelope.ts:22, risk-curation-domain.ts:61,98 missing; adjustment code is on RiskAiRunFacts"
    fix_hint: "Add them; pilot confirms scope or split Task 4"
  - plan: "17-11, 17-12, 17-13, 17-14"
    dimension: verify_command_sanity
    severity: warning
    required_property: "Verifies use the canonical Node preamble, the long-command rule, the ledger rule, current headers and the style check"
    description: "M1 in 13 verifies; M6 in 4; M2/M3 in 4; M7 in 17-12 T3 and 17-14 T4"
    fix_hint: "Apply the brief's canonical forms"
```

## 5. What still holds at HEAD

- The notification schema needs no change (`kind` and `recipientPart` are strings, max 64 and 32). `notify` enforces the transaction, the actor exclusion, one notification per person, `isEligiblePerson` with `isRegisteredSourceServiceUser`, and the request lock before the assignee read.
- `NotificationKind` is inside 19.1's stripped delta, so 17-12's enum change does not move a digest. `notificationAnalystKinds` derives from the registry.
- `CSRM_ASSESSMENT_OPERATIONS.findOne` exists; `withRequestLock`, `withAssessmentLock`, `assertAssessmentEditable` and `resolvePeople` exist; `HUMAN_ANALYST_ONLY_OPERATIONS` and the matrix's `humanAnalystOnly` exist.
- Phase 16's job family, `RISK_UNIT_DEFINITIONS`'s residual units, `deriveRating` and `riskScore`, `fake-openai-compatible-server.ts`, `risk-proposals-wire.json`, `ai-provider-guardrails.unit.test.ts` and the risk proposal tests all exist.
- lucide-react exports `MessageSquareReply` and `Inbox`.
- The three emission points are owned by 17-12 alone.

## 6. Drifted anchors (old → today)

- 17-11: "10-06 `expectedSavedAt` CAS in the questionnaire autosave" → none; analog `request-assignment.ts:35` (`ASSIGNMENT_CHANGED`).
- 17-13: `createControlImplementationInner` → `createControlImplementationWithinMutation` (`control-implementation-workflow.ts:220`); delete → `removeControlImplementationWithinMutation` (:272); fingerprint source `controlImplementationWritableSnapshot` (:293); `CONTROL_ALREADY_ON_RISK` via `implementedControlIdsForRisk` (:331).
- 17-14: `AiRunOperation` → `csrm/ai/assessment-context.ts:14`; `RISK_PROPOSAL_OPERATIONS` → `risk-proposals/risk-proposal-envelope.ts:22`; the "item schema's adjustment code" → `RiskAiRunFacts.adjustments.items.code`; web operation and codes → `risk-curation-domain.ts:61, 98`.
- 17-12: web kinds and destinations → `notifications-domain.ts:8-14, 67-79`, not `notifications-schema.ts`; `change-assignee` → `notification-kinds.ts:149-154`; release hook → `assessment-workflow.ts:719`.
