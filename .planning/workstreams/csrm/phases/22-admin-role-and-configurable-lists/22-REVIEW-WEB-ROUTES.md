---
phase: 22-admin-role-and-configurable-lists
lane: web routes, lib, components and e2e
reviewed: 2026-12-13T00:00:00Z
depth: deep
diff_range: de1b9bdc29aa0891a60505c26d75258047ac9b45..635e71877 (csrm), Phase 22 commits only (`--grep='^[a-z]*(22'`)
files_reviewed: 76
files_reviewed_list:
  - apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx
  - apps/csrm/app/(app)/app/admin/[collection]/import/page.tsx
  - apps/csrm/app/(app)/app/admin/[collection]/new/page.tsx
  - apps/csrm/app/(app)/app/admin/[collection]/page.tsx
  - apps/csrm/app/(app)/app/admin/change-log/page.tsx
  - apps/csrm/app/(app)/app/admin/configuration/[settingKey]/page.tsx
  - apps/csrm/app/(app)/app/admin/configuration/page.tsx
  - apps/csrm/app/(app)/app/admin/divisions/loading.tsx
  - apps/csrm/app/(app)/app/admin/divisions/page.tsx
  - apps/csrm/app/(app)/app/admin/role-holders/page.tsx
  - apps/csrm/app/(app)/app/admin/shared-views/loading.tsx
  - apps/csrm/app/(app)/app/admin/shared-views/page.tsx
  - apps/csrm/app/(app)/app/page.tsx
  - apps/csrm/app/(app)/app/requests/[documentId]/edit/page.tsx
  - apps/csrm/app/(app)/app/requests/new/page.tsx
  - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/page.tsx
  - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
  - apps/csrm/app/(app)/app/review/questionnaires/[documentId]/page.tsx
  - apps/csrm/app/sign-in/page.tsx
  - apps/csrm/e2e/accessibility.spec.ts
  - apps/csrm/e2e/admin-configuration.spec.ts
  - apps/csrm/e2e/administration-workflow.spec.ts
  - apps/csrm/e2e/ai-context-provenance.spec.ts
  - apps/csrm/e2e/analyst-insights.spec.ts
  - apps/csrm/e2e/design-system-conformance.spec.ts
  - apps/csrm/e2e/exports-and-imports.spec.ts
  - apps/csrm/e2e/helpers/persona-sign-in.ts
  - apps/csrm/e2e/helpers/requests.ts
  - apps/csrm/e2e/helpers/response-journey.ts
  - apps/csrm/e2e/helpers/strapi-api.ts
  - apps/csrm/e2e/performance.spec.ts
  - apps/csrm/e2e/post-release-tracking.spec.ts
  - apps/csrm/e2e/production-hardening.spec.ts
  - apps/csrm/e2e/questionnaire-generation-workflow.spec.ts
  - apps/csrm/e2e/request-attachments.spec.ts
  - apps/csrm/e2e/requestor-request-workflow.spec.ts
  - apps/csrm/e2e/review-and-acceptance.spec.ts
  - apps/csrm/e2e/risk-curation.spec.ts
  - apps/csrm/e2e/risk-register-workflow.spec.ts
  - apps/csrm/e2e/showcase/02-assessment.spec.ts
  - apps/csrm/src/components/csrm/page-header.tsx
  - apps/csrm/src/components/csrm/status-badge.test.tsx
  - apps/csrm/src/components/csrm/status-badge.tsx
  - apps/csrm/src/components/csrm/suggestion-field.test.tsx
  - apps/csrm/src/components/csrm/suggestion-field.tsx
  - apps/csrm/src/components/csrm/usage-panel.test.tsx
  - apps/csrm/src/components/csrm/usage-panel.tsx
  - apps/csrm/src/components/shell/mobile-navigation.test.tsx
  - apps/csrm/src/components/shell/navigation-counts.test.ts
  - apps/csrm/src/components/shell/role-switcher.test.tsx
  - apps/csrm/src/components/shell/role-switcher.tsx
  - apps/csrm/src/components/states/states.tsx
  - apps/csrm/src/config/navigation/navigation.test.ts
  - apps/csrm/src/config/navigation/navigation.ts
  - apps/csrm/src/lib/api/conflict-reasons.test.ts
  - apps/csrm/src/lib/api/conflict-reasons.ts
  - apps/csrm/src/lib/api/generated/schema.d.ts
  - apps/csrm/src/lib/api/refusal-copy.test.ts
  - apps/csrm/src/lib/api/refusal-copy.ts
  - apps/csrm/src/lib/api/transport/server-client.ts
  - apps/csrm/src/lib/auth/development-session-adapter.test.ts
  - apps/csrm/src/lib/auth/development-session-adapter.ts
  - apps/csrm/src/lib/auth/session-adapter.ts
  - apps/csrm/src/lib/auth/sign-in-page.test.tsx
  - apps/csrm/src/lib/capabilities/capability-adapter.test.ts
  - apps/csrm/src/lib/capabilities/capability-adapter.ts
  - apps/csrm/src/lib/capabilities/development-capabilities.ts
  - apps/csrm/src/lib/capabilities/strapi-capabilities.test.ts
  - apps/csrm/src/lib/capabilities/strapi-capabilities.ts
  - apps/csrm/src/lib/performance/approved-copy/22-UI-SPEC.md
  - apps/csrm/src/lib/performance/approved-copy/README.md
  - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
  - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
  - apps/csrm/src/lib/testing/e2e-ui-state-route-authorization.test.tsx
  - apps/csrm/src/test/analyst-acceptance-fixtures.ts
  - apps/csrm/src/test/participant-decision-fixtures.ts
