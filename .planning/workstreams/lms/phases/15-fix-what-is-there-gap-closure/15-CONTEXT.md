# Phase 15: Fix what is there (gap closure) — Part 2 Context

**Gathered:** 2026-11-26
**Status:** Ready for Part 2 planning; discussion only
**Mode:** Unattended, single session. The operator delegated all remaining gray areas to the safest choice within the stated boundary. No further approval is implied.

<domain>
## Phase boundary

Only STU-10, STU-13, STU-14, STU-15, STU-16, STU-17, QA-06 and QA-07. Preserve Part 1: STU-11, STU-12, TUT-06, TUT-07 and ENR-06 are already landed. Read `15-PROGRESS.md` and `15-GATE.md` before using this context; their dated gate clearance supersedes stale waiting/not-started prose elsewhere.

Implementation stays in `apps/lms`, with backend scripts, development-only helpers and their tests permitted solely for QA-07. No shared-package, production-service, content-type, specification, JDL, grant or identity-bridge changes. Strapi remains the production boundary; typed services and server actions remain the web transport. Source migration inputs stay read-only. No external calls, installs, pushes or commits are authorised by this discussion. This session writes this context and stops; it does not plan or implement.

Migration decisions D-01 through D-30 remain fixed. No reversal is proposed. All choices below are local and reversible. Any discovered need to change a shared contract must first be recorded here as a **needed contract-gap record**, with a proposed `docs/contract-gaps/lms-*.md` name, naming both `csrm` and `lms`, the missing capability and the blocked requirement. Do not implement that change or interpret Part 1 approval as covering it.
</domain>

<decisions>
## Implementation decisions

### STU-10: autosave, acknowledgement and leaving

- **P15-P2-01:** Save after 1 second without typing, with a maximum 5-second interval during continuous typing. Do not create a submission merely by opening an empty editor. An intentional edit back to empty text must still save that edit to an existing draft. Retain an explicit Save draft / Retry save action.
- Serialize writes: one request at a time, coalesce later edits into the newest pending revision, and save that revision after the current request finishes. Only the server acknowledgement of the exact current text and revision permits **Saved**. Earlier acknowledgements never clear newer edits or permit departure. Reuse uncertain-create recovery; never blindly create a second draft after a lost response.
- Show **Unsaved changes**, **Saving…**, **Saved**, or **We couldn't save your writing. Try again.** in one polite live status. Keep text editable during draft saves. Retain text on temporary failure, allow deliberate retry, respect rate limits, and stop automatic retries on access, session or identity failure. Do not claim offline durability. Keep sensitive writing out of localStorage, sessionStorage and cross-account recovery stores.
- Any departure while dirty or a save is unconfirmed asks first: sidebar, mobile drawer, breadcrumbs, editor links, sign-out, application redirects, browser Back/Forward, reload, close and external links. In-app choices are **Keep writing** (default), **Save and leave**, and **Leave without saving**. Save and leave proceeds only after the newest revision is acknowledged; failed saves keep the person and text on the page. Native unload prompts use the browser's wording. Clean or submitted writing needs no warning. Do not rely solely on click interception; investigate history navigation and every programmatic exit explicitly, including browsers without the Navigation API.
- Submission remains an explicit confirmed action that saves the latest text before submitting. Autosave never submits. Freeze editing during the submit transition, cancel pending draft scheduling on terminal state/unmount, ignore stale responses across identity or submission changes, and preserve the existing refusal/session safeguards. Browser termination cannot guarantee a final network write; never use an unload-time write as evidence of Saved.

### STU-13 and STU-15: time and calendar dates

- **P15-P2-02:** Use one centre zone, **Australia/Sydney**, with `en-AU` formatting and daylight-saving rules. This is the unattended default in the absence of a centre-zone setting, held in an LMS-local formatter constant rather than new persisted configuration. The device and server zones do not choose what readers see. An eventual per-campus zone is outside this phase.
- This explicitly supersedes P13-10 and P14-04's viewer-zone formatting and labelled server fallback, and voice-guide rule 3 where it conflicts with STU-13. It does not reopen a migration decision. Render identical centre-local text on the server and client, including the first response and no-script view. No visible UTC label or hydration flash on Student or Tutor pages, including test introduction, exam expiry, Progress, marking, announcements and retry times. Stored instants and machine-readable `dateTime` values keep their meaning.
- Calendar values such as module start/end dates render as dates without clock times. A genuine date-only string keeps its calendar date without conversion through a device zone; an instant deliberately presented as a calendar day uses its centre-local day. Do not infer date-only semantics for every midnight timestamp. Missing/invalid values are omitted or use the existing honest unavailable state, never Invalid Date.
- Existing Progress filters have server-defined day boundaries. Keep their request semantics and explain them plainly in About this data, without a UTC label; do not silently promise centre-day filtering or change query boundaries. Centre-day filtering would require a needed `lms-progress-centre-day-filters` contract-gap record naming `csrm` and `lms` if made a requirement. Preset filters belong to Phase 16.

