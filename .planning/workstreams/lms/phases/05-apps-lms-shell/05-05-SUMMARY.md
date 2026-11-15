---
phase: 05-apps-lms-shell
plan: "05"
status: complete
tasks_completed: 3
---

All three tasks are complete (`6487ba0f`, `82b6c52b`, `1683dff4`; observations 13-15), and the standing gate is recorded at the end. The status lines further down describe each task at the time it was written. The sections up to that one are the executor's record and are kept as written.

## Orchestrator ruling

The orchestrator ruled that the successful verifier invocation before implementation satisfies this task's precondition. In-scope uncommitted Task 1 drift is expected until the orchestrator reviews the diff and records its progress observation, as in 05-04. The verifier was not rerun after that ruling. No manifest, approval record or exception was edited.

## Implementation

Only these three implementation files were written:

- `scripts/lms/capture-phase5-csrm-visual.mjs`: application-independent `--before`/`--after` runner using the existing CSRM manifest, Playwright configuration, global setup and harness server conventions. The generated adapter and seed-clock preload live only in ignored runtime evidence. Captures retain all 36 actor/state/viewport/colour-preference cells from the existing manifest.
- `scripts/lms/capture-phase5-csrm-visual.test.mjs`: socket-free negative controls and complete matrix fixtures, installed browser metadata checks, strict browser-spec compilation and an asynchronous seed/persistence clock test using synthetic modules and socket stubs.
- `apps/lms/e2e/csrm-token-regression.spec.ts`: browser spec driven exclusively by the runner. Uses the existing CSRM sign-in/focus helpers and seeded detail-link navigation; creates two independent contexts per cell; waits for visible fonts, images, state selectors and three consecutive stable layout samples; checks viewport scale, fixed clock, locale/timezone, colour scheme and reduced motion; rejects unexpected requests and failed assets. It opens the existing confirmation dialog without confirming a mutation.

The runner checks installed Playwright/browser version and revision, hashes both installed Chromium executable paths, records Node/pnpm/worker/host details, and uses macOS idle-sleep prevention around the live harness. A preload pins zero-argument Date construction and Date.now throughout asynchronous seed calls, including their persistence operations, without freezing authentication or attestation time. Successful completion and observed clock reads for the questionnaire seed are required before freezing evidence.

Before mode hashes every `packages/design-tokens/*.css` input and `packages/design-tokens/fixtures/theme.spec.ts`, requires agreement with HEAD, and checks hashes again after capture. Rendering source/input digests include tracked and nonignored untracked application/package inputs, local font assets and the new producer files. After mode reuses the frozen matrix/settings, checks browser/input identity, permits only the planned EdBright CSS and theme-fixture input changes, and rejects every PNG byte difference. Documentation and test-only sources outside the actual capture inputs do not prevent the planned Task 2 documentation/unit-test edits.

Evidence roots are under `.planning/tmp/lms-phase5-csrm-visual/`, confirmed ignored with `git check-ignore`. Every existing path component is checked for containment and symlinks. Child TMPDIR/TMP/TEMP point to repository-local directories, including CSRM children and browser profiles. CSRM's existing ignored database/build/storage roots are checked without changing its harness. Node socket/DNS guards and browser request guards reject nonlocal connections. No dependency installation or browser download is included.

A run preserves contracts, per-cell double screenshots and hashes, independent-render stability reports, comparisons (including a failed after comparison), command/log records, seed/browser provenance, Git revision/tree and working-tree digests. Successful evidence manifests use exclusive creation; existing successful or failed output directories are never overwritten. A failed or incomplete capture cannot receive a frozen run record.

## Commands and outcomes

Read AGENTS.md, the requested Phase 5 planning references, existing CSRM visual manifest/spec/exceptions/config/global setup and helpers, and the existing visual verifier/tests. Used read-only `cat`, `sed`, `rg` and Git inspections. Read-only inspections included a missing glob in the initial session and a direct transitive-package path that was absent; package lookup was corrected through the installed dependency chain without any dependency change.

