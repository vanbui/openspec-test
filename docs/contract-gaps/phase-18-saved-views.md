# Phase 18: Saved Views

## Gap

ASSESS-15's second criterion asks that a Security Analyst can save the columns, sort and filters of the risk table as a named view, keep it for themselves or share it with the analyst team, and open it again on any assessment. Decision 1 names "shared register views" as a later Admin concern, so who may share must be decided in one place a later phase can change. The frozen CSRM JDL has no entity for a person's table configuration, and no existing attribute can hold one: a view belongs to a person, not to an assessment, a request or a risk.

A saved view is product configuration, like Phase 19.1's notification read state: it competes with no JDL entity and records no assessment fact. It needs a stored type, because a view shared with analysts must reach another person's browser.

## Approved Compatibility Extension

One new collection type (D-01, D-09):

- **UID** `api::csrm-saved-view.csrm-saved-view`; collection `csrm_saved_views`; display name `CSRM Saved View`; `draftAndPublish: false`.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `owner` | relation, manyToOne `api::idambox-user.idambox-user`, unidirectional | The analyst who created the view. Set by the server from the resolved IdamBox User; never sent, never changed. |
| `viewKey` | string, required, `maxLength: 64` | Which table the view applies to (the closed vocabulary below). |
| `name` | string, required, `maxLength: 80` | The view's name, trimmed, 1 to 80 characters. |
| `visibility` | string, required, `maxLength: 16` | `personal` or `analysts`. |
| `definition` | json, required | The view definition envelope (below), at most 16,384 bytes serialised. |

The timestamps are Strapi's own. The relation is unidirectional, so `api::idambox-user.idambox-user` gains nothing; the expected link table is `csrm_saved_views_owner_lnk` (18-04's check on a fresh boot confirms it).

- **View keys** (closed): `assessment-risks`, the risk table of one assessment. Phase 20 adds the Risk Register's key by its own record, with its own column vocabulary; nothing else adds one.
- **Visibility** (closed): `personal` (only the owner reads it) and `analysts` (every human Security Analyst reads it; only the owner changes it).
- **Bounds:** a name is unique per owner and view key, compared case-insensitively after trimming; at most 50 views per owner per view key; a definition of at most 16,384 bytes in its canonical serialisation.

**Reversibility: one-way.** A new table: removing it needs a data migration.

## The View Definition

The envelope v1, parsed closed by one function shared by the saved-view service and the risk table export (`parseRiskTableViewDefinition`, 18-02):

```text
{
  schemaVersion: 1,
  columns: [{ key, width? }],                                  // 1 to 60, unique keys, in display order
  sort:    [{ key, direction: "asc" | "desc" }],               // 0 to 3
  filters: [{ key, kind: "contains" | "oneOf" | "dateRange"
                       | "isEmpty" | "present", value? }]      // 0 to 30
}
```