### STU-14: score maxima and achieved tiers

- **P15-P2-03:** Writing totals, criterion scores, marking review/confirmation and published feedback use **n out of m**. Each criterion's maximum is the highest valid authored tier score, including zero; the total maximum is the sum across all required criteria. Match selected points to the exact criterion and tier, and show that tier's supplied description. Never invent descriptors or round a score into another tier.
- Incomplete marking is labelled a subtotal with the number of criteria still to mark; it never looks final or becomes publishable. Missing, duplicate, ambiguous or invalid rubric data cannot produce a fabricated maximum or descriptor. Show an honest unavailable label for the affected value and retain existing publish validation. Keep displayed saved totals distinct from an unsaved subtotal. Apply n out of m to test earned/possible scores too; chart percentages and percentile statistics retain their appropriate units.
- Students receive this presentation only from the existing published projection. No extra read of hidden marks and no change to the publish gate. Existing criteria and tiers already supply the required data; no response field is needed.

### STU-15: authored order, class context and omissions

- **P15-P2-04:** Sort modules by `orderIndex` ascending, then document ID for deterministic ties; missing order comes after authored values. Preserve zero. Do not sort only the currently fetched page: the backend currently paginates in document-ID order and exposes no sort parameter.
- Use the existing scoped typed module read to collect all pages for the admitted class, validate pagination and IDs, then sort and apply the displayed pagination in the LMS service. Bound collection to 1,000 modules and refuse to present a misleading complete order if the bound is exceeded, a page fails, IDs repeat, or pagination changes inconsistently. Show a retryable unavailable section and retain the class summary. Do not remove scoping, silently truncate or change backend ordering. If this bound is insufficient, record needed `lms-module-authored-order` contract-gap work naming `csrm` and `lms`, rather than changing the shared endpoint here.
- Class-scoped material, recording, homework-video and announcement breadcrumbs name the actual admitted class. P14-02's generic Class choice is superseded by STU-15. Resolve the name with the existing typed class read, shared within the request, after access checks; URL labels are never trusted. A class query parameter must agree with the resource's admitted relationship before its name is shown. Where the resource read lacks that relationship, verify against the existing scoped module/resource or class/announcement listing. If context cannot be verified, use the safe My Classes ancestor without a guessed class name or class-specific link. Never expose a refused class's name.
- Hide absent, empty and whitespace-only descriptions in class, module and content views. Remove the corresponding placeholder text and empty wrappers. Keep real descriptions and other useful metadata. Do not extend Tutor access to content that current grants do not allow; that belongs to Phase 17.

### STU-16: recording availability

- **P15-P2-05:** For an admitted recording without playable content, say **This recording isn't ready yet.** For a transient playback/provider/network failure, say **We couldn't play this recording. Try again later.** Offer one relevant retry/check action, respecting rate limits. Never imply a permission failure from a 503, missing provider configuration or a video element error.
- Preserve genuine 403/404 as the uniform refusal and expired sessions as sign-in recovery. Malformed responses fail closed with no player URL. The backend intentionally uses the same 503 for not-ready and unavailable-provider cases; when the UI cannot distinguish them, use the neutral couldn't-play wording rather than claim a known processing state. No new status field or provider request is needed. Apply the same distinction to homework videos where the shared viewer is used. Keep the existing accessible-version guidance; captions, transcripts and live media delivery remain deferred.

### STU-17: plain copy and release terminology

- **P15-P2-06:** Use short sentences, familiar verbs and one next step, readable by a Year 3 Student, in the writing editor, test player and results. Preserve warnings about final submission, timed attempts, unsaved work and another tab replacing saved work, expressed plainly. Keep word count; hide character-limit detail until 90% of the existing limit or validation failure. Do not change the limit.
- The Student release status is **Feedback ready**; before publication use Submitted and **Your Tutor is checking your writing.** The Tutor action is **Publish**, with **Published** as its completed state. Replace audience-facing releases/released and mixed synonyms within the affected LMS surfaces, including release timestamps. Internal field names remain unchanged. Preserve Part 1's To mark and Ready to publish queue names, Topics for Students and Knowledge point evidence for Tutors. No role navigation or result-page redesign.
- Follow the existing voice guide except for the explicit centre-time and audience-term refinements here. Since this phase is confined to application code, capture any guide reconciliation as a documentation follow-up rather than editing shared documentation during implementation.