findings:
  critical: 0
  high: 0
  medium: 4
  low: 9
  info: 5
  warning: 13
  total: 18
status: issues_found
---

# Phase 22: Code Review Report, lane "web routes, lib, components and e2e"

**Reviewed:** 2026-12-13
**Depth:** deep. Every route, lib and component change in the lane was read in full, and the e2e diffs line by line. Calls were traced into `features/administration`, `features/configuration`, `features/access-review`, `features/shared-views`, `features/exports` and the backend's administration repository, export views and AI data policy, wherever a lane file's behaviour depends on them.
**Diff:** `git diff de1b9bdc2..635e71877` over the 76 files in `lane-web-rest.txt`. The four non-Phase-22 commits that touch these paths (lms `feat(lms)…`) change only `schema.d.ts`. That file and the verbatim `approved-copy/22-UI-SPEC.md` were checked, not read: the copy is byte-identical to the phase record (`cmp`).
**Status:** issues_found

## Severity scale

| This review | gsd tier | Meaning |
|---|---|---|
| Critical | critical | A security hole, data loss, or a wrong published figure on the main path |
| High | warning | Wrong behaviour users will hit, or an authorisation gap |
| Medium | warning | Wrong behaviour on a reachable but narrower path, a breach of a binding decision (D-10, D-26, D-27), or a test gap that leaves a success criterion unproven |
| Low | warning | Robustness, a rare edge case, a stale comment that misleads, or a test-reliability problem |
| Info | info | Maintainability only; nothing breaks |

## Summary

These parts hold up when traced:

- **Route authorisation.**
  - Every new Admin page checks its capability before any read: configuration, the five setting pages, divisions, shared views, role holders and the change log. A 403 from Strapi renders the same §2 permission state. Unit and e2e checks confirm that nothing is read before the gate.
  - The reference `new`, `import` and `[documentId]` routes split `reference-data:read` from `reference-data:manage`. A reader sees the "change" state at the change routes and a read-only form on a record.
  - The capability anchors in `strapi-capabilities.ts` match the catalogue:
    - the four list reads go to `role.security_analyst` and `role.admin`;
    - the four creates, the settings, divisions and shared-views reads, role holders and the change log go to `role.admin` only;
    - the people search (`GET /v1/users`) is held through the Requestor birthright, so the Admin's owner picker and the change log's actor search work.
- **The Admin and analyst routes.**
  - The Admin holds neither `assessment:review` nor `risk:manage`, so every analyst page gate refuses her before any read. `e2e-ui-state-route-authorization.test.tsx` proves this for the Phase 21 routes, the register, Alerts, the review lists and Home.
  - The navigation profile is presentation only. The pages carry the real gates.
