---
phase: 22-admin-role-and-configurable-lists
lane: web-features
reviewed: 2026-12-13T00:00:00Z
depth: deep
diff_range: de1b9bdc29aa0891a60505c26d75258047ac9b45..HEAD (csrm, reviewed at 635e71877; phase 22 commits only, `--grep='^[a-z]*(22'`)
files_reviewed: 101
files_reviewed_list:
  - apps/csrm/src/features/acceptance/acceptance-domain.ts
  - apps/csrm/src/features/acceptance/acceptance-round-panel.tsx
  - apps/csrm/src/features/acceptance/approver-coverage.tsx
  - apps/csrm/src/features/acceptance/decision-schema.ts
  - apps/csrm/src/features/acceptance/executive-approver-field.tsx
  - apps/csrm/src/features/acceptance/executive-approver-sheet.tsx
  - apps/csrm/src/features/access-review/access-review-actions.ts
  - apps/csrm/src/features/access-review/access-review-domain.ts
  - apps/csrm/src/features/access-review/access-review-schema.ts
  - apps/csrm/src/features/access-review/access-review-service.ts
  - apps/csrm/src/features/access-review/administration-home-section.tsx
  - apps/csrm/src/features/access-review/change-history-sheet.tsx
  - apps/csrm/src/features/access-review/change-log.tsx
  - apps/csrm/src/features/access-review/role-holders.tsx
  - apps/csrm/src/features/administration/administration-actions.ts
  - apps/csrm/src/features/administration/administration-form.tsx
  - apps/csrm/src/features/administration/administration-schema.ts
  - apps/csrm/src/features/administration/administration-service.ts
  - apps/csrm/src/features/administration/administration-workspace.tsx
  - apps/csrm/src/features/ai-assistance/ai-assistance-domain.ts
  - apps/csrm/src/features/ai-assistance/ai-generation-facts-schema.ts
  - apps/csrm/src/features/ai-assistance/ai-provenance-domain.ts
  - apps/csrm/src/features/ai-assistance/ai-provenance-header.tsx
  - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts
  - apps/csrm/src/features/analyst-dashboard/analyst-dashboard-schema.ts
  - apps/csrm/src/features/assessments/assessment-actions.ts
  - apps/csrm/src/features/assessments/assessment-draft-job.tsx
  - apps/csrm/src/features/assessments/assessment-editor.tsx
  - apps/csrm/src/features/assessments/assessment-list.tsx
  - apps/csrm/src/features/assessments/assessment-schema.ts
  - apps/csrm/src/features/assessments/assessment-server-schema.ts
  - apps/csrm/src/features/assessments/assessment-service.ts
  - apps/csrm/src/features/assessments/questionnaire-generation-job.tsx
  - apps/csrm/src/features/assessments/risk-card.tsx
  - apps/csrm/src/features/assessments/risk-editor.tsx
  - apps/csrm/src/features/attachments/attachments-schema.ts
  - apps/csrm/src/features/attachments/files-section.tsx
  - apps/csrm/src/features/configuration/band-preview-matrix.tsx
  - apps/csrm/src/features/configuration/change-confirmation.tsx
  - apps/csrm/src/features/configuration/configuration-actions.ts
  - apps/csrm/src/features/configuration/configuration-domain.ts
  - apps/csrm/src/features/configuration/configuration-index.tsx
  - apps/csrm/src/features/configuration/configuration-schema.ts
  - apps/csrm/src/features/configuration/configuration-service.ts
  - apps/csrm/src/features/configuration/policy-editors.tsx
  - apps/csrm/src/features/configuration/scale-and-appetite-editors.tsx
  - apps/csrm/src/features/configuration/setting-field-words.ts
  - apps/csrm/src/features/configuration/setting-page.tsx
  - apps/csrm/src/features/exports/export-actions.ts
  - apps/csrm/src/features/exports/export-vocabulary.json
  - apps/csrm/src/features/generation/manual-start.tsx
  - apps/csrm/src/features/home/requestor-home-presentation.ts
  - apps/csrm/src/features/home/requestor-home-service.ts
  - apps/csrm/src/features/home/requestor-home.tsx
  - apps/csrm/src/features/lists/list-editor.tsx
  - apps/csrm/src/features/lists/list-options.ts
  - apps/csrm/src/features/lists/lists-actions.ts
  - apps/csrm/src/features/lists/lists-domain.ts
  - apps/csrm/src/features/lists/lists-schema.ts
  - apps/csrm/src/features/lists/lists-service.ts
  - apps/csrm/src/features/questionnaires/questionnaire-governance.tsx
  - apps/csrm/src/features/questionnaires/questionnaire-review.tsx
  - apps/csrm/src/features/questionnaires/questionnaire-service.ts
  - apps/csrm/src/features/reports/leadership-view.tsx
  - apps/csrm/src/features/reports/report-filters.tsx
  - apps/csrm/src/features/reports/report-presentation.ts
  - apps/csrm/src/features/reports/report-schema.ts
  - apps/csrm/src/features/reports/risk-trend-report.tsx
  - apps/csrm/src/features/reports/test-fixtures.ts
  - apps/csrm/src/features/requests/request-actions.ts
  - apps/csrm/src/features/requests/request-domain.ts
  - apps/csrm/src/features/requests/request-form.tsx
  - apps/csrm/src/features/requests/request-list-choices.ts
  - apps/csrm/src/features/requests/request-schema.ts
  - apps/csrm/src/features/requests/request-service.ts
  - apps/csrm/src/features/responses/participants-section.tsx
  - apps/csrm/src/features/review/review-panel.tsx
  - apps/csrm/src/features/risk-table/assessment-record.ts
  - apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx
  - apps/csrm/src/features/risk-table/cell-editors/picker-cell-editors.tsx
  - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
  - apps/csrm/src/features/risk-table/risk-table.tsx
  - apps/csrm/src/features/risks/post-release/post-release-domain.ts
  - apps/csrm/src/features/risks/post-release/post-release-panel.tsx
  - apps/csrm/src/features/risks/risk-detail-editor.tsx
  - apps/csrm/src/features/risks/risk-heat-map.tsx
  - apps/csrm/src/features/risks/risk-post-release-schema.ts
  - apps/csrm/src/features/risks/risk-register-more-filters.tsx
  - apps/csrm/src/features/risks/risk-schema.ts
  - apps/csrm/src/features/shared-views/shared-views-actions.ts
  - apps/csrm/src/features/shared-views/shared-views-domain.ts
  - apps/csrm/src/features/shared-views/shared-views-schema.ts
  - apps/csrm/src/features/shared-views/shared-views-service.ts
  - apps/csrm/src/features/shared-views/shared-views.tsx
  - apps/csrm/src/features/treatment/completion-form.tsx
  - apps/csrm/src/features/treatment/decision-review.tsx
  - apps/csrm/src/features/treatment/owner-risk-view.tsx
  - apps/csrm/src/features/treatment/treatment-actions.ts
  - apps/csrm/src/features/treatment/treatment-domain.ts
  - apps/csrm/src/features/treatment/treatment-schema.ts
  - apps/csrm/src/features/treatment/treatment-service.ts