- `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-05`: exit 0 before implementation; records 2, progress 12, nextPlan 05-05, nextTask 1. Repeated before the first write with the same successful result. An earlier post-write invocation exited 1 for expected unobserved in-scope drift; the subsequent orchestrator ruling above governs continuation. No invocation followed that ruling.
- `git check-ignore .planning/tmp/lms-phase5-csrm-visual/probe`: exit 0, printed that exact ignored path; confirmed again after implementation.
- `node --version`: exit 0, v24.20.0.
- `pnpm --version`: exit 0, 11.24.0.
- `node --test scripts/lms/capture-phase5-csrm-visual.test.mjs`: initial run exited 1, 24/25 passing. The browser-version negative fixture shared an object with the manifest, so its expected diagnostic was wrong; corrected the fixture to replace the browser object independently. Subsequent runs passed 27/27 with no skips. The latest run covers the final source/input discovery and browser-spec revisions.
- `TMPDIR="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TEMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms typecheck`: exit 0.
- `TMPDIR="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TEMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms lint`: exit 0; its semantic-style check scanned 548 files with zero violations. The new browser spec is excluded by the existing app tsconfig, so the unit suite separately compiles it with strict TypeScript without executing it.
- `git diff --stat`, `git diff --numstat`, `git status --short`: read-only, exit 0. Only the three Task 1 files and this summary are nonignored new files; no tracked source changes were reported.

Unit controls reject changed seed clock, route, browser version or token hash; a single capture, reused context, differing second capture (even identical pixels with different PNG bytes), missing/duplicate cells, missing/failed fonts or assets, unexpected network, escaped/symlinked outputs, and an unexplained after difference. Unit images are synthetic, not browser acceptance evidence.

## Pending orchestrator verification

Run and independently review the stable before capture before any shared token/fixture edits:

`node scripts/lms/capture-phase5-csrm-visual.mjs --before`

Expected completed evidence: `.planning/tmp/lms-phase5-csrm-visual/before/run.json`. This file has not been produced or claimed. The orchestrator supplies the installed browser/runtime, quiet host and exclusive backend build consumer. Missing local prerequisites fail closed. The seed preload, harness adapter and real font/network readiness remain subject to this live verification.

After separate Task 2 authorization and implementation, compare against that same frozen baseline:

`node scripts/lms/capture-phase5-csrm-visual.mjs --after`

Task 2 package/contrast proofs remain pending:

- `pnpm --dir packages/design-tokens test`
- `pnpm --dir packages/design-tokens lint`
- `pnpm --dir packages/design-tokens test:themes`

Task 3 production-theme proofs remain pending and were not authored in Task 1:

- `node --test apps/lms/scripts/verify-theme-builds.test.mjs`
- `node apps/lms/scripts/verify-theme-builds.mjs`

Per-plan standing gates remain orchestrator-owned and pending:

- `pnpm --dir apps/backend test`
- `pnpm --dir apps/csrm typecheck`
- `pnpm --dir apps/csrm test --maxWorkers=6`
- `pnpm --dir apps/csrm test:e2e`
- `pnpm --dir apps/csrm api:check`
- `pnpm --dir apps/lms test --maxWorkers=6`
- `pnpm --dir apps/lms api:check`
- `pnpm --dir apps/lms build`
- `pnpm --dir apps/lms test:e2e`

Other package, actual-theme build and stale-schema proofs required by 05-05-PLAN.md remain pending for the complete plan. No standing gate, real browser/stack, database, build, contrast acceptance or screen-shipment pass is claimed. No commits, staging, stashing, pushing, branch changes, dependency changes or automatic next workflow occurred. No CSRM source/harness/fixtures/manifest, design-token input, Task 2/3 file, approval record or verifier was modified.

## Orchestrator review and frozen before matrix

Running `node scripts/lms/capture-phase5-csrm-visual.mjs --before` found defects that only a live capture exposes. The orchestrator fixed each in the Task 1 files, then reran the unit tests (28/28), `pnpm --dir apps/lms typecheck` and `pnpm --dir apps/lms lint` (both pass):

1. Playwright compiles the generated config and the browser spec to CommonJS, and that loader cannot import the ES module runner. The runner now writes `guard.cjs` into each run directory from its own check functions (`guardSource`), and both load it; a unit test loads the guard under `require` and repeats the containment, symlink and ignore refusals.
2. The seed-clock preload read `Date.now` through the patched `Date`; code that saves and restores `Date.now` wrote the hook onto the real `Date`, and Strapi's start recursed. The preload binds the native `Date.now` once; a unit test covers the save-and-restore case.
3. The font check required each element's first font family to be loaded. CSRM lists its latin-ext and vietnamese subsets first (they load only for text in their range), next/font adds local fallback faces that never load, and screen-reader-only text (`max-md:sr-only` "Menu") is never painted. The check now takes, for each painted element's own text, the first family whose face covers every character at the element's weight and style, and requires that face to be loaded; a stack with no covering web face fails.
4. Navigation cancels same-origin Next.js prefetches (fetch, script and image chunks), which the browser reports as `net::ERR_ABORTED`. These are recorded per capture as `abortedSameOrigin` (687 across the 72 renders) and do not fail the cell; any other failure, or an aborted request to another origin, still fails it.
5. Two renders of the first cell differed by one level in 24 pixels of a card's soft shadow. The capture now launches Chromium with `--disable-gpu`, `--disable-gpu-rasterization`, `--disable-partial-raster`, `--num-raster-threads=1` and `--force-color-profile=srgb`; before and after use the same configuration. Zero pixel tolerance is unchanged.

