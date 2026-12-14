---
phase: 22-admin-role-and-configurable-lists
lane: backend
reviewed: 2026-12-12T17:27:13Z
depth: deep
diff_range: de1b9bdc29aa0891a60505c26d75258047ac9b45..HEAD (csrm, Phase 22 commits only, reviewed at 635e71877)
files_reviewed: 130
files_reviewed_list:
  - apps/backend/src/api/csrm-administration/controllers/csrm-administration.ts
  - apps/backend/src/api/csrm-administration/operations.ts
  - apps/backend/src/api/csrm-administration/routes/csrm-administration.ts
  - apps/backend/src/api/csrm-administration/routes/reference-usage.ts
  - apps/backend/src/api/csrm-administration/routes/risk-type-retirement.ts
  - apps/backend/src/api/csrm-administration/services/administration-config.ts
  - apps/backend/src/api/csrm-administration/services/administration-query.ts
  - apps/backend/src/api/csrm-administration/services/administration-repository.ts
  - apps/backend/src/api/csrm-administration/services/administration-workflow.ts
  - apps/backend/src/api/csrm-administration/services/csv-import.ts
  - apps/backend/src/api/csrm-analyst-insight/services/ai-assistance-repository.ts
  - apps/backend/src/api/csrm-analyst-insight/services/cycle-times-repository.ts
  - apps/backend/src/api/csrm-analyst-insight/services/recent-activity-repository.ts
  - apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts
  - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
  - apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts
  - apps/backend/src/api/csrm-assessment-request/services/request-workflow.ts
  - apps/backend/src/api/csrm-assessment-round/content-types/csrm-assessment-round/schema.json
  - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
  - apps/backend/src/api/csrm-assessment/controllers/risk-table.ts
  - apps/backend/src/api/csrm-assessment/operations.ts
  - apps/backend/src/api/csrm-assessment/services/acceptance-projection.ts
  - apps/backend/src/api/csrm-assessment/services/acceptance-round-fact.ts
  - apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts
  - apps/backend/src/api/csrm-assessment/services/ai-proposal-decisions.ts
  - apps/backend/src/api/csrm-assessment/services/ai-provenance.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-draft-registry.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-participation.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-review.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
  - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
  - apps/backend/src/api/csrm-assessment/services/deterministic-assessment-draft-provider.ts
  - apps/backend/src/api/csrm-assessment/services/executive-approvers.ts
  - apps/backend/src/api/csrm-assessment/services/openai-compatible-assessment-draft-provider.ts
  - apps/backend/src/api/csrm-assessment/services/risk-decisions.ts
  - apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts
  - apps/backend/src/api/csrm-business-unit/content-types/csrm-business-unit/schema.json
  - apps/backend/src/api/csrm-configuration-change/content-types/csrm-configuration-change/schema.json
  - apps/backend/src/api/csrm-configuration-change/controllers/access-review.ts
  - apps/backend/src/api/csrm-configuration-change/operations.ts
  - apps/backend/src/api/csrm-configuration-change/routes/access-review.ts
  - apps/backend/src/api/csrm-configuration-change/services/access-review.ts
  - apps/backend/src/api/csrm-configuration-change/services/change-log.ts
  - apps/backend/src/api/csrm-configuration-setting/content-types/csrm-configuration-setting/schema.json
  - apps/backend/src/api/csrm-configuration-setting/controllers/configuration-settings.ts
  - apps/backend/src/api/csrm-configuration-setting/operations.ts
  - apps/backend/src/api/csrm-configuration-setting/routes/configuration-settings.ts
  - apps/backend/src/api/csrm-configuration-setting/services/configuration-settings.ts
  - apps/backend/src/api/csrm-current-user/services/effective-access.ts
  - apps/backend/src/api/csrm-division/content-types/csrm-division/schema.json
  - apps/backend/src/api/csrm-division/controllers/request-lists.ts
  - apps/backend/src/api/csrm-division/operations.ts
  - apps/backend/src/api/csrm-division/routes/request-lists.ts
  - apps/backend/src/api/csrm-division/services/request-lists.ts
  - apps/backend/src/api/csrm-information-asset/content-types/csrm-information-asset/schema.json
  - apps/backend/src/api/csrm-notification/notification-kinds.ts
  - apps/backend/src/api/csrm-questionnaire/controllers/csrm-questionnaire.ts
  - apps/backend/src/api/csrm-questionnaire/controllers/manual-start.ts
  - apps/backend/src/api/csrm-questionnaire/operations.ts
  - apps/backend/src/api/csrm-questionnaire/routes/manual-start.ts
  - apps/backend/src/api/csrm-questionnaire/services/openai-compatible-questionnaire-generation-provider.ts
  - apps/backend/src/api/csrm-questionnaire/services/openai-compatible-questionnaire-proposal-provider.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-generation-workflow.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-log.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts
  - apps/backend/src/api/csrm-questionnaire/services/questionnaire-scope.ts
  - apps/backend/src/api/csrm-request-attachment/services/request-attachments.ts
  - apps/backend/src/api/csrm-risk-type/content-types/csrm-risk-type/schema.json
  - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
  - apps/backend/src/api/csrm-risk/services/risk-register.ts
  - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
  - apps/backend/src/api/csrm-saved-view/controllers/shared-view-governance.ts
  - apps/backend/src/api/csrm-saved-view/operations.ts
  - apps/backend/src/api/csrm-saved-view/routes/shared-view-governance.ts
  - apps/backend/src/api/csrm-saved-view/services/saved-views.ts
  - apps/backend/src/api/csrm-saved-view/services/shared-view-governance.ts
  - apps/backend/src/api/csrm-treatment-evidence/services/treatment-evidence.ts
  - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
  - apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts
  - apps/backend/src/bootstrap/seed-assessment-workflow.ts
  - apps/backend/src/bootstrap/seed-csrm-data.ts
  - apps/backend/src/bootstrap/seed-plan.ts
  - apps/backend/src/bootstrap/seed-request-details.ts
  - apps/backend/src/bootstrap/seed-request-lists.ts
  - apps/backend/src/csrm/acceptance/decision-sequence.ts
  - apps/backend/src/csrm/acceptance/readiness.ts
  - apps/backend/src/csrm/acceptance/release-mapping.ts
  - apps/backend/src/csrm/ai/assessment-context-loader.ts
  - apps/backend/src/csrm/ai/data-policy.ts
  - apps/backend/src/csrm/ai/prompt-sections.ts
  - apps/backend/src/csrm/ai/provider-call-limit.ts
  - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment-providers.ts
  - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts
  - apps/backend/src/csrm/ai/risk-proposals/openai-compatible-risk-proposal-provider.ts
  - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts
  - apps/backend/src/csrm/audit/security-event-log.ts
  - apps/backend/src/csrm/configuration/change-entry.ts
  - apps/backend/src/csrm/configuration/change-source.ts
  - apps/backend/src/csrm/configuration/configuration-settings.ts
  - apps/backend/src/csrm/configuration/configuration-store.ts
  - apps/backend/src/csrm/configuration/register-reference-change-recording.ts
  - apps/backend/src/csrm/configuration/register-role-change-recording.ts
  - apps/backend/src/csrm/configuration/request-lists.ts
  - apps/backend/src/csrm/configuration/role-assignments.ts
  - apps/backend/src/csrm/configuration/round-criteria.ts
  - apps/backend/src/csrm/conflict-reasons.ts
  - apps/backend/src/csrm/exports/export-errors.ts
  - apps/backend/src/csrm/exports/export-views.ts
  - apps/backend/src/csrm/exports/export-vocabulary.json
  - apps/backend/src/csrm/exports/report-tables.ts
  - apps/backend/src/csrm/exports/run-export.ts
  - apps/backend/src/csrm/exports/send-export.ts
  - apps/backend/src/csrm/files/attachment-policy.ts
  - apps/backend/src/csrm/generation/manual-start-reasons.ts
  - apps/backend/src/csrm/generation/manual-start.ts
  - apps/backend/src/csrm/insights/recent-activity.ts
  - apps/backend/src/csrm/review-policy.ts
  - apps/backend/src/csrm/risk-scale.ts
  - apps/backend/src/csrm/risk-table/risk-changes.ts
  - apps/backend/src/csrm/risk-table/risk-import.ts
  - apps/backend/src/csrm/stage-history/stage-causes.ts
  - apps/backend/src/csrm/stage-history/stage-recorder.ts
  - apps/backend/src/csrm/treatment/analyst-acts.ts
  - apps/backend/src/csrm/treatment/my-risks-repository.ts
  - apps/backend/src/csrm/treatment/owner-risk-read.ts
  - apps/backend/src/csrm/treatment/treatment-acts.ts
  - apps/backend/src/index.ts
  - apps/backend/src/keycloak/development-fixture-subjects.ts
  - apps/backend/src/policies/csrm-authorization.ts
  - "(cross-file traces also read, unchanged by Phase 22: csrm/ai/risk-proposals/risk-proposal-envelope.ts, csrm/ai/risk-proposals/risk-proposals-read.ts, csrm/ai/risk-proposals/field-units.ts, api/csrm-assessment/services/assessment-draft-provider.ts, api/csrm-ai-run/services/ai-run-record.ts)"