findings:
  critical: 0
  high: 1
  medium: 3
  low: 8
  info: 5
  warning: 12
  total: 17
status: issues_found
---

# Phase 22: Code Review Report (web features lane)

**Reviewed:** 2026-12-13
**Depth:** deep. Every production file in the lane was read at its phase-22 diff. The configuration, lists, shared-views, access-review and Risk Type retire paths were traced into the actions, the services and the Strapi handlers they call. The backend was read only, as context.
**Diff:** `git diff de1b9bdc2..HEAD -- apps/csrm/src/features`, limited to the phase-22 commits. The lane has 176 files: 101 production and 75 test. Tests were read only where they pin a defect (MD-02).
**Status:** issues_found

## Severity scale

| This review | gsd tier | Meaning |
|---|---|---|
| Critical | critical | Security hole, data loss, or a wrong published figure on the main path |
| High | warning | Wrong behaviour that users will hit, or an authorisation gap |
| Medium | warning | Wrong behaviour on a reachable but narrower path, or a breach of a binding decision or UI-SPEC row |
| Low | warning | Robustness, a rare edge case, or copy and anatomy that drift from the spec |
| Info | info | Maintainability; nothing breaks |

## Summary

What holds up when traced:

- **The typed API layer.** Every new read and write goes through `createStrapiClient` in a `server-only` service. Each one has a zod parser registered in a `responseParserModule`: configuration, lists, access review, shared views, and the Risk Type retire and reinstate. No component calls `fetch`. Each server action validates its input with a strict zod schema before it calls Strapi, for example `updateSettingAction`, `readChangeHistoryAction` and the list and shared-view actions. Client islands import only the zod-free domain modules.
- **Authorisation.** It stays on the server. The Administration Home section's two reads are made only with `access-review:read`, and each one is caught on its own, so a failure fails only that section. Strapi decides `canManage` and the Admin-only reads. Navigation is never treated as authorisation.
- **Optimistic updates.** The shared-view rename, stop-sharing and transfer acts, the Risk Type list retire and reinstate, and the list editor's retire, reinstate and move all keep a `before` snapshot in a ref. On refusal they restore it, and focus is restored or moved to a stated neighbour.
- **The verification-gap fixes (P22-E9).** These hold as written:
  - gap 1: the residual review lines read the served `exceptionRatings` and `executiveApproverRatings`;
  - gap 5: the confirmation footer holds still under the mouse press;
  - gap 6: the change log uses the confirmation's words for a setting change;
  - gap 7: a person's role change links to role holders filtered to that person;
  - gap 8: a held retired Risk Type reads as retired.