Frozen before matrix (`.planning/tmp/lms-phase5-csrm-visual/before/run.json`, git-ignored), captured at `b1ffb9d7` in 3.7 minutes: 36 cells (6 states, 375x812 and 1440x900, light and dark), each with two independent, byte-identical captures; 27 seed calls recorded at the pinned clock `2026-10-23T00:00:00.000Z`; the four token inputs (`bproton.css`, `edbright.css`, `semantic.css` and `fixtures/theme.spec.ts`) equal HEAD before and after capture. The orchestrator re-read every image and hash independently. Earlier failed attempts were discarded before freezing; their logs are kept outside the repository.

Task 2 may now change the token inputs; `--after` must reproduce every cell byte for byte.


## Task 2 (executor)

Implemented Task 2 only in the four listed package files, plus this appended handoff. Existing summary sections and frontmatter are unchanged.

- `packages/design-tokens/edbright.css`: changed only `--primary` and `--focus-ring` to `oklch(0.52 0.15 152.76)`, `--success` to `oklch(0.43 0.11 150.069)`, and `--destructive` to `oklch(0.52 0.20 27.325)`. All other bytes, including primary foreground, backgrounds and every alias, remain unchanged.
- `packages/design-tokens/fixtures/theme.spec.ts`: emptied `knownConflicts.edbright`, retained the empty BProton list and removed the conditional axe violation filter. The fixture now requires `axe.violations` to be empty. Every sample, measured pair, raw threshold, viewport and WCAG rule remains in place.
- `packages/design-tokens/theme.test.mjs`: updated existing palette expectations and added a regression for all four exact replacements, unchanged alias references and recursive resolution to their source values, the complete EdBright stylesheet matching HEAD apart from the four definitions, byte-identical `bproton.css` and `semantic.css` versus `git show HEAD:<path>`, and the empty EdBright conflict list.
- `packages/design-tokens/README.md`: replaced only the current contrast-exception section with the approved correction and its contract-gap citation. It explicitly requires all seven pairs in both themes with no axe contrast exclusion and leaves browser proof pending the orchestrator run. No unrun browser result is claimed.

Commands and outcomes:

- `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-05`: invoked exactly once before the first edit. Its individual output/exit status was not retained because the batched read response was truncated; consequently this executor cannot attest exit 0 or the returned next-plan/task cursor. It was not rerun. Subsequent read-only inspection of the approval manifest shows progress sequence 13 completing 05-05 Task 1, consistent with Task 2 being next; this is not a replacement verifier result. The orchestrator must review this precondition evidence gap. No manifest or approval record was edited.
- `node --version`: exit 0, v24.20.0. `pnpm --version`: exit 0, 11.24.0. Package unit tests use Node's default worker settings; no browser workers ran.
- Read-only Python containment check: exit 0; existing `.planning/tmp/lms-phase5-csrm-visual/unit` is inside the repository with no symlinked path components.
- `TMPDIR="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TEMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" pnpm_config_verify_deps_before_run=false pnpm --dir packages/design-tokens test`: exit 0, 8/8 tests pass, no skips.
- `TMPDIR="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" TEMP="$PWD/.planning/tmp/lms-phase5-csrm-visual/unit" pnpm_config_verify_deps_before_run=false pnpm --dir packages/design-tokens lint`: exit 0; package boundaries scanned 6 files and semantic styles scanned 548 files, both with zero violations.
- `git diff --check`: exit 0. Read-only `git diff`, `git status`, `rg`, `cat`, `sed`, and Python inspections reviewed scope and the required references. One read-only inspection ended with exit 1 because an unused manifest filename glob had no match; the actual manifest was subsequently read directly.

Pending orchestrator commands for Task 2 (not run by this executor):