findings:
  critical: 0
  high: 1
  medium: 1
  low: 6
  info: 4
  warning: 8
  total: 12
status: issues_found
---

# Phase 22: Code Review Report (backend lane)

**Reviewed:** 2026-12-12T17:27:13Z
**Depth:** deep. The configuration store, the change log, the policy and the acceptance-round snapshot were traced end to end. The AI proposal parsers were traced across the module boundary that `risk-scale.ts` changed.
**Diff:** the 321 `type(22…)` commits in `de1b9bdc2..HEAD`. Only the 130 backend files in the lane list were reviewed; lms, iam and demo changes were excluded. HEAD is `635e71877`.
**Status:** issues_found

## Severity scale

| This review | gsd tier | Meaning |
| --- | --- | --- |
| Critical | critical | A security hole, data loss, or a wrong governance outcome on the main path |
| High | warning | Wrong behaviour that users will hit, or an authorisation gap |
| Medium | warning | Wrong behaviour on a reachable but narrower path, or a breach of a binding decision |
| Low | warning | Robustness, a rare edge case, defence in depth, or a minor disclosure |
| Info | info | Maintainability or a stale comment; nothing breaks |

## Summary

**What holds up**

- **Authorisation.**
  - Every Phase 22 write route carries `requireAdminScope`.
  - The new controllers re-check `administrationAccess === "manage"`: configuration settings, request lists, access review and shared-view governance.
  - Reads and exports use `requireAdministrationReadScope`.
  - `SERVICE_IDENTITY_REFUSED_OPERATIONS` keeps the four reference exports, the usage reads and `MANUAL_START_OPERATIONS`, even after they left the human-only set.
  - The Admin is given no analyst grant.
  - The manual starts use the request and questionnaire ownership policies.