- **The Risk Type picker (X-77).** It never offers a retired type. A record that holds one keeps it selected as `{name} (retired)`. `listHeldRiskTypes` fails the route rather than show a held type as unset.

The defects are in three places:

- the AI data policy editor, which cannot see the deployment ceiling it replaces (HI-01), and which decides "development" differently from Strapi (MD-01);
- typography utilities that do not exist in this theme, so captions and two headings render unstyled (MD-02);
- the Admin's usage counts on the reference lists, which still link to analyst routes, against X-65 and UI-D12 (MD-03).

The Low findings are state edges in the setting editor, the list editor and the Risk Type Undo, plus anatomy and copy drift.

No Critical findings.

## High

### HI-01: Recording the AI data policy while the deployment ceiling governs silently replaces that ceiling with "none"

**File:** `apps/csrm/src/features/configuration/policy-editors.tsx:153`, `:162-170`; `apps/csrm/src/features/configuration/setting-page.tsx:264-273` (`startEditing`), `:349` (comparison rows); root cause is in `apps/backend/src/api/csrm-configuration-setting/services/configuration-settings.ts:137-164` and `apps/backend/src/csrm/ai/data-policy.ts:98-104`

**Issue:** The deployment ceiling can be ignored without anyone choosing to.

When no setting row is stored, Strapi serves the code default `{ ceiling: null, unclassifiedDefault: "Internal" }` with `aiPolicySource: "deployment"`. The ceiling that actually governs is the deployment environment's, and the web is never told its value. As a result:

- Read mode shows `Approved ceiling: Not set` (line 153) under the info alert "Using the deployment setting". The Admin cannot see which ceiling is in force.
- `startEditing` seeds the draft with `ceiling: null`. The ceiling radio group starts with nothing selected, and `fieldErrors` gives the ceiling no advice when it is null.

Failure scenario:

1. The Admin changes only `Unclassified requests are treated as` from Internal to Restricted.
2. `changedPaths` holds only `unclassifiedDefault`, so the X-74 comparison (line 349) has no Approved ceiling row.
3. The Admin applies, and `{ ceiling: null, unclassifiedDefault: "Restricted" }` is stored.
4. From the next generation on, `readAiDataPolicyConfiguration` lets the stored setting govern as a whole:
   - outside development, every AI generation is refused with `AI_POLICY_NOT_CONFIGURED`, so drafting and questionnaire generation are switched off across the organisation;
   - in development, the ceiling is removed, so classifications that were never approved are sent to the provider.

