# Phase 22: Configuration Settings and the Change Log

Written on 2026-12-06 by plan 22-01, from `22-CONTEXT.md` D-01 items 1, 2 and 6, D-10 to D-17 with its Orchestrator Confirmations (2026-10-01), `22-RESEARCH.md` §1 to §5, and 22-PLAN-CHECK iteration 2 (2026-12-05 and 2026-12-06) with its rulings 7, 10, 14, 16 and 29, each flagged for the pilot's confirmation. The Admin role is in `docs/contract-gaps/phase-22-admin-role-and-access-review.md` (record 1). Nothing here is built before the pilot's approval below (G-6).

## Gap

Decision 8's risk scale (the level descriptions and the band boundaries) and its risk appetite (the authority, treatment expectation and review interval per rating), decision 17's peer-review threshold, G-3's AI data classification ceiling and decision 2's records retention are code constants or a deployment variable: `risk-scale.ts` (`RISK_SCALE_DESCRIPTIONS`, the bands, `DEFAULT_RISK_APPETITE`), `review-policy.ts` (`DEFAULT_REVIEW_POLICY`), `CSRM_AI_DATA_CLASSIFICATION_CEILING` (12 D-27) and `ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE` (14 D-22). Decisions 1, 2, 8 and 17 make them "defaults the Admin can change", and nothing records who changed what, when or why. The frozen JDL has no configuration and no history entity.

## Approved Compatibility Extension

Two new content types and one new attribute (D-01 items 1, 2 and 6), all additive, relations unidirectional (no `inversedBy`), `"draftAndPublish": false`:

- **`api::csrm-configuration-setting.csrm-configuration-setting`**, collection `csrm_configuration_settings`, displayName `CSRM Configuration Setting`: one row per setting key.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `key` | string, required, unique, maxLength 40 | One of the five keys below. |
| `value` | json, required | The current value, a closed envelope `{ schemaVersion: 1, … }`. |
| `version` | integer, required, min 1 | Raised by one on each write; the write's `expectedVersion` is compared with it. |
| `changedBy` | many-to-one `api::idambox-user.idambox-user` | The Admin who wrote the current value. |
| `changedAt` | datetime, required | When. |

- **`api::csrm-configuration-change.csrm-configuration-change`**, collection `csrm_configuration_changes`, displayName `CSRM Configuration Change`: the append-only change log.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `area` | string, required, maxLength 32 | `configuration`, `request-lists`, `risk-types`, `controls`, `information-systems`, `information-assets`, `shared-views`, `role-assignment`. |
| `subjectType` | string, required, maxLength 32 | `setting`, `division`, `business-unit`, `risk-type`, `control`, `information-system`, `information-asset`, `shared-view`, `user`. |
| `subjectRef` | string, required, maxLength 80 | The subject's key or `documentId`. |
| `subjectLabel` | string, required, maxLength 255 | The subject's label at the time. |
| `action` | string, required, maxLength 32 | `created`, `updated`, `renamed`, `moved`, `retired`, `reinstated`, `imported`, `shared`, `unshared`, `sharing-restored`, `transferred`, `roles-changed`, `deleted`. |
| `changes` | json, required | `{ schemaVersion: 1, fields: [{ field, before, after, truncated? }] }`. |
| `reason` | text, maxLength 500 | The reason, where the act takes one. |
| `actor` | many-to-one `api::idambox-user.idambox-user` | The CSRM user, for origin `csrm`. |
| `actorLabel` | string, required, maxLength 255 | Who made the change, as a snapshot written with the row (as `subjectLabel` is): the actor's display name for origin `csrm`, the operator's name for `identity-platform`, `Seed data` or `Unattributed` for `system`. A departed person's change stays attributable after the `actor` link is gone (the pilot's ruling P22-E1 item 2). |
| `origin` | string, required, maxLength 32 | `csrm`, `identity-platform` or `system`. |
| `originDetail` | json | `{ operator: { id, name, email } }` for `identity-platform`; `{ source: "seed" \| "unattributed" }` for `system`. |
| `batchId` | string, maxLength 64 | One UUID per import apply. |

Strapi's `createdAt` is the instant.