- **Configuration store.**
  - A setting write runs in one transaction: lock, version compare, diff, the change row, and the replace in `onCommit`.
  - The store is never replaced with an uncommitted value.
  - A boot with an unreadable row stops at `CONFIGURATION_INVALID`.
- **Acceptance rounds.**
  - Each round records its criteria once, at "Submit final assessment".
  - Every in-round reader goes through `criteriaFor`: the executive approver naming (`namingAppetite`), the decision sequence, release mapping, the acceptance projection and the read facts.
  - A malformed snapshot fails closed with `ROUND_CRITERIA_UNREADABLE`.
  - Every live-getter call site (`riskAppetite()` and the others) was checked. Each is either outside a round or behind the `ACCEPTANCE_ROUND_OPEN` guard, so it correctly reads the configuration in force.
- **AI output stays advisory.** `acceptProposalAllowed` can only narrow the Accept rule. The Admin's scale descriptions go into the system section, never into the untrusted-data block.

**What is wrong**

- **High (HI-01).** The live-scale change did not account for AI proposal runs already stored. Changing the bands or the appetite makes every completed risk-suggestions, risk-rewrite and residual-reassessment run that holds a straddling rating stop parsing. Its pending items vanish, and any decision is refused with "An administrator needs to repair it". There is no repair path.
- **Medium (MD-01).** A change row's `subjectLabel` is not bounded, but the schema caps it at 255. A Control whose `controlNumber name` exceeds 255 characters can no longer be created, updated, retired, deleted or imported, from either the app or the Strapi panel.
- **Low and Info.** Defence-in-depth gaps, a name oracle in an export header, an Undo that skips eligibility, and stale comments.

**Accepted residuals.** P22-E3 (no physical unique indexes; the first-create race on an empty table) and the two P22-E9 items were seen as stated and are not re-raised.

## High