Nothing in the flow says the ceiling is being cleared. The source line's "Recording one replaces it" reads as replacing it with the value shown. The Admin cannot even see the value being dropped.

**Fix:**

- Serve the effective ceiling. Add a `deploymentValue` or `effectiveValue` to `ConfigurationSettingDetail` when `aiPolicySource === 'deployment'`.
- In the web:
  1. In read mode, show the deployment ceiling, for example `Restricted (from the deployment)`.
  2. In `startEditing`, seed `ceiling` from that value when the source is not `setting`, so the comparison shows a real before and after.
  3. Make `ceiling: null` an advice error in edit mode: "Choose the approved ceiling."

Until Strapi serves the value, at least block Apply with that advice whenever the draft's ceiling is null and the source is `deployment`.

## Medium

### MD-01: The web decides "development" from `CSRM_ENVIRONMENT` alone, but Strapi also requires `NODE_ENV=development`

**File:** `apps/csrm/src/features/configuration/configuration-index.tsx:57-61`; consumed by `app/(app)/app/admin/configuration/page.tsx:31` and `app/(app)/app/admin/configuration/[settingKey]/page.tsx:48`; drives `configuration-domain.ts:175-187`

**Issue:** The two sides decide "development" differently:

- `isDevelopmentDeployment()` returns `process.env.CSRM_ENVIRONMENT === 'development'`.
- Strapi's `isDevelopmentRuntime` (`apps/backend/src/csrm/ai/data-policy.ts:26`) requires `NODE_ENV === "development" && CSRM_ENVIRONMENT === "development"`.

`apps/csrm/src/lib/auth/development-runtime.ts:22` records that the web can run a production build (`NODE_ENV=production`) with `CSRM_ENVIRONMENT=development`, which is the UAT and review set-up.

Failure scenario: in that deployment, with no ceiling recorded, the Configuration index and the AI data policy page show the info alert "No ceiling in development. Nothing is refused in development until a ceiling is set." Strapi is in fact refusing every generation with `AI_POLICY_NOT_CONFIGURED`. The Admin is told the opposite of what is happening, and the warning "No ceiling set. AI generation is refused for every request" never appears.

This also breaks the rule that derived facts come from the server. The comment says "as Strapi's AI data policy reads it", which is not true.

**Fix:** Have Strapi serve the source state. Make `aiPolicySource` one of `setting`, `deployment`, `development-unset` or `unset`, or add a `development: boolean` to the settings read. Render from that, and delete `isDevelopmentDeployment`. If a web-side check must stay for now, mirror Strapi's predicate exactly (`NODE_ENV` and `CSRM_ENVIRONMENT`) and add a parity test.

### MD-02: Phase 22 uses typography utilities this theme does not define, so captions and the role-holders headings render unstyled

**File:**

- `text-caption`:
  - `apps/csrm/src/features/acceptance/acceptance-round-panel.tsx:156`
  - `access-review/change-log.tsx:402`
  - `attachments/files-section.tsx:148`
  - `reports/leadership-view.tsx:209`
  - `reports/risk-trend-report.tsx:29`
  - `review/review-panel.tsx:160`
  - `risks/risk-heat-map.tsx:54`
  - `shared-views/shared-views.tsx:75`
  - `treatment/decision-review.tsx:59`
- `text-heading-2`: `access-review/role-holders.tsx:124` and `:215`
- The new `text-body` uses in `treatment/decision-review.tsx:58,61` and `treatment/owner-risk-view.tsx` follow an older pattern and have the same problem.

**Issue:** The `@theme` block in `packages/design-tokens/semantic.css:124-147` defines only these type utilities: `text-button`, `text-heading-sm`, `text-heading-md`, `text-heading-lg`, `text-wordmark` and `text-display`. There is no `--text-caption`, `--text-body` or `--text-heading-2`. Tailwind v4 therefore emits nothing for those classes, and the compiled CSS confirms that no `.text-caption` or `.text-heading-2` rule exists. Phase 18's review already ruled this (WR-13; `risk-table/unsaved-changes-bar.test.tsx:43-53`: "`text-caption` is no utility in this theme").

