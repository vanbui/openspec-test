# Phase 6 Student journey evidence

Workstream: lms. Collected 2026-11-13 for plan 06-15, against starting revision `af46d5b304688c9b4a4a4505f154828ab69309bf` plus the uncommitted working tree. Node v24.20.0; pnpm 11.24.0. Host results for plan 06-15 are in the final section.

## Scope and evidence rules

Only 06-15 is executed here. Earlier plans' results below come exclusively from their **Orchestrator verification** sections, including host corrections and reruns. Earlier pre-verification limitations are superseded only where the host explicitly supplies evidence. Counts are separate observations across overlapping selections, never an additive phase total. In particular, a failed broad run followed by affected-file reruns is recorded as that union, not a newly executed successful broad run.

This change reaches the LMS proxy and browser tests, the isolated real-backend browser runtime and seeded test-helper state. The sole product change adds `/homework`, `/submissions`, `/practice`, `/progress` and `/announcements` to the proxy's existing protected-route boundary. Every route root and descendant is protected; unrelated prefixes remain outside it. No feature appearance, tokens, themes, domain algorithms, backend product code, specification, catalogue, JDL, dependency or approval record changes.

All commands executed in this run use `pnpm_config_verify_deps_before_run=false`. Browser commands below are host instructions, not observations from this environment. OIDC fixture commands require `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`; actual Strapi commands require `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1` with the journey fixture flag unset. Theme runs are serial, separately compiled by the existing Playwright configuration, with desktop 1440×900 and mobile 375×812 projects. Save and restore `apps/lms/next-env.d.ts` around host browser builds, as in the prior host runs.

## Contract records

- [Student test detail](../../../../../docs/contract-gaps/lms-student-test-detail.md): `Operator approval: approved`; vanbui, 2026-11-12, approved at revision `80c5b167`. This is the one approved Phase 6 addition. Plans 01–09 were independently approval-free. No record is edited here.
- [Accessible media alternatives](../../../../../docs/contract-gaps/lms-media-accessible-alternatives.md): **open, not approved**. No option has been selected. The video note and scanned-PDF blocking guidance are asserted, referenced and attached to test results as limitations. They supply no captions, transcript, audio description or equivalent document text. A structural axe result is not an accessible asset release. An operator decision is still needed before UAT.
- Plan 06-11's host section records the additive CSRM generated-client compatibility decision (91 additions, no removals), despite the approval record's unchanged-client wording. That historical decision is retained for review; nothing in CSRM or the record is rewritten here.

## Historical host observations, plans 06-01–06-14

The tables preserve the commands/selections, counts, skips and final reruns as recorded by the host. A shorthand selection in a source remains shorthand here; absent exact shell ordering or skip counts are not invented. Each linked summary is the command and correction provenance; references to fixes in the copied tables refer to those summaries.

### [06-01](06-01-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `e2e/writing.spec.ts`, edbright, OIDC journey fixture | first run 32 passed / 4 failed; after the two fixes below **36 passed, 0 failed** |
| `e2e/writing.spec.ts`, bproton, OIDC journey fixture | first run 32 passed / 4 failed; after the fixes **36 passed, 0 failed** |
| `e2e/shell.spec.ts --grep navigation`, development shell fixture | edbright 25 passed / 1 skipped; bproton 25 passed / 1 skipped |
| `e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts`, OIDC | edbright 36 passed / 2 skipped; bproton 36 passed / 2 skipped |
| LMS typecheck, lint (0 style violations), E2E TypeScript, writing unit tests (44) | passed after the fixes |

### [06-02](06-02-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `e2e/writing.spec.ts`, edbright, OIDC journey fixture | first run 46 passed, 0 failed |
| `e2e/writing-submit.spec.ts`, edbright | first run 14 passed / **2 failed**; repeated three times, 42 passed / **6 failed** across three tests; after the fix below, repeated three times **48 passed, 0 failed** |
| `e2e/writing.spec.ts`, bproton | first run 46 passed, 0 failed |
| `e2e/writing-submit.spec.ts`, bproton | first run 16 passed, 0 failed |
| Final code, both specs together, edbright | **62 passed, 0 failed, 0 skipped** (desktop 1440 and mobile 375, axe included) |
| Final code, both specs together, bproton | **62 passed, 0 failed, 0 skipped** |
| Writing unit tests, LMS typecheck, LMS lint (0 style violations), CSRM typecheck | 94 passed; all clean on the final code |

