# Phase 22: Request Lists, Active Risk Types, the Information Asset Owner and Shared View Governance

Written on 2026-12-06 by plan 22-01, from `22-CONTEXT.md` D-01 items 3 to 5, D-06 and D-18 to D-21 with its Orchestrator Confirmations (2026-10-01), the 22-UI-SPEC's orchestrator amendment 1, `22-RESEARCH.md` §1 to §5, and 22-PLAN-CHECK iteration 2 (2026-12-05 and 2026-12-06) with its rulings 8, 12, 20, 26 and 33, each flagged for the pilot's confirmation. The Admin role is in `docs/contract-gaps/phase-22-admin-role-and-access-review.md` (record 1) and the change log in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2). Nothing here is built before the pilot's approval below (G-6).

## Gap

- **Divisions and business units are free text** (20 D-22): `CsrmAssessmentRequest.division` and `.businessUnit` are JDL strings, suggested from the values in use, so the same unit is recorded under several spellings and nobody governs the list (decision 1).
- **`CsrmRiskType` has no active flag** (12 D-09): a Risk Type can be edited but never withdrawn from new choices, so the AI's library and the pickers offer every type ever created (decision 14).
- **`CsrmInformationAsset` has no owner** (UAT-053; Phase 10 D-37's system owner has no asset counterpart).
- **Shared register views have no governance** (18 D-09; 20 D-23): only a view's owner may change or unshare it, so a leaver's shared views cannot be renamed, transferred or withdrawn (18's record left it to Phase 22).

## Approved Compatibility Extension

All additive; relations unidirectional (no `inversedBy`); `"draftAndPublish": false`; the two new types carry `"pluginOptions": { "content-manager": { "visible": false }, "content-type-builder": { "visible": false } }`, as `lms-public-rate-limit-bucket` does, and mount no core route.

- **`api::csrm-division.csrm-division`**, collection `csrm_divisions`, displayName `CSRM Division`: `label` (string, required, maxLength 100), `position` (integer, required, min 0), `isActive` (boolean, required, default true).
- **`api::csrm-business-unit.csrm-business-unit`**, collection `csrm_business_units`, displayName `CSRM Business Unit`: `label`, `position` and `isActive` as divisions; `retiredWithDivision` (boolean, required, default false); `division` (many-to-one `api::csrm-division.csrm-division`; required in code).
- **On `CsrmRiskType`:** `isActive` (boolean, required, default true).
- **On `CsrmInformationAsset`:** `owner` (many-to-one `api::idambox-user.idambox-user`, unidirectional, exactly as `CsrmInformationSystem.owner`).

Expected link tables (22-03's PRAGMA check confirms): `csrm_business_units_division_lnk` and `csrm_information_assets_owner_lnk`. These are four of ruling 3's seven schema files; only 22-03 regenerates and commits `apps/backend/types/generated/contentTypes.d.ts`. The JDL keeps `division` and `businessUnit` as strings, which the lists constrain as 18 D-20 constrains the scale strings: no relation replaces them.

## Divisions and Business Units

**The list** (D-19). Two levels: divisions, and each division's business units. Labels 1 to 100 characters, unique case-insensitively (trimmed, inner whitespace collapsed) among divisions or within a division (`LIST_LABEL_TAKEN`, 409, the duplicate name of UI-SPEC AA2); `position` is the 0-based target among active siblings.

**The acts.** Add, rename, move (reorder), retire and reinstate, each a change row (record 2; area `request-lists`):

- A label is renamed only while no request uses it (`LIST_LABEL_IN_USE`, 409); otherwise the Admin retires it and adds the new one, so no request's recorded value is rewritten.
- A unit never moves between divisions: there is no operation; retire and add.
- **Retiring a division retires its active units** with `retiredWithDivision: true`; **reinstating it reinstates exactly those**, not units retired separately before it (the 22-UI-SPEC's orchestrator amendment 1; X-76).
- The uniqueness check runs under the parent's lock.

**The request rule.** A request create or update that sets `division` or `businessUnit` to a value other than the stored one must name an active entry, the unit inside the chosen division (400 `DIVISION_NOT_ON_LIST`, 400 `BUSINESS_UNIT_NOT_ON_LIST`), stored as the list's label; an empty value clears; an unchanged stored value is always accepted, so earlier drafts still save and submit.

**The reads.**

- **The Admin's read** `RequestListDivision { id, label, position, isActive, usedOn, businessUnits: [{ id, label, position, isActive, retiredWithDivision, usedOn }] }`.
- **The form metadata,** the catalogued, unserved `GET /api/v1/assessment_requests/form_metadata` (`function.risk_assessment_requests.new_request.api.01`; the form_metadata read), served from 22-10 under the Requestor birthright: `{ data: { divisions: [{ id, label, isActive, businessUnits: [{ id, label, isActive }] }] } }`, active entries in list order, then retired ones by label.
- **The analysts' filters** stay single-value, as `SuggestionField` with a `lists` input (active, retired, then recorded values not on the list), so the register's query contract does not change (rulings 26 and 33).
- **20 D-22's suggestions read** (`GET /api/v1/request_field_suggestions`) serves human analysts only, for the off-list recorded values; it is withdrawn from every other caller.

**The seed.** The development seed fills the lists from the seeded requests' values (Technology with Enterprise DevSecOps Services, Security Operations, Data and Reporting, Infrastructure Services and Workplace Technology; Customer and Digital with Digital Services), create-only (22-10).

## Active Risk Types

- **Retire and reinstate** are their own acts (D-18): `POST /api/v1/risk_types/{riskTypeId}/retire` and `…/reinstate` (record 1's `function.administration.risk_types_manage_api.api.07`, `.api.08`), bodies `{}`, each a change row (area `risk-types`); an idempotent repeat answers 200 with no row. Nothing is ever deleted.
- **The list read** gains `status=active|retired|all` (default `all` for the Admin's and analysts' list; the picker branch `active` only).
- **New choices refuse a retired type:** a risk create, the one inner risk update (single and bulk), and the risk import refuse a change to a retired type with 409 `RISK_TYPE_RETIRED`, while an unchanged stored type stays accepted. Accepting an AI proposal whose Risk Type was retired after it was proposed is refused 409 `RISK_TYPE_RETIRED` (ruling 12).
- **The AI library** (12 D-09) reads active types only.
- **Import and export** gain the column `Active` with Phase 19's flag values: an import row `No` retires, `Yes` reinstates, each a change row.
- **Where a retired type stays:** on every risk that holds it, read `{name} (retired)` (X-77), in Administration under the status filter, and in register and report filters.
- **The owner read** serves `riskType { id, name, isActive }` with the category and mitigation controls (follow-up item 6; 22-09), so the owner page reads a retired type as `{name} (retired)` (22-22).

## The Information Asset Owner

`owner` (D-21) on create, update, detail, list (`owner: { documentId, displayName, accountStatus } | null`) and the asset export (column `Owner`, the display name). It is optional, set by the Admin through the hardened people search (17-04's `GET /api/v1/users?search=`, held by the Requestor birthright); any person `isEligiblePerson` accepts (19.1 D-07). Owners are not importable (19's deferral: names are ambiguous). Analysts see the owner wherever an asset's details show; participant projections keep only the asset's name (17 D-25).

## Shared View Governance

The Admin governs the shared set through definitions only, never rows (D-20). Sharing stays the owner's act (18 D-09), and the built-in views stay in code.

- **The read** `SharedViewGovernanceItem { id, viewKey, name, owner: { documentId, displayName, accountStatus, holdsSecurityAnalyst }, ownerNeedsReplacing, sharedAt | null, updatedAt }`.
- **Rename** `{ name, expectedUpdatedAt }` (names 1 to 80, 18's bound).
- **Unshare** `{ expectedUpdatedAt }` returns the view to its owner as `personal`.
- **Restore sharing** `{ undoOf: changeId }` reverses this Admin's own latest `unshared` row on the view, only while nothing changed since.
- **Transfer** `{ ownerId, expectedUpdatedAt }` to an active human Security Analyst (409 `VIEW_OWNER_NOT_ELIGIBLE` otherwise), or `{ ownerId, undoOf }` back to the previous owner as the Undo. The Undo re-checks the previous owner by the same rule (409 `VIEW_OWNER_NOT_ELIGIBLE`), so a view is never handed back to someone who has left or lost the role (2026-12-13, the Phase 22 review's LW-03).
- **Stale or gone:** a stale `expectedUpdatedAt` is 409 `SHARED_VIEW_CHANGED`; a view that is gone or no longer shared is 404.
- **The lock order** (ruling 20): each act takes the owner locks (`withOwnerLock`, `saved-views.ts`) of every owner it touches, the current owner and, for a transfer, the new owner, in a fixed order by owner id, then the view row, so a transfer checks the new owner's limits under that owner's lock.
- **The owner's own share and unshare** through 18's update also write `shared` and `unshared` rows (area `shared-views`), which give `sharedAt` (null for a view shared before Phase 22).
- An inactive owner's shared views keep serving the team until transferred or unshared.

## Seeds and Demo

csrm's development and reference seeds become create-only (ruling 8; D-06): `seed-csrm-data.ts`'s control reconciliation and the development Risk Type seeds create what is missing and never update an existing record, so an Admin's edit survives every restart. This reverses Phase 10's start-time seed repairs (10-23's seed-owned-value rule, code review WR-101, D-46 fix 3): an Admin's edit now wins over a seed repair (ruling 8, stated outright by the pilot's ruling P22-E1 item 9). The shared `reconcileAssessmentRiskTypes` keeps its signature, and iam's and demo's `applyDemoReferenceData` keeps its current behaviour through an explicit option whose default is unchanged for that caller.

## Operations, Functions, Reasons and Bounds

- `function.configuration.request_lists_api` (`Request Lists API`; `role.admin` only): `.api.01` `GET:/api/v1/divisions`, `.api.02` `POST:/api/v1/divisions`, `.api.03` `PATCH:/api/v1/divisions/{divisionId}`, `.api.04` `POST:/api/v1/divisions/{divisionId}/retire`, `.api.05` `POST:/api/v1/divisions/{divisionId}/reinstate`, `.api.06` `POST:/api/v1/divisions/{divisionId}/business_units`, `.api.07` `PATCH:/api/v1/business_units/{businessUnitId}`, `.api.08` `POST:/api/v1/business_units/{businessUnitId}/retire`, `.api.09` `POST:/api/v1/business_units/{businessUnitId}/reinstate` (22-10).
- `function.saved_views.governance_api` (`Shared View Governance API`; `role.admin` only): `.api.01` `GET:/api/v1/shared_views`, `.api.02` `PATCH:/api/v1/shared_views/{viewId}`, `.api.03` `POST:/api/v1/shared_views/{viewId}/unshare`, `.api.04` `POST:/api/v1/shared_views/{viewId}/restore_sharing`, `.api.05` `POST:/api/v1/shared_views/{viewId}/transfer` (22-13).
- Risk Type retire and reinstate: record 1's `function.administration.risk_types_manage_api.api.07`, `.api.08` (22-09).
- The form metadata: `function.risk_assessment_requests.new_request.api.01`, Requestor birthright (22-10).
- Every route in record 1's form (`idambox-keycloak`, `global::csrm-app-enabled`, then `global::csrm-authorization`), in a new route file lms does not count; each Admin-only literal joins `ADMIN_ONLY_OPERATIONS` in the commit that serves it.
- **Reasons:** `DIVISION_NOT_ON_LIST` (400), `BUSINESS_UNIT_NOT_ON_LIST` (400), `LIST_LABEL_IN_USE` (409), `LIST_LABEL_TAKEN` (409), `RISK_TYPE_RETIRED` (409), `VIEW_OWNER_NOT_ELIGIBLE` (409), `SHARED_VIEW_CHANGED` (409), registered by 22-03.
- **Bounds:** list labels 1 to 100; shared view names 1 to 80; two levels only.

## Write Discipline

- Every list, Risk Type, asset and shared-view act writes its change row through `writeConfigurationChanges` in its own transaction (record 2); a refused act writes none.
- Lists: the uniqueness check and the position update run under the parent's lock; a division's retire and its units' cascade are one transaction.
- Shared views: the owner locks in owner-id order, then the view row (ruling 20).
- Seeds create and never update reference records (ruling 8).

## What This Extension Does Not Add

- Relations replacing the JDL strings `division` and `businessUnit`, list codes, or hierarchies beyond two levels.
- A unit moving between divisions.
- Owners imported by name.
- Retiring controls, information systems or information assets.
- Deleting a Risk Type or a list entry.
- Sharing by the Admin, per-person sharing or Admin-owned views (18 D-09 stands: sharing is the owner's act).

## Migration

None. The change is additive: Strapi's schema sync creates `csrm_divisions`, `csrm_business_units` and their link table, adds `isActive` (default true) to `csrm_risk_types` and the owner link table `csrm_information_assets_owner_lnk`; `apps/backend/database/migrations/` stays empty. The proof boots a fresh test database: every Risk Type is active, every existing asset has no owner, and the lists are empty until the seed or the Admin fills them; every recorded request value stays as recorded and reads `{value} (not on the list)` where it is off the list.

## Dated Amendments

This record's amendments, each dated 2026-12-06 and listed in record 1's "Dated Amendments": `phase-06-administration-import-contract.md` (the asset owner, the `Active` column and create-only seeds, in the one section it shares with record 1), `phase-18-saved-views.md` (governance), `phase-18-bulk-risk-changes-and-import.md` (retired Risk Types), `phase-19-import-tolerance.md` (the `Active` column; owners not importable) and `phase-20-treatment-tracking.md` (the suggestions read's callers and the lists).

## Affected Workstreams

By reference to record 1 (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"), whose four greps of 2026-12-06 and positions (1) to (6) cover this record: `csrm` is the only workstream whose application calls the lists, Risk Type retirement, the asset owner and shared-view governance; `lms`, `iam` and `demo` call none of them (grep B printed nothing; iam's journey reads only the kept `GET /api/v1/risk_types` list read, whose default `status=all` keeps its result unchanged).

This record's own reach:

- **demo:** `applyDemoReferenceData` (iam's and demo's) keeps its current behaviour through an explicit option whose default is unchanged for that caller, and the shared `reconcileAssessmentRiskTypes` keeps its signature (ruling 8), so demo's reference data reconciles as at the base; its showcase's request steps meet the lists from 22-29 on (the helpers choose seeded values).
- **iam:** one new link table to `idambox_users`, `csrm_information_assets_owner_lnk`, written through the Document Service relation and read through relations only; the IdamBox User schema gains no attribute.
- **lms:** the routes raise the non-SCIM served count in `lms-transport-identity.unit.test.ts` at 22-09 (to 202), 22-10 (to 212) and 22-13 (to 221); the settings count stays 133.
- **The shared files** this record's work touches, each as record 1's position (2) states: `apps/backend/src/policies/csrm-authorization.ts`, both catalogue copies, `docs/references/specification.json`, `docs/references/served-operations.json`, `apps/backend/src/bootstrap/seed-csrm-data.ts`, `apps/backend/src/index.ts`, `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/contract-catalogue.integration.test.ts` (`PHASE22_CONTRACT_DELTA`), `apps/backend/tests/lms-transport-identity.unit.test.ts` and `apps/backend/types/generated/contentTypes.d.ts` (22-03 only).

**Backward compatibility:** additive; every recorded request value, Risk Type and asset keeps its meaning; a stored value off the list is always accepted unchanged.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 22 lands before the pilot's dated approval of the four Phase 22 records and the eighteen Phase 22 amendments (D-01, G-6); plan 22-02's pure modules, which change none of them, are the only Phase 22 code before it.

Status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