Effects:

- **Captions.** Every new 12/16 caption renders at the inherited body size (14 to 16px). These include the retention line, the counting-limit lines, the change log's page note, the readiness "follows" captions, the earlier-review meta line, the criteria-differ caption and the shared-view owner caption. They are no longer subordinate to their figure and they wrap differently on phones.
- **Role holders.** The `Roles` and `People` h2s render as plain body text, so the page's section hierarchy is visible only to assistive technology.
- **Tests.** Two new tests pin the bug: `analyst-acceptance.test.tsx` (`toHaveClass('text-caption')`) and `files-section.test.tsx`.

**Fix:**

- Use `text-xs`, the established caption mapping, for `text-caption`, and `text-sm` for `text-body`.
- Use `text-heading-sm`, the UI-SPEC's section heading, for `text-heading-2`.
- Change the two tests to assert the real class.
- Add a guard test that fails on `text-(caption|body|heading-\d)` in `src/features`. Alternatively, define `--text-caption` and `--text-body` in the `@theme` block, but that is a design-token change for the visual gate.

### MD-03: The Admin's usage counts on the reference lists still link to analyst routes (X-65, UI-D12)

**File:** `apps/csrm/src/features/administration/administration-workspace.tsx:245-266` (`usageColumns`), `:510`

**Issue:** 22-UI-SPEC §4.1 says: "Usage (X-65) | Admin: Plain counts, no links". UI-D12 says: "The Admin's usage counts and `Used in` rows are plain". The §14 check says: "the Admin's usage counts are plain (X-65) because their lists are the analysts'". 22-30 made the detail page's `UsagePanel` plain for the Admin (`components/csrm/usage-panel.tsx:24-25, 72-74`). The list columns were not changed: `usageColumns(kind)` takes no viewer, so every count above zero is a `Link`.

Failure scenario: on `/app/admin/risk-types`, the Admin clicks `3` under Open risks and is taken to `/app/risks?state=open&stage=released&riskType=…`, which is the analysts' register. The Admin does not hold that Function. Depending on the route, the Admin gets the permission state or an empty page, from a figure the spec promises is not a link. The `Requests` column (`/app/review/requests?queue=all…`) does the same.

**Fix:** Pass `plain` into `usageColumns`, for example `usageColumns(kind, canManage)`, and render the count as text when it is set. Add the `PLAIN_USAGE_CAPTION` once under the table if §4.1's caption applies to the list too. Add a workspace test asserting that no link is rendered in the usage cells for `canManage`.

## Low

### LW-01: The confirmation's `touched` survives across opens, so the next open starts with an error

**File:** `apps/csrm/src/features/configuration/change-confirmation.tsx:95-113`

**Issue:** `ChangeConfirmation` stays mounted; only the Dialog's `open` changes. `touched` is never reset.

Failure scenario:

1. The Admin blurs the empty reason field (which sets `touched`), types a reason and applies successfully.
2. The Admin later edits again and opens the confirmation with the new, empty reason.
3. The dialog opens already showing "Write why you're making this change." with `aria-invalid`, before the Admin has done anything. Screen readers announce the error on open.

**Fix:** Reset `touched` when the dialog opens, for example in `useEffect(() => { if (open) setTouched(false); }, [open])`. Or mount the body only while it is open, with `key={openCount}`.

### LW-02: Per-field "Take theirs" does nothing when their value is null

**File:** `apps/csrm/src/features/configuration/setting-page.tsx:228-229`, `:239-246`

**Issue:** `settleConflict(path, theirs)` uses `null` to mean "keep mine". `onTake` passes `stale.theirs`, which is `null` for a nullable leaf such as the AI policy's `ceiling`. The conflict line is dismissed, but the draft keeps the Admin's value. The next Apply overwrites the other Admin's clearing, and the conflict UI said the opposite would happen. `settleAll(true)` handles null correctly.