- **Values.** `contains` takes a string of at most 200 characters; `oneOf` takes 1 to 50 strings; `dateRange` takes `{ from?, to? }`, each a calendar date `YYYY-MM-DD`, at least one present; `isEmpty` and `present` take no value. `width` is an integer from 96 to 448 (`6rem` to `28rem`, X-61's bounds).
- **Keys** are the table's column keys for the view key: for `assessment-risks`, the risk table's columns, which are the analyst detail's risk fields (both override reasons included) and the table's derived columns (`mitigationControls` and the markers), as the export vocabulary lists them (18-08).
- **On write, strict.** A definition that does not parse to itself (an unknown key, kind or field, a bound exceeded, a duplicate column) is refused with 400 `SAVED_VIEW_INVALID`, and nothing is stored. The service stores the canonical serialisation.
- **On read, fail safe.** A key that is unknown, or no longer offered to the viewer, drops from the view with no error, and the rest stands. An unknown `schemaVersion`, or a definition that cannot be read, reads as no view: the table opens on `Standard`, never on a partial guess. A later envelope version is a new record's.
- **A view never grants data.** The rows always come from the assessment read and its authorisation; a column outside the viewer's projection is not offered, so a view naming it shows nothing more.

## Operations, Grants and Ownership

Four operations, in `apps/backend/src/api/csrm-saved-view/operations.ts` (`CSRM_SAVED_VIEW_OPERATIONS`), served by the new route file `apps/backend/src/api/csrm-saved-view/routes/csrm-saved-view.ts`, each route naming `strategies: ["idambox-keycloak"]`:

| Operation | Literal | Body or query | Success |
| --- | --- | --- | --- |
| `listSavedViews` | `GET:/api/v1/saved_views` | `viewKey`, required and in the vocabulary, else 400 | 200: the caller's views by name, then the shared views of others by owner and name, each with `owner { documentId, displayName }`, `mine` and the parsed `definition` (null when unreadable) |
| `createSavedView` | `POST:/api/v1/saved_views` | `{ viewKey, name, visibility, definition }` | 201 |
| `updateSavedView` | `PATCH:/api/v1/saved_views/{viewId}` | any of `{ name, visibility, definition }` | 200 |
| `deleteSavedView` | `DELETE:/api/v1/saved_views/{viewId}` | none | 204 |

**The Function** (D-25): `function.saved_views.manage_api` (`Manage Saved Views`), API-only, in both catalogue copies, with `.api.01` list, `.api.02` create, `.api.03` update and `.api.04` delete, granted to `role.security_analyst` only and never to `role.security_analyst_agent` or the Requestor birthright. All four literals are in `HUMAN_ANALYST_ONLY_OPERATIONS`, so the service identity and the agent are refused 403 by the grant. Design note 18 names the Function as API-only and human-only (`phase-18-bulk-risk-changes-and-import.md`, "Functions, Grants and Reasons").

**Ownership, enforced in Strapi against the resolved IdamBox User:**

- Only the owner renames, changes, shares, unshares or deletes a view. Another analyst reads a shared view and saves a personal copy of it (`Save as new view`), which is a create.
- Another analyst's `personal` view, or an unknown id, reads 404 (`CSRM saved view was not found.`), so personal views are never enumerable.
- A shared view changed or deleted by someone other than its owner is refused with 403 `NOT_VIEW_OWNER`.
- A duplicate name for the owner and key is 409 `SAVED_VIEW_NAME_TAKEN`; a 51st view for the owner and key is 409 `SAVED_VIEW_LIMIT`; an invalid definition, name or visibility is 400 `SAVED_VIEW_INVALID`.
- **Who may share** is decided in one function, `savedViewSharePolicy(actor)`, which today returns true for every human Security Analyst. Phase 22 can give that decision to the Admin (decision 1: "shared register views") by changing that function alone. A create or update to `analysts` that the policy refuses is 403.

## Built-in Views

Five views live in code, read-only, never stored and never returned by the list (D-09; 18-UI-SPEC §5.2): `standard` (`Standard`), `treatment-plan` (`Treatment plan`), `ratings-review` (`Ratings review`), `owners-and-dates` (`Owners and dates`) and `acceptance` (`Acceptance`), each with §5.2's columns after `Risk number` and its sort. `Standard` is the default. Each is a definition in the envelope above, so it parses and exports like a saved one. The last view used is remembered per browser, guarded by try and catch, falling back to `Standard`.

## Write Discipline

- The four operations are the only writers of `csrm_saved_views`; the owner is always the resolved IdamBox User, never a body field. A static test proves no other module writes the type.
- The definition is written only in its canonical serialisation, after the closed parser accepts it.
- No AI path reads or writes a view, and no view reaches an AI context.
- A view is never a gate: no authorisation, readiness or lifecycle decision reads one.

## Retention

A view is configuration, not an audit record. Its owner deletes it, and the delete removes the row (the web's `Undo` re-creates the view with the same name, visibility and definition, under a new id). No history of view changes is kept, and no export logs a view's content beyond the view's name and filters in the export's `About` sheet (19 D-10). CSRM's rule that no persisted risk is deleted (decision 6) does not reach a view, which records nothing about a risk.

## What This Extension Does Not Add

- No participant views: participants keep their column choice and sort per browser.
- No Risk Register views: Phase 20 adds its view key by its own record.
- No server views for the review lists (the Requests queue, Questionnaires and Risk assessments): their column choice is remembered per browser per list (D-10).
- No sharing beyond the analyst team, no per-person sharing and no Admin-owned views: Phase 22's.
- No view that grants, widens or narrows data access.

## Later Phases

- **Phase 20** adds the Risk Register's view key and columns to the vocabulary, through its own record, behind the same four operations.
- **Phase 22** may move `savedViewSharePolicy` to the Admin (decision 1), and decides what happens to a leaver's shared views as part of its joiner-mover-leaver review. Until then a shared view stays listed with its owner's display name, and only its owner may change or delete it.

## Migration

Additive. Strapi's schema sync creates `csrm_saved_views` and `csrm_saved_views_owner_lnk`; `apps/backend/database/migrations/` stays empty. No existing row changes. `apps/backend/types/generated/contentTypes.d.ts` gains the type in 18-04's commit (18-PLAN-CHECK form 10). The operator's development database shows the table after the orchestrator's next Strapi start.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The three greps of 2026-11-19, their commands and their results are quoted in full in `phase-18-bulk-risk-changes-and-import.md`, "Affected Workstreams": grep A printed 36 files over `.planning/workstreams/iam/` and 148 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); grep B, Phase 18's own names (`csrm-saved-view`, `CsrmSavedView` and `saved_views` among them), printed nothing over any of the three (exit status 1 each); the direct callers, which name `api/v1/saved_views`, printed nothing (exit status 1).

This record's reach, by the positions record 3 states:

1. **Who reads what.** `csrm` is the only workstream whose application calls the saved-view operations or reads a view. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client. `iam` reads the catalogue's roles, the SCIM paths and the `strapi::body` configuration (`apps/backend/tests/iam-scim-boundary.unit.test.ts` :70, :81); this record adds no role and changes none of them, so no iam file or behaviour changes. `demo`'s `apps/csrm/e2e/showcase/02-assessment.spec.ts` uses no view; its breakage by 18-17 is disclosed in record 3.
2. **The shared files this record's operations change** (18-10): `apps/backend/src/policies/csrm-authorization.ts` (four literals in `HUMAN_ANALYST_ONLY_OPERATIONS`), both catalogue copies (the Function, its four FunctionApis, the grant and design note 18's mention), `docs/references/specification.json` (two paths and six schemas), `docs/references/served-operations.json` (regenerated, four operations), the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (the saved-view UID, additive), `apps/backend/tests/authorization-matrix.integration.test.ts` (the human-analyst-only count from 61 to 65, the last of Phase 18's raises), `apps/backend/tests/contract-catalogue.integration.test.ts` (the delta's keys) and `apps/backend/tests/lms-transport-identity.unit.test.ts` (the served count).
3. **lms's raise** (form 8). The four routes sit in the new `routes/csrm-saved-view.ts`, which lms's 02-07 does not count, and each names the strategy, so the settings count stays 133. The non-SCIM served count rises by 4, from 167 to 171, the last step of record 3's 161 to 171.
4. **The contract delta:** the two paths, the six schemas, the Function and its grant join `PHASE18_CONTRACT_DELTA` in 18-10's commit; every key is new, so the before-image gains nothing; `USER_BEARER_OPERATION_COUNT` stays 129 and both digests stay byte-identical.
5. **lms's generated client** drifts with the new paths until lms regenerates it (record 3, position (5)).
6. **The generated Strapi types:** `apps/backend/types/generated/contentTypes.d.ts` gains the `csrm-saved-view` type in 18-04's commit (record 3, position (6)).

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 18 lands before the pilot's dated approval of the three Phase 18 records (`phase-18-risk-scales-and-rating-override.md`, this one and `phase-18-bulk-risk-changes-and-import.md`) and the seven Phase 18 amendments (D-01, G-6).