- **The development identity fixture (22-17).**
  - The Admin is reachable only through `resolveSessionRuntimeMode() === 'development'`. A production build reaches that mode only inside the attested E2E runtime, with `CSRM_DEV_IDENTITY=true`.
  - The `x-csrm-dev-identity` header also needs `CSRM_DEV_IDENTITY === 'true'` (`server-client.ts:201-203`).
  - With the flag off, the sign-in page renders the unavailable card and `setDevelopmentRole` throws.
  - `production-hardening.spec.ts` now also asserts that `avery.quinn@idambox.com` stays out of the shipped bundle.
  - **No finding.**
- **Typed API layer.**
  - No lane route calls `fetch`. Every route reads through the feature services and the generated client.
  - `server-client.ts`'s new error details (`problems`, `current`, `usedOn`, `manualStartBecause`) are bounded, and each crosses beside its own reason and status only. `current` is parsed by the setting's closed schema before use (`configuration-actions.ts:43`).
  - The refusal copy maps each served reason. The status fallbacks keep 404 from confirming a record.
- **`SuggestionField` with lists.** The active-descendant indices match the flattened groups. Stale responses are dropped by the request counter. A failed lists read falls back to X-67. No defect found.

The defects:

- one export whose file does not match the list it was opened from;
- one derived policy fact computed on the web;
- two e2e gaps that leave success criteria or approved UI behaviour unproven in the browser;
- a set of weak assertions, teardown, stale-comment and robustness items.

There are no Critical or High findings.

## Medium

### MD-01: The Risk Types export ignores the list's Show filter, so the dialog's total and the file disagree whenever a type is retired

**File:** `apps/csrm/app/(app)/app/admin/[collection]/page.tsx:52-53`, `:67-78`; `apps/csrm/src/features/exports/export-actions.ts:337-338`; `apps/csrm/src/features/administration/administration-service.ts:258-262`

**Issue:**
- The list reads `listRiskTypes(query, show)`, so the default view is `status=active` and `?show=retired` lists only retired types.
- `ListExportButton` receives `pagination={pagination}` from that filtered read, so the dialog states the filtered total. Its `query` is the parsed `AdministrationQuery`, which has no status.
- `administrationQueryKeys['risk-types']` is `['q', 'sort']`, so the action could not forward a status even if one were sent.
- `GET /v1/risk_types/export` takes no `status` in the specification. The backend repository applies a status only when the query names one (`administration-repository.ts:71-74`), so the export holds every type, active and retired.

**Failure scenario:**
1. The Admin retires two of thirty Risk Types.
2. On the default Active view the dialog says 28 rows, and the file has 30, including the two retired types.
3. On the Retired view the dialog says 2, and the file again has 30. The chips show no Show filter at all.

This breaks the rule P22-E9 restated for role holders: the export dialog's total and chips agree with the page. It also contradicts `exportReferenceList`'s own comment, "the file holds exactly what the filtered list shows".

**Fix:**
1. Add `status` (`active` | `retired`) to `GET /v1/risk_types/export` in the contract through `PHASE22_CONTRACT_DELTA`. The backend export parser already accepts it for risk types: `parseAdministrationExportQuery` → `parseAdministrationQuery`.
2. Add `'status'` to `administrationQueryKeys['risk-types']`.
3. Pass `{ ...query, status: show }` and a `Show: Active|Retired` chip from the page.

Alternatively, keep the export unfiltered and pass the unfiltered total, `statusCounts.active + statusCounts.retired`, with the dialog saying both are included.

### MD-02: The AI data policy page decides "development" on the web from a different predicate than Strapi uses

**File:** `apps/csrm/app/(app)/app/admin/configuration/page.tsx:31`; `apps/csrm/app/(app)/app/admin/configuration/[settingKey]/page.tsx:48`; `apps/csrm/src/features/configuration/configuration-index.tsx:56-62`; `apps/csrm/src/features/configuration/configuration-domain.ts:184-187`; compare `apps/backend/src/csrm/ai/data-policy.ts:26-27`