### [06-03](06-03-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| Backend prerequisites (`grading:build`, maintenance-switch refusal, `tsc`, tests `tsc`) | passed | passed |
| `lms-endpoints-writing-student.integration.test.js` (real Strapi over HTTP, SQLite) | 12 passed / **1 failed** | **13 passed, 0 failed, 0 skipped** |
| `writing-release.spec.ts` + `writing-submit.spec.ts` + `writing.spec.ts`, edbright, journey fixture | 68 passed / **6 failed** | **74 passed, 0 failed, 0 skipped** |
| Same three specs, bproton | 68 passed / **6 failed** | **74 passed, 0 failed, 0 skipped** |
| `student-real-backend.spec.ts --grep writing` (real Strapi, real admission, desktop and mobile) | **2 failed** (twice) | **2 passed** |
| `auth.spec.ts --grep 'handoff, safe browser session'` (OIDC) | 2 passed | not re-run; no later change reaches it |
| `shell.spec.ts --grep 'profile identity, allowlisted destinations'` (development fixture) | 2 passed | not re-run; no later change reaches it |
| Writing unit tests, LMS typecheck, LMS lint (0 style violations), CSRM typecheck | 126 passed; clean | 126 passed; LMS typecheck and lint clean (CSRM typecheck not re-run; nothing CSRM imports changed) |

### [06-04](06-04-SUMMARY.md) — host verification

| Package | Version | Finding |
| --- | --- | --- |
| katex | 0.19.1 | github.com/KaTeX/KaTeX, MIT, first published 2014, seven long-standing maintainers; no install scripts; ships its own type declarations; one dependency (commander). Latest release, published 2026-10-23. |
| markdown-it | 14.3.3 | github.com/markdown-it/markdown-it, MIT, first published 2014; no install scripts. 14.3.3 (2026-10-16) is the release that patches all four advisories open against earlier 14.x; the 14 line is kept because the reviewed declarations target it and the source used it. |
| @types/markdown-it | 14.2.0 | DefinitelyTyped, development only. |

| Check | Result |
| --- | --- |
| `packages/math-markdown` build, lint, test | clean; 50 passed |
| LMS content and writing unit tests | 130 passed |
| LMS typecheck, LMS lint (0 style violations), CSRM typecheck | clean |
| `writing.spec.ts` + `writing-release.spec.ts` + `writing-submit.spec.ts`, edbright, journey fixture | **76 passed, 0 failed, 0 skipped** |
| Same three specs, bproton | **76 passed, 0 failed, 0 skipped** |

### [06-05](06-05-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| Practice, access, auth and component unit tests | 100 passed | 100 passed |
| LMS typecheck, LMS lint (0 style violations), CSRM typecheck | clean | LMS typecheck and lint clean (CSRM not re-run; nothing it imports changed) |
| `practice.spec.ts` + the three writing specs + `auth.spec.ts` + `shell-journey.spec.ts` + `scope-isolation.spec.ts`, edbright, OIDC journey fixture | 143 passed / **3 failed** / 2 skipped | **144 passed, 0 failed, 2 skipped** |
| Same selection, bproton | 143 passed / **3 failed** / 2 skipped | **144 passed, 0 failed, 2 skipped** |
| `shell.spec.ts --grep navigation`, development shell fixture | edbright 25 passed / 1 skipped; bproton 25 passed / 1 skipped | not re-run; later changes touch only practice views and the practice spec |

### [06-06](06-06-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (28 files) | 408 passed | 408 passed |
| LMS typecheck, LMS lint, CSRM typecheck | clean | LMS typecheck and lint clean (CSRM not re-run; nothing it imports changed) |
| `progress.spec.ts`, edbright, OIDC journey fixture | 24 passed / **6 failed** | **30 passed, 0 failed, 0 skipped** |
| `progress.spec.ts`, bproton | 24 passed / **6 failed** | **30 passed, 0 failed, 0 skipped** (run together with `practice.spec.ts`: 62 passed) |
| `shell.spec.ts`, development shell fixture | — | 67 passed, 1 skipped (the existing non-applicable case) |