**Fix:** Separate the intent from the value: `settleConflict(path, { take: true, theirs })`, or two functions, `keepMine(path)` and `takeTheirs(path, theirs)`.

### LW-03: Discard's Undo can overwrite a later edit session

**File:** `apps/csrm/src/features/configuration/setting-page.tsx:283-296`

**Issue:** The Undo action captures `kept` and always calls `setDraft(kept); setEditing(true)`.

Failure scenario:

1. The Admin discards, then clicks Edit again and starts new changes.
2. Within the toast's lifetime, the Admin presses Undo on the old toast.
3. The new draft is silently replaced with the discarded one.

If the setting was refreshed in between, after a conflict or an apply, `kept` is based on the old `setting.value`, so the comparison and the version may describe different bases.

**Fix:** Dismiss the discard toast in `startEditing` and after a successful apply, keeping its id. Alternatively, make the Undo a no-op once `editing` is true or `setting.version` has changed.

### LW-04: Overlapping list moves roll back to a stale snapshot, and a refresh can overwrite a pending optimistic move

**File:** `apps/csrm/src/features/lists/list-editor.tsx:103-108`, `:172-198`; `apps/csrm/src/features/lists/lists-domain.ts:56-60`, `:95-105`

**Issue:** Each `move` sets `before = listRef.current`. Two quick moves therefore make the second's `before` the first's optimistic list.

- If the first is refused after the second has succeeded, line 189 restores the list from before the first move. That discards the second move, which Strapi has stored. The screen says "It's back where it was" while the stored order differs.
- Each successful action revalidates `LIST_PATH`. `useEffect(() => setList([...divisions]), [divisions])` (line 108) then replaces local state with the refreshed RSC payload. If that payload arrives while a later move is still pending, the later move's optimistic position is replaced, and then restored when its response lands, so the list flickers.
- `placeDivision` re-indexes positions from array order (`ordered`), not from the served `position`, so a served reorder of siblings is not reflected until the refresh.

Next.js runs server actions one after another, which narrows the window but does not close it: the snapshot problem needs no concurrency, only a refusal.

**Fix:** Disable the move buttons while a move is pending, or queue moves and take `before` when each one is sent. On refusal, restore by refetching or from the last served state rather than the click-time snapshot. Skip the `divisions` resync while an act is in flight.

### LW-05: List retire and reinstate failures ignore the served reason

**File:** `apps/csrm/src/features/lists/list-editor.tsx:214-223`

**Issue:** A refused retire or reinstate always reads "We couldn't {retire|reinstate} "{name}". It's back where it was." UI-SPEC §13 has the list acts roll back with the refusal family's (AA) reason. The move-failure sentence is the only fixed copy the spec gives. `listRefusal(outcome, facts)` already maps the reasons and is used for add and rename. A 409 (changed by another Admin) or a 403 (role removed mid-session) is shown as a generic failure, and a retry cannot succeed.

**Fix:** Build the toast or alert from `listRefusal(outcome, facts)`. Keep "It's back where it was." only as the rollback sentence.

### LW-06: The Risk Type list's Undo uses the `show` captured when the toast was raised

**File:** `apps/csrm/src/features/administration/administration-workspace.tsx:422-452`

**Issue:** `setRiskTypeActive` reads `show` from the closure at line 426. The Undo action (line 452) is the same closure.

Failure scenario:

1. In the Active view, the Admin retires a type.
2. The Admin switches `Show` to Retired, which is a navigation, so the list re-renders.
3. The Admin presses Undo on the toast.
4. The stale `show === 'active'` makes `leaves` false, so the reinstated row stays in the Retired view with its status flipped.
5. The counts move, but the total does not.

**Fix:** Keep `show` in the `latest` ref alongside rows, counts and total, and read it there. Or dismiss the Undo toast when the view changes.

### LW-07: A residual review that keeps the rating can say both "stays High" and "takes R below Critical"

**File:** `apps/csrm/src/features/risks/post-release/post-release-domain.ts:101-108`