- `pnpm --dir packages/design-tokens test:themes`: require all seven measured pairs at unrounded text >=4.5:1 and focus >=3:1 in both themes, with unrestricted axe; retain run provenance and evidence attachments.
- `node scripts/lms/capture-phase5-csrm-visual.mjs --after`: require all 36 cells to match the existing frozen before matrix byte for byte. No new before capture or rebaseline was performed.

The complete plan's standing gates and Task 3 proofs remain orchestrator-owned as already listed above. Browser contrast acceptance and unchanged CSRM after evidence are pending. No browser, server, capture, network operation, dependency change, staging, commit, stash, push or branch change was performed. BProton/semantic CSS, the capture runner/tests, CSRM regression spec, manifest and approval records were not modified.

## Orchestrator review and proof for Task 2

The diff changes exactly the four approved definitions in `edbright.css` (`--primary` and `--focus-ring` to `oklch(0.52 0.15 152.76)`, `--success` to `oklch(0.43 0.11 150.069)`, `--destructive` to `oklch(0.52 0.20 27.325)`); every alias is unchanged. The fixture's `knownConflicts.edbright` is empty and the conditional axe colour-contrast allowance is removed, so axe must report no violation at all. `bproton.css` and `semantic.css` are byte-identical to HEAD.

| Command | Outcome |
| --- | --- |
| `pnpm --dir packages/design-tokens test` | PASS: 8/8 |
| `pnpm --dir packages/design-tokens lint` | PASS |
| `pnpm --dir packages/design-tokens test:themes` | PASS: 4/4 (both themes at 375x812 and 1440x900); all seven pairs pass in both themes; axe 0 violations |
| `node scripts/lms/capture-phase5-csrm-visual.mjs --after` | PASS: 36/36 cells, each captured twice byte-identically, every cell byte-identical to the frozen before matrix; only `edbright.css` and the fixture differ among the token inputs |

Measured EdBright ratios (unrounded thresholds): foreground 19.90, primary 4.89, info 6.49, success 5.48, warning 5.54, destructive 5.54 (minimum 4.5); focus 5.06 (minimum 3). BProton: foreground 16.91, primary 16.91, info 6.16, success 5.40, warning 5.20, destructive 6.01, focus 18.43, unchanged. The orchestrator replaced the README's pending-proof sentence with these results.

## Task 3 (executor)

Implemented only the three Task 3 files, plus this appended executor section. Existing sections and frontmatter are unchanged. No manifest or approval record was edited, and the precondition verifier was not rerun after editing.

- `apps/lms/scripts/verify-theme-builds.mjs`: uses installed Next and Playwright binaries to build default EdBright with `IDAMBOX_LMS_THEME` absent and explicit BProton into independent, uniquely named `apps/lms/.tmp/theme-proof-<run>-<theme>` trees through `LMS_NEXT_DIST_DIR`. Rejects blank/invalid caller theme before allocating artifacts; refuses local dotenv files that could contaminate the default. Each build gets a separate manifest containing theme, revision, tree, working-tree digest, environment names (no values), output digest and runtime/browser provenance. Missing, mismatched or changed manifests fail closed.
- Every output, temporary, cache, home and browser-profile path is checked for repository containment, symlink components and Git ignore status before use. Recursive output checks also reject symlink descendants and non-file artifacts. Child TMPDIR/TMP/TEMP and browser profiles remain repository-local. The runner records Node/pnpm, host details and worker settings, sets `pnpm_config_verify_deps_before_run=false`, and holds macOS idle-sleep prevention during builds/proofs. Installed Chromium is required; no download/install command exists. Node TCP/DNS/datagram guards reject nonlocal traffic; Chromium uses a local rejecting proxy for external destinations, disabled background networking and spec-level same-origin request interception.
- The runner starts each built app on free loopback ports twice: original theme environment, then the opposite theme environment. Both SSR root checks and the full browser spec must still match the compiled theme. It retains separate logs/reports, command and environment-name provenance, and requires each browser report to contain exactly two real sign-in passes and eight skipped dependent cells. Missing reports or counting pending cells as passes is a failure. Successful evidence is written under `apps/lms/.tmp/theme-proof-<run>/run.json`; this executor has not produced that evidence.
- `apps/lms/e2e/themes.spec.ts`: skips unless explicitly enabled by the runner. Uses the actual production sign-in page at desktop 1440x900 and mobile 375x812, then checks 320px reflow. Asserts root SSR and hydrated theme, actual body/title computed font stacks and loaded families, system-only EdBright with no web-font requests/faces/preloads, and BProton's local companion-font pattern and same-origin font assets. Checks body/title/action typography, available scale variables, card/control geometry and radii, keyboard focus outline, actual sign-in colours and the seven semantic pairs with unrounded thresholds. Actual authenticated metadata/section/state rendering remains pending. Hydration is checked through client ownership on the real sign-in control; no authentication action is submitted.
- `apps/lms/scripts/verify-theme-builds.test.mjs`: socket-free negative controls cover blank/invalid theme, escaping output/temp/profile paths, symlink and dangling-symlink paths, unignored outputs, recursive symlink artifacts, missing/cross-theme/tampered manifests, incomplete browser reports, and a changed post-build root theme. A stubbed network test opens no sockets. A separate strict TypeScript compilation verifies the browser spec without running it.