### [06-07](06-07-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (33 files) | 448 passed | 448 passed |
| LMS typecheck, browser-test typecheck, LMS lint, CSRM typecheck | clean | clean (CSRM not re-run; nothing it imports changed) |
| `announcements.spec.ts`, edbright, OIDC journey fixture | 36 passed / **8 failed** | **44 passed, 0 failed, 0 skipped** |
| `announcements.spec.ts`, bproton | 36 passed / **8 failed** | **44 passed, 0 failed, 0 skipped** |
| Practice, progress, the three writing specs, `auth.spec.ts`, `shell-journey.spec.ts`, `scope-isolation.spec.ts`, each theme | all passed, 2 skipped (the development-chooser test, not applicable in OIDC mode) | not re-run; later changes touch only the file service, the announcement views and the announcement spec |
| `shell.spec.ts`, development shell fixture | 67 passed, 1 skipped | not re-run |

### [06-08](06-08-SUMMARY.md) — host verification

| Package | Version | Finding |
| --- | --- | --- |
| `pdfjs-dist` | 6.5.438 | `github.com/mozilla/pdf.js`, Apache-2.0, first published 2014, this release published 2026-11-01 and tagged latest, no install scripts, no runtime dependencies. Its one optional dependency, the native `@napi-rs/canvas`, is needed only for rendering in Node. |

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (35 files) | 484 passed | 484 passed (media tests re-run after the last styling change) |
| LMS typecheck, browser-test typecheck, CSRM typecheck | clean | clean |
| LMS lint | **failed** (9 style violations in the copied PDF worker) | clean; CSRM lint also clean |
| `private-media`, `announcements`, `practice`, `progress`, the three writing specs, `auth`, `shell-journey`, `scope-isolation`; edbright; OIDC journey fixture | 246 passed / **8 failed** / 2 skipped | **254 passed, 0 failed, 2 skipped** |
| Same selection, bproton | 246 passed / **8 failed** / 2 skipped | **254 passed, 0 failed, 2 skipped** |
| `shell.spec.ts`, development shell fixture | 67 passed, 1 skipped | not re-run |
| Real Strapi (`LMS_E2E_REAL_BACKEND=1`, backend helpers compiled first): `private-media.spec.ts` real-media case and `student-real-backend.spec.ts` | — | **4 passed** (both cases, desktop and mobile) |
| `private-media.spec.ts`, edbright, after the last styling change | — | 26 passed |

### [06-09](06-09-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (37 files) | 532 passed | 534 passed after the host-rule change (security and media tests re-run: 94 passed) |
| Browser-test typecheck, LMS lint, CSRM typecheck | clean | LMS lint clean |
| `video-playback`, `private-media`, `announcements`, `practice`, `progress`, the three writing specs, `auth`, `shell-journey`, `scope-isolation`; edbright; OIDC journey fixture | **296 passed, 0 failed, 2 skipped** | `video-playback.spec.ts` re-run after the host-rule change: 42 passed |
| Same selection, bproton | **296 passed, 0 failed, 2 skipped** | `video-playback.spec.ts` re-run: 42 passed |
| `shell.spec.ts`, development shell fixture | 67 passed, 1 skipped | not re-run |
| Backend integration (compiled): `lms-endpoints-media` and `lms-endpoints-writing-student` | 18 passed, 0 failed, 0 skipped | not re-run; no backend change after it |
| Real Strapi (`LMS_E2E_REAL_BACKEND=1`): `private-media.spec.ts` and `student-real-backend.spec.ts` (writing, media) | **6 passed** (three cases, desktop and mobile) | not re-run; the later change does not alter admission |