**Issue:** Line 101 adds "The rating stays {rating}." whenever the rating is unchanged. Line 103 adds the exception-ending line whenever the risk is exempted and the rating is not an exception rating. It does not check `rating !== detail.residualRating`.

Failure scenario: after the Admin narrows the appetite so that High is no longer an exception rating, a review of an exempted High risk that keeps High shows "The rating stays High. The review is still recorded." followed by "This review takes R-12 below Critical, so its time-limited exception ends." The second sentence describes a move that did not happen. The outcome, that the exception ends, may be right, but the sentence is not.

**Fix:** When the rating is unchanged and no longer an exception rating, use a separate sentence, for example "The appetite no longer allows an exception at {rating}, so its time-limited exception ends." Add a unit test for the unchanged-rating case.

### LW-08: Role holders departs from X-79 and §9: unstyled review notes, spec-less empty state, no out-of-range page

**File:** `apps/csrm/src/features/access-review/role-holders.tsx:84-88`, `:238`

**Issue:**

- X-79 gives each review note a 12px `CircleAlert` and caption-500 text. The notes render as bare `<span>`s with no icon and no caption style, so a row with two notes reads as run-on text.
- The empty state "No role holders" / "Nobody holds a CSRM role yet." is not 22-UI-SPEC §9 copy. The approved-copy guard only covers listed strings. Also, an Admin always exists, so a filter is the only way to reach an empty result, and that is the filtered empty state.
- Unlike `change-log.tsx`, the page does not navigate back when `page` is beyond the last page, for example after notes are resolved. The Admin sees an empty table with pagination.

**Fix:** Render each note as `<span className="inline-flex items-center gap-1 text-xs font-medium"><CircleAlert aria-hidden className="size-3" />…</span>`. Take the empty copy from §9 or drop the unfiltered branch. Reuse the change log's out-of-range navigation.

## Info

### IN-01: The shared-view rename dialog has no Cancel

**File:** `apps/csrm/src/features/shared-views/shared-views.tsx:362-366`

**Issue:** `DialogFooter` renders Cancel only when `transferring`. The rename dialog can be closed only by Escape or the close icon, which is inconsistent with the transfer dialog and with §4 Forms.

**Fix:** Always render the outline Cancel.

### IN-02: ManualStart confirms with `toast.success` instead of `successToast`

**File:** `apps/csrm/src/features/generation/manual-start.tsx:110`

**Issue:** Every other Phase 22 confirmation goes through `successToast`, which carries the project's duration and announcement settings. This one bypasses them, so its timing and politeness differ from the rest.

**Fix:** `successToast(words.success)`.

### IN-03: The request form's list selects duplicate the native-select classes

**File:** `apps/csrm/src/features/requests/request-form.tsx:133`, `:211`

**Issue:** The Division and Business unit `<select>`s spell out their own class strings. The filters (`report-filters.tsx`) use `nativeSelectClassName`. The two copies will drift, for example in focus ring or height.

**Fix:** Use `nativeSelectClassName` from `@/components/csrm/native-select`.

### IN-04: The conflict alert can read " changed it at . Your edits are kept."

**File:** `apps/csrm/src/features/configuration/setting-page.tsx:329`, `:373`

**Issue:** `by` falls back to `''` and `at` may be null. Both are interpolated without a fallback, so a conflict whose newest change cannot be read produces a sentence with no subject and no time. §6 uses `Name not available` for this case.

**Fix:** `changedByName(result.current) ?? 'Name not available'`. Drop " at {instant}" when `at` is null.

### IN-05: `bproton-brand.css`'s header claims the product defines `text-body` and `text-caption`

**File:** `packages/design-tokens/bproton-brand.css:22-24`

**Issue:** The comment says "the product already defines its own text-body / text-caption / text-heading-* roles". As theme utilities it does not (MD-02). The stale comment is the likely reason Phase 22 kept writing these classes.

**Fix:** Correct the comment so it says only the CSS variables and the `heading-sm`, `heading-md` and `heading-lg` utilities exist, or define the missing utilities.

---

_Reviewed: 2026-12-13_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
