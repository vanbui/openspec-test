---
phase: 20-oversight-registers-and-post-release-tracking
plan: 09
subsystem: backend owner reads, export view, history read, contract chain
tags: [my-risks, owner-read, D-19, D-20, D-21, ruling-12, ruling-17, contract-delta]
status: complete
requires:
  - 20-05 the risk's-people repository and its SQL twin
  - 20-06 to 20-08 the acts, the tracking projection and the decision review facts
provides:
  - "my-risks-repository.ts: parseMyRisksQuery, listMyRisks, summariseMyRisks, MY_RISKS_PAGE_SIZE, MY_RISKS_PAGE_SIZE_MAX"
  - "owner-risk-read.ts: readOwnerRisk, readOwnerRiskHistory, admitOwner, projectTrackingFacts, projectDecisionReview"
  - "readRiskHistory's postReleaseOnly and actorVisible options; RiskHistoryEvent.actorPart (P20-E1 F2)"
  - "the my-risks export view; routes/my-risks.ts; function.risk_register.my_risks_api (.api.01 to .api.05); lms's served count 190"
affects: [20-10, 20-17, 20-18, 20-23]
metrics:
  duration: 160min
  completed: 2026-11-29
actuals:
  tasks: 3
  commits: 2
---

# 20-09 Summary: "My risks and treatments" and the owner risk reads

## What now exists

- **`GET /v1/my_risks`** takes a closed query (`show`, `part`, `status`, `dueState`, `stage`, `assessment`, `q`, `sort`, `page`, `pageSize`; anything else is 400). Its population is:
  - released risks the viewer holds a part on, through `applyRiskPersonPredicate` (withdrawn excluded);
  - before release, the risks of a shared assessment (the gate is open) the viewer owns or approves.

  Each item carries the viewer's parts, the tracking facts from the resolve date, the decision review, the next step (`decide`, `approve`, `decide-again`, `update-treatment`, `review-acceptance`, `renew-exception`) and the destination. A person's list is bounded to 1,000 risks and is filtered, sorted and paged in memory.
- **`GET /v1/my_risks/summary`** returns `needsYou = overdueTreatments + dueSoonTreatments + reviewsDue`. Decisions stay on My risk assessments (D-20).
- **`GET /v1/my_risks/export`** is the list as read, unpaged and under Phase 19's cap. Its nine approved headers are in both vocabulary copies, which `cmp` shows identical, and each cell uses the list's words: parts joined by ` · `, the treatment status label (or `Accepted` / `Not tracked yet`), the next step's words (or `Nothing now`).
- **`GET /v1/my_risks/{riskId}`** refuses in the order 404, then 409 `RISK_NOT_RELEASED`, then 403 `NOT_RISK_PERSON`. It answers the participant projection with its decision block, the tracking facts, the notes (oldest first, at most 200), the decision review, the latest residual review, the closure and `allowedActs`. It reads the living record (D-06), not the release baseline.
- **`GET /v1/my_risks/{riskId}/history`** returns the release baseline and the rows after release only. An actor the reader may not see is null and keeps `actorPart`. That reader set is the requestor, the risk's people and the assessment's other risk owners.
- **The history event:** `RiskHistoryEvent` publishes the optional `actorPart` (P20-E1 F2), served on every history read and parsed by the web's strict schema.
- **Ruling 12, the released participant date, is closed by design.** The released participant read keeps the release's date. The governed date is served to part holders as `tracking.resolveDate`.
- **The contract chain:**
  - five paths and six components;
  - `function.risk_register.my_risks_api` with `.api.01` to `.api.05`, granted to Requestor and Security Analyst;
  - note 19 extended;
  - the five literals in `SERVICE_IDENTITY_REFUSED_OPERATIONS` and the matrix's mirror;
  - `PHASE20_CONTRACT_DELTA` extended, with no new before-image (`RiskHistoryEvent` is restored whole by Phase 17's fixture);
  - the inventory regenerated;
  - lms's served count 185 → 190 (settings 133).

  `USER_BEARER_OPERATION_COUNT` stays 129 and both digests are unchanged.
- **The matrix:** five rows, every read issued by the matrix itself. Maya's lists and export never hold Jane's risk. Bob, who holds no part, gets 403 `NOT_RISK_PERSON` on the owner reads, and Maya 404.

## Commits

- `8fff63db` feat(20-09): serve my risks and treatments and the owner risk reads
- `0f5a6fe9` fix(20-09): read the viewer's row id through the Document Service in my risks

## Validation (targeted)

- **Strapi, targeted, at `8fff63db`:** 546 tests, 546 passed. The selection: my-risks.integration, export-vocabulary.unit, export-pipeline.unit, exports.integration, risk-curation.integration, treatment-acts.integration, lms-transport-identity.unit, lms-transport-contract.unit, authorization-policy.unit, served-operations.integration, contract-catalogue.integration, authorization-matrix.integration and acceptance-rounds.integration.
- **Strapi, guard list, at `8fff63db`:** 1,932 tests, 1,919 passed, 1 failed, 12 skipped, 35.2 min. The failure was iam's write discipline: the population joined `idambox_users` by name. Fixed in `0f5a6fe9`, which reads the viewer's row id through the Document Service. iam-write-discipline.unit, iam-write-discipline.integration and my-risks.integration at `0f5a6fe9`: 60/60.
- **Web:** typecheck clean (0 errors); risk-curation 270 passed.
- **E-1, after GREEN, at `0f5a6fe9`:** the performance spec passed 16, and all 13 routes are within their limits:
  - the Risks route: 299,399;
  - `/app/risks/{id}`: 270,663;
  - requests: 283,060;
  - `/app`: 234,360;
  - the editor: 412,767;
  - import: 259,379;
  - the participant detail: 283,654, and its history 241,482;
  - `/app/risks`: 296,550;
  - risk-exposure: 272,518;
  - controls: 264,851;
  - notifications: 245,386.

  E-1 was taken after GREEN only.
- **Form 17:** `FORM17_OK`.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One commit for the three tasks.** The paths, components and keys landed together, and there are no RED commits.
2. **The list is decided in memory** over a 1,000-risk bound, from one population query for each population. The plan's SQL sort and filter would apply to a register-sized list, and this list is one person's.
3. **The `OwnerRiskDetail` decision review** carries `date`, `state`, `outcome`, `opensOn`, `intervalMonths` and `lastConfirmation`. The plan's `reviewer` and `earlier[]` are left to 20-17's owner page, which will read them from the history.

## Decisions (pending the pilot's confirmation)

1. **A human analyst who holds no part** is refused the owner reads with 403 `NOT_RISK_PERSON`, because analysts read the register.
2. **The needs-you order** is decisions, then overdue treatments, then reviews, then due-soon treatments, then the rest by risk number.