### QA-06: refusal status, queue actions and icon

- **P15-P2-07:** Choose **404** for both missing and refused protected resources and role-refused pages. Use one generic message, **This page isn't available.**, and a safe route back; no title, owner, class, existence hint or reason from the rejected record. Authentication expiry remains sign-in recovery. Transient outages and rate limits are not converted into 404s. Existing backend status and authorization behaviour stay unchanged.
- Prove the actual document response status on direct requests. Current routes resolve reads beneath Suspense and can commit a 200 response before rendering refusal. Plan admission/status resolution before any streaming boundary, including inherited loading boundaries; merely calling notFound inside streamed content does not meet QA-06. Use supported local framework behaviour, without a proxy API or an authorization decision in navigation. Inspect installed framework code locally if necessary. Client navigation must display the same safe boundary with no stale data; server actions retain their typed failure outcomes.
- One primary marking link per row in both table and mobile list, with an accessible name including homework and Student. Do not add nested or duplicate links for the same destination. Status and counts remain non-links unless an existing supported filter is available.
- Serve an actual product icon at `/favicon.ico`, with matching metadata for both build-time themes. Reuse existing local theme assets and the current product identity; no new branding, remote assets or dependency. Verify successful response, media type and icon content, not just the absence of console errors.

### QA-07: real-service development fixture runner

- **P15-P2-08:** A local, explicitly invoked backend script is preferred over any new HTTP endpoint or automatic bootstrap. Both entry point and callable helpers require `NODE_ENV === 'development'` and `IDAMBOX_SEED_LMS` explicitly enabled under the existing flag convention, plus the LMS application enabled. Reject before loading mutable state when any gate is absent, invalid, or production/test/staging is selected. Never import fixture execution into normal production startup. No content-type, shared contract, new grants or identity-bridge changes.
- Use existing seeded Student/Tutor personas and a deliberately selected existing local administrative actor where the real administrative service requires one. Resolve and validate each actor and their class ownership before any transition. No new birthright privilege, invented superuser, fabricated policy decision or direct protected-field database writes. A missing actor or prerequisite is a clear failure, not a reason to bypass a guard.
- Create separate named scenarios for published writing, an advisory draft that is still unpublished, reset writing, approved enrolment, rejected enrolment, and an exam-link token. Drive the real create/save/submit, marking/publish/reset, approval/rejection and token-issuance services, using existing guarded service entry points or real policy admission where required. Job processing uses the existing deterministic local implementation and normal completion path. A publish scenario explicitly performs the Tutor review/publish action; job completion never publishes.
- Keep all effects local. Use supported local test/development seams for mail and provisioning, scoped to the runner and restored afterwards; do not disable production guards or replace business transitions with stubs. External delivery and provisioning are not evidence from this runner. If an existing service cannot be driven safely within this scope, report that scenario blocked and identify the needed change; never mark it complete from an invented stored state.
- Repeat runs reconcile only runner-owned, deterministically named scenario records and verify their final state. Never reset unrelated seed/user work or delete the development world. Resume a completed scenario safely; partial or conflicting state fails visibly with a nonzero exit and per-scenario report. Avoid regenerating tokens on every rerun. Store/recover any raw exam link only in an explicitly requested git-ignored local output with restrictive permissions; logs and tracked reports contain IDs/statuses, never tokens, credentials or writing text. Do not invent a recoverable token if only its hash remains.
- Verify results through existing authorized reads, including a Student read proving unpublished content is absent. Historical practice timestamps and additional sign-in personas are not QA-07: do not backdate records or add a production clock override to make weeks of history.

### Required verification in every downstream plan

