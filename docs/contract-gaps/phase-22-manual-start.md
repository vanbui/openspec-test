# Phase 22: Starting a Questionnaire or an Assessment Draft Without AI

Written on 2026-12-06 by plan 22-01, from `22-CONTEXT.md` D-22 and D-23 with its Orchestrator Confirmations (2026-10-01), `22-RESEARCH.md` §1 to §5, and 22-PLAN-CHECK iteration 2 (2026-12-05 and 2026-12-06) with its rulings 6, 17 and 21, each flagged for the pilot's confirmation. The Admin role is in `docs/contract-gaps/phase-22-admin-role-and-access-review.md` (record 1). Nothing here is built before the pilot's approval below (G-6).

## Gap

Nothing creates a questionnaire or an assessment draft without AI (G-20). When the AI data policy refuses generation (12 D-28), when the latest run failed or was interrupted (12 D-20), or when the request's context is over its bound, the assigned analyst has no way forward: the request waits at its lifecycle point until generation is allowed and succeeds.

## Approved Compatibility Extension

Two operations, held by the human Security Analyst only (D-22):

- `POST /api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai`: creates an empty questionnaire for a submitted request with no questionnaire.
- `POST /api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai`: creates an empty assessment draft for submitted answers with review complete and no assessment.

No content type and no attribute is added: the records extend existing vocabularies (06.8's governance log, Phase 12's provenance envelope, Phase 21's stage causes), each held in code. The result is an empty record, to which the analyst adds questions through the existing operations (QUES-08) or risks; Phases 15's and 16's AI proposals can follow later, whenever the policy allows them.

## When It Is Available

A manual start is available when the request is at generation's own lifecycle point (generation's eligibility function, reused) and one of these holds:

- (a) `evaluateAiDataPolicy` refuses: `AI_CLASSIFICATION_ABOVE_CEILING` or `AI_POLICY_NOT_CONFIGURED`;
- (b) the latest `CsrmAiRun` for the request and operation is `failed` or `interrupted`: `GENERATION_FAILED` or `GENERATION_INTERRUPTED`;
- (c) the context exceeds its bound: `CONTEXT_TOO_LARGE`, counted as unavailable though no run exists;

and no job is queued or running for it and the record does not exist. Starting without AI while generation is available is not offered.