**Issue:**
- When the source is `none`, the source line chooses between two messages:
  - "No ceiling in development / Nothing is refused in development until a ceiling is set." (info);
  - "No ceiling set / AI generation is refused for every request until you set one." (warning).
- The choice comes from `isDevelopmentDeployment()`, which is `process.env.CSRM_ENVIRONMENT === 'development'` read from the web server's environment.
- Strapi's rule is `NODE_ENV === "development" && CSRM_ENVIRONMENT === "development"`, read from Strapi's environment.
- The comment says the function reads development "as Strapi's AI data policy reads it (CSRM_ENVIRONMENT)". That is inaccurate.
- This is the web deriving a policy outcome itself. D-10 says "the server projects every derived fact… the web never computes one", and 17.1 D-58 says the same.

**Failure scenario:** the two processes disagree in either direction.
- **Web says development, Strapi does not.** For example, the attested E2E runtime's web runs with `CSRM_ENVIRONMENT=development` while Strapi runs under `NODE_ENV=production`. The Admin reads "Nothing is refused in development", but every generation is refused.
- **Strapi says development, the web does not.** For example, under `next dev` the web's `.env.local` lacks `CSRM_ENVIRONMENT` while Strapi's `.env` sets it. The Admin is told generation is refused for every request, while Strapi sends every classification to the provider.

The second direction misstates a data-egress control to the person who owns it. Production deployments set neither value to `development`, so they are consistent today, but only by coincidence of configuration.

**Fix:** have Strapi serve the outcome on the `ai-data-policy` setting, for example `source: 'none-development' | 'none'` or a boolean `refusesWithoutCeiling` computed by `readAiDataPolicyConfiguration`. Then `aiSourceLine` reads that value and `isDevelopmentDeployment()` goes. This needs a `PHASE22_CONTRACT_DELTA` entry. Correct the comment either way.

### MD-03: The tolerant-import journeys were moved to API calls "temporarily" and never moved back, so their approved UI is no longer exercised in any browser test

**File:** `apps/csrm/e2e/exports-and-imports.spec.ts:446-505` (`adminImportCall`, "Temporary: 22-18 deletes it when it restores the import journeys as the Admin in the browser"), `:526-627`

**Issue:**
- 22-04 replaced the browser import steps of UAT-051 criteria 3 to 5 with multipart calls to Strapi, because Bob lost the import.
- 22-18 gave the Admin the import page, and `startImportJourney` now signs in as the Admin and opens the page. But each step still calls the API, and the comment's promised deletion did not happen.
- These behaviours were previously asserted in the browser and are now asserted nowhere in Playwright:
  - the "Some columns will be ignored" alert and its sentence;
  - Excel's "Save the file as CSV UTF-8" guidance: focused, deliberately not a live region (FE4-03), its three steps, the file kept chosen;
  - the similar-name gate: "Choose Update or Skip for 1 more row." with focus moved to the row's radiogroup, and the `0 of 1 decided` / `1 of 1 decided` panel;
  - the error report's `Downloaded …` and `1 row to correct.` toasts;
  - axe on the refused-file and similar-name review steps.
- A grep for those strings finds them only in Vitest and in this spec's step titles.
- The step at `:545` is titled "…the reason the page reads as Save the file as CSV UTF-8", but it asserts only `422 IMPORT_ENCODING_WINDOWS_1252` from Strapi.

**Failure scenario:** a regression in `csv-import-flow.tsx`'s focus management, live-region role or similar-name gate ships green. The Vitest harness does not prove focus movement or axe in a real browser.

**Fix:**
1. Restore the browser steps as the Admin, which `startImportJourney` already does: `openRiskTypeImport`, `setInputFiles`, `Validate and preview`, and the original assertions.
2. Delete `adminImportCall`, `previewAsAdmin` and `commitAsAdmin`.
3. Retitle `:545` to what it asserts if any API step is kept.

### MD-04: The phase spec does not show the peer-review threshold or the appetite reaching readiness, as D-27 requires

**File:** `apps/csrm/e2e/admin-configuration.spec.ts:389-396`, `:176-239`

