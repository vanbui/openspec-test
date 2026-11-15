---
phase: 06-student-journeys
plan: "08"
workstream: lms
status: verified
requirements: [STU-08, STU-01, STU-06, STU-09]
---

# 06-08 — Private bytes and accessible PDF materials

Executed only 06-08. Implementation is uncommitted for review. No staging, commit, branch, merge, install or network operation ran. ROADMAP.md, STATE.md and REQUIREMENTS.md were not changed. No completion claim is made for the browser-dependent acceptance criteria or requirement statuses.

## Behaviour

- Material discovery appears in authorized Student class context with bounded pagination, metadata and a contextual reader route. Current class navigation remains selected. Existing Strapi list/detail contracts are used through the typed server client; malformed projections, mismatched IDs, missing membership/functions/grants and refused records fail closed. Supplied private download URLs are discarded.
- The existing private-file service retains caller credentials, validated session scope and document IDs, no-store transport, status/MIME checks, the inclusive 26214400-byte cap and unawaited stream cancellation. Raster reads retain their original PNG/JPEG/WebP allow-list. Only the separate document action admits application/pdf. No frontend REST facade, public upload, browser bearer, direct Strapi URL or shared private-byte cache was introduced.
- PDF.js receives Uint8Array directly. Authorized Blob URLs exist only for native open/download fallback and are revoked on retry, supersession, cancellation, refusal, session signals and unmount. PDF rendering tasks, text layers and workers are disposed. Tab visibility changes alone do not blank content.
- The document reader has validated Previous/Next/Page/Go controls, fit-width view, 25-point zoom steps from 50–200%, a named panning viewport, page retry, document retry/cancel, and announced new-tab fallback. It renders selectable positioned text plus a readable page-text equivalent, using tagged content order where supplied. Zoom/page status is announced without placing page text in a live region. A page with no meaningful text blocks with tutor/accessible-version guidance; its download is not offered as an accessibility substitute. XFA and WebAssembly execution are disabled; no extra script CSP allowance is added.
- The build copies the installed worker, CMaps, fonts and WASM resource directory into ignored public/pdfjs output for self-hosted delivery. Only worker-src 'self' was added to CSP; object-src 'none' and connect-src 'self' remain. Neither product code nor browser proofs fetch a blob URL.
- Writing prompts and practice question/passage/choice images reuse PrivateImage, with at most three concurrent private-image actions, cancellation of queued work, stale-load discard and explicit decode readiness. Writing and practice remain blocked until required images decode. Failed image retry stays usable. The server freshly admits required raster bytes before writing save/submit; missing, refused or expired images cannot authorize a write. Existing announcement media uses the same lifecycle.
- The sensitive-content boundary clears metadata, text, images and dependent controls after refusal, expiry, malformed media or session-change signals. Shared recovery buttons now also remain disabled until interactive. Practice controls use explicit label/id associations; page and zoom control rows align at their lower edges.
- Browser proofs generate valid PDF and maximum-size patterned bytes at runtime, observe Blob.arrayBuffer directly to compare SHA-256/length at the actual action handoff, and verify scoped failure, accessibility, CSP/worker loading, disposal, mobile reflow and contextual images. The dedicated real-media case uses actual Strapi and private local storage, with foreign/wrong-application and revoked admission assertions. No critical test silently skips or substitutes a stand-in in real mode.

## Supplied provenance outcome

The networked-host prerequisite was supplied as satisfied: pdfjs-dist **6.5.438**, source **github.com/mozilla/pdf.js**, **Apache-2.0**, published **2026-11-01**, no install scripts. The version is pinned in apps/lms/package.json and the lockfile and is installed. Its optional native canvas dependency is excluded workspace-wide because rendering happens in the browser. This outcome was accepted as supplied; it was not reverified over the network here. No dependency was added or installed in this run. The existing package.json, pnpm-lock.yaml and pnpm-workspace.yaml changes predated execution and were left untouched.

## Verification

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/media src/lib/security/csp.test.ts src/features/writing src/features/practice src/features/announcements src/features/access/navigation.test.ts src/features/access/membership-service.test.ts src/lib/api/server-client.test.ts src/features/classes/classes-service.test.ts src/features/shell/result.test.ts` | Final selection: **378 passed**, 24 files, 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/media/private-file-service.test.ts src/lib/security/csp.test.ts src/features/writing/writing-actions.test.ts` | **73 passed**, 3 files, 0 failed/skipped; includes the plan's exact two-file selection and new server image-admission tests |
| `pnpm --dir apps/lms exec vitest run src/features/writing/writing-editor.test.tsx src/features/media/private-image.test.tsx src/features/media/pdf-viewer.test.tsx` | Final lifecycle/editor follow-up: **24 passed**, 3 files, 0 failed/skipped |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed on final sources/specs |
| `pnpm --dir apps/lms lint` | Passed; 640 files scanned, 0 semantic-style violations |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `pnpm --dir apps/backend exec tsc --noEmit -p tests/tsconfig.json --pretty false` | Passed for the extended real-media helper; no backend runtime/test execution |
| `git diff --check` | Passed |

