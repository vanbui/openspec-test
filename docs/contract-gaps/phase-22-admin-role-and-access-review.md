# Phase 22: The Admin Role, the Re-grant and the Access Review

Written on 2026-12-06 by plan 22-01, from `22-CONTEXT.md` D-01 to D-09, D-26 and D-28 with its Orchestrator Confirmations (2026-10-01), `22-RESEARCH.md` §1 to §5, and 22-PLAN-CHECK iteration 2 (2026-12-05 and 2026-12-06) with its rulings 1 to 35, each flagged for the pilot's confirmation. The configuration and change log are in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2), the lists, Risk Type retirement, the asset owner and shared-view governance in `docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md` (record 3), and the manual start in `docs/contract-gaps/phase-22-manual-start.md` (record 4). Nothing here is built before the pilot's approval below (G-6).

## Gap

The role-function catalogue has no Admin. Every Administration Function (the four reference lists and their four details Functions) is held by `role.security_analyst` alone, so the analyst who assesses risk also maintains the Risk Types, controls, information systems and information assets the assessment reads. Nothing lists who holds which CSRM role, and nothing records a role change: roles are assigned in the identity platform (08 D-36, D-44), and CSRM keeps no trace of the assignment (UAT-061). The service agent role, `role.security_analyst_agent`, still holds fourteen explicit Functions (12 D-33, 16 D-44: "the agent keeps its other grants"), though no product path or planned workflow uses it.

NEXT-WAVE-DECISIONS decision 1 settles all three: an Admin owns reference data and configuration, holds no Security Analyst grant, reads a read-only, exportable view of role holders, and every change is recorded; roles stay assigned in the identity platform. This reverses the brief's "Security Analyst Library and Inventory Management" in part (D-04; the brief's dated note of 2026-10-01) and the "explicit human Security Analyst Administration scope" of `phase-06-administration-import-contract.md`.

## Approved Compatibility Extension