**Issue:** D-27 requires that "the Admin edits a scale description, a band boundary, the appetite, the review threshold and a division… and the request form, the matrix picker and Bob's readiness show each". SC2 also requires "the forms, the AI and release readiness use them".

What the spec proves:

| Change | Proved where | Gap |
|---|---|---|
| Band boundary | the matrix picker and Bob's readiness (`Follows the current rating bands.`) | none |
| Division | Jane's form | none |
| Retired type | the risk editor | none |
| Peer-review threshold | only that the setting page reads the new threshold back (`:396`) | its effect on any assessment |
| Appetite | only that the change log records it | its effect on any assessment |

Integration tests cover the server side, but the browser half of SC2 is unproven for two of the five settings.

**Failure scenario:** the readiness panel stops reading `review-policy` or the appetite (for example, a regression in 22-26's served `executiveApproverRatings` path), and the phase spec stays green.

**Fix:**
- **Peer review.** In SC2, after the scale change has made the fixture's stored 9 a High and the policy is `high-or-critical`, assert on Bob's overview that readiness names peer approval as needed. Under the default `critical` policy, assert it does not.
- **Appetite.** In the appetite test, after changing High to `executive-exception` (or narrowing the interval), assert the approver or interval line Bob reads on a High fixture risk.

## Low

### LW-01: The capability-anchor guard still exempts five anchors "awaiting a web caller" that now have callers

**File:** `apps/csrm/src/lib/capabilities/strapi-capabilities.test.ts:233-251`

**Issue:** 22-18 exempted five anchors from the "every anchor is called by the web" rule until their screens landed. The anchors are `GET /v1/configuration_settings`, `/v1/divisions`, `/v1/shared_views`, `/v1/role_holders` and `/v1/configuration_changes`, and the screens came with 22-19 to 22-23. Those screens have all landed and call these reads. The comment says "once its caller lands it is held to the same rule", but the exemption remains, so these anchors are checked only for being served.

**Failure scenario:** a later refactor moves the configuration index to another read. `configuration:manage` stays anchored to an operation no screen uses, and the test does not notice.

**Fix:** delete `awaitingWebCaller` and its comment, so every anchor is held to `calledByWeb`.

### LW-02: The change log's export dialog shows raw ids in its chips, while the page beside it shows names

**File:** `apps/csrm/app/(app)/app/admin/change-log/page.tsx:42`; compare `apps/csrm/src/features/access-review/change-log.tsx:377-384`. The same applies to `role-holders/page.tsx`'s person chip when the filtered page is empty (`access-review-domain.ts:395`).

**Issue:**
- The page's chips name the person and the subject from the rows (`names`).
- The export button is built on the server with `changeLogChips(query)` and no names, so its chips read `Changed by: <documentId>` and `Subject: <subjectRef>`.
- This is P22-E9 gap 7's rule (the export dialog's chips agree with the page), applied to the change log.

**Fix:** compute the same `names` on the server from `data`, or move the name lookup into `access-review-domain.ts` and use it in both places. Then pass `changeLogChips(query, names)`.

### LW-03: The appetite test finds its change-log row by a fixed reason and proves "when" by the year alone

**File:** `apps/csrm/e2e/admin-configuration.spec.ts:34`, `:206-212`

**Issue:**
- `APPETITE_REASON` is the same for the 1440 and the 375 iteration, and `.first()` takes the newest match. At 375 the 1440 row also matches, so if the 375 change-log write were lost, the 1440 row would satisfy every assertion.
- "When" is asserted as `toContainText(String(new Date().getFullYear()))`. That cannot tell the row just written from any earlier row this year. Near New Year it compares the Node clock with the rendered local time.

**Fix:**
- Suffix the reason with the run stamp and the width, as the SC2 test does.
- Assert the instant as a `<time datetime>` within a few minutes of the apply, or count the matching rows before and after.

### LW-04: SC2's teardown restores three things in sequence in one `finally`, so the first failure skips the rest

**File:** `apps/csrm/e2e/admin-configuration.spec.ts:441-445`