- **On Phase 17's `api::csrm-assessment-round.csrm-assessment-round`:** `criteria` (json), the acceptance round's criteria snapshot (by this record's amendment of `phase-17.1-acceptance-rounds-and-decisions.md`).

Expected link tables (22-03's PRAGMA check confirms): `csrm_configuration_settings_changed_by_lnk` and `csrm_configuration_changes_actor_lnk`. The schema files are three of ruling 3's seven; only 22-03 regenerates and commits `apps/backend/types/generated/contentTypes.d.ts` (form 10 (22)). `actorLabel` is the column `actor_label` (22-03's PRAGMA check).

## The Settings and Their Defaults

Five keys (D-10), each with a closed, versioned envelope, one parser, a code default and one Admin write. A key without a row reads its code default and reports `version: 0`, so a fresh database behaves as the decisions set it, and nothing is written at boot.

- **`risk-scale`** (D-13; decision 8; 18 D-20 to D-22): `bands: { lowMax, moderateMax, highMax }`, each one of the fourteen 5 × 5 products 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25, with `lowMax < moderateMax < highMax < 25` (so each band holds at least one product; defaults 4, 9, 16); `likelihoodDescriptions` (one per label of `LIKELIHOODS`); `consequenceDescriptions` (per label of `CONSEQUENCES`, each `{ financial, operational, regulatoryLegal, reputational, privacy, safety }`); each description 1 to 300 characters after trim; defaults 18-06's `RISK_SCALE_DESCRIPTIONS`. Fixed in this phase: the 5 × 5 structure, the scores, the level labels, the four band labels and the six impact areas.
- **`risk-appetite`** (D-14; ruling 7, option a): the stored value is `bands: Record<RiskRating, { authority: "risk-owner" | "risk-owner-with-executive-approval" | "executive-exception", treatmentExpected: boolean, reviewIntervalMonths: 1–24 }>`. From Low to Critical the authority never weakens (that order), `treatmentExpected` once true stays true, and intervals never lengthen. Defaults decision 8: Low and Moderate, risk owner, no treatment expected, 12 months; High, risk owner with executive approval, expected, 6; Critical, executive exception, expected, 3. The built `RiskAppetiteEntry` keeps its two flags, derived from `authority` and never stored: `exception = authority === "executive-exception"` and `executiveApproverRequired = authority !== "risk-owner"`, and gains `treatmentExpected`; so `DEFAULT_RISK_APPETITE` equals the parsed default exactly. Readers of `treatmentExpected`: the AI's Accept rule (below) and the setting page's preview (22-20); no acceptance rule reads it.
- **`review-policy`** (D-15; decision 17): `peerApproval: "critical" | "high" | "all" | "off"` (17.1's `REVIEW_POLICY_THRESHOLDS`); default `critical`. `off` is allowed (decision 17), with its reason.
- **`ai-data-policy`** (D-16; G-3, G-7, G-20): `ceiling` (one of the four classifications) and `unclassifiedDefault: "Internal" | "Restricted" | "Critical Infrastructure Sensitive"` (never Public). With no row, the ceiling bootstraps from `CSRM_AI_DATA_CLASSIFICATION_CEILING` exactly as 12 D-27 defines it (in development unset means no ceiling; elsewhere generation is refused until it is set) and `unclassifiedDefault` is `Internal`; the read reports `source: "setting" | "deployment" | "none"`. Once a row exists the Admin's value governs, and the variable is ignored, with one boot log line naming the source when they differ. The backend `.example` keeps the variable, described as the bootstrap value. Both harnesses keep pinning the variable empty (12 D-31) and start with no row.
- **`record-retention`** (D-17; decision 2; 14 D-22): `years` (integer 1 to 99); default 7. A recorded rule: the attachment policy point reads it, the files section's retention line shows it, and the production bucket's lifecycle rules implement it as deployment configuration (G-7). No disposal job is built (14 D-22 stands); 19.1 D-34's notification retention is unchanged.

**The write.** `PUT /api/v1/configuration_settings/{settingKey}` with `{ value, expectedVersion, reason }`; the reason through `parseReasonText` (`apps/backend/src/api/csrm-assessment-request/services/revert-reason.ts`; 1 to 500 characters). Refusals: 409 `CONFIGURATION_CHANGED` (with `details.current`, the current read) when `expectedVersion` differs; 400 `CONFIGURATION_INVALID` with `details.problems: [{ path, code }]`, codes `required`, `too-long`, `not-allowed`, `not-increasing`, `band-empty`, `authority-weakens`, `treatment-dropped`, `interval-lengthens`, `out-of-range`, `not-integer`, and `reason` for the reason path, naming each problem. The row and its change row are written in one transaction.

**The reads.** `GET /api/v1/configuration_settings` (every key's current value, version, `changedBy`, `changedAt` and, for `ai-data-policy`, its `source`) and `GET /api/v1/configuration_settings/{settingKey}`.

**The store.** The configuration points keep their synchronous getters and functions (12 D-10's `risk-scale.ts`, 17.1 D-11's `review-policy.ts`, 12-02's `csrm/ai/data-policy.ts`, 14-03's attachment policy), whose bodies now return the Admin-maintained value from one in-memory store, loaded at boot (`apps/backend/src/index.ts`, 22-05) and replaced after each committed change (`onCommit`). The functions keep their explicit argument, which a round's snapshot uses. Strapi runs as one process (R-08-36); a second process would need a refresh signal (R-08-50). The server projects every derived fact (authority, a needed approver, peer approval needed, the policy outcome); the web never computes one (17.1 D-58).

## Changes Apply Forward

- **Nothing recorded moves** (D-11): no setting change rewrites a stored value, a recorded decision or a released record. Each act evaluates under the configuration current at that act, except inside an acceptance round (below).
- **Recorded decisions** keep the authority and review date they hold (17.1 D-32); Phase 20's decision review renews under the appetite current at the review, and refuses `REVIEW_AUTHORITY_MISSING` where that authority has nobody named (20 D-17).
- **Released risks** keep their stored ratings (decision 9; 18 D-21).
- **Readiness** (17.1 D-19; 18 D-21) lists what a change makes outstanding on unreleased work. 17.1's submission readiness gains the risk-scope key `executiveApproverNotNeeded` (label `No executive approver needed`, fixed by clearing through 17.1's executive approver batch with `approverId: null`), and every readiness item gains `follows: "risk-appetite" | "rating-bands" | "peer-review" | null`, set on `executiveApprover`, `executiveApproverNotNeeded`, `peerApproval` and 18's ratings-follow-the-scale key. Nothing changes on its own.

## The Round Criteria Snapshot

`criteria` on the acceptance round is `RoundCriteriaV1` = `{ schemaVersion: 1, takenAt, scale: { version, bands: { lowMax, moderateMax, highMax } }, appetite: { version, bands }, reviewPolicy: { version, peerApproval } }`.

- **Written once** by "Submit final assessment", from the configuration read once at the start of its transaction.
- **Read** by `criteriaFor(round)`: a pre-Phase-22 round (`criteria` null) reads `DEFAULT_ROUND_CRITERIA`; a malformed value fails closed.
- **Governs every in-round act** (ruling 10), including naming an executive approver during an open round: every decision, approval, validity check and review date in the round uses it (17.1 D-26, D-36). The built `?? riskAppetite()` fallbacks (in `decision-sequence.ts`, and the in-round readers `release-mapping.ts` and `executive-approvers.ts` among them) become the snapshot's evaluator, and the static guard pins the corrected inventory (22-07). A change therefore reaches an assessment at its next submission.
- **Response rounds carry none.**
- **The acceptance round summary** gains `criteria: { takenAt, scaleVersion, appetiteVersion, reviewPolicyVersion } | null` and `criteriaDifferFromCurrent: boolean`.

**The AI's Accept rule** (D-14; ruling 7). The built `acceptProposalAllowed(rating)` gains an optional second argument, `acceptProposalAllowed(rating, appetite = riskAppetite())`, and is true only for Low or Moderate whose appetite authority is `risk-owner` with `treatmentExpected: false`. Decision 8's limit stays fixed (12 D-11, 16 D-38); a tightened appetite narrows the AI and a widened one never widens it (the comment in `risk-scale.ts` stands).

**The AI data policy's reach** (D-16). Every refusal (12 D-28; Phase 14's inclusion refusal) reads the one policy module, and a job checks again when it runs, so a lowered ceiling refuses a queued job. The refusal copy names the Admin's AI data policy instead of the deployment variable (22-24). BE2-13's bound on concurrent AI provider calls is built beside the policy getter in 22-06, as a code constant with an `.example` override defaulting to the constant (ruling 16).

## The Change Log

- **What it holds** (D-12): one append-only row per configuration, list, reference data, shared-view and role change: who (or the origin), when, the area, the subject with its label then, the action, each changed field's old and new value, the reason, and an import's batch id. Each value in `changes.fields` is a string, number, boolean, null or string array, bounded to 1,000 characters (`truncated: true` when cut).
- **One writer,** `writeConfigurationChanges`, called inside the change's own transaction by the Admin's operations (records 1 to 3) and record 1's role-change middleware. No route writes, updates or deletes a row; no row is ever deleted. An import apply writes one `imported` row per created or updated record with one `batchId` per apply. `writeConfigurationChanges` writes `actorLabel` on every row (22-05).
- **The read.** `ConfigurationChange` = `{ id, createdAt, area, subjectType, subjectRef, subjectLabel, subjectExists, action, fields, reason, changedBy, batchId }`.
  - `changedBy` is `{ kind: "person", documentId: string | null, displayName }`, `{ kind: "identity-platform", operator }` or `{ kind: "system", source }`.
  - **A departed person** (actor link gone) reads `{ kind: "person", documentId: null, displayName: <actorLabel> }`. It is shown as `{name} (deleted user)` and is never dropped (22-02's P22-E1 follow-up; the pilot reversed 22-02 decision 16).
  - **An unreadable row** is one that fails the closed vocabulary. It is served in its place as `ConfigurationChangeUnreadable` (`{ id, createdAt, unreadable: true, problems }`, `problems` drawn from 22-02's `CHANGE_ROW_PROBLEMS`). It is logged once per read, never dropped.
  - **The items** of the list and of a setting's `recentChanges` are `ConfigurationChangeItem` (`oneOf` the two, told apart by `unreadable`).
  - **The list's `meta`** carries the page's `unreadable` count. `meta.pagination.total` counts every stored row the filters select, so the total equals the rows the pages show (Phase 21's D-26).
  - **Filters** apply to the stored columns in the database.
  - **The export** writes a departed person as `{name} (deleted user)`. It writes an unreadable row in its place with `Change` `Couldn’t be read` and its other cells `Not recorded` (22-UI-SPEC pilot amendment 10).
  - **The routes:** `GET /api/v1/configuration_changes` (record 1's `function.access_review.change_log_api.api.01`), paginated (`pageSize` 10, 25, 50 or 100), newest first, filtered by area, subject, actor and date range, and its export, Phase 19's view `change-log` (`.api.02`). Admin only; everyone else 403. Each setting page shows its own latest five.

## Hidden From the Admin Panel

The two types carry `"pluginOptions": { "content-manager": { "visible": false }, "content-type-builder": { "visible": false } }`, as `apps/backend/src/api/lms-public-rate-limit-bucket/` does (A-W3), so Strapi's Content Manager does not list them, and their write permissions are withheld from every admin role. Their folders mount no core route: 22-05 adds custom operation routes beside `csrm-configuration-setting` and a service beside `csrm-configuration-change`, the `csrm-saved-view` form. A Strapi administrator can still read a row by a direct Content Manager URL (R-08-47), privileged operator access outside CSRM's role model, as 14 D-08 records the Media Library.

## Operations, Functions, Reasons and Bounds

- `function.configuration.settings_api` (`Configuration Settings API`; API-only; `role.admin` only): `.api.01` `GET:/api/v1/configuration_settings`, `.api.02` `GET:/api/v1/configuration_settings/{settingKey}`, `.api.03` `PUT:/api/v1/configuration_settings/{settingKey}`. Served by 22-05 (lms's non-SCIM served count 197 to 200), each route in the form record 1 states (`idambox-keycloak`, `global::csrm-app-enabled`, then `global::csrm-authorization`), each in `ADMIN_ONLY_OPERATIONS` in the commit that serves it.
- The change log read and export: record 1 (`function.access_review.change_log_api`; 22-12).
- **Reasons:** `CONFIGURATION_CHANGED` (409), `CONFIGURATION_INVALID` (400), registered by 22-03 in `CONFLICT_REASONS`, both specification enums and the web mirror.
- **Bounds:** descriptions 1 to 300; reasons 1 to 500; months 1 to 24; years 1 to 99; change values 1,000 characters; `pageSize` 10, 25, 50 or 100; keys 40; areas, subject types, actions and origins 32.

## Write Discipline

- A setting row is written only by the Admin's write, under `forUpdate` on the row and the version compare, with its change row in the same transaction; a refused or stale write writes neither.
- The store is replaced only after the transaction commits (`onCommit`); a rolled-back write leaves it unchanged.
- The change log is written only by `writeConfigurationChanges`; a static guard allow-lists its callers.
- The round's `criteria` is written once, by "Submit final assessment", and never updated.

## What This Extension Does Not Add

- Renamed level or band labels, a different matrix shape, a custom matrix or more impact areas (D-13).
- A disposal job, legal hold or purge (14 D-22 stands); a shorter notification retention (19.1 D-34 stands).
- Reminder settings: 20 D-26's timings stay in code, not taken over (ruling 29; G-18, NOTIFY-02).
- Ageing settings: 21 D-12's ageing bands stay in code, not taken over (ruling 29).
- Dual control for setting changes.
- An Admin setting for the AI Accept limit: the appetite narrows it but never widens it.
- Any reach of a setting change into an open acceptance round, a recorded decision or a released record.

## Audit Semantics and Limitation

The change log is the dated record of every change made through CSRM's operations and record 1's middleware, from deployment on. A Strapi admin panel edit of the four reference types is recorded by 22-11's panel recorder, as role and status edits are by the role-change middleware: one row per change, origin `identity-platform`, with the operator (the pilot's ruling P22-E1 item 7). It does not record a write CSRM's own operations already record. What remains unrecorded (R-08-48 as narrowed, R-08-49):
- an IdamBox User's fields other than roles and status, edited in the panel;
- a reference write made through neither CSRM's operations nor an admin-panel session (a script, a seed, a direct Document Service call);
- any write through the query layer or a database console.

Earlier values have no rows: a key without a row reads its default and `version: 0`. The store is in-process (R-08-50). On SQLite `forUpdate` is omitted by knex, so the suites prove the serialised outcome only; the lock is proven on PostgreSQL only (R-08-37).

## Migration

None. The change is additive: Strapi's schema sync creates `csrm_configuration_settings`, `csrm_configuration_changes` and their two link tables, and adds the round's `criteria` column; `apps/backend/database/migrations/` stays empty (the 06.1 to 21 precedent). The proof boots a fresh test database: every key reads its default with `version: 0`, and every pre-Phase-22 round reads `DEFAULT_ROUND_CRITERIA`. The operator's development database shows the tables after the orchestrator's next Strapi start.

## Dated Amendments

This record's amendments, each dated 2026-12-06 and listed in record 1's "Dated Amendments": `phase-12-ai-run-record-and-provenance.md` (the ceiling's source and the narrowed Accept rule, with record 4's manual origin), `phase-14-request-attachments.md` (the retention source), `phase-17.1-acceptance-rounds-and-decisions.md` (the round snapshot), `phase-17.1-review-and-peer-approval.md` (the review policy setting), `phase-18-risk-scales-and-rating-override.md` (the scale's source) and `phase-20-reminders-and-email.md` (reminder timings not taken over); R-08-36, R-08-37 and R-08-45 in the residual register gain dated sentences, and R-08-47, R-08-48 and R-08-50 are new.

## Affected Workstreams

By reference to record 1 (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"), whose four greps of 2026-12-06 and positions (1) to (6) cover this record: `csrm` is the only workstream whose application reads or writes the settings or the change log; `lms`, `iam` and `demo` call none of their operations (grep B printed nothing over any of the three; no direct caller another workstream owns names `/api/v1/configuration_settings` or `/api/v1/configuration_changes`).

This record's own reach:

- **iam:** two new link tables to `idambox_users`, `csrm_configuration_settings_changed_by_lnk` and `csrm_configuration_changes_actor_lnk`, written through the Document Service relation and read through relations only; the IdamBox User schema gains no attribute. The change log records iam's provisioning writes only where they change a csrm role (record 1, ruling 19).
- **lms:** the three configuration routes raise the non-SCIM served count in `lms-transport-identity.unit.test.ts` by 3 at 22-05 (197 to 200); the settings count stays 133.
- **demo:** none; the settings start at their defaults, so demo's showcase sees the decision 8 and 17 behaviour unchanged.
- **The shared files** this record's work touches, each as record 1's position (2) states: `apps/backend/src/policies/csrm-authorization.ts`, both catalogue copies, `docs/references/specification.json`, `docs/references/served-operations.json`, `apps/backend/src/index.ts`, `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/contract-catalogue.integration.test.ts` (`PHASE22_CONTRACT_DELTA`; `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged), `apps/backend/tests/lms-transport-identity.unit.test.ts` and `apps/backend/types/generated/contentTypes.d.ts` (22-03 only). lms's generated client drifts until lms regenerates it (record 1, position (5)).

**Backward compatibility:** additive for every workstream; no existing operation, field or reason changes meaning, and a fresh database behaves exactly as at the base until the Admin records a value. The change log's person `documentId` is nullable (a departed person), and its list and `recentChanges` serve `ConfigurationChangeItem` with `meta.unreadable` (P22-E1 item 2). Both are new operations, so no existing consumer changes.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 22 lands before the pilot's dated approval of the four Phase 22 records and the eighteen Phase 22 amendments (D-01, G-6); plan 22-02's pure modules, which change none of them, are the only Phase 22 code before it.

Status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