- **A new role,** `role.admin`, catalogued in both copies (D-02, D-05).
- **A re-grant:** the eight Administration Functions keep their reads and gain `role.admin`; their writes move, with names, URLs and descriptions unchanged, into four API-only manage Functions held by `role.admin` only (G-B5's built ids below).
- **Five new Admin-only API Functions** for configuration, the lists, the role holders read, the change log read and shared-view governance (records 1 to 3), and one human-analyst-only Function for the manual start (record 4).
- **Two policy scopes** in `apps/backend/src/policies/csrm-authorization.ts` replacing `requireAnalystAdministrationScope`.
- **One Admin-only read and its export** of role holders (D-07), and **always-on role-change recording** into record 2's change log (D-08).
- **The agent's explicit grants withdrawn** (D-09).

No attribute is added to `IdamBoxUser`, `Role`, `Function` or `FunctionApi` (decision 1; 08 D-36). The role-change rows are record 2's `csrm_configuration_changes` rows with area `role-assignment`.

## The Admin Role

- `role.admin`, name `Admin`, application `csrm`, `birthright: false`, description `Owns CSRM's reference data and configuration: Risk Types, controls, information systems and assets, the risk criteria, the review and AI data policies, records retention, request lists and shared register views; reads role holders and the change log. Holds no Security Analyst grant. Roles are assigned in the identity platform.`
- **Explicit and assigned in the identity platform** (the IdamBox User records, administered outside CSRM's API), never in CSRM (decision 1; ADMIN-08 criterion 2; 08 D-36).
- **The Requestor birthright:** its holder, like every active user, raises requests, decides risks as a nominated owner or executive approver, and reads their own notifications and reminders (19.1, 20).
- **No Security Analyst grant** (decision 1; G-1). Every analyst operation refuses the Admin (403): the queues, questionnaires, assessments, the register, assignment, generation, the manual start, risk and control edits, bulk edits and analyst exports, and every Phase 21 insight and report read (21 D-25; ruling 18): the report records, the heat map, cycle times, the trend, AI assistance, the dashboard and the leadership reads. 22-04 enumerates every Phase 21 operation for the `admin` matrix caller (403); 22-18 proves the permission state on every Phase 21 route and an Admin Home with no figures; 22-25's browser sweep visits every Phase 21 route as the Admin.
- **Never assignee, reviewer or peer approver:** those predicates need the human analyst role (13 D-06; 17.1 D-13), so naming the Admin is refused 409 `ASSIGNEE_NOT_ELIGIBLE` or `PEER_APPROVER_NOT_ELIGIBLE`. As any first-line person (19.1 D-07's `isEligiblePerson`), an Admin may be a risk owner, executive approver or treatment owner; the change log and forward-only application (record 2) are the compensating controls.
- **A dual holder** (Admin and Security Analyst) holds both sets of rights, because IdamBox grants are additive; CSRM does not refuse the combination, and the role holders read flags it (`admin-and-security-analyst`).

## The Re-grant and the Policy Scope

**Kept reads (never renumbered).** The eight Administration Functions keep their ids, names and menu paths, gain `role.admin` beside `role.security_analyst`, and keep their reads under their built ids: on each list Function (`function.administration.risk_types`, `.controls`, `.information_systems`, `.information_assets`) `.api.01` (list) and `.api.07` (Phase 19's export: `function.administration.risk_types.api.07` is `GET:/api/v1/risk_types/export?format={format}`); on each details Function (`function.administration.risk_type_details`, `.control_details`, `.information_system_details`, `.information_asset_details`) `.api.01` (detail) and `.api.03` (Phase 20's usage: `function.administration.risk_type_details.api.03` is `GET:/api/v1/risk_types/{riskTypeId}/usage`). Each Function's description narrows to reading (for example `Lists, searches and exports reusable risk definitions used by the AI and analysts to contextualize risks within assessments.`).

**Moved writes.** The writes move, names, URLs and descriptions unchanged, into four API-only Functions held by `role.admin` only, with new ids in the built order:

| New Function | Name | `.api.01` create | `.api.02` import | `.api.03` import preview | `.api.04` import template | `.api.05` import error report | `.api.06` update |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `function.administration.risk_types_manage_api` | `Manage Risk Types API` | from `risk_types.api.02` | from `.api.03` | from `.api.04` | from `.api.05` | from `.api.06` | from `risk_type_details.api.02` |
| `function.administration.controls_manage_api` | `Manage Controls API` | from `controls.api.02` | from `.api.03` | from `.api.04` | from `.api.05` | from `.api.06` | from `control_details.api.02` |
| `function.administration.information_systems_manage_api` | `Manage Information Systems API` | from `information_systems.api.02` | from `.api.03` | from `.api.04` | from `.api.05` | from `.api.06` | from `information_system_details.api.02` |
| `function.administration.information_assets_manage_api` | `Manage Information Assets API` | from `information_assets.api.02` | from `.api.03` | from `.api.04` | from `.api.05` | from `.api.06` | from `information_asset_details.api.02` |

So `function.administration.risk_types_manage_api.api.06` is `PATCH:/api/v1/risk_types/{riskTypeId}`. The Risk Types Function also holds `.api.07` retire `POST:/api/v1/risk_types/{riskTypeId}/retire` and `.api.08` reinstate `POST:/api/v1/risk_types/{riskTypeId}/reinstate` (record 3; 22-09). The seeder reconciles FunctionApis by URL, so an existing database moves each row to its new Function on the next start; 22-04 proves it.

**New Admin-only Functions** (API-only, `role.admin` only): `function.configuration.settings_api` (record 2), `function.configuration.request_lists_api` and `function.saved_views.governance_api` (record 3), and `function.access_review.role_holders_api` (`Role Holders API`: `.api.01` `GET:/api/v1/role_holders`, `.api.02` `GET:/api/v1/role_holders/export`) and `function.access_review.change_log_api` (`Change Log API`: `.api.01` `GET:/api/v1/configuration_changes`, `.api.02` `GET:/api/v1/configuration_changes/export`). The human-analyst-only `function.generation.manual_start_api` is record 4's. The catalogued, unserved `function.risk_assessment_requests.new_request.api.01` (`GET:/api/v1/assessment_requests/form_metadata`) becomes served under the Requestor birthright with the lists (record 3); Phase 20's `function.risk_assessment_requests.field_suggestions_api` keeps `role.security_analyst` only.

**The policy scopes** (D-02). In `csrm-authorization.ts`: `ADMIN_ROLE_NAME = "Admin"` and `hasAdminOperation(roles, operation)`; the route configs `requireAdministrationReadScope` (the reference reads: list, detail, export, usage; granted through the human Security Analyst or the Admin role) and `requireAdminScope` (every reference write and every Admin-only operation; granted through the Admin role only) replace `requireAnalystAdministrationScope`; the state gains `administrationAccess: "read" | "manage"` beside `administrationCollectionScope: "all"`. The picker branches of `phase-06-administration-import-contract.md` are unchanged.

**The operation sets.** The policy exports `REFERENCE_DATA_MANAGE_OPERATIONS` (22-04's twenty-four moved writes: four collections × create, import, import preview, import template, import error report and update) and `ADMIN_ONLY_OPERATIONS`, which opens with it and is spread into `SERVICE_IDENTITY_REFUSED_OPERATIONS`. Recorded planning decision (pending the pilot's confirmation): because `authorization-matrix.integration.test.ts` requires every member of `SERVICE_IDENTITY_REFUSED_OPERATIONS` to be served with a matrix row, `ADMIN_ONLY_OPERATIONS` lists only served literals: 22-04 the twenty-four moved reference writes, and each later plan its own Admin-only literals in the commit that serves them (22-05 the three configuration operations; 22-09, 22-10, 22-12 and 22-13 theirs). The four reference exports and the four usage reads leave `HUMAN_ANALYST_ONLY_OPERATIONS` (and its matrix mirror), stay in `SERVICE_IDENTITY_REFUSED_OPERATIONS`, and are gated by the read scope: the human-analyst-only literal goes from 74 to 66 at 22-04, with its history line. The two manual-start operations join `HUMAN_ANALYST_ONLY_OPERATIONS` in 22-14 (record 4): 66 to 68.

**The refusal sentences** (recorded planning decision, pending the pilot's confirmation). A reference read refused to a caller without either role reads `CSRM reference data requires a human Security Analyst or the Admin role.`; a reference write refused to a Security Analyst reads `CSRM reference data changes require the Admin role.`; the service identity keeps its family sentences, and on a reference write reads `CSRM reference data changes are refused to automation identities.` Every other Admin-only operation takes the generic pair, which 22-04 builds with the reference pair so later plans add literals only: a person refused reads `CSRM administration requires the Admin role.` and the service identity `CSRM administration is refused to automation identities.` The reference pair answers an Admin-only operation whose URL lies under one of the four reference collections (`/api/v1/risk_types`, `/api/v1/controls`, `/api/v1/information_systems`, `/api/v1/information_assets`), so 22-09's retirement and reinstatement read it too; the generic pair answers every other.

**The route form** (G-B7; ruling 6). Every Phase 22 route names `auth: { strategies: ["idambox-keycloak"] }` and the policies `global::csrm-app-enabled` then `{ name: "global::csrm-authorization", config: { operation, … } }`, the form of every built csrm route (`apps/backend/src/api/csrm-analyst-insight/routes/report-records.ts`), in a new route file that lms's 02-07 does not count (22-14's in a new `routes/manual-start.ts`).

**`/v1/me/access`** reports the Admin's operations by the same primitives (ADR 0004); the web's capabilities are presentation only.

## Role Holders and Their Export

`GET /api/v1/role_holders` (`function.access_review.role_holders_api.api.01`; Admin only), with the query `role` (`any-explicit` default, `admin`, `security-analyst`, `security-analyst-agent`, `requestor-only`, `all`), `status` (`any` default, `active`, `inactive`), `notes` (`any`, `none`, absent), `page` and `pageSize` (10, 25, 50 or 100), returns:

`{ data: { roles: [{ key, name, description, holders }], people: [{ documentId, displayName, username, email, accountStatus, roles: [{ key, name, since, sinceBefore }], identityLinked, reviewNotes: [{ code, roles? }] }], recordingStartedAt }, meta: { pagination } }`

- **csrm roles only** (ruling 19, option a, confirmed by the pilot's ruling P22-E1 item 3; C-B4). The read covers only roles whose application is `csrm` (`role.admin`, `role.security_analyst`, `role.security_analyst_agent`, and the Requestor birthright implicitly) and the users holding them.
  - A user holding only another application's roles is never listed, never counted in any summary row, and never exported. Those roles are lms's Parent, Student and Tutor, and iam's `role.identity_provisioning`.
  - A user holding roles of both kinds shows only the csrm roles.
  - `requestor-only` is the active users whose explicit roles are none, or only csrm's Requestor.
  - The read, the counts and the export all use one query.
  - The reason is privacy: lms holds children's records under consent rules.
- **`identityLinked`** is true when `externalSubject` is set (the Keycloak link).
- **`since`** comes from the latest `role-assignment` change row that added the role; where none exists, `sinceBefore` is `recordingStartedAt` (the earliest `role-assignment` row's instant), or the read's instant when no row exists at all.
- **Review notes,** which inform and block nothing (X-79): `admin-and-security-analyst` (an active holder of both, D-05), `holds-agent-role` (any holder of the Security Analyst Agent role, D-09) and `inactive-with-role` (an inactive user still holding an explicit csrm role, with `roles`).
- **The export,** `GET /api/v1/role_holders/export` (`.api.02`), is Phase 19's view `role-holders` in `export-vocabulary.json` (both copies) through `runListExport`, CSV and XLSX with the About sheet, logged as `export.completed` (D-07; record 1's amendment of `phase-19-exports-and-export-log.md`).
- **Read-only:** nothing assigns, removes or changes a role or an account; the page says roles are assigned in the identity platform.

## Role Changes Recorded

A document middleware, `registerRoleChangeRecording(strapi)`, registered at boot and always on (ADR 0002's pattern), diffs the database before and after every create, update, clone or delete on `api::idambox-user.idambox-user` (when the data names `roles` or `accountStatus`, and on any create, clone or delete) and on `api::role.role` (when the data names `idamboxUsers`, and on any delete), so both sides of the user-role relation are covered, whatever the path: the identity platform's administration in the Strapi admin panel, the seeds, or Keycloak and SCIM provisioning.

- **One row per changed user,** written by record 2's one writer `writeConfigurationChanges` in the same transaction: area `role-assignment`, subject type `user` with the user's `documentId` and display name, action `roles-changed` (or `deleted` for a user delete), and the fields `roles` (the csrm role names, sorted) and `accountStatus`, before and after.
- **When:** only when the user's sorted set of csrm roles changed, or their status changed while they held a csrm role before or after (ruling 19: lms's and iam's roles are never recorded).
- **Origin and operator:** from `strapi.requestContext.get()?.state` (22-RESEARCH §1): a Strapi administration user gives origin `identity-platform` with `originDetail.operator: { id, name, email }`; a CSRM user gives origin `csrm` with `actor`; otherwise origin `system` with `originDetail.source` (`seed` under `runWithChangeSource("seed", …)`, or `unattributed`).
- **From deployment, no reconstruction** (21 D-08's posture): role holders read "since before {date}" for every earlier assignment.

## The Service Agent's Role Review

- No product path or planned workflow uses `role.security_analyst_agent`: AI runs are human-initiated (12 D-32, D-33).
- **Every explicit grant is withdrawn** in both catalogue copies by 22-16: the role leaves every Function's `roleIds` and has `functionIds: []` (today it holds fourteen: the dashboard, request details, requests, questionnaires and their details, assessments and their details, the risk register, risk details, mitigation controls and their details, reports, alerts and `function.current_user.access_api`). Its description becomes `Reserved for an approved automation workflow. Holds no CSRM grant until that workflow defines its own Functions; a holder keeps only the Requestor birthright, less every operation Strapi refuses the service identity.`
- **The Requestor birthright is unchanged** (AGENTS.md): a holder keeps only the birthright (which itself holds the dashboard, request details and `function.current_user.access_api`), less every operation Strapi already refuses the service identity. Those refusals stay as defence in depth: `HUMAN_ANALYST_ONLY_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS` (with `ADMIN_ONLY_OPERATIONS` spread into it) and 19.1 D-07's predicate. The role holders read flags every holder (`holds-agent-role`) for deactivation in the identity platform.
- **The matrix:** the `serviceAgent` column turns to 403 on every route its explicit grants reached; its Requestor rows are unchanged, and the seeded agent identity stays as the proof.
- **Reverses** 12 D-33's and 16 D-44's "keeps its other grants". Each record that names the agent's access takes a Phase 22 amendment or a dated pointer to this section (D-09): the amendments to `phase-06-administration-import-contract.md`, `phase-07-derived-insights.md`, `phase-12-ai-run-record-and-provenance.md`, `phase-14-request-attachments.md`, `phase-18-risk-scales-and-rating-override.md`, `phase-18-bulk-risk-changes-and-import.md`, `phase-19-exports-and-export-log.md` and `phase-19-import-tolerance.md` state it; `phase-13-request-assignment.md`, `phase-13-request-notes.md`, `phase-16-risk-withdrawal-and-history.md`, `phase-17-participant-read.md` and `phase-19.1-notifications.md` take one pointer each. Recorded planning decision (pending the pilot's confirmation): a pointer records no change of its own, so it carries no approval line; this record's approval covers it.

## Operations, Functions, Reasons and Bounds

| Operation | FunctionApi | Grant | Plan |
| --- | --- | --- | --- |
| The 24 moved reference writes | `function.administration.<kind>_manage_api.api.01` to `.api.06` | `role.admin` | 22-04 |
| Risk Type retire, reinstate | `function.administration.risk_types_manage_api.api.07`, `.api.08` | `role.admin` | 22-09 |
| The reference reads (list, detail, export, usage) | kept ids `.api.01`, `.api.07`; details `.api.01`, `.api.03` | `role.security_analyst`, `role.admin` | 22-04 |
| `GET /api/v1/role_holders`, `GET /api/v1/role_holders/export` | `function.access_review.role_holders_api.api.01`, `.api.02` | `role.admin` | 22-12 |
| `GET /api/v1/configuration_changes`, `…/export` | `function.access_review.change_log_api.api.01`, `.api.02` | `role.admin` | 22-12 |
| Configuration, lists, shared-view governance | record 2, record 3 | `role.admin` | 22-05, 22-10, 22-13 |
| The manual start | record 4 | `role.security_analyst` (human only) | 22-14 |

- **Reasons reused:** `ASSIGNEE_NOT_ELIGIBLE` and `PEER_APPROVER_NOT_ELIGIBLE` for the Admin (409). No new reason is added by this record; records 2 to 4 add theirs, all registered by 22-03 in `CONFLICT_REASONS`, both specification enums and the web mirror.
- **Bounds:** role holders `pageSize` 10, 25, 50 or 100; the export follows Phase 19's row cap.
- **The catalogue design note:** one note, note 21 with the prefix `Phase 22 `, records the re-grant, the Admin-only Functions, the agent's withdrawal and the served form metadata; 22-04 adds it with the first Phase 22 Function, and later plans extend its text only through the delta's image rule.

## Write Discipline

- The catalogue's docs copy is edited, then copied byte-identical over the bootstrap copy; `roles[].functionIds` and `functions[].roleIds` are kept in step.
- No route writes a role, a user or an account (08 D-36, D-44). The role holders read and its export only read.
- The role-change rows are written only by the middleware, through `writeConfigurationChanges`, in the transaction of the change; no route writes, updates or deletes one.
- Every new operation is refused to the service identity (`SERVICE_IDENTITY_REFUSED_OPERATIONS`); nothing new is granted to `role.security_analyst_agent`.

## What This Extension Does Not Add

- Role assignment, removal or change through CSRM, user or account writes, or any IAM route (08 D-36, D-44; decision 1).
- Dual control for role changes (ADMIN-08 criterion 2's path is not taken: roles are assigned outside CSRM).
- A refusal of the Admin and Security Analyst combination: it is flagged, not refused.
- Reconstruction of role assignments before deployment.
- Any lms or iam role in the role holders read or the change log (ruling 19).
- Any grant to `role.security_analyst_agent`.

## Audit Semantics and Limitation

The `role-assignment` rows record every change to a user's csrm roles or status made through Strapi's Document Service, from deployment on, with its origin.

The same Content Manager pattern records the four reference types edited in the Strapi admin panel (22-11 Task 3; the pilot's ruling P22-E1 item 7):
- Covered: Risk Types, controls, information systems and information assets, on create, update, delete and clone.
- When: only on an admin-panel session.
- What is written: one change row per change, in the write's transaction, with origin `identity-platform` and the panel operator.
- What is not: no row is written for a write made through CSRM's operations, which record their own (no double logging).

A write through the query layer or a database console bypasses the document middleware and is not recorded (R-08-49); R-08-48 narrows to what remains: an IdamBox User's fields other than roles and status edited in the panel, and reference writes made through neither CSRM's operations nor an admin-panel session. The rows are a record, not a control: no gate reads them. On SQLite the middleware's before-and-after reads run in the same transaction; the PostgreSQL behaviour is R-08-37's.

## Migration

None. The change is additive: the catalogue gains one role, nine Functions (four manage, five Admin-only) and the manual-start Function (record 4), and Strapi's seeder reconciles FunctionApis by URL, so on the next start each moved write's row moves to its new Function and each kept read keeps its id; 22-04 proves it on a database seeded at the base. `apps/backend/database/migrations/` stays empty (the 06.1 to 21 precedent). Role holders read "since before {date}" for every assignment made before deployment.

## Dated Amendments

Each is one `## Phase 22 amendment (2026-12-06): {title}` section appended after its record's last section, with its own `### Affected Workstreams`, approved with these records. Eighteen amendments, by file:

- `phase-04-deterministic-draft-jobs.md`: a draft created without a job (record 4).
- `phase-06-administration-import-contract.md`: the Admin's reference data (records 1 and 3, one section).
- `phase-06.8-questionnaire-governance-facts.md`: started without AI (record 4).
- `phase-07-derived-insights.md`: the Admin reads no insight, and the agent holds none (record 1).
- `phase-12-ai-run-record-and-provenance.md`: the AI data policy setting, the narrowed Accept rule and the manual origin (records 2 and 4).
- `phase-14-request-attachments.md`: retention read from the setting (record 2).
- `phase-17.1-acceptance-rounds-and-decisions.md`: the round's criteria snapshot (record 2).
- `phase-17.1-review-and-peer-approval.md`: the review policy setting (record 2).
- `phase-18-risk-scales-and-rating-override.md`: the published scale's source (record 2).
- `phase-18-saved-views.md`: shared-view governance (record 3).
- `phase-18-bulk-risk-changes-and-import.md`: retired Risk Types (record 3).
- `phase-19-exports-and-export-log.md`: the access review's exports and the Admin's reference exports (record 1).
- `phase-19-import-tolerance.md`: reference imports are the Admin's (records 1 and 3).
- `phase-20-treatment-tracking.md`: usage reads, the suggestions read and the lists (records 1 and 3).
- `phase-20-followup-amendment.md`: the placement of items 3, 4, 6, 7, 10, 11 and 12.
- `phase-20-reminders-and-email.md`: reminder timings not taken over (record 2).
- `phase-21-stage-history.md`: the manual-start cause, the deferrals and the ageing bands (record 4; ruling 9).
- `phase-21-ai-job-history.md`: the manual start reads failed and interrupted runs (record 4).

Five dated pointers (`## Phase 22 pointer (2026-12-06): the Security Analyst Agent's grants`) to "The Service Agent's Role Review": `phase-13-request-assignment.md`, `phase-13-request-notes.md`, `phase-16-risk-withdrawal-and-history.md`, `phase-17-participant-read.md` and `phase-19.1-notifications.md`.

The residual register (`docs/security/phase-08-residual-risks.md`) gains R-08-47 to R-08-50 (R-08-48 narrowed by the pilot's ruling P22-E1 item 7) and dated sentences in R-08-36, R-08-37 (MD-04's fan-out and LW-08's index, per P22-E1 item 8) and R-08-45; STATE's Deferred Items gains ruling 9's, ruling 29's and F-I4's rows.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The four greps, each run on 2026-12-06 from the repository root at `1996b77b` (the base, the base's record commit and this plan's direction commit only, so its code equals the base's):

- **Grep A**, the shared files Phase 22 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|strapi-http-harness|contract-catalogue|lms-transport-identity|authorization-matrix|contentTypes\.d\.ts|seed-csrm-data|idambox-realm|development-fixture-subjects" .planning/workstreams/iam/` printed 47 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 217 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed 2 files (exit status 0): `phases/02-full-local-stack-bootstrap-and-reset/02-CONTEXT.md` and `02-REVIEW.md`.
- **Grep B**, Phase 22's own names: `grep -rlE "csrm-configuration-setting|csrm-configuration-change|csrm-division|csrm-business-unit|role\.admin|PHASE22_CONTRACT_DELTA|phase22-contract-before|phase-22-|configuration_settings|configuration_changes|role_holders|shared_views|without_ai" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** outside `apps/csrm`, `apps/backend/src/api/csrm-*` and `apps/backend/tests`: `git grep -lE "api/v1/(configuration_settings|configuration_changes|role_holders|divisions|business_units|shared_views)|without_ai|v1/(risk_types|controls|information_systems|information_assets)" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*' ':!apps/backend/tests'` printed 5 files (exit status 0): `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/policies/csrm-authorization.ts` (csrm's own, changed by Phase 22 as position (2) says); `apps/lms/src/lib/api/generated/schema.d.ts` (lms's generated client, position (5): it types the reference paths, whose URLs do not change, and no lms source outside `apps/lms/src/lib/api/generated` names a reference path); and iam's `docker/midpoint/e2e/journey-access.mjs` and `journey-access.test.mjs`, which read only `GET /api/v1/risk_types`, the kept list read, as a route the Requestor is refused (403) and whose catalogue row is held by no Requestor Function. That read keeps its id `function.administration.risk_types.api.01` and its refusal of the Requestor, so iam's journey holds unchanged.
- **The showcase's reads of the labels Phase 22 changes:** `grep -rlE "Create Risk Type|Create Control|Create Information|Import Risk Types|/app/admin/" apps/csrm/e2e/showcase/` printed 2 files (exit status 0): `02-assessment.spec.ts` and `03-access-refused.spec.ts`, demo's scenarios, which read the reference pages and their actions; position (1) names what changes for them.

No other workstream names a Phase 22 name (grep B), and no direct caller another workstream owns names a Phase 22 path or a moved write (the lms client types the unchanged URLs and calls none; iam's journey reads a kept read), so nothing here is a stop. Recorded for the pilot's confirmation.

Each position, for the pilot's approval:

1. **Who reads what.** `csrm` is the only workstream whose application calls the Admin's operations, the lists, the manual start and the moved reference writes. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client (positions (3) to (5)); the role holders read and role-change recording cover only roles whose application is `csrm`, so lms's roles are never listed or recorded (ruling 19); the two lms-owned records that name the agent role, `docs/contract-gaps/lms-role-application.md` and `docs/contract-gaps/lms-requestor-migration.md`, are narrowed by D-09 and left for lms to amend (Recorded planning decision, pending the pilot's confirmation: Phase 22 never edits an lms record). `iam`: three new link tables to `idambox_users` (`csrm_configuration_settings_changed_by_lnk`, `csrm_configuration_changes_actor_lnk`, `csrm_information_assets_owner_lnk`), written through the Document Service relation and read through relations only; the IdamBox User schema gains no attribute (`iam-schema-contract.unit` holds it); the role-change middleware runs on every IdamBox User and Role write, iam's provisioning included, and records only csrm roles (ruling 19), so iam's `role.identity_provisioning` is never listed or recorded; 22-11's C-W3 guard (`role-change-recording-guard.unit.test.ts`) fails on any source under `apps/backend/src`, iam's included, that writes IdamBox Users or Roles through the query layer; `role.admin` is a csrm Role assigned in the identity platform like every other; iam's `journey-access.mjs` reads the kept `GET /api/v1/risk_types` only (above); one iam-owned test changes, under a reviewed exception the pilot confirms here (Recorded planning decision, pending the pilot's confirmation): 22-04 sends the two Information System writes of `apps/backend/tests/iam-human-selectors.integration.test.ts`'s administration system owner test as the harness `admin` (its owner refusals and record checks unchanged), because the Security Analyst it sends them as is refused every reference write from 22-04 on. `demo`: `applyDemoReferenceData` keeps its behaviour through an explicit option whose default is unchanged (ruling 8; record 3); its showcase reads the labels the showcase grep names, and from 22-18 a Security Analyst sees the reference pages read-only (no `Create {singular}` and no `Import`), so 22-04 changes demo's showcase in the same plan, before the refusal lands (the pilot's ruling P22-E1 item 1, as 17.1-18 did with this spec):
   - `docker/showcase/personas.json` gains the demo Admin persona Dana Ortiz: `dana.ortiz`, id `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e22`, in the demo range that `fixed-keycloak-ids.unit.test.ts` accepts, holding only `Admin`.
   - `docker/showcase/tests/lib.test.mjs` lists her.
   - Showcase `apps/csrm/e2e/showcase/02-assessment.spec.ts` creates its Information Asset as her instead of Bob.
   - 22-04's verify proves both.
   - `03-access-refused.spec.ts` is unchanged.
2. **The shared files Phase 22 changes:** `apps/backend/src/policies/csrm-authorization.ts` (`ADMIN_ONLY_OPERATIONS`, the two scopes, the manual start in `HUMAN_ANALYST_ONLY_OPERATIONS`); both catalogue copies, `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical; `docs/references/specification.json`; `docs/references/served-operations.json` (regenerated); `apps/backend/src/bootstrap/seed-csrm-data.ts` (the lists, create-only seeds); `apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts` (the Admin persona, 22-04); `apps/backend/src/index.ts` (the store's boot load, 22-05; the list seed, 22-10; role-change recording and the seed change source, 22-11); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (additive: `identities.admin`); iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` (22-04, the exception in position (1)); `apps/backend/tests/fixtures/authorization-matrix.ts` (the eighth caller `admin` on every row); `apps/backend/tests/authorization-matrix.integration.test.ts`; `apps/backend/tests/contract-catalogue.integration.test.ts`; `apps/backend/tests/lms-transport-identity.unit.test.ts`; `apps/backend/types/generated/contentTypes.d.ts`; and in 22-04, with the Admin persona, under a reviewed Keycloak-path exception (ruling 22), `docker/keycloak/import/idambox-realm.json`, `docker/README.md`, `apps/backend/src/keycloak/development-fixture-subjects.ts`, lms's `apps/backend/tests/lms-domain-development-people.integration.test.ts` (the realm count line and one comment line) and iam's `docker/midpoint/e2e/journey-seed.test.mjs` (the digest line and its comment); and, in 22-04 (the pilot's ruling P22-E1 items 1 and 4):
   - demo's `docker/showcase/personas.json`, `docker/showcase/tests/lib.test.mjs` and `apps/csrm/e2e/showcase/02-assessment.spec.ts`;
   - the dated "Shared platform notice" that opens `## Current Position` in `.planning/workstreams/iam/STATE.md`, `.planning/workstreams/lms/STATE.md` and `.planning/workstreams/demo/STATE.md`, written by csrm, adding lines only;
   - csrm's frozen `22-gate-static.sh`, whose `protected-paths` and `showcase` groups take P22-E1's one recorded amendment (`PHASE_22_P22E1_GATE`).
3. **lms's counts and the matrix** (form 8 (22); ruling 6). In `lms-transport-identity.unit.test.ts`, the settings count stays 133: every Phase 22 route sits in a route file lms's 02-07 does not count and names `strategies: ["idambox-keycloak"]`. The non-SCIM served count rises from 197 in each serving plan's commit, by the routes it serves: 22-05 to 200 (the three configuration operations), then 22-09 to 202 (Risk Type retire and reinstate), 22-10 to 212 (the nine list operations and the form metadata: 206 after its Task 1), 22-12 to 216 (role holders, the change log and their two exports: 213, 214, then 216), 22-13 to 221 (the five shared-view governance operations: 218, then 221) and 22-14 to 223 (the two manual starts: 222, then 223), so m = 26, the value the frozen gate's `lms-count-scope` group holds (served 223, settings 133); `lms-transport-contract.unit.test.ts` is never edited. In the matrix, the human-analyst-only literal from 74 to 66 at 22-04 (the four reference exports and four usage reads move to the read scope) and to 68 at 22-14 (the manual start), each with its history line; the eighth caller `admin` on every row from 22-04; the `serviceAgent` column turns to 403 on every route its explicit grants reached at 22-16 (D-09). The realm (ruling 22): lms's realm user count from 14 to 15 and iam's realm digest are re-pinned in 22-04, with the Admin persona, under a reviewed Keycloak-path exception, as 17.1-17 did (`d7bd49f76`), each with a dated comment. iam's pin is already stale at the base: `journey-seed.test.mjs` pins `37f2b72f…` (2026-11-15, 17.1-17) but computes `69e5b806…` at `29dfdcfb` (recomputed read-only at `1996b77b`, the same realm file: `69e5b806`), because lms's `2cc21984b` and `45ebba53b` changed the realm without re-pinning it. 22-04 re-pins iam's digest only after it proves that the realm's diff since `d7bd49f76` is exactly lms's `2cc21984b` and `45ebba53b` plus `avery.quinn`, and records that diff in its summary (the pilot's ruling P22-E1 item 4). If the diff holds anything else, 22-04 stops (`REALM_DRIFT_UNEXPLAINED`). The shared platform notices tell lms and iam about the drift and the re-pin. In sum: the settings count stays 133; the non-SCIM served count from 197 to 223; the human-analyst-only literal from 74 to 66, then 68; the realm user count from 14 to 15; iam's realm digest re-pinned. Each raising plan's summary records the new values for the pilot to carry to lms and iam.
4. **The contract delta** (form 7 (22); ruling 5). One closed `PHASE22_CONTRACT_DELTA` (`designNoteIndex: 21`, prefix `Phase 22 `, design note 21) and its before-image `apps/backend/tests/fixtures/phase22-contract-before.json`, in `contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests, with the new key kind `roleIds` (`role.admin`, stripped whole) and the Role image kind (`{ roleId, before }`, 22-16). 22-03 creates them, with `phase22DeltaMissing`, `withoutPhase22Specification` and `withoutPhase22Catalogue` (innermost in both chains) and the Phase 22 bearer exclusion (`phase22Operations`); each later plan extends them in the commit that changes the contract. Recorded planning decision (pending the pilot's confirmation): Phase 22's fixture images every existing specification node and catalogue entry Phase 22 modifies, copied from the base by script, whether or not an earlier delta also images it, so the 22 strips return the base exactly and every pin that reads an earlier phase's state (BX-13, Phase 21's positive pins, the note-is-last checks) can read through them; a node keeps the first Phase 22 plan's image. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests stay unchanged; the closed deltas (19.1, 17, 17.1, 17.2, 18, 20, 21) and their fixtures are never edited.
5. **lms's generated client.** `apps/lms/src/lib/api/generated/schema.d.ts` is generated from the whole specification; every Phase 22 specification change adds to its drift until lms regenerates it in its own workstream. Phase 22 never edits `apps/lms`; the pilot carries the regeneration to lms.
6. **The generated Strapi types** (form 10 (22); ruling 3): `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 22-03's seven schema files, and with no other plan's; `apps/backend/types/generated/components.d.ts` does not change.

**Backward compatibility** (the pilot's ruling P22-E1 item 5). Most of Phase 22 adds: new types, columns, link tables, routes, Functions and reasons. The kept reads keep their ids, and the moved writes keep their URLs and names. Three changes narrow what another caller could do:
1. The 24 reference writes move from `role.security_analyst` to `role.admin` (22-04). These are the create, import, import preview, import template, import error report and update of the four reference types.
2. `function.risk_assessment_requests.field_suggestions_api` loses `role.requestor` (22-29). The suggestions read becomes the human Security Analyst's alone.
3. The Security Analyst agent's explicit grants are withdrawn (22-16).

They reach other workstreams as follows:
- **iam:**
  - `iam-human-selectors.integration.test.ts` writes its two Information System calls as the harness `admin` (position (1)).
  - iam's realm digest in `docker/midpoint/e2e/journey-seed.test.mjs` is re-pinned after 22-04 proves the drift since `d7bd49f76` (position (3)).
  - The role-change middleware runs inside iam's provisioning transaction (22-11).
- **lms:**
  - The realm user count in `lms-domain-development-people.integration.test.ts` goes from 14 to 15.
  - The non-SCIM served count goes from 197 to 223. The settings count stays 133.
  - lms's `docs/contract-gaps/lms-requestor-migration.md:15` ("every member and Function link is preserved" for the agent) is narrowed by the agent withdrawal; Phase 22 never edits an lms record.
- **demo:**
  - The showcase files of position (1): `docker/showcase/personas.json`, `docker/showcase/tests/lib.test.mjs` and `02-assessment.spec.ts`, changed with the Admin persona in 22-04.
  - `applyDemoReferenceData`'s default is unchanged.

Each of the three workstreams gets the dated shared platform notice in its `STATE.md` (22-04 Task 4). It names these effects, the C-W3 guard and the demo Admin persona. iam's milestone is closed, so iam's changes are a reviewed exception, disclosed in that notice.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 22 lands before the pilot's dated approval of the four Phase 22 records (this one, `phase-22-configuration-and-change-log.md`, `phase-22-lists-risk-types-and-asset-owner.md` and `phase-22-manual-start.md`) and the eighteen Phase 22 amendments (D-01, G-6); plan 22-02's pure modules, which change none of them, are the only Phase 22 code before it.

Status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