**Issue:** `restoreSetting(risk-scale)`, `restoreSetting(review-policy)` and `retireDivision` are awaited in turn. Each restore asserts `200`, so if the first one fails (a stale version, or a transient 5xx), the peer-review policy stays at "High or Critical" and the test division stays active.

Every later spec shares the database (`workers: 1`). Ruling 30 and D-27 require that a spec restores what it changed, and `risk-owner-journey.spec.ts` must stay green under the defaults. The `beforeAll` guard catches this only on the next run of this spec.

**Fix:** run the restores with `Promise.allSettled`, or nest `try/finally` per restore, then rethrow the first failure.

### LW-05: The reference refusal still says Security Analysts manage Administration records, and the change refusal keeps a "Manage…" description

**File:** rendered by `apps/csrm/app/(app)/app/admin/[collection]/new/page.tsx:28`, `import/page.tsx:37`, `[documentId]/page.tsx:67`; the copy is in `apps/csrm/src/features/administration/administration-workspace.tsx:276-279`, `:312`

**Issue:**
- When the collection is unknown, `AdministrationAccessDenied` falls back to the description "Administration records are managed by Security Analysts.". The `new`, `import` and record routes reach this through `kind={knownKind}`. Since D-06 the Admin maintains reference data, so the sentence is wrong, and it is not in the approved 22-UI-SPEC.
- For a Security Analyst at `/app/admin/controls/new`, the header description reads "Manage the control library used for mitigation controls on Risks." directly above "You don't have permission to change Controls".

**Fix:**
- Drop the stale fallback, or use §2's view-state wording.
- For `reason="change"`, render the header without the "Manage…" description, as P22-E7 did for the reader's detail page (`PageHeader.description` is optional now).

### LW-06: The Admin's variants of the reference pages are not covered by any route budget

**File:** `apps/csrm/e2e/performance.spec.ts:264-267` (`/app/admin/controls` measured as the Security Analyst only)

**Issue:**
- The Admin's reference list draws client islands a reader never loads: the Risk Types `Show` control, the `Retire` and `Reinstate` pills with the Undo toast, Create and Import.
- The Admin's record page draws `RiskTypeStatusAction` and the editable form, and the import page holds the whole CSV import flow.
- App Router loads a client chunk only when it renders, so none of these is measured. Ruling 25 and form 14 budget each new Admin route. The reference routes became Admin routes in 22-18 but were measured only as the reader.

**Fix:** add `KEY_ROUTES` entries for `/app/admin/risk-types` as the Admin and for one reference record route as the Admin, at the default budget.

### LW-07: The change log's "Changed by" search finds only active people, so a departed Admin can be reached only through a row link

**File:** `apps/csrm/app/(app)/app/admin/change-log/page.tsx:49` (`searchPeople={searchActiveUsersAction}`)

**Issue:**
- P22-E1 item 2 makes a departed Admin's changes "stay readable and exportable", and the access review's main use is reviewing a leaver's changes.
- The actor picker uses the hardened active-user search, which never returns an inactive or deleted person. The reviewer can filter by a departed actor only by first finding one of their rows and following its person link.

**Fix:** offer the actors the change log has recorded, from a Strapi-served distinct-actor read or the role-holders read with `status=any`. Otherwise, record the limit in 22-UI-SPEC §10 as accepted.

### LW-08: Browser negative cases the authorisation table lists are thin for the manual start and the Admin's analyst record URLs

**File:** `apps/csrm/e2e/admin-configuration.spec.ts:472-537`, `:573-583`, `:603-628`

**Issue:**
- G-20 is proven for the questionnaire start only. In the browser, nothing shows:
  - the assessment-draft start without AI;
  - another analyst seeing who can start (`NOT_ASSIGNED_ANALYST`);
  - `Generate` offered instead of a manual start while generation is allowed (`MANUAL_START_NOT_AVAILABLE`).
- The Admin's analyst-URL sweep covers the Phase 21 routes and the register only. The authorisation table's "permission state at every analyst URL" also includes record routes (`/app/review/requests/{id}`, `/app/review/assessments/{id}`, `/app/review/questionnaires/{id}`). Vitest covers the lists, but no test renders those record routes as the Admin.

