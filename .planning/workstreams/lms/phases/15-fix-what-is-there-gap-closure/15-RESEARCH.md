# Phase 15 Part 2 — local implementation notes

Research date: 2026-11-26. Scope: the eight outstanding requirements in `15-CONTEXT.md`; P15-P2-01..09 remain binding. Part 1 is preserved. No external research or execution was performed.

## Refusal before streaming

Installed `apps/lms/node_modules/next/package.json` is version 16.3.6. In `dist/server/app-render/app-render.js`, the error-recovery classification around line 2382 derives the document status from the access-fallback error. In `dist/server/stream-utils/node-web-streams-helper.js`, `continueFizzStream` around line 753 waits for `allReady` for static generation; the dynamic branch allows flushing. A late not-found boundary is therefore insufficient evidence of an HTTP 404.

`src/app/(protected)/loading.tsx` wraps protected page work, and `tests/loading.tsx` adds another inherited boundary. Many detail pages also put their resource read inside their own Suspense. Resolve shell/role admission and the resource result in the page's blocking path; call `notFound()` for missing/refused there, before returning any streaming subtree. Remove the two inherited protected loading conventions and reintroduce existing skeletons only below successful admission. Keep transient failures and session expiry distinct. Audit every existing protected page, including role-only list pages, rather than fixing only recordings. No middleware, new endpoint, route URL, policy or transport facade is needed. Production-build document requests with delayed refusals must prove 404; source inspection alone is not proof.

`createSubmissionService().load()` currently collapses all failures into undefined. It needs an internal typed read outcome before a page can distinguish refusal from an outage. Preserve its callers' mutation outcomes and the published-only Student projection.

## Writing and departure

`writing-editor.tsx` has revision counters, uncertain-create recovery, save-before-submit and native unload protection. It has no autoscheduler; its captured text can be stale while a save is running. A pristine empty editor starts with mismatched revision counters, and its expired-session branch currently clears text then calls `location.assign`. Both need explicit treatment.

`marking-workspace.tsx` provides focus restoration, click capture and Navigation API interception, but no `popstate` fallback. Reuse its dialog conventions, not its coverage assumptions. `account-menu.tsx` signs out through form actions, so click-only anchor interception cannot cover sign-out. Use an LMS-local shell departure coordinator, explicit programmatic-exit integration and history interception with the Navigation API disabled in tests. Preserve Next history fields; stop the router's pop handler before rendering a rejected destination, restore the current entry, then replay one approved intent. A history fallback that loses the editor or duplicates entries fails STU-10. Do not amend the marking workflow as unrelated work.

## Time, ordering and class labels

Formatting is scattered across `lib/format.ts`, `LocalTime`, writing, marking, tests, exam, announcements, Progress and retry components. Replace viewer-zone hydration switching with one explicit Sydney formatter. Progress request day boundaries stay unchanged. `classes-service.ts` currently formats only the fetched module page; its typed scoped read must collect and validate all pages before sorting and slicing. Material and playback projections do not supply the owning class: verify the existing scoped listing and only then use a request-shared typed class read for the breadcrumb. Query labels and class IDs alone are not ownership proof.

## Development fixture feasibility

Existing flag convention is exactly `IDAMBOX_SEED_LMS=true`; application enablement uses `IDAMBOX_APP_LMS_ENABLED=true`. Add the stricter development gate at the entry point and each callable helper before boot or mutable reads. Do not import the runner from startup.

`serveStudentWriting`, reviewed marking transitions, pending enrolment services and `issueExamLink` are real transition seams. Lower-level writing services consume admitted context: resolve actual seeded actors and run existing policy admission rather than construct an allowed result. Administrative services require a deliberately selected real local administrator and permission checks. Existing journey fixtures write protected states directly and are examples of reads/assertions only, not an implementation for QA-07.

`setEnrolmentProvisionerForTests` explicitly rejects development. Never switch NODE_ENV to use it or broaden it. The ordinary approval path calls `runEnrolmentUserCreate` under a transaction-bound intent. With the existing optional remote-provisioning flag off in an explicitly selected local development configuration, no remote provisioning middleware is installed, and password setup returns not-configured. This is the first local path to verify; refuse an externally configured target rather than altering its configuration or bypassing guards. `issueExamLink` already accepts a local mailer. Feedback processing already accepts deterministic dependencies and must use normal leased-job completion. If the isolated local approval path cannot satisfy existing guards, report `approved-enrolment` blocked with the missing scoped development transport seam. Do not edit production identity/provisioning services to manufacture success. The runner must report partial/blocked scenarios with nonzero exit, never claim all six complete. Existing services' wall clock remains unchanged.

## Execution and review arrangement

Five plans: P2-01 and P2-05 in wave 1; P2-02 in wave 2; P2-03 in wave 3; P2-04 in wave 4. Web plans are sequential because formatting, editor, page composition and shared journey fixtures overlap. The isolated backend runner can run alongside P2-01. Each plan contains its own UI state/copy contract and targeted verification selection. No separate UI specification is required. Repository single-session instructions require planning and checking inline. Only planning artifacts are produced in this session; implementation checks are instructions for later execution.