Status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked the one-way `csrm_saved_views` table, its bounds, the owner-only changes, the parity 404 for another analyst's personal view, and the human-only `function.saved_views.manage_api`. Executor decision 10 (leavers' shared views go to Phase 22's joiner-mover-leaver review; delete is a hard delete of configuration) is confirmed.

## Phase 20 amendment (2026-10-01): the risk-register view key

Decided in Phase 20 (20-CONTEXT D-23) and written on 2026-11-23 by plan 20-01, before any code adds the key. It is what "View keys" and "Later Phases" foresaw: Phase 20 adds the Risk Register's key by its own record, behind the same four operations. The register's views are described in `docs/contract-gaps/phase-20-treatment-tracking.md`, "Registers by Type and Where Reference Data Is Used".

- **`risk-register` joins the closed view-key vocabulary,** beside `assessment-risks`, in the saved-view service, the specification's `SavedView.viewKey` enum and the web's list (20-10).
- **Its definition** uses this record's envelope v1. Its keys are the Risk Register's column keys (its existing columns, and Phase 20's `Assessment type`, `Division`, `Business unit`, `Progress`, `Resolve by`, `Decision review` and `Closed on`, with the `Accepted risks` view's decider, authority and review date), and its filters are parsed by the register's own closed query parser, so a view never grants data: the rows always come from the register read and its authorisation.
- **Built-in views, in code,** never stored and never returned by the list: `standard` (the default), `project`, `bau` and `accepted-risks` (released, open and Accept, with the decision's decider, authority and review date, and the review state).
- **Who may share** a register view stays in this record's one place, `savedViewSharePolicy(actor)`, for Phase 22 (decision 1).
- **What does not change:** the four operations, their Function `function.saved_views.manage_api` and its grant, the bounds (50 views per owner per key), ownership and retention, and `csrm_saved_views`'s schema: the key is a value of the existing `viewKey` string.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the saved-view operations.
- **`iam`, `lms` and `demo`:** record 1's five greps of 2026-11-23, at `13f5f02f` (`docs/contract-gaps/phase-20-treatment-tracking.md`, "Affected Workstreams"): grep B printed nothing over any of the three (exit status 1 each), the direct callers printed only 3 csrm-owned files (exit status 0), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** one enum value at the specification's three `SavedView.viewKey` sites, inside `PHASE20_CONTRACT_DELTA`, which its strip reverses (record 1, position (4)); `USER_BEARER_OPERATION_COUNT` stays 129 and both digests byte-identical. No route is added, so lms's counts do not move for it.

Phase 20 amendment status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Phase 21 amendment (2026-12-03): the register's position and exception filters

Decided in Phase 21 (21-CONTEXT D-03 item 5 and D-15; 21-PLAN-CHECK iteration 2, F-B8, F-B12 and ruling 12) and written on 2026-12-03 by plan 21-01, before any code widens the register's filters. The filters are in `docs/contract-gaps/phase-21-stage-history.md` (record 1), "Report Keys, Drill-downs, Filters and Reasons".

- **The `risk-register` view's filter set widens** with the four position filters (`inherentLikelihood`, `inherentConsequence`, `residualLikelihood`, `residualConsequence`, each a served scale label or `not-on-scale`) and `exception` (`yes`, the JDL exemption `isExempted`). They are parsed by the register's own closed query parser, as every register view filter is, in `saved-views.ts` and the web's `register-views.ts`, so a view still never grants data.
- **`display=heat-map` is never saved.** The register's heat-map display is a web URL value, never sent to Strapi and never part of a view's definition (D-08's deferred list).
- **Phase 20's follow-up item 1** adds the `decisionReview` value for confirmed acceptances, which the `Accepted risks` built-in view carries (21-12; record 1, "The Phase 20 Follow-up Amendment").
- **Who may share** a view stays in this record's one place, `savedViewSharePolicy(actor)` (ruling 12).
- **What does not change:** the four operations, their Function and grant, the bounds, ownership, retention, the view keys and `csrm_saved_views`'s schema.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the saved-view operations.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-03, at `7f275b0c` (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"): grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each), the direct callers printed nothing (exit status 1), and the showcase grep printed nothing (exit status 1).
- **This amendment's reach:** no schema or operation changes; the filter values a stored view may hold widen with the register's. lms's counts do not move for it.

Phase 21 amendment status: **approved by the pilot on 2026-12-03** (G-6). Approved with records 1 and 2 of Phase 21 (`phase-21-stage-history.md`, `phase-21-ai-job-history.md`) at 21-01's checkpoint; checked against this record's own surface, the JDL, `specification.json`, the catalogue and the shared-backend rule.

## Phase 22 amendment (2026-12-06): shared-view governance

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. Shared-view governance is in `docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md` (record 3), "Shared View Governance". This record's own text above is unchanged except as this section states.

- **Who may share is unchanged:** `savedViewSharePolicy(actor)` stays the owner's (18 D-09); the Admin does not share.
- **The Admin governs the shared set** through `function.saved_views.governance_api` (`role.admin` only): list every shared view, rename `{ name, expectedUpdatedAt }`, unshare `{ expectedUpdatedAt }` (back to its owner as `personal`), restore sharing `{ undoOf }`, and transfer `{ ownerId, expectedUpdatedAt }` to an active human Security Analyst or back as the Undo. Refusals: 409 `VIEW_OWNER_NOT_ELIGIBLE` (an ineligible new owner), 409 `SHARED_VIEW_CHANGED` (a stale `expectedUpdatedAt`), 404 for a view that is gone or no longer shared.
- **The lock order** (ruling 20): this record's per-owner lock (`withOwnerLock`) is taken for every owner an act touches, the current owner and, for a transfer, the new owner, in a fixed order by owner id, then the view row; a transfer checks the new owner's limits under that owner's lock.
- **The owner's share rows:** the owner's own share and unshare through this record's update write `shared` and `unshared` change rows, which give `sharedAt` (null for a view shared before Phase 22).
- **Leavers** (this record's executor decision 10): an inactive owner's shared views keep serving the team until the Admin transfers or unshares them.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** five Admin-only operations in a new route file; lms's non-SCIM served count rises from 216 to 221 at 22-13. No schema change to `csrm_saved_views`.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