- **P15-P2-09:** Each plan must include its expected changed paths, the checks those changes reach, exact targeted commands and environment, why each was selected, and excluded suites. Derive the final selection from the actual change set per `SingleAgentPrompt.md` Validation scope; preserve backend test-script build prerequisites. Documentation-only work runs no test suite.
- For LMS changes run whole-app typecheck and lint, related Vitest files, and only affected Playwright journeys. Cover autosave timing, edits during save, lost acknowledgement, failed save, ambiguous create, retry, submit ordering and every departure mechanism; centre time before/after hydration in different browser/server zones, daylight-saving boundaries and calendar dates; rubric zero/maxima/invalid tiers; authored ordering across multiple pages; verified/mismatched class context; 503 versus refusal; direct-document HTTP status and no-data leakage; one row link; and both themed icons.
- Candidate existing journey specs are `apps/lms/e2e/writing.spec.ts`, `writing-submit.spec.ts`, `writing-release.spec.ts`, `progress.spec.ts`, `tutor-marking.spec.ts`, `tutor-tests.spec.ts`, `private-media.spec.ts`, `exam-link.spec.ts` and the relevant class/announcement/test/accessibility specs found by route ownership. Select from these based on the actual edits, rather than running every named spec by default. Run changed-route axe/no-overflow checks at 320, 375, 768 and 1440 in both themes, using the existing inventory helper.
- QA-07 needs backend compilation/build prerequisites and selected service/runner tests: gate rejection before writes, actor isolation, real transitions, idempotence/partial failure, deterministic completion without publication, and secret-free output. If routes/policies/grants change, add authorization-matrix and served-operations checks as required by Validation scope and flag the scope deviation; do not broaden production surfaces to make fixtures work. Unchanged CSRM and shared packages run no checks. Run a performance spec only if a measured path changes.
- Carry Part 1's verification debt explicitly: BProton run and axe at 320/768 on its changed routes; reconcile the 48 skipped E2E cases against their intended projects. Skips are not passes. Retain the unresolved mobile marking intermittent, unavailable PostgreSQL concurrency evidence and unproven pre-existing served-operations failure as separate evidence limitations, without expanding into unrelated fixes or claiming a full gate pass. Part 2's final verification records selections, results and remaining debt.

### Planner discretion

Choose local helper/component boundaries, fixtures and test assertions within these decisions. Reuse existing shadcn primitives, semantic tokens and feature services. Research must resolve framework navigation/streaming behaviour locally before promising complete guard/status coverage. Do not weaken a requirement to make a test pass; document a genuine blocker or needed contract-gap record instead.
</decisions>

<canonical_refs>
## Canonical references

