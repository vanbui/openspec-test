---
phase: 20-oversight-registers-and-post-release-tracking
plan: 07
subsystem: backend treatment evidence, file pipeline, contract chain
tags: [treatment-evidence, D-18, D-19, D-21, phase-14-pipeline, contract-delta, form-7, form-8]
status: complete
requires:
  - 20-05 withReleasedRiskMutation, loadRiskPeople, seedReleasedTrackedAssessment
  - 20-06 the act decisions, PHASE20_CONTRACT_DELTA's first Function, design note 19
provides:
  - "treatment-evidence.ts: listTreatmentEvidence, uploadTreatmentEvidence, readTreatmentEvidenceContent, setTreatmentEvidenceRemoval, rescanPendingTreatmentEvidence, startTreatmentEvidenceRescans, stopTreatmentEvidenceRescans, TreatmentEvidenceError"
  - "CSRM_TREATMENT_EVIDENCE_OPERATIONS; routes/treatment-evidence.ts and its controller"
  - "function.risk_register.treatment_evidence_api (.api.01 to .api.04); three specification paths and five components; lms's served count 180"
affects: [20-16, 20-17, 20-23]
metrics:
  duration: 150min
  completed: 2026-11-29
actuals:
  tasks: 3
  commits: 2
---

# 20-07 Summary: treatment evidence

## What now exists

- **Evidence on a released risk,** as Phase 14's pipeline's second holder:
  - `GET …/evidence` lists the files, newest first, at most 60, with `meta.limits`.
  - `POST …/evidence` uploads one file through the content checks, the allow-list, the limits (25 MB, and 20 active and 60 stored per risk), the scanner and quarantine, the storage port and the security events. The upload takes an optional `noteId`, which must be a `progress-noted` row on the risk.
  - `GET …/evidence/{id}/content` downloads a file after the integrity check, with Phase 14's hardening headers.
  - `PUT …/evidence/{id}/removal` removes softly (the uploader or a human analyst) and restores (the remover).
- **Who may do what:**
  - Readers are the risk's people and human analysts. A participant without a part gets 403 `NOT_RISK_PERSON`. Anyone else, a missing risk or a file on another risk gets 404.
  - An upload is `decideRiskAct`'s `add-evidence`: a control owner or executive approver gets 403 `TREATMENT_ACT_NOT_PERMITTED`, and the act's own state refusals apply (`RISK_NOT_RELEASED`, `TREATMENT_NOT_TRACKED`, `ATTACHMENTS_CLOSED`).
- **Writes:** an upload and a removal run inside `withReleasedRiskMutation` and write `evidence-added`, `evidence-removed` and `evidence-restored` rows, each with `changes.fields: [{ field: "evidence", … }]` and the actor's part. The slow work (reading, screening, storing) runs before the locks, and a refusal under the locks deletes the stored bytes.
- **Security events:** the evidence uses Phase 14's attachment event names, with the evidence's documentId as `attachmentId` and the risk's request as `requestId`. The log changed in no way.
- **Re-scans:** the evidence has its own instance of `createRescanScheduler`, started and stopped in `index.ts` beside the attachments'. `rescan-scheduler.ts` and the multipart cleanup are unchanged.
- **The policy:** `ATTACHMENT_LIMITS` gains `maxActivePerRisk: 20` and `maxStoredPerRisk: 60`. `ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE` names the evidence holder, as the one configuration point.
- **The contract chain:**
  - the paths `/v1/risks/{riskId}/evidence`, `…/{evidenceId}/content` and `…/{evidenceId}/removal`, each `idambox-keycloak`-secured;
  - the components `TreatmentEvidence`, `TreatmentEvidenceListResponse`, `TreatmentEvidenceUploadResponse`, `TreatmentEvidenceRemovalRequest` and `TreatmentEvidenceUploadRequest`. The last one is not in the plan's list; it holds the multipart body;
  - `function.risk_register.treatment_evidence_api` with `.api.01` to `.api.04`, granted to Requestor and Security Analyst, never the agent;
  - design note 19 now names both Phase 20 Functions;
  - the four literals in `SERVICE_IDENTITY_REFUSED_OPERATIONS` and in the matrix's mirror;
  - `PHASE20_CONTRACT_DELTA` extended;
  - the inventory regenerated.

  The evidence reasons are Phase 14's, already in both conflict enums, so no base key changed and `phase20-contract-before.json` gained nothing. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests are unchanged.
- **lms's counts:** settings 133; non-SCIM served 176 → 180. For the pilot to carry to lms.
- **The matrix:** four rows over the seven callers. The list issues every caller itself. The others cite `treatment-evidence.integration` for their successes and issue the denials. The tracking fixture gains one evidence file of Jane's.

## Commits

- `7a71e81c` feat(20-07): serve treatment evidence through the request attachment pipeline
- `78eb13d2` fix(20-07): record an evidence restore as an adding event

## Validation (targeted)

- **Strapi, targeted, at `7a71e81c`:** 504 tests, 503 passed, 1 failed.
  - The selection: treatment-evidence.integration, attachment-policy.unit, lms-transport-identity.unit, lms-transport-contract.unit, authorization-policy.unit, served-operations.integration, contract-catalogue.integration, authorization-matrix.integration, attachment-storage.unit, http-hardening.integration and acceptance-rounds.integration.
  - The failure was the restore's 500: it used the withdrawing-event history call. Fixed in `78eb13d2`. treatment-evidence.integration's rerun at `78eb13d2`: 5/5.
- **Strapi, guard list:** 1,922 tests, 1,910 passed, 0 failed, 12 skipped, 35.0 min. I edited the evidence service (the fix) while this run was in flight. The edit compiled cleanly and touches only the restore path, so later boots in the run loaded it; the result is recorded as a run across both commits.
- **Web:** the typecheck is clean and the style check reports 0 violations. No web module changed apart from the regenerated client, so no route was measured (form 14).
- **Form 17:** `FORM17_OK`.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One feature commit for the three tasks' contract chain,** then the fix. There are no RED commits.
2. **The removal refusals follow the plan's matrix,** not Phase 14's `NOT_UPLOADER`. A worker who is not the uploader and not a human analyst gets 403 `TREATMENT_ACT_NOT_PERMITTED` on removal. Restoring someone else's removal is Phase 14's 403 `NOT_REMOVER`.
3. **The extra `TreatmentEvidenceUploadRequest` component,** for the multipart body.

## Decisions (pending the pilot's confirmation)

1. **Removing a removed file, or restoring an active one,** answers the file as it is and writes nothing.
2. **A restore that would pass 20 active files** is 409 `ATTACHMENT_LIMIT_REACHED`.
3. **An invalid upload or removal body** is answered after the readers' rule, so a caller who cannot read the risk gets 404, never 400.