An initial reached-unit run passed 211 tests but failed to import practice-session tests because the newly reached server action needed a test mock. The mock was added; all final selections pass. Review also caught disabled fieldsets preventing failed image retries; individual answer controls are now gated, with a regression test. No unrelated full product suite, build, server, Playwright collection or browser execution ran here.

## Limitations and review status

The environment cannot bind sockets or access the network. Browser delivery of the bundled worker/resources, real production serialization of the 25 MiB payload, native fallback behaviour, actual Strapi admission and both-theme accessibility/reflow remain **unverified here**. Unit byte equality is not browser transport evidence. Browser counts below describe the authored selection, not executed passes: private-media has 13 fixture scenarios (26 desktop/mobile cases per theme), contextual private images have 10 scenarios (20 cases per theme), and the real-media selection has one scenario (2 projects). The host must run them without critical skips before accepting STU-08 or the media portions of STU-01/06/09.

The current contract supplies file name/ID rather than verified image alternative text. Readers preserve the explicit tutor-accessibility guidance instead of inventing an equivalent description. PDF text extraction and tagged ordering do not certify every supplied document's accessibility; representative screen-reader checks remain part of host review. Material safe-return inventory remains in plan 06-09 as planned; tests authenticate before opening material routes. Backend changes are limited to the existing disposable journey helper; production backend schemas, contracts, grants and handlers were not changed.

## Not run here

Run from the repository root on a host with sockets, with theme runs **serially**. The browser configuration builds each selected theme in its isolated repository-owned .tmp directory and starts the built app. Save/restore apps/lms/next-env.d.ts around browser builds, as in earlier plans. Run the four required fixture selections:

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/practice.spec.ts e2e/announcements.spec.ts --grep 'private image'
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/practice.spec.ts e2e/announcements.spec.ts --grep 'private image'
```

The writing mutation, shared recovery control and navigation changes also reach these regression selections:

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/practice.spec.ts e2e/announcements.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts e2e/practice.spec.ts e2e/announcements.spec.ts
LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
```

Compile backend prerequisites on the host before the real-media browser command (the tests typecheck above used --noEmit and did not refresh runnable helpers):

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts --grep 'real media|25 MiB'
```

Unset LMS_E2E_JOURNEY_FIXTURE for that final command. It deliberately starts actual Strapi via the compiled helper and refuses a fixture substitution. Inspect its repository-owned real-writing log if boot fails. No independent dev-server command is needed: the selected browser commands own production build/start and real-backend lifecycle.

## Changed files

- `.gitignore`
- `apps/backend/tests/helpers/lms-journey-runtime.ts`
- `apps/lms/e2e/announcements.spec.ts`
- `apps/lms/e2e/practice.spec.ts`
- `apps/lms/e2e/private-media.spec.ts`
- `apps/lms/e2e/private-pdf-fixture.ts`
- `apps/lms/e2e/real-backend.ts`
- `apps/lms/e2e/student-fixtures.ts`
- `apps/lms/e2e/writing.spec.ts`
- `apps/lms/next.config.ts`
- `apps/lms/playwright.config.ts`
- `apps/lms/scripts/pdf-resources.mjs`
- `apps/lms/src/app/(protected)/classes/[classId]/page.tsx`
- `apps/lms/src/app/(protected)/homework/[homeworkId]/page.tsx`
- `apps/lms/src/app/(protected)/materials/[materialId]/page.tsx`
- `apps/lms/src/app/(protected)/submissions/[submissionId]/page.tsx`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/announcements/announcement-content.tsx`
- `apps/lms/src/features/announcements/announcement-service.ts`
- `apps/lms/src/features/media/class-materials.tsx`
- `apps/lms/src/features/media/image-admission.ts`
- `apps/lms/src/features/media/material-refresh.tsx`
- `apps/lms/src/features/media/material-service.ts`
- `apps/lms/src/features/media/pdf-model.ts`
- `apps/lms/src/features/media/pdf-text-layer.css`
- `apps/lms/src/features/media/pdf-viewer.test.tsx`
- `apps/lms/src/features/media/pdf-viewer.tsx`
- `apps/lms/src/features/media/private-file-actions.ts`
- `apps/lms/src/features/media/private-file-service.test.ts`
- `apps/lms/src/features/media/private-file-service.ts`
- `apps/lms/src/features/media/private-image.test.tsx`
- `apps/lms/src/features/media/private-image.tsx`
- `apps/lms/src/features/media/required-media.tsx`
- `apps/lms/src/features/practice/practice-schema.ts`
- `apps/lms/src/features/practice/practice-session.test.tsx`
- `apps/lms/src/features/practice/practice-session.tsx`
- `apps/lms/src/features/practice/practice-state.ts`
- `apps/lms/src/features/shell/state-panel.tsx`
- `apps/lms/src/features/writing/submission-service.ts`
- `apps/lms/src/features/writing/writing-actions.test.ts`
- `apps/lms/src/features/writing/writing-editor.tsx`
- `apps/lms/src/features/writing/writing-schema.test.ts`
- `apps/lms/src/features/writing/writing-schema.ts`
- `apps/lms/src/features/writing/writing-view.tsx`
- `apps/lms/src/lib/security/csp.test.ts`
- `apps/lms/src/lib/security/csp.ts`
- `.planning/workstreams/lms/phases/06-student-journeys/06-08-SUMMARY.md`