- `AGENTS.md`, `CONTEXT.md`, `.planning/PROJECT.md` (GSD Workstreams), `SingleAgentPrompt.md` (Validation scope), `docs/agents/domain.md` — engineering, ownership, terminology and targeted validation.
- `.planning/workstreams/lms/PROJECT.md`, `.planning/workstreams/lms/STATE.md`, `.planning/workstreams/lms/ROADMAP.md` (Phase 15 and standing rules), `.planning/workstreams/lms/REQUIREMENTS.md` — current scope and acceptance sentences.
- `.planning/workstreams/lms/phases/15-fix-what-is-there-gap-closure/15-PROGRESS.md` and `.planning/workstreams/lms/phases/15-fix-what-is-there-gap-closure/15-GATE.md` — Part 1 decisions, clearance and evidence debt.
- `docs/migration/lms/MIGRATION-BRIEF.md`, `docs/migration/lms/SOURCE-INVENTORY.md`, `docs/migration/lms/CONTENT-TYPE-MAP.md` — fixed migration decisions and source/target dispositions.
- `docs/references/specification.json`, `docs/references/idambox-datamodel.jdl`, `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` — existing operations, domain names and capability traceability; read-only here.
- `docs/contract-gaps/lms-phase-15-response-shapes.md`, `docs/contract-gaps/lms-phase-15-enrolment-duplicate-rule.md`, `docs/contract-gaps/lms-domain-seeds-people.md` — limits of existing approval and personas.
- `.planning/workstreams/lms/uat/product-gaps/FINDINGS.md` (LUAT-002, 006, 019, 027, 035, 037, 050, 051, 054, 056, 057), `.planning/workstreams/lms/uat/product-gaps/REPORT.md`, `.planning/workstreams/lms/uat/product-gaps/JOURNEYS.md` — observed failures, known RR items and fixture limitations.
- `docs/design/csrm-design-direction.md`, `docs/adr/0009-swappable-design-tokens.md`, `docs/adr/0012-lms-stays-light-only.md`, `docs/guides/lms-voice-guide.md` — design/theme rules and voice, subject to the explicit refinements above.
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-UI-SPEC.md`, `.planning/workstreams/lms/phases/11-design-system-foundation/11-UI-SPEC.md`, `.planning/workstreams/lms/phases/12-marking-workspace-redesign/12-CONTEXT.md`, `.planning/workstreams/lms/phases/13-dashboards-lists-and-progress/13-CONTEXT.md`, `.planning/workstreams/lms/phases/14-navigation-media-and-polish/14-CONTEXT.md` — reuse established layouts, guards, lists and accessibility patterns, with superseded decisions identified above.
</canonical_refs>

<code_context>
## Existing code insights

- `apps/lms/src/features/writing/writing-editor.tsx`, `editor-state.ts`, `submit-state.ts`, `submission-service.ts` and `writing-actions.ts` already provide revision acknowledgement, uncertain-create recovery, save-before-submit and unload warning. Autoscheduling and comprehensive in-app departure protection are missing.
- `apps/lms/src/features/marking/marking-workspace.tsx` and `marking-dialogs.tsx` contain a departure dialog and history/navigation protection; reuse the pattern while testing its actual browser coverage. The test player's exit path also saves before navigation.
- `apps/lms/src/lib/format.ts` and `apps/lms/src/components/page/local-time.tsx` currently switch from server UTC to browser local time. `apps/lms/src/features/progress/progress-model.ts`, test/exam metadata helpers and feature date helpers are additional formatting points.
- `apps/lms/src/features/writing/released-feedback.ts` already validates the published projection and receives criteria/tiers. `apps/lms/src/features/marking/marking-state.ts` validates selected tiers; extend pure presentation calculations rather than moving business rules into JSX.
- `apps/lms/src/features/classes/classes-schema.ts` receives `orderIndex`, but `classes-service.ts` maps the current page unchanged and injects empty-description placeholders. `apps/backend/src/lms/http/academic.ts` currently sorts module pages by document ID. `apps/lms/src/components/ui/breadcrumb.tsx` supplies a generic class trail.
- `apps/lms/src/features/media/playback-service.ts` maps HTTP status to typed failures. `apps/backend/src/lms/media/playback.ts` performs membership checks before a shared 503 for not-ready/provider failure. Recording pages currently turn those failures into refusal-sounding copy; `video-viewer.tsx` already separates a player and refresh states.
- `apps/lms/src/app/(protected)/recordings/[recordingId]/page.tsx` is one example of a read under Suspense. Audit the route family and inherited loading boundaries for QA-06. The root `apps/lms/src/app/not-found.tsx` supplies an existing branded boundary.
- `apps/backend/src/lms/writing/student.ts`, `transitions.ts`, `feedback-handler.ts`, `apps/backend/src/lms/enrolment/approve.ts`, `apps/backend/src/lms/admin/exam-links.ts` and `apps/backend/src/lms/exam/token-service.ts` are fixture integration seams to research. Protected state writes are deliberately guarded; the runner must enter through those services, not duplicate their effects.
- `apps/lms/e2e/inventory-gate.ts` and `apps/lms/e2e/route-inventory.ts` provide route-owned accessibility coverage. Existing theme assets include `apps/lms/src/lib/theme/bproton-icon.png`; inspect build-theme metadata before choosing icon delivery.
</code_context>

<specifics>
## Review examples

- Type, wait for Saved, navigate through the drawer and return: the server contains the latest text. Delay the first save and keep typing: the old response must not display Saved.
- A rubric with maxima 4 and 4 and chosen scores 2 and 4 reads **6 out of 8**, with the actual 2-point and 4-point tier descriptions.
- Change the browser zone while viewing a summer and winter timestamp: both server and browser still show the Sydney centre time. A calendar-only module date never gains a clock time.
- Put authored module 1 on a later document-ID page: it still appears first. Refuse a class-name lookup or supply another class in the URL: no class name leaks.
- A member opening a recording whose backend returns 503 sees couldn't-play copy; a non-member sees the same 404 message as an unknown record.
</specifics>

<deferred>
## Deferred work and contract gaps

No new shared-contract change is required by the chosen Part 2 behaviours. The conditional `lms-progress-centre-day-filters` and `lms-module-authored-order` records above are needed only if their stated limitation becomes a blocker; neither is approval to change a contract.

Keep later roadmap work deferred: unified writing/result pages and progress filters (16), Tutor content access/queue filters/amendments (17), navigation redesign (18), scheduling and per-campus sessions (19), new personas/family consent (20), young-learner presentation (25), historical practice fixtures, live recording delivery/captions and transcripts. Reconcile the voice guide's older viewer-time wording in a separately authorised documentation change. No todos were folded into this fixed scope.
</deferred>

---
*Phase 15 Part 2 context only. No plans or implementation produced in this discussion.*