### HI-01: A band or appetite change makes stored AI risk proposals unreadable, so pending items vanish and cannot be decided

**File:**
- Root: `apps/backend/src/csrm/risk-scale.ts:52-57` (`riskBands()` and `deriveRating(…, bands = riskBands())`) and `:197` (`acceptProposalAllowed(…, appetite = riskAppetite())`).
- Affected parsers: `csrm/ai/risk-proposals/risk-proposal-envelope.ts:298-303` and `:346-347` (`assertDerivedRating` on the `u-inherent-rating` and `u-residual-rating` units); `api/csrm-assessment/services/assessment-draft-provider.ts:71-74` and `:87` (the suggestion item's derived ratings and its Accept rule, reached from `risk-proposal-envelope.ts:284`).
- Consumers: `csrm/ai/risk-proposals/risk-proposals-read.ts:84-87`, `csrm/ai/risk-proposals/risk-proposal-decisions.ts:101-104` and `api/csrm-ai-run/services/ai-run-record.ts:250`.

**Issue:**
- Phase 22 made `deriveRating` and `acceptProposalAllowed` read the live store.
- The stored-envelope parser (`parseRiskProposal`, through `parseRunProposalFor`) re-checks, on every read, that each rating unit's `proposed` rating equals `deriveRating(likelihood, consequence)`. It also re-checks a suggestion's Accept against `acceptProposalAllowed`.
- Those checks were correct when the run was stored. After the Admin changes `risk-scale` (for example, bands `{4, 9, 16}` become `{4, 8, 12}`), any stored unit whose product falls between the old and new bounds no longer re-derives. `parseRiskProposal` then returns `null` for the whole run.
- The same happens after a `risk-appetite` change that turns a stored Accept suggestion into one that is not allowed.

**Failure scenario:**
1. An analyst has an open risk-rewrite run on an assessment. It proposes `u-residual-rating` with `Possible` × `Moderate`, which is product 9, so Moderate.
2. The Admin stores bands `{4, 8, 12}`, under which 9 is High.
3. Afterwards:
   - `loadRiskProposalRuns` reads the run with `states: null`. The summary logs "has a proposal or decisions that do not read" and counts no open item. The run's pending items disappear from the assessment.
   - A decision on any item of that run, including on the unaffected statement units, fails with 409 `AI_RUN_RECORD_UNAVAILABLE` ("An administrator needs to repair it").
   - `appendAiRunDecisions` refuses the run's Phase 12 field events (`ai-run-record.ts:347` reads the proposal as null).

This hits every assessment with an open AI proposal, and it is caused by a legitimate Admin act. The B-W2 test (`scale-change-effects.integration.test.ts`) covers only a draft *in flight*, not a stored completed run, so nothing catches it. Restoring the old bands brings the runs back, which shows the records are intact and the reader is wrong. Plan 22-06 T-22-06b meant "forward application", not the loss of decisions already on record.

**Fix:**
- Check a rating's derivation against the bands *when the run was stored*, not the live ones. The store-time check in `appendAiRunRecord` (`ai-run-record.ts:321`) already enforces it.
- The simplest correct change: let the read path skip the live re-derivation and accept any `RiskRating` whose likelihood and consequence parse:

```ts
// risk-proposal-envelope.ts
function parseUnit(value, allowed?, residual = false, options: { checkDerivation: boolean } = { checkDerivation: allowed !== undefined }) {
  ...
  if (options.checkDerivation && unitKey === "u-inherent-rating") assertDerivedRating(...);
  if (options.checkDerivation && unitKey === "u-residual-rating") assertDerivedRating(...);
```

- Pass the same flag through `parseAssessmentRiskDraft`, so the stored-read path does not re-apply `deriveRating` or `acceptProposalAllowed`. The adapter's gate (the `allowed` path) keeps both checks.
- Accept-time safety already exists, because `aiAcceptCheck` and `residualRatingAfter` (field-units.ts) re-derive under the current configuration when the item is confirmed.
- Add an integration test: store a completed risk-rewrite run, change the bands, then assert the run still lists its items and a decision succeeds.

## Medium

### MD-01: A reference change row's `subjectLabel` is not bounded, so long Controls cannot be written at all

**File:**
- `apps/backend/src/api/csrm-configuration-change/services/change-log.ts:145-155` (`subjectLabel: entry.subjectLabel` is written as given; only `actorLabel` passes through `bounded()` at `:74-76`).
- `apps/backend/src/api/csrm-administration/services/administration-workflow.ts:184-187` (`referenceSubjectLabel` builds `${controlNumber} ${name}`).
- `apps/backend/src/api/csrm-configuration-change/content-types/csrm-configuration-change/schema.json:16` (`subjectLabel` `maxLength: 255`).
- `apps/backend/src/csrm/configuration/register-reference-change-recording.ts:84`.

**Issue:**
- `administration-query.ts` accepts a Control's `controlNumber` and `name` at up to 255 characters each.
- The change row's subject label joins them, so it can reach 511 characters.
- `writeConfigurationChanges` writes through `strapi.documents(...).create`, which validates `maxLength`. The change-row create therefore throws a ValidationError inside the reference write's transaction.
- The role-change recorder bounds its own label (`register-role-change-recording.ts:90`). The single writer does not, so any other caller is exposed the same way.

**Failure scenario:**
- A Control with `controlNumber` "ISO27001-A.5.1.1" and a 245-character name is valid by the parser. Every create, update, delete and import row for it now fails:
  - an Admin create or update answers 500;
  - an import row is rejected as a write failure;
  - an edit in the Strapi admin panel fails through `register-reference-change-recording`.
- A Control seeded or stored before Phase 22 with such a label can no longer be changed or deleted by anyone. The change log is mandatory, so the reference write fails closed with it.

**Fix:** Bound the label in the one writer, as `actorLabel` is bounded:

```ts
// change-log.ts, writeConfigurationChanges
subjectLabel: bounded(entry.subjectLabel),
```

Add a unit test with a 255-character `controlNumber` and a 255-character `name`.

## Low

### LW-01: `assertAdministrationScope` does not tell read from manage, so reference writes rely on the route policy alone

**File:** `apps/backend/src/api/csrm-administration/services/administration-workflow.ts:71-76`; `apps/backend/src/api/csrm-administration/controllers/csrm-administration.ts:177`, `:226`

**Issue:**
- Phase 22 split the Administration scope into `administrationAccess: "read"` (a human Security Analyst or the Admin) and `"manage"` (the Admin only). Both set `administrationCollectionScope: "all"`.
- The reference workflow's guard still checks only `"all"`. It is used for the reference create, update, delete, import, template and retire/reinstate paths.
- The Phase 22 controllers (configuration settings, request lists, access review, shared views) re-check `"manage"` in the handler. The reference CRUD does not.
- A future route that wires a reference write with `requireAdministrationReadScope` by mistake would let a Security Analyst write reference data, and no handler-level check would catch it.

**Fix:** Add `assertAdministrationManage(state)`, which requires `administrationAccess === "manage"`, and call it in every reference write handler and in `commitAdministrationImport`. Keep `assertAdministrationScope` for reads.

### LW-02: The change-log export's About sheet resolves any user's display name by documentId

**File:** `apps/backend/src/api/csrm-configuration-change/services/access-review.ts:873-877`

**Issue:**
- The change-log export's `describe` looks up `filters.changedBy.documentId` in `idambox-user` with no population restriction, and prints the person's `displayName`.
- The role-holder export (`:714`) resolves the person only within the reviewed population, which follows ruling 19 (lms-only users excluded). The change-log export does not.
- The Admin can therefore confirm that any documentId exists and read its display name, for example an lms-only learner, by passing it as the `changedBy` filter.

**Fix:** Resolve the name only from the change rows' own `actor` relation, for example by reading one matching change row's `actor.displayName`. Otherwise echo the documentId, as the not-found branch already does.

### LW-03: The shared-view transfer Undo skips owner eligibility and the `updatedAt` check

**File:** `apps/backend/src/api/csrm-saved-view/services/shared-view-governance.ts:368-379`

**Issue:**
- With `undoOf`, the transfer checks only that the Admin's `transferred` row is the view's newest row and that its ids match.
- It skips `isEligibleViewOwner`, so the previous owner may have been deactivated or lost the Security Analyst role since the transfer.
- It also skips `expectedUpdatedAt`.
- The Undo has no time bound. Days later it can hand a shared analyst view back to an inactive or non-analyst person, which breaks the owner rule that the forward transfer enforces.

**Fix:** Run the eligibility check for the Undo as well. When the previous owner is no longer eligible, answer 409 `SAVED_VIEW_OWNER_NOT_ELIGIBLE`, as the forward transfer does.

### LW-04: Request-list values are validated against an unlocked read taken before the request lock

**File:** `apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts:128-134`, `:357`, `:383-389`

**Issue:**
- `listsForRequestWrite` reads the divisions and units without a lock and before `withRequestLock`. The request is then written with labels checked against that snapshot.
- An Admin rename or retire that commits in between leaves the request holding a label that is no longer on the list.
- A rename is meant to be refused while a label is in use (`LIST_LABEL_IN_USE`), but its in-transaction usage count runs before the request commits. Both acts therefore succeed, and the request keeps the old label with no row for it on the list.
- The window is short, and the effect is a stale label rather than a security breach.

**Fix:** Read the lists inside the request write's transaction with a shared lock on the named division's row (`forShare`), or re-check `checkRequestListValues` inside the lock before the write.

### LW-05: An unreadable grant row makes the role holders page say "since before", which is false

**File:** `apps/backend/src/api/csrm-configuration-change/services/access-review.ts:309-311`, `:362-364`

**Issue:**
- `recordedGrants` skips a change row that `readChangeRow` cannot read. The role then has no recorded `since`, and `withHeldSince` reports `sinceBefore: recordingStartedAt`.
- This asserts that the grant predates recording, when in fact the grant was recorded and its row is damaged.
- The change log's own reader never drops a row; it shows it as unreadable. This reader drops it and turns it into a claim.

**Fix:** Track the subjects with an unreadable `role-assignment` row and report `since: null, sinceBefore: null` for them, rendered as "since: not readable". Log the row id once.

### LW-06: Clearing a request's division while its business unit is kept is refused as `BUSINESS_UNIT_NOT_ON_LIST`

**File:** `apps/backend/src/csrm/configuration/request-lists.ts:93-96`, `:109-118`

**Issue:**
- When the body clears `division` but leaves `businessUnit` out, `divisionChanged` is true and the stored unit becomes the candidate. `activeUnit(null, …)` then answers `BUSINESS_UNIT_NOT_ON_LIST`, naming a field the caller did not send.
- The rule's intent, that a unit never stays without its division, is sound. The refusal names the wrong field, so the web form highlights `businessUnit` for an act on `division`.

**Fix:** When the division is cleared and the unit is absent, either clear the unit as well and answer `ok` with both null, or refuse with `field: "division"` and a reason that says the unit must be cleared first.

## Info

### IN-01: The `aiPolicySourceNotice` comment says a recorded `null` ceiling means "no classification approved", which is only true in production

**File:** `apps/backend/src/csrm/ai/data-policy.ts:109`

**Issue:** A stored `null` ceiling refuses (`AI_POLICY_NOT_CONFIGURED`) only outside the development runtime (`:67`). In development it means no ceiling. The boot line prints "none" in both cases.

**Fix:** Reword the comment as: "A recorded `null` ceiling reads as `none`: no ceiling, which refuses every run in production and admits every classification in development."

### IN-02: The change-log `fieldLines` comment no longer matches the export (known; P22-E9)

**File:** `apps/backend/src/api/csrm-configuration-change/services/access-review.ts:784`

**Issue:** "every field whole (the file holds what the page's sheet holds)" is stale after the P22-E9 ruling that the export keeps raw field paths. This is recorded as the known item.

**Fix:** Update the comment so it states that raw paths are deliberate.

### IN-03: The change-log subject filter does not escape `%` and `_`

**File:** `apps/backend/src/api/csrm-configuration-change/services/access-review.ts:515`

**Issue:** `$containsi` passes the Admin's text into a `LIKE` pattern. A subject containing `_` or `%` matches more than typed. This is not injection, because Knex parameterises the value, but the filter result is imprecise.

**Fix:** Escape `\`, `%` and `_` before building the clause, or document it as a fuzzy filter.

### IN-04: AI provider call slots have no wait bound

**File:** `apps/backend/src/csrm/ai/provider-call-limit.ts`

**Issue:** The FIFO slot queue has no timeout. With all slots held by stuck provider calls, the questionnaire, draft and proposal jobs queue without limit. Each provider call has its own timeout, so this degrades rather than deadlocks.

**Fix:** Add an optional wait bound that fails the job with the existing provider-unavailable reason.

---

_Reviewed: 2026-12-12T17:27:13Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