### [06-10](06-10-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 94 passed, 0 failed, 0 skipped |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; 48 operations, 94 schemas, `testDetail: null` (the approved addition is recognised but not active) |
| Backend build prerequisites (grading build, maintenance-switch refusal, source and test compilation) | clean |
| Backend integration, compiled, serial: `lms-endpoints-writing-student`, `authorization-matrix`, `served-operations`, `contract-catalogue` | 285 passed, 0 failed, 0 skipped |
| LMS typecheck, LMS lint, CSRM typecheck | clean |
| `scope-isolation.spec.ts --grep 'another application'`, OIDC journey fixture | edbright 2 passed; bproton 2 passed |

### [06-11](06-11-SUMMARY.md) — host verification

| Check | First run | Final code |
| --- | --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 95 passed | 95 passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified, `testDetail` active | same, on the committed tree |
| Backend build prerequisites | clean | clean |
| Backend integration, compiled, serial: test-detail, both authorization matrices, served-operations, contract-catalogue, attempt start and submit, endpoint contract, record-scope unit and integration | 352 tests: 344 passed, **7 failed**, 1 skipped | second run with the two seed files added: 1105 tests, 1094 passed, **7 failed**, 4 skipped; after the fixes below the three affected files: **44 passed, 0 failed, 3 skipped** |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): writing, media, test detail, private media | **8 failed** (Strapi did not boot) | **8 passed** (four cases, desktop and mobile) |
| `pnpm --dir apps/lms api:check`, LMS typecheck, LMS lint, CSRM typecheck | clean | clean |
| `pnpm --dir apps/csrm api:check` | failed (see decision) | passes on the committed tree |

### [06-12](06-12-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 576 passed, 40 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck, backend tests typecheck | clean |
| Whole fixture browser suite, `IDAMBOX_LMS_THEME=edbright`, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | first run 386 passed, **6 failed**, 154 skipped; after the fix `online-test-player.spec.ts` 40 passed |
| Same, `IDAMBOX_LMS_THEME=bproton` | first run 386 passed, **6 failed**, 154 skipped; after the fix `online-test-player.spec.ts` 40 passed |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | 10 passed (five cases, desktop and mobile), including the new test start case |

### [06-13](06-13-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 619 passed, 46 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck | clean |
| Whole fixture browser suite per theme (`edbright`, `bproton`), `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | first run 398 passed, **30 failed**, 154 skipped in each theme; every failure was in `online-test-player.spec.ts` |
| `online-test-player.spec.ts` after the fixes, per theme | 76 passed in each theme |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | first run **4 failed**, 6 passed; after the fix 10 passed, including save, server persistence and resume |

### [06-14](06-14-SUMMARY.md) — host verification

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 661 passed, 50 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck | clean |
| Whole fixture browser suite per theme (`edbright`, `bproton`), `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | 458 passed, 0 failed, 154 skipped in each theme |
| Backend build prerequisites | clean |
| Backend integration, compiled, serial: attempt-submit, attempt-freeze (read-only) | 17 tests: 16 passed, 0 failed, 1 skipped (disposable PostgreSQL not configured) |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | first run 10 passed, **2 failed**; after the correction the `test result` case 2 passed (desktop and mobile) |

### Historical flags, skips and release interpretation

Plans 01–09 use the OIDC journey fixture for Student browser checks, both themes, unless a row explicitly selects the development shell or the actual Strapi runtime. Plans 10–14 keep the same distinction. Backend integration prerequisites are `grading:build`, maintenance-switch refusal, backend source compilation and `tsc -p tests/tsconfig.json`, followed by compiled Node tests with `--test-concurrency=1 --test-timeout=600000`. The selected backend basenames appear in the tables above; no full backend run is inferred.

The two OIDC skips in early multi-spec selections are the development chooser, inapplicable in that mode. Development-shell selections report one existing inapplicable case. Plans 12–14's 154 skips are specs for other runtime modes (shell fixture, token regression, development sign-in and theme capture), not skipped Student journeys. Plan 11's three affected-file PostgreSQL skips and plan 14's one PostgreSQL skip remain unexecuted: no disposable PostgreSQL is configured on that host. A missing skip count in a source stays unspecified.

