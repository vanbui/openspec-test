---
phase: 06-student-journeys
plan: "13"
workstream: lms
status: complete
requirements: [STU-04]
---

# 06-13: Online test question player

Implemented only 06-13. Changes are uncommitted. Review and host verification remain outstanding; ROADMAP.md, STATE.md and REQUIREMENTS.md are unchanged. No work on 06-14, submission action/confirmation, result/analysis pages or practice materialization was added.

## Behaviour

- Viewing the introduction remains read-only. Its explicit Start/Resume server action mounts the player for a validated owned IN_PROGRESS attempt. The page composes the client island and server-rendered SafeMath content after admission, keeping question content out of the initial introduction. Existing submitted reconciliation still renders text only. A definition without duration refuses Start before any mutation.
- Single/multiple choice, explicit Clear answer, passage grouping, answered/current indicators, previous/next controls, desktop navigation and a mobile question sheet preserve in-memory selections. Controls have explicit labels. Required images use PrivateImage and block answering until loaded. Passage download URLs are removed before presentation; mathematical content uses the existing reader boundary.
- Saves revalidate the caller binding and current operation grants, re-read the admitted frozen definition, validate the complete snapshot against question ids, option bounds and selection mode, and call the generated typed save operation. Responses validate owned attempt id, known editable status, timing and accepted selections. Foreign/duplicate questions, duplicate indices and incomplete or mismatched acknowledgments fail closed. No returned answer text, grading or result content enters the player.
- Complete replacements include every question, including explicit empty selections. One-second debounce, one in-flight save, coalesced desired snapshots and local revision acknowledgments prevent older responses from overwriting newer work or claiming it is saved. Concurrent flush callers share the serialized queue. Failures retain selections; terminal refusals hide question content and block writes. Retry is explicit after failure, honours Retry-After, and has no unbounded automatic loop.
- Internal links and the explicit Return control attempt a flush before leaving dirty work. Failed flush stays on the player with visible recovery and an explicit leave-with-unsaved-changes choice. Browser unload protection is best effort. Authentication/media refusal cancels further saves while the mounted owner retains its in-memory selections.
- Remaining time uses server duration, startedAt and persisted elapsed at admission, plus continued wall-clock passage. A monotonic clock floor prevents a backward device-clock adjustment from pausing or replenishing the mounted timer. Visibility, focus and page restoration recompute time. Saves never reset timing. Five-minute/one-minute warnings are restrained; seconds are not live announcements.
- Expiry cancels queued writes, freezes editing, preserves any pending acknowledgment without discarding newer local work, and explicitly states that the test has not been submitted. The unsaved warning remains when the latest revision was not accepted.
- Authorized module test summary ids now produce direct test links in class module resources. No catalogue scan is used. Resource prefetch is disabled.

## Contract and continuation interface

The generated client and specification agree: `PUT /v1/lms/online_tests/{testId}/attempts/{attemptId}` takes `{ data: { answers: [{ questionId, selectedOptionIndices }] } }` and returns the safe attempt envelope. The wire body contains neither a revision nor client elapsed time. Revisions are local queue metadata; the service checks that the returned selections exactly acknowledge the requested replacement, treating omitted empty answer rows as empty only after validating the returned rows. This clarifies the revision-aware implementation without changing the contract.

`createAutosaveQueue` exposes `flush()`, `cancel()` and `getState()`. State contains desired/accepted snapshots, desired/accepted revisions, saving and failure. `flush()` clears debounce and waits through coalesced revisions; `cancel()` permanently prevents further writes, including queued work after an in-flight response. A pending request cannot be recalled. Later submission work can flush before cancellation. `TestPlayer` exposes `PlayerControls` through its optional client callback: queue, remaining seconds and expiry state. No submit reference is supplied.

There is no server version/lease or cross-tab exclusion. Each tab can replace the complete server snapshot; last accepted replacement wins. A tab's Saved state acknowledges its own revision, not an exclusive claim over future server state. Device/server clock synchronization is unavailable; the display is conservative from supplied timing and does not promise exact synchronized time. Server admission and deadline enforcement remain authoritative.

## Changed files

All product changes are under apps/lms.

| Area | Files |
| --- | --- |
| Route and admission | `src/app/(protected)/tests/[testId]/page.tsx`, `src/features/tests/test-view.tsx`, `test-intro.tsx`, `test-actions.ts`, `test-service.ts`, `test-schema.ts` |
| Player and safe content | `src/features/tests/test-player.tsx`, `test-player-content.tsx`, `question-navigation.tsx` |
| Snapshot, queue and timing | `src/features/tests/answer-snapshot.ts`, `autosave-queue.ts`, `timer.ts` |
| Unit verification | `src/features/tests/answer-snapshot.test.ts`, `autosave-queue.test.ts`, `timer.test.ts`, `test-player.test.tsx`, `test-player-route.test.tsx`, `test-save-service.test.ts`, `test-service.test.ts`, `test-data.ts` |
| Class discovery | `src/features/classes/classes-schema.ts`, `classes-service.ts`, `class-detail-view.tsx`, `classes-service.test.ts` |
| Browser journeys and fixtures | `e2e/student-fixtures.ts`, `online-test-player.spec.ts`, `student-real-backend.spec.ts`, `video-playback.spec.ts` |
| Summary | `.planning/workstreams/lms/phases/06-student-journeys/06-13-SUMMARY.md` |

Existing browser start cases deliberately now expect the mounted player, and resume through reload plus explicit Start/Resume. Submitted text expectations remain. The real-backend start case now selects an option, waits for Saved, checks server persistence and resumes the accepted selection. The module-discovery browser assertion now expects the direct test link. The fixture server was extended before the new journeys were authored.

