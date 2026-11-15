---
phase: 06-student-journeys
plan: "06"
workstream: lms
status: runtime-verification-pending
requirements: ["STU-07"]
---

# 06-06 — Own progress, score trend and knowledge point evidence

Implemented only plan 06-06. Browser verification remains outstanding. All changes are uncommitted; no staging, commit, branch or history changes were made. ROADMAP.md, STATE.md and REQUIREMENTS.md remain unchanged. No later plan or phase completion was executed.

## Behaviour

- `/progress` defaults to unfiltered own class-test history; `/progress/mastery` provides the dedicated knowledge point view. Progress appears between Practice and Profile for confirmed Student membership and the existing Progress capability. Both routes have explicit safe-return validation and current-navigation matching.
- Server Components load through the existing typed server client with current caller credentials and private/no-store requests. Initial reads and section retries check current Student membership and all three aggregate operations. Retry inputs also bind to the initiating session, using the existing practice/writing pattern.
- Strict schemas validate aggregate envelopes, every row and optional filter input. Only subjectId, levelId, from and to are accepted. Repeated, unsupported, invalid-calendar and reversed-date input fails closed. Unknown keys including prototype-related keys are rejected before parsing can discard them. Returned subject/level scope and observation dates must agree with selected filters.
- Any refusal, expired session, missing record, malformed JSON or unknown response projection suppresses all aggregate data. Independent service, transport or rate-limit failures preserve validated sibling sections. A retry rechecks metadata and fetches only the failed aggregate; a refusal during retry clears visible siblings. Duplicate retry requests are guarded synchronously.
- Filters use GET navigation. Blank controls mean no filter. Date-only values map to inclusive UTC boundaries, 00:00:00.000 through 23:59:59.999. Invalid date order preserves the current results and input, labels them as previous results and associates the error with the end-date control. Clear filters restores own unfiltered history.
- Subject and level choices use named metadata from the first 25 authorized question sets. The interface states this limit and disables selectors without metadata. No attempt enumeration, catalogue reconstruction or opaque-id title fallback is used. Missing metadata does not prevent unfiltered own-history reads unless the response itself is unsafe.
- Trend scores remain backend percentages. Mastery stays a 0..1 ratio and is converted once for display/geometry. Null remains unavailable; numeric zero remains zero in copy, tables and charts. Correct/total evidence is preserved exactly, with no invented curriculum denominator, threshold, streak or target. Subject statistics explicitly describe the latest eligible subject/level selected by the existing endpoint.
- Semantic SVG trend points use actual chronological dates, a 0–100% scale and gaps for null scores. One observation does not invent a segment. Mastery bars use existing theme geometry and semantic tokens with foreground outlines; zero and absent evidence never receive a positive bar. Every chart has rendered table headers, complete values, textual evidence and accessible names/descriptions.
- Knowledge point names are absent from the aggregate contract. Evidence remains visible as `Knowledge point name unavailable (row N)`, preserving response order. No additional endpoint or contract change was introduced.
- Inputs and action buttons are disabled until interactive using the existing readiness pattern. Submit buttons explicitly use type="submit". Pages and links use the established LMS title/link classes.

## Changed files

New routes:

- `apps/lms/src/app/(protected)/progress/page.tsx`
- `apps/lms/src/app/(protected)/progress/mastery/page.tsx`

New feature modules:

- `apps/lms/src/features/progress/progress-schema.ts`
- `apps/lms/src/features/progress/progress-service.ts`
- `apps/lms/src/features/progress/progress-model.ts`
- `apps/lms/src/features/progress/progress-charts.tsx`
- `apps/lms/src/features/progress/progress-view.tsx`
- `apps/lms/src/features/progress/progress-filters.tsx`
- `apps/lms/src/features/progress/progress-results.tsx`
- `apps/lms/src/features/progress/progress-actions.ts`

New verification files:

- `apps/lms/src/features/progress/progress-model.test.ts`
- `apps/lms/src/features/progress/progress-service.test.ts`
- `apps/lms/src/features/progress/progress-view.test.tsx`
- `apps/lms/src/features/progress/progress-actions.test.ts`
- `apps/lms/e2e/progress.spec.ts`

Updated integration files:

- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/components/shell/mobile-navigation.tsx`
- `apps/lms/e2e/student-fixtures.ts`

Planning output:

- `.planning/workstreams/lms/phases/06-student-journeys/06-06-SUMMARY.md`

## Verification

Final results, from repository root:

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/progress/progress-model.test.ts src/features/progress/progress-service.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts` | 4 files, 68 passed, 0 failed, 0 skipped |
| `pnpm --dir apps/lms exec vitest run src/features/progress/progress-view.test.tsx src/features/progress/progress-actions.test.ts` | 2 files, 10 passed, 0 failed, 0 skipped |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; 0 semantic-style violations |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed; includes the new browser spec and fixture |
| `pnpm --dir apps/csrm typecheck` | Passed |

Total selected unit verification: **78 passed, 0 failed, 0 skipped**. Intermediate checks exposed an SVG description included in its accessible name and unsupported prototype-related query keys; both were corrected before the final passing runs. The table reports final results, not accumulated reruns.