Real-server release evidence is separate from fixtures: 06-03 proves raw writing, server rendering and streamed absence before publish/after reset, zero and reviewed feedback only after publish, foreign denial, and private-draft absence. Its owner may still read their own submission after leaving class; the app refuses because its homework is unreadable. 06-08 proves an admitted 26,214,400-byte PDF through the actual action/browser with exact byte equality, foreign refusal and revocation. 06-11–14 prove the safe direct test definition, no premature attempt, unique start/save/resume, no own in-progress or foreign result, and own submitted grading/analysis plus explicit idempotent practice materialization. A submitted result remains directly readable by its owner after revocation under the current backend rule; its definition and the app page are refused. No change to that rule is implied.

## Plan 06-15 checks observed here

| Command (with `pnpm_config_verify_deps_before_run=false`) | Observed result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/lib/testing/student-accessibility.test.ts src/lib/auth/proxy-refresh.test.ts src/lib/auth/auth.test.ts src/features/access/navigation.test.ts` | 237 passed, 4 files, 0 failed, 0 skipped |
| `pnpm --dir apps/lms typecheck` | Passed, exit 0 |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed, exit 0; repeated after browser/runtime edits |
| `pnpm --dir apps/lms lint` | Passed, 0 semantic style violations |
| `pnpm --dir apps/csrm typecheck` | Passed, exit 0 |
| `pnpm --dir apps/lms api:check` | Passed; declarations match the local specification |
| `git diff --check` | Passed for the uncommitted working tree; final documentation check recorded in 06-15-SUMMARY.md |

The initial two-file selection had 188 passes and one incorrect expected matrix count (152 instead of 154). After correcting the count it passed 189/189. Adding the physical-route coverage check then exposed a test-path resolution error (236 passed, one failed in the four-file selection); using the package working directory fixed it. The final selection above passes. These were test defects; no feature defect was observed or claimed fixed.

The coverage test has independent required view/state lists, compares physical App Router pages with matrix paths, requires both exact viewports, and rejects removal of each of the 154 cells, empty input, duplicate cells and substitutions. It verifies planned coverage, not browser accessibility execution.

## Plan 06-15 host checks

Run the commands under “Not run here” in 06-15-SUMMARY.md, serially. Every selected critical journey fails setup if its fixture mode is absent; none intentionally skips.

| Selection | Defined coverage (static counts, not collected/executed results) | Result |
| --- | --- | --- |
| `student-journey.spec.ts`, edbright | 3 composed cases × 2 viewport projects = 6 | Host result: passed, see Host results for plan 06-15 |
| `student-journey.spec.ts`, bproton | Same 6 cases | Host result: passed, see Host results for plan 06-15 |
| `student-accessibility.spec.ts`, edbright | 77 route/state pairs × 2 viewports = 154 cells; keyboard dialog case and 2 controlled loading cases × 2 projects = 6 further cases; 160 total | Host result: passed, see Host results for plan 06-15 |
| `student-accessibility.spec.ts`, bproton | Same 160 cases | Host result: passed, see Host results for plan 06-15 |
| `student-real-backend.spec.ts` plus actual `private-media.spec.ts`, isolated real Strapi | 6 Student cases plus 1 maximum-byte case, each in 2 projects = 14; 2 of these exercise the new closure composition | Host result: passed, see Host results for plan 06-15 |
| Focused auth/shell-journey/scope-isolation regression, each theme | Reached proxy behavior; exact commands in 06-15-SUMMARY.md | Host result: passed, see Host results for plan 06-15 |
| Backend test-helper compilation prerequisites | New seeded closure branch must compile before actual server checks | Host result: passed, see Host results for plan 06-15 |
| CSRM API drift check selected by the plan | Outside the permitted command list for this environment | Host result: passed, see Host results for plan 06-15 |

Actual pass/failure/skip counts must be filled from host results; the defined counts above are expectations only. Plans 01–14's historical results remain observations of their revisions. New composed checks cannot be called green from typechecking alone.

## Accessibility cells and limitations

The source of the route/state matrix is `apps/lms/e2e/student-accessibility-matrix.ts`; the browser spec consumes that same matrix and emits a coverage-cell attachment per case. The host executes it once per compiled theme; the spec hard-codes no theme. Each cell scans its configured viewport, checks 320px document reflow, and checks forced colours/reduced motion with another scan. Singular records have explicit explanations for having no valid empty representation; refusals never count as empty. Video empty means pending upload, profile empty means 404/no linked learner record, and class-detail empty means no modules. Partial writing metadata, result/analysis, partial progress, scanned PDFs and controlled loading are separate cases.

| Theme | 375×812 | 1440×900 | 320px reflow / preferences / keyboard |
| --- | --- | --- | --- |
| edbright | Host result: passed, see Host results for plan 06-15 | Host result: passed, see Host results for plan 06-15 | Host result: passed, see Host results for plan 06-15 |
| bproton | Host result: passed, see Host results for plan 06-15 | Host result: passed, see Host results for plan 06-15 | Host result: passed, see Host results for plan 06-15 |

Dialog coverage opens writing submission, test submission and mobile question navigation, checks focus within dialogs and Escape, then waits for removal and finite exit animations before scanning. Account menu and mobile navigation focus/close are also exercised. Loading tests hold a fixture response until the loading state is scanned, then release it and verify usable recovered content; no timer sleep drives a test. Long writing reflows. Progress and mastery require exact table equivalents; PDFs require the text region; scanned PDFs and videos assert guidance and attach the open gap instead of claiming an alternative. Video transport is intercepted locally, never sent to the provider. Any missing-caption axe finding remains in the attached limitation and is excluded only from the structural page assertion while that note is present; it is never called an accessible-media pass.

No 200% or 400% manual browser zoom check ran here, and this plan's spec does not implement browser zoom. Earlier CSS-zoom checks are limited to the per-feature host observations; they do not establish a full browser-zoom matrix. Real provider playback, manual screen-reader use and asset alternatives remain unverified. No theme, token, screenshot or visual baseline was changed.

## STU requirement results

Results below describe evidence and remaining work, without editing REQUIREMENTS.md.

| Requirement | What proves the behavior | Evidence result / remaining |
| --- | --- | --- |
| STU-01 homework discovery/detail | 01/02/04 host writing selections; 08 private prompt images; closure traverses list/detail/submission and actual own/foreign homework | Prior feature fixture evidence observed. Final cross-route and real closure: Host result: passed, see Host results for plan 06-15. Prompt-image actual browser proof remains fixture-only; real PDF bytes do not prove prompt-image wiring. |
| STU-02 draft/save/submit | 02 final 62 cases per theme; 03 selected real writing integration; new actual closure saves a fresh draft, leaves/reopens it, submits and refuses stale action payloads | Backend integration observed; new actual browser create/save/submit: Host result: passed, see Host results for plan 06-15. |
| STU-03 published writing feedback | 03 host 13 backend cases and 2 actual writing browser cases; withholding, publish zero, reset, foreign denial and raw/SSR/stream checks retained | Prior actual release gate observed. New composed return to released feedback: Host result: passed, see Host results for plan 06-15. No automatic release behavior added. |
| STU-04 online test | 12 unique start/resume; 13 timer/continuous time/save/persistence; 14 submit and expiry; latest fixture union 458 per theme and real observations above | Prior delivered behavior observed. New cross-route and stale-scope regressions: Host result: passed, see Host results for plan 06-15. |
| STU-05 result/analysis | 14 raw own in-progress/foreign refusal, submitted release, cold analysis and explicit materialization | Prior actual gate observed. New composed traversal: Host result: passed, see Host results for plan 06-15. Owner's stored result remains directly readable after revocation; app refuses definition/page. |
| STU-06 subject practice | 05 fixture answer acknowledgment/replay; 08 private images; 14 actual materialization; new actual closure records a practice answer then changes Student and replays the action | Fixture behavior and actual materialization observed. Actual composed answer and stale action: Host result: passed, see Host results for plan 06-15. No duplicate mastery/scheduling algorithm added. |
| STU-07 progress/mastery | 06 host 30 cases per theme, chart/table/filter/UTC behavior; new actual closure reads own trend, statistics and linked knowledge-point evidence and compares another Student with their unchanged baseline | Fixture evidence observed. Actual progress and new matrix: Host result: passed, see Host results for plan 06-15. Metadata labels remain explicit fallbacks and filter choices remain bounded to first 25 authorized sets. |
| STU-08 PDF/recording/homework video | 08 actual 25 MiB byte equality/admission/revocation; 09 host 42 video cases per theme plus real metadata admission | Viewing observed. Accessible videos/scanned PDFs remain limited by the open record; real provider playback unverified. New matrix: Host result: passed, see Host results for plan 06-15. |
| STU-09 targeted announcements | 07 host 44 cases per theme; 08 private image coverage; new actual closure follows class link to notice, refuses foreign credentials and revokes membership | Fixture evidence observed. Actual composed notice admission and new matrix: Host result: passed, see Host results for plan 06-15. |

## P6 decision coverage

| Decisions | Retained implementation and evidence |
| --- | --- |
| P6-01 | Later host verification sections supersede earlier pending text; completed shell work is reused, with no repeated identity/default/theme work. |
| P6-02 | Existing EdBright/BProton foundations and semantic styles retained; 15 changes no theme, token, appearance or baseline. LMS semantic lint passes. |
| P6-03 | 10–11 compatibility/activation and the approved test-detail record; read approval before this run, records unchanged. |
| P6-04 | Student route-registry and membership-gated navigation in 01/05/06/12; inherited per-feature navigation tests and current Student scope retained. |
| P6-05 | Navigation/current-route/deep-link evidence in 01/09/12/14; 15 adds uniform protected roots with unit exclusions. |
| P6-06 | RSC/typed services surround existing interactive islands; 15 composes them and directly replays actions with current cookies. No frontend API facade or caller cache added. Host scope checks pending. |
| P6-07 | Bounded lists, supported filters and class/module context in 01/06/07/09; cold-id proof in 11/12 avoids catalogue scans. No invented filter or global feed. |
| P6-08, P6-09, P6-10 | 02 draft, acknowledged save/recovery and confirmation; 15 composes route persistence and actual create/save/submit, pending host. |
| P6-11 | 03 raw published-only feedback/zero/reset proof, retained unchanged; final fixture composition pending host. |
| P6-12 | 12 explicit owned start/resume, cold detail and no attempt on read; actual admission retained. |
| P6-13, P6-14 | 13 continuous timer, serialized complete replacement autosave, no device-clock deadline shift; 14 final acknowledged flush. |
| P6-15, P6-16 | 14 manual/expiry submit, safe retry/reconciliation, readonly result; current-scope direct-action regression added in 15. |
| P6-17 | 05 acknowledged replay-safe practice; 14 explicit materialization; 15 actual answer and isolation pending host. |
| P6-18 | 06 own aggregates/UTC filters/tables and missing-label fallbacks; 15 actual aggregate composition pending host. |
| P6-19 | 08 bounded private PDF worker/text controls and exact maximum bytes; scan guidance remains an open alternative gap. |
| P6-20 | 09 native controls/scoped provider result/local transport; missing accessible media remains explicitly open. |
| P6-21 | 04 safe reader; 07 targeted notice/body/private images; 15 actual class notice composition pending host. |
| P6-22 | Prior per-feature host accessibility/reflow; 15 four theme/viewport cells plus 320px/preferences/dialog/loading matrix pending host. Full 200%/400% browser zoom and accessible media are not proven. |
| P6-23 | Targeted checks and current observed counts; no blanket suite or performance claims. |
| P6-24 | Existing raw writing/test release and byte proofs kept separate from fixtures; only cross-route/current-scope gaps added. New actual composition pending host. |
| P6-25 | Reproducible command list, host-source tables, explicit skips, open records and pending results; progress files untouched. |

## Unrun suites and phase status

No new full backend, CSRM unit/browser/performance, LMS unit/browser, package, visual-baseline or milestone standing suite was run here. Older full LMS fixture runs are the historical observations above, not new results. This application-only product change does not reach a measured shared performance path, authorization policies, grants or served operations. The backend change is seeded test state only; no shared-backend product test gate is inferred.

The missing accessible-media alternatives require the existing operator decision before UAT.

## Host results for plan 06-15 (2026-11-13, macOS host)

These replace every "Host result" placeholder above. Flags as in the plan: `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` per theme for fixture runs; `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1` for real Strapi.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 836 passed, 51 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck, `git diff --check` | clean |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` | both pass |
| Backend build prerequisites, including the extended test helper | clean |
| Whole fixture suite, `edbright` | 622 passed, 2 failed, 154 skipped; both failures then passed on rerun (see below) |
| Whole fixture suite, `bproton` | 620 passed, 4 failed, 154 skipped; the 4 then passed after a fix (see below) |
| `student-journey.spec.ts` | 6 of 6 per theme, inside the whole-suite runs |
| `student-accessibility.spec.ts` | 160 cases per theme: 154 route, state and viewport cells, 2 dialog cases, 4 held-loading cases; all pass in both themes after the fixes |
| Development shell (`e2e/shell.spec.ts`, shell fixture mode) | 67 passed, 1 skipped (not applicable in this mode) |
| Real Strapi browser: `student-real-backend.spec.ts`, `private-media.spec.ts` | 14 passed (seven cases, desktop and mobile), including the new composed case |