## Verification

| Check | Result |
| --- | --- |
| Targeted units: tests feature plus classes feature | 156 passed, 10 files; 0 failed, 0 skipped |
| LMS TypeScript | Passed |
| LMS E2E TypeScript | Passed |
| LMS lint | Passed; 664 files scanned, 0 semantic-style violations |
| CSRM TypeScript | Passed |
| Working-tree whitespace | Passed |
| Browser/actual-server execution | 0 executed here; outstanding |

Passing commands, from repository root:

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec vitest run src/features/tests src/features/classes
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms typecheck
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms lint
pnpm_config_verify_deps_before_run=false pnpm --dir apps/csrm typecheck
git diff --check
```

The first two unconfigured pnpm invocations aborted in pnpm's default dependency preflight before running checks. Subsequent commands explicitly disabled that preflight and used installed dependencies. No installation completed, dependencies were not changed, and no modules were moved. Early type/test expectation failures were corrected before the passing selection above.

Unit coverage includes full replacements/clears, validation and refusal boundaries, malformed and mismatched acknowledgments, 401/403/404/409/429/unavailable distinctions, debounce, concurrent flushes, coalescing, old acknowledgments, lost responses, two independent tabs, auth changes, retained selections, continuous timing, backward-clock handling, returned expiry, expiry during pending save, question focus and explicit route-to-player composition.

Authored browser journeys cover selection/save/resume, multiple choice, clearing, raw action-payload field absence, delayed saves, lost/malformed/refused/rate-limited saves, two tabs, failed navigation flush, clock-based warnings/expiry/background/reload, mobile sheet keyboard/Escape/focus, long passages, 320/375/1440 reflow, reduced motion, forced colours and accessibility. Critical journey setup refuses incorrect environment flags rather than skipping.

## Limitations

This environment cannot bind sockets or reach the network. No Strapi, development server or browser was started. Unit and type checks do not establish actual browser layout/zoom, composed-theme contrast, media delivery, streamed payload safety or real-server save/resume. Those remain host acceptance work. Preserve and restore apps/lms/next-env.d.ts around host builds, following the existing workstream practice. Run theme builds serially in the existing isolated theme directories.

The approved contract-gap record, shared backend product, references, catalogue, JDL, dependency/workspace files and lockfile are unchanged. No full backend or unrelated LMS/CSRM suites, contract generation or measured performance run was selected; the diff reaches no shared product path. No staging, commit, branch/history operation or progress advancement was performed. STU-04 acceptance remains with the reviewer and the later submission work.

## Not run here

Run from repository root on the host. Full online-test browser selections cover the plan's narrower task-level selection/save/retry/timer filters, so separate repeated filtered runs are unnecessary.

```sh
# Existing real-backend runtime prerequisites.
pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false

# Serial fixture runs, including reached class discovery, for both themes.
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts --grep 'class discovery'
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts --grep 'class discovery'

# Existing real-server detail/start cases, now including save/resume.
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test start|test detail'
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test start|test detail'
```

Also verify 200%/400% browser zoom and composed contrast in both themes on the host. Stop after 06-13 verification; do not advance progress or begin 06-14 as part of this run.

## Orchestrator verification (2026-11-13, macOS host)

Reviewed the whole diff, changed the product in four places, then ran the plan's checks on the host.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 619 passed, 46 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck | clean |
| Whole fixture browser suite per theme (`edbright`, `bproton`), `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | first run 398 passed, **30 failed**, 154 skipped in each theme; every failure was in `online-test-player.spec.ts` |
| `online-test-player.spec.ts` after the fixes, per theme | 76 passed in each theme |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | first run **4 failed**, 6 passed; after the fix 10 passed, including save, server persistence and resume |

The 154 skips are the specs gated to other modes, as in 06-12. After the full runs only the tests feature and its spec changed, so the other 398 results per theme stand.

Failures and their causes:

- Product, found by real Strapi: Start refused any test without a duration. The content type makes duration optional and the server applies no deadline to such a test, so an untimed test could not be taken at all. Untimed tests now start; the player shows "No time limit", runs no timer and never freezes, and the introduction omits the continuous-time warning.
- Product, found by the fixture suite: each answer control was named "Option 1", "Option 2" rather than by its answer text, because the option content carried its own label. Options are now named by their text, as in practice.
- Product: the question list sat in a complementary landmark inside the player region (axe `landmark-complementary-is-top-level`). It is now a plain container; the navigation landmark inside it is unchanged.
- Product, found in review: the timer compared the server's admission time with the device clock, so a device clock running fast removed time and froze editing early. The player now measures passage on the device from the moment of admission and applies it to the server's time.
- Tests: the reload case advanced only the simulated device clock and expected the server-derived timer to follow; it now moves the fixture's start time by the same passage. One listener read response bodies that a reload had discarded; it now tolerates that.

Review notes:

- Every save re-checks the caller binding and operations, re-reads the admitted definition, validates the complete snapshot against it, and marks Saved only when the server's returned selections equal the requested replacement. A refused or failed save keeps the local selections on the page.
- The player's props and action payloads were checked in the browser for withheld keys (correctness, score, explanation, Tutor fields, bearer text): none present.
- There is no submit control; at expiry editing freezes and the page states that the test has not been submitted. Submit is plan 06-14.
- There is no server version or lease: two tabs each replace the whole snapshot and the last accepted one is stored. The player says so.

Remaining limits: STU-04 stays Pending until submit exists. 200% and 400% zoom were not checked by hand; 320px reflow is covered. Full backend, CSRM browser and performance suites were not run.

Delegated token use for this plan: 4.40M input (4.29M cached), 40K output.