**Who:** the request's assigned analyst only (13 D-10's `assertAssignedAnalyst`), never the analyst who raised the request (G-1's `OWN_REQUEST`), and never the service identity or the Admin.

**The refusal order:** 404 when the caller cannot read the record; 403 for the service identity (and for any caller without the Function, the Admin included); then `OWN_REQUEST` (403), `REQUEST_UNASSIGNED` (409), `NOT_ASSIGNED_ANALYST` (403) (13); generation's `REQUEST_NOT_ELIGIBLE` (409) for the lifecycle point; then `MANUAL_START_NOT_AVAILABLE` (409) with `details.because: "generation-allowed" | "job-running" | "record-exists"`.

**Bodies** are `{}`: the server records the reason code it found. The questionnaire's title defaults on the server to `Security questionnaire for {requestNumber}`.

## What It Records

One transaction (D-23) writes the record, the lifecycle facts a completed generation writes minus every AI fact (no run, no generation date), and the origin:

- **The questionnaire:** 06.8's governance log gains the kind `started-without-ai` `{ kind, at, by, reason }`.
- **The assessment:** Phase 12's assessment provenance gains the member `start: { origin: "manual", by, at, reason }`, with the envelope's `schemaVersion` raised by one; earlier envelopes read as AI-started or as before.
- **The stage** (ruling 21, option b): Phase 21's cause `manual-start` is written through `withStageRecording` by the draft start only, so the closed `STAGE_CAUSES` hold fourteen causes; `STAGE_CAUSE_ACTS["manual-start"]` is built by `act` with the site `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts`, the act `startAssessmentWithoutAi`, from `questionnaire` or `drafting` to `drafting`, the moves `assessment-drafted` documents (22-14). The guard's pin moves with it. The questionnaire start is verified not to change the stage (a manual questionnaire is unreleased), so it writes no row.
- **The request status** (the pilot's ruling P22-E1 item 6):
  - The questionnaire start writes no `requestStatus`. The request stays `submitted`, as a generated questionnaire leaves it.
  - It moves to `questionnaire-in-progress` only through `nextRequestStatusAfterDraft`, at the first answer save or submission, for a manual questionnaire as for a generated one.
  - The draft start writes `risk-assessment-drafted`, as `persistAssessmentDraft` does.
- **The jobs read's `aiPolicy`** gains `manualStart: { questionnaire: ManualStartState | null, assessmentDraft: ManualStartState | null }`, with `ManualStartState = { available, reason, viewerMayStart, blockedBy: "OWN_REQUEST" | "REQUEST_UNASSIGNED" | "NOT_ASSIGNED_ANALYST" | null, assignee: { documentId, displayName } | null }`.
- **The analyst's questionnaire and assessment `generation` facts** gain `manualStart: { by: { documentId, displayName }, at, reason } | null`.

## Disclosure

The analyst's provenance header reads as started without AI by the analyst (X-80: `Started without AI by {name} · {instant}`). The record is never `aiAssisted` unless a later AI proposal is confirmed in it, and the Requestor's and participants' views never say AI assisted such a record (12 D-23; INT-06 criterion 3). The policy refusal copy names the Admin's AI data policy instead of the deployment variable, and offers `Start without AI` to the assigned analyst; other analysts see who can start it (22-24).

## The lifecycle label (P22-E1 item 6)

No surface may label a questionnaire nobody generated "Questionnaire generated" (INT-06; AI output is advisory and must not be implied). Today the lifecycle's third step, `questionnaire-generated` ("Questionnaire generated"), reads for any request with a questionnaire, and the closed vocabulary has no truthful label for a manual one. The planner therefore proposes two options, pending the pilot's choice at G-6.

**Option (a), recommended** (22-15 Task 3 and 22-24; 22-UI-SPEC pilot amendment 11):
- **The step.** The additive step `questionnaire-started`, "Questionnaire started", takes the third step's place when the questionnaire's governance log holds `started-without-ai` and it has no generation date. Every request still reads ten steps.
- **Next actions.** The Requestor reads `{name} is preparing your questionnaire before sending it to you.` (or `A Security Analyst is …`). The analyst reads `Add questions, then release the questionnaire.`
- **Recent activity.** The kind `questionnaire-started` ("started without AI by {name}").
- **The contract.** `ActivityKind` and `MyRequestItem.stage.key` gain `questionnaire-started` through `PHASE22_CONTRACT_DELTA`, with both enums imaged from the base. No route is added. The served count stays 223 and the human-only literal 68.

**Option (b):** the third step reads "Questionnaire prepared" for every request. The key is unchanged, and there is no contract change and no activity kind. A planner revision replaces 22-15 Task 3 before execution.

A manually started draft keeps "Assessment drafted", which is truthful. The recent activity already omits a draft with no generation date.

## Operations, Functions, Reasons and Bounds

- `function.generation.manual_start_api` (`Start Without AI API`; API-only; `role.security_analyst` only): `.api.01` `POST:/api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai`, `.api.02` `POST:/api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai`.
- **The route file:** a new `routes/manual-start.ts`, in record 1's form (`idambox-keycloak`, `global::csrm-app-enabled`, then `global::csrm-authorization`), which lms's 02-07 does not count, so lms's settings count stays 133 and the non-SCIM served count rises from 221 to 223 at 22-14 (ruling 6).
- **The human-analyst-only literal:** both operations join `HUMAN_ANALYST_ONLY_OPERATIONS` in 22-14, when they are served (ruling 6, option b): 66 to 68, with its history line; both are refused to the service identity.
- **Reasons:** `MANUAL_START_NOT_AVAILABLE` (409, with `details.because`), registered by 22-03; reused `OWN_REQUEST`, `REQUEST_UNASSIGNED`, `NOT_ASSIGNED_ANALYST` and `REQUEST_NOT_ELIGIBLE`.
- **10 W-1's remainder** (ruling 17): generate assessment's and retry's 409s, which Strapi serves without a reason today (`assessment-workflow.ts`), gain closed reasons in 22-14, in the same workflow: `QUESTIONNAIRE_NOT_SUBMITTED`, `ASSESSMENT_STARTED`, `REQUEST_NOT_ELIGIBLE` and `ASSESSMENT_DRAFT_IN_PROGRESS`; the web renders them with the 22-UI-SPEC pilot amendments' item 4 copy (22-24).
- **Bounds:** the reason codes above; the context bound is Phase 12's.

## What This Extension Does Not Add

- Starting without AI by choice while generation is available.
- Any AI run, generation date or template content for a manually started record.
- A manual start by anyone but the assigned human analyst.
- A stage row for the questionnaire start.
- A new content type or attribute.

## Migration

None. No schema changes: the vocabularies are in code, and earlier records read as before (no `manualStart`, no `start` member). The assessment provenance's raised `schemaVersion` reads earlier envelopes unchanged.

## Dated Amendments

This record's amendments, each dated 2026-12-06 and listed in record 1's "Dated Amendments": `phase-04-deterministic-draft-jobs.md` (a draft created without a job), `phase-06.8-questionnaire-governance-facts.md` (started without AI), `phase-12-ai-run-record-and-provenance.md` (the manual origin, with record 2's ceiling and Accept rule), `phase-21-stage-history.md` (the `manual-start` cause on the draft start only) and `phase-21-ai-job-history.md` (the manual start reads failed and interrupted runs).

## Affected Workstreams

By reference to record 1 (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"), whose four greps of 2026-12-06 and positions (1) to (6) cover this record: `csrm` is the only workstream whose application calls the manual start; `lms`, `iam` and `demo` call none of it (grep B printed nothing over any of the three, and the direct-caller grep found no `without_ai` path outside csrm's files).

This record's own reach:

- **lms:** the two routes in the new `routes/manual-start.ts` raise the non-SCIM served count in `lms-transport-identity.unit.test.ts` from 221 to 223 at 22-14; the settings count stays 133; under option (a), two enums gain `questionnaire-started`, which lms's generated client types when lms regenerates it (record 1, position (5)); no route.
- **iam:** none; no link table, and the IdamBox User schema gains no attribute.
- **demo:** none; its showcase does not start records without AI.
- **The shared files** this record's work touches, each as record 1's position (2) states: `apps/backend/src/policies/csrm-authorization.ts` (`HUMAN_ANALYST_ONLY_OPERATIONS`), both catalogue copies, `docs/references/specification.json`, `docs/references/served-operations.json`, `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts` (the literal 66 to 68), `apps/backend/tests/contract-catalogue.integration.test.ts` (`PHASE22_CONTRACT_DELTA`) and `apps/backend/tests/lms-transport-identity.unit.test.ts`.

**Backward compatibility:** additive; under option (a) a closed client of `ActivityKind` or `MyRequestItem.stage.key` must accept one new value (csrm's own parsers change in 22-15 Task 3); generation, retry and their refusals keep their meaning, and the new reason codes add a field to 409s that had none.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 22 lands before the pilot's dated approval of the four Phase 22 records and the eighteen Phase 22 amendments (D-01, G-6); plan 22-02's pure modules, which change none of them, are the only Phase 22 code before it.

Status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