Browser specifications were authored but not executed. They use the existing OIDC journey fixture, fail on missing fixture configuration rather than silently skipping, wait on visible state, filter alert locators by text and open mobile navigation before navigation assertions. Fixed memberships preserve separate Student and Tutor classes. Coverage includes own-history isolation, zero/null, missing names, applied/cleared/invalid filters, previous-results correction, UTC conversion, partial retry, revoked access, unavailable metadata/membership, mastery deep links, keyboard use, 320px reflow, zoom and accessibility scanning.

## Limitations and selection

- STU-07 and browser/visual acceptance await host verification. No browser pass, accessibility certification, theme rendering, responsive screenshot or real-Strapi admission proof is claimed here.
- The new browser journeys are deterministic API-fixture journeys. They do not replace Strapi's own aggregate ownership and admission tests. Backend production code, operations, grants and shared specifications were unchanged, so backend product suites were not selected for this application-only diff.
- Metadata is deliberately bounded and may omit subjects/levels present elsewhere in historical work. Such choices are not synthesized; own unfiltered history remains the default. Knowledge point names cannot be recovered from this aggregate response.
- Dates and tables retain complete precision; mastery display rounds to a whole percent as specified. The underlying ratio and exact answer counts remain unchanged.
- Result rendering and section retry controls share a small client component so independently failed sections can recover. Initial fetching, schema validation, caller credentials and authorization stay server-side. Browser credentials are never passed to these components.
- No package installs, new dependencies, shared token edits, backend changes, blanket suites or performance benchmarks were performed. The diff does not reach a shared measured path. Existing typed schemas were consumed without regeneration.

## Not run here

The environment cannot bind sockets or reach the network. No development server, Strapi process, browser test or production build was started. Run the following browser commands on the host from repository root. The existing browser configuration builds each selected theme in its isolated repository-owned directory and starts the application; run commands serially. Save and restore `apps/lms/next-env.d.ts` around browser runs, following the earlier plan's host convention.

Exact task and standing-gate browser selections:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts --grep 'own history'
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/progress.spec.ts
```

Reached regression selections: the existing student fixture changed, and the route registry, safe-return validation and navigation icon map changed. These selections cover their existing consumers; no full application browser suite is selected.

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/practice.spec.ts e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=development LMS_E2E_JOURNEY_FIXTURE=0 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=development LMS_E2E_JOURNEY_FIXTURE=0 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
```

Record actual host counts and any skips before accepting browser verification. Critical progress journeys must not skip. Progress tracking remains for the reviewer after verification.

## Orchestrator verification (2026-11-13, macOS host)

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored. Because the navigation registry gained the Progress entry, the practice spec and the development-fixture shell spec were added as reached checks.

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (28 files) | 408 passed | 408 passed |
| LMS typecheck, LMS lint, CSRM typecheck | clean | LMS typecheck and lint clean (CSRM not re-run; nothing it imports changed) |
| `progress.spec.ts`, edbright, OIDC journey fixture | 24 passed / **6 failed** | **30 passed, 0 failed, 0 skipped** |
| `progress.spec.ts`, bproton | 24 passed / **6 failed** | **30 passed, 0 failed, 0 skipped** (run together with `practice.spec.ts`: 62 passed) |
| `shell.spec.ts`, development shell fixture | — | 67 passed, 1 skipped (the existing non-applicable case) |

The six first-run failures per theme had two causes:

- Product: each filter control was wrapped in its label, so the control's accessible name also carried the option text and the label lookup by name failed. The four controls now use explicit `label for` / `id` associations. This is the fix for four of the six.
- Spec: a text locator matched both the visible evidence line and the SVG title. It now targets the paragraph.

Changes made in review: trend points are drawn as round non-scaling marks (the stretched plot distorted circles into ellipses); the filter row aligns to the control baseline so the submit button keeps its normal height.

A screenshot of `/progress` at 1440 in edbright was reviewed (git-ignored, `apps/lms/.tmp/06-06/`). The response schemas were compared with `apps/backend/src/lms/progress/aggregates.ts`: mastery is the exact `correct / total` ratio or null, a zero-point observation has a null score, and the no-pair statistics shape omits subject and level; the strict schemas accept exactly these.

Remaining limits:

- The browser evidence uses the deterministic journey fixture. Own-record scope of the three aggregates is enforced by Strapi and covered by the backend's own tests; no browser run against a running Strapi was made for progress. STU-07 stays Pending until the phase's real-server pass.
- Knowledge point names are not part of the aggregate contract, so every row reads "Knowledge point name unavailable (row N)". Showing names needs a contract change and is not proposed here.
- Subject and level filter choices come from the first 25 authorized question sets; a Student with history outside those sets cannot filter to it, though unfiltered history still shows it.
- The trend plot has no axis tick labels; the exact values are in the table beneath it. Visual refinement is left to the styling pass.
- Backend tests, CSRM tests, performance specs and full suites were not run: the change set is `apps/lms` only.

Delegated token use for this plan: 2.76M input (2.65M cached), 34K output.