Commands and outcomes:

- `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-05`: run exactly once before editing; exit 0, records 2, progress 14, nextPlan `05-05`, nextTask `3`, digest agreement and observed working tree verified.
- `git check-ignore apps/lms/.tmp/theme-proof-probe apps/lms/.tmp/theme-proof-probe/temp apps/lms/.tmp/theme-proof-probe/profiles`: exit 0; all three paths confirmed ignored. The runner independently repeats ignore checks for every concrete run path.
- `node --version`: exit 0, v24.20.0. `pnpm --version`: exit 0, 11.24.0.
- `node --test apps/lms/scripts/verify-theme-builds.test.mjs`: final exit 0, 11/11 tests, zero failures/skips; includes strict browser-spec compilation. Earlier runs also passed. The first version contained an invalid-input CLI negative control that spawned the runner with blank/invalid input; both children exited before artifact allocation, building or opening sockets. This was removed to honour the restriction on invoking the runner itself; the final suite tests the shared validator directly instead.
- With `TMPDIR="$PWD/apps/lms/.tmp" TMP="$PWD/apps/lms/.tmp" TEMP="$PWD/apps/lms/.tmp" pnpm_config_verify_deps_before_run=false`: `pnpm --dir apps/lms typecheck` exited 0; `pnpm --dir apps/lms lint` exited 0 (549 files, zero semantic-style violations); `pnpm --dir apps/lms test` exited 0 (7 files, 52 tests). Vitest used its existing worker defaults; browser-spec compilation and the new unit suite ran without browsers.
- `git diff --check`: exit 0. Read-only `cat`, `sed`, `rg`, package metadata and Git inspections checked the requested references, existing wiring and scope. One read-only inspection named an absent `session.ts`; the actual session/proxy adapter files were subsequently inspected. No dependency change occurred.

Explicit pending cells, for each theme and original/changed server environment:

| Cell | Status |
| --- | --- |
| Real production sign-in proof at desktop/mobile, including fonts, geometry, focus, seven semantic pairs and 320px reflow | PENDING orchestrator runner; authored assertions are not acceptance evidence |
| Authenticated Dashboard/Profile/My Classes/class-detail typography, radii and controls | PENDING 05-06, explicitly skipped |
| Desktop navigation/account menu/mobile drawer focus and geometry, authenticated 320px reflow and 200% zoom | PENDING 05-06/05-07, explicitly skipped |
| Loading/empty/partial/error/refusal/long-content states and their rendered semantic contrast | PENDING 05-06/05-07, explicitly skipped |
| Rendered metadata/section typography on authenticated pages | PENDING 05-06/05-07, explicitly skipped; sign-in checks only the available scale variables |

Source inspection identifies potential existing sign-in acceptance blockers outside the three allowed implementation files: the sign-in section uses `rounded-card`, but the available semantic mapping defines no `--radius-card`; `.lms-page-title` and `.lms-button` do not set the specified title/action tracking; the Button primitive applies `outline-none` and ring utilities despite the contract requiring a solid 2px outline. The new assertions retain the UI-SPEC values and may expose these failures. No source workaround or out-of-scope fix was attempted. Any required corrections to `apps/lms/src/app/globals.css`, the sign-in page or the Button primitive require a separately authorised scope; browser evidence must establish the actual failures first.

Pending orchestrator commands:

- `node apps/lms/scripts/verify-theme-builds.mjs` on the quiet host with installed Chromium/runtime. Review both per-theme build manifests, all four server-environment/browser reports and explicit pending cells. The runner itself performs the isolated production builds and starts; no production build, server, browser or Playwright run was performed by this executor.
- The complete per-plan standing gates in `05-05-PLAN.md`: backend tests with unchanged CSRM authorization matrix; CSRM typecheck, tests with `--maxWorkers=6`, E2E and API check; LMS typecheck, lint, tests with `--maxWorkers=6`, API check, build and E2E; relevant web-auth/strapi-client/design-token package checks and the prescribed stale-schema negative control. Earlier task evidence does not replace this plan's required orchestrator review/gates.
- After 05-06 supplies the dependent pages/states, complete both-theme authenticated/reflow/zoom/keyboard/contrast acceptance in 05-07. Skipped cells cannot close acceptance.