The API side is covered by the matrix. The UI half of those rows is not.

**Fix:**
- Add the Admin at one seeded record of each analyst kind to the `SC4` Admin test.
- Add one draft-start step, or a second analyst (Sam) at the generation card asserting the "Only Bob Doe…" sentence, to the G-20 test.

### LW-09: The temporary multipart helper retries a non-idempotent import apply

**File:** `apps/csrm/e2e/exports-and-imports.spec.ts:454-462` (`maxRetries: 1` on every POST, including `/v1/risk_types/import`)

**Issue:** Playwright retries on a connection reset. A reset after Strapi committed the import makes the retry apply the same file twice, or fail on the consumed digest. The spec then fails with a misleading `Created 0` or a 409.

**Fix:** set `maxRetries: 0` for the apply (keep it for the preview if wanted). This disappears with MD-03's fix.

## Info

### IN-01: Navigation still says the Administration pages "arrive in 22-19 to 22-23"

**File:** `apps/csrm/src/config/navigation/navigation.ts:176-178`. They have arrived. Reword the comment to describe the current state.

### IN-02: The import route's "Admin's only" comment sits on the read gate

**File:** `apps/csrm/app/(app)/app/admin/[collection]/import/page.tsx:36`. The comment introduces the `reference-data:read` check. The Admin-only check is the `reference-data:manage` gate at `:44`. Move the comment there.

### IN-03: `establishAnalystBaseline` now establishes the Admin as well

**File:** `apps/csrm/e2e/administration-workflow.spec.ts:77-95`. The analyst-named helper takes an `actor` parameter, and `establishAdminBaseline` wraps it. Renaming it to `establishBaseline(page, request, viewport, actor)` would make the call sites read truthfully.

### IN-04: The request create and edit pages fail entirely when the form metadata read fails

**File:** `apps/csrm/app/(app)/app/requests/new/page.tsx:21-22`; `apps/csrm/app/(app)/app/requests/[documentId]/edit/page.tsx:59-65`. A transient error on the lists read now blocks drafting and editing altogether. This fails closed, which is defensible because D-19 forbids free text, but it is worth recording as a deliberate choice in 22-UI-SPEC §7.3.

### IN-05: A person holding both Admin and Security Analyst gets plain usage counts on reference records

**File:** `apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx:48`, `plain={!readOnly}`. 22-UI-SPEC §4.1 keys the plain view on `reference-data:manage`, so this follows the spec. Such a person also holds the analyst lists the links would open, so `plain={!readOnly && !can('risk:manage', granted)}` would serve them better. This is for the UI review, not a defect.

## Checked and found sound (no finding)

- **The capability split, and each page's gate against its Strapi grant** (catalogue read at HEAD):
  - `reference-data:read`: the four list reads, held by SA and Admin;
  - `reference-data:manage`: the four creates, Admin only;
  - `configuration:manage`: the settings, divisions and shared-views reads, Admin only;
  - `access-review:read`: role holders and the change log, Admin only.
- **Profiles.** `navigationProfileFor` gives the Admin no analyst route. A person with both roles gets Reference data once, with Administration after it.
- **Shared views.** Eligibility comes from the role-holders read with a null fallback. Strapi still refuses `VIEW_OWNER_NOT_ELIGIBLE`.
- **Held retired Risk Types.** The analyst picker read with an empty query lists every active type, unpaginated (`csrm-risk.ts:277-283`). So "held but not active" correctly means retired, and SC1's poll on Bob's picker is not subject to pagination.
- **The questionnaire review page.** An unreleased questionnaire with no questions opens on the editor, and a released empty one shows the empty state.
- **Fixtures and determinism.** The e2e list values typed by the helpers are seeded by `seed-request-lists.ts`. Each Playwright run gets its own SQLite file, so test-created Risk Types and divisions do not accumulate across runs.
- **Copy and the route list.** The interface copy guard admits Phase 22 strings only through the approved 22-UI-SPEC copy. `zod-client-boundary.test.ts` lists every new route.

---

_Reviewed: 2026-12-13_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