## Orchestrator verification (2026-11-13, macOS host)

Dependency provenance was checked on the host before anything was installed (registry metadata on 2026-11-13, repository-pinned Node 24.20.0 and pnpm 11.24.0):

| Package | Version | Finding |
| --- | --- | --- |
| `pdfjs-dist` | 6.5.438 | `github.com/mozilla/pdf.js`, Apache-2.0, first published 2014, this release published 2026-11-01 and tagged latest, no install scripts, no runtime dependencies. Its one optional dependency, the native `@napi-rs/canvas`, is needed only for rendering in Node. |

Installing with the optional dependency made the shared backend's `unpdf` resolve that native canvas as a peer. `pnpm-workspace.yaml` therefore lists `@napi-rs/canvas` under `ignoredOptionalDependencies`; with it the lockfile change is `pdfjs-dist` itself plus one deduplication (`typedoc`, a documentation tool, moves from `markdown-it` 14.3.0 to the already-present 14.3.3). No backend dependency resolution changed.

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored.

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

The two skips per theme are the development-chooser test, not applicable in OIDC mode. The real-media case proves, against a running Strapi with local private storage: admission of the owning Student, exact byte equality of a 26214400-byte file through the built action, refusal of foreign credentials, and refusal after membership is revoked.

The eight first-run failures per theme (four tests, two viewports) and the lint failure had these causes:

- Product regression: a refused or expired save in the writing editor discarded the whole page, including the Student's unsaved text, in favour of a "Content unavailable" panel. Two existing tests caught it. The editor again keeps the text, blocks further saves and states the refusal, as accepted in 06-02.
- Product: the page reported a `script-src` violation. It did not come from the PDF library: the validation library probes for `eval` on first use in the browser, which the policy blocks. A root-level client setting now tells it not to probe (browser only; server-side validation is unchanged). This also removes the same report from every other page that validates in the browser.
- Spec: the practice retry test iterated over a stale list of retry buttons.
- Tooling: the style checker scanned the PDF worker copied into `apps/lms/public/pdfjs/` at build time. That generated, git-ignored directory is now excluded from the checker's feature files.

Changes made in review: viewer and refresh controls use the outline button style and the rendered page has a border.

Content policy as built: `worker-src 'self'` is the only addition; `object-src 'none'` and `connect-src 'self'` are unchanged; the worker, character maps and fonts are served from the application's own origin, copied from the pinned package at build time.

A screenshot of the material page at 1440 in edbright was reviewed (git-ignored, `apps/lms/.tmp/06-08/`).

Remaining limits:

- STU-08 stays Pending: this plan covers PDF materials; recordings and homework videos are 06-09.
- Private-image wiring into writing prompts, practice and announcements is proved with the journey fixture; only the PDF path has a real-Strapi browser proof.
- A PDF without a text layer shows blocking guidance rather than an accessible equivalent; none can be derived on the client.
- The viewer renders one page at a time and holds the whole file in memory, up to the 25 MiB cap.
- The backend change is confined to a test helper (`apps/backend/tests/helpers/lms-journey-runtime.ts`); backend product suites, CSRM tests, performance specs and full suites were not run.

Delegated token use for this plan: 6.04M input (5.90M cached), 36K output.