The 154 skips are specs gated to other modes (shell fixture, the other application's token regression, development sign-in, theme capture). No Student journey skipped.

Runs, failures and causes, in order:

1. First whole run, `edbright`: 574 passed, 50 failed, all in the two new specs.
   - Product: in forced colours a filled button lost its background and had no border, so it read as plain text. `globals.css` now gives buttons a system-colour border in forced colours. Found by screenshot after the scanner flagged those buttons.
   - Tests: the scanner's contrast rule reads author colours, which forced colours replace, so that rule is switched off for the forced-colours scan and replaced by a check on computed colours and borders. The keyboard step tabbed forward from the main region, which finds nothing on views with no control in it; it now moves backwards to the shell's controls. The composed journey expected exactly one draft save before submit; one or more is correct.
2. Second whole runs: `edbright` 624 passed, 0 failed; `bproton` 620 passed, 4 failed.
   - Product: on the announcement unavailable page in the compact theme, the closing link was 18px tall and too close to the retry button (WCAG 2.2 target size). The link now has a 24px target. A first attempt that padded every inline link caused overlaps elsewhere (one `edbright` cell in the third run) and was withdrawn.
3. Third whole runs, with the withdrawn padding: `edbright` 622 passed, 2 failed (that overlap, and one recording seek case that passed on rerun and in every other run); `bproton` 620 passed, 4 failed (the announcement cells, not yet fixed).
4. After the final fix: accessibility, announcements and video specs `edbright` 248 of 248; announcement cells and spec 52 of 52 in each theme. Nothing outside the announcement unavailable page changed after the third whole runs, so their other results stand.
5. Real Strapi: first run 12 passed, 2 failed (the new composed case). Causes were in the test: a dynamic import the runner cannot load, then an action clicked while the route was still changing. Final run 14 of 14.

Accessibility cells:

| Theme | 375×812 | 1440×900 | 320px reflow, forced colours, reduced motion, keyboard |
| --- | --- | --- | --- |
| edbright | 77 of 77 cells | 77 of 77 cells | pass in every cell |
| bproton | 77 of 77 cells | 77 of 77 cells | pass in every cell |

Requirement results after this plan: all nine STU requirements have fixture evidence in both themes and real-server evidence. The composed real-server case covers draft save, reopen and submit (STU-01, STU-02), a recorded practice answer (STU-06), own progress with another Student's figures unchanged (STU-07) and a class notice with foreign and revoked refusal (STU-09). STU-03, STU-04, STU-05 and STU-08 were proven in plans 03, 08, 09 and 12 to 14.

Still unverified, carried to Phase 9 and UAT: playback from the real video provider; accessible alternatives for videos and scanned PDFs (open record `docs/contract-gaps/lms-media-accessible-alternatives.md`); 200% and 400% browser zoom; manual screen-reader use; PostgreSQL variants of the backend tests (not configured on this host); full backend, CSRM browser and performance suites.