No staging, commit, stash, push, branch change, token edit, CSRM capture edit, configuration edit, or automatic continuation was performed. Full Task 3 live proof and screen acceptance remain pending; no unrun gate is claimed passed.

## Orchestrator review and proof for Task 3

The first live runs failed in the runner and the spec, not the app. The orchestrator fixed each in the Task 3 files:

1. The runner read the pnpm version under a redirected home directory, which made Corepack fetch pnpm. It now runs that query with `COREPACK_ENABLE_NETWORK=0` and keeps the operator's home directory, because a home directory inside the repository also made Next pick the wrong workspace root.
2. Chromium's host-resolver rules sent `127.0.0.1` to the rejecting proxy. They now exclude `localhost` and `127.0.0.1`.
3. The spec compared font names, colour notations and the preload location too literally. It now maps `BlinkMacSystemFont` to `system-ui`, compares colours (the focus outline included) by rendered canvas pixel, and accepts the BProton preload from the HTML or the `Link` header, as long as it points at `/_next/static/media/*.woff2`.
4. `next build` with another dist dir rewrites the git-ignored `apps/lms/next-env.d.ts`. The runner now saves the developer's copy before the builds and restores it at the end.

The proof then found three sign-in defects that contradict the UI-SPEC. Amendment 6 (approved 2026-11-11) added the three files to this task, and only these fixes were made:

- `apps/lms/src/app/globals.css`: `.lms-page-title` takes `letter-spacing: var(--text-heading-lg-tracking)` and `.lms-button` takes `letter-spacing: var(--text-button-tracking)`.
- `apps/lms/src/app/sign-in/page.tsx`: the card uses `rounded-lg` (10.4px on EdBright, 8px on BProton) in place of the undefined `rounded-card`.
- `apps/lms/src/components/ui/button.tsx`: removed `outline-none` and the focus ring utilities, so the solid 2px focus outline shows.

| Command | Outcome |
| --- | --- |
| `node --test apps/lms/scripts/verify-theme-builds.test.mjs` | PASS: 11/11 |
| `pnpm --dir apps/lms typecheck` | PASS |
| `pnpm --dir apps/lms lint` | PASS: 549 files, 0 semantic-style violations |
| `node apps/lms/scripts/verify-theme-builds.mjs` | PASS: both themes built separately with matching manifests; all four server runs (EdBright and BProton, each with its own theme setting and then the opposite one) passed 2 sign-in cells with 8 dependent cells skipped and 0 unexpected; `next-env.d.ts` restored |

The four dependent cells stay pending, for 05-06 and 05-07: authenticated typography and states; navigation, account menu and drawer; loading, empty, error and long-content states; and authenticated reflow, zoom, keyboard and contrast parity.

## Standing gate

Standing gate (D-21) at `1683dff4`, plus the LMS checks this plan requires. The performance spec is not required, because 05-05 changes neither shared backend code nor the specification.

| Command | Outcome |
| --- | --- |
| `packages/web-auth` typecheck, test, lint; `packages/strapi-client` typecheck, test; `packages/design-tokens` test | PASS |
| `pnpm --dir packages/design-tokens test:themes` | PASS: 4/4 |
| `pnpm --dir apps/csrm typecheck` | PASS |
| `pnpm --dir apps/csrm test` | PASS: 7454/7454 (266 files) |
| `pnpm --dir apps/csrm api:check` | PASS |
| `pnpm --dir apps/backend test` | PASS: 5103 tests, 0 failures |
| `pnpm --dir apps/csrm test:e2e` | 286 passed, 9 failed, 40 skipped: exactly the 9 allow-listed failures |
| `pnpm --dir apps/lms typecheck`, `lint`, `api:check`, `build` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | PASS: 52/52 (7 files) |
| `pnpm --dir apps/lms test:e2e` | PASS: 2 passed, 92 skipped (the cells that need signed-in pages from 05-06 and 05-07, and the theme-proof cells that only run under the runner) |
| `node scripts/lms/verify-phase5-contract-batch.mjs --approved` | PASS: 15 observations, next plan 05-06 task 1 |
