---
phase: 06-student-journeys
plan: "04"
requirements: ["STU-04", "STU-06", "STU-09"]
status: runtime-verification-pending
date: 2026-11-12
---

# 06-04 — Safe mathematical content

Implementation and socket-free verification are complete for this plan only. Theme builds and browser acceptance remain pending. No work on 06-05, commits, branch/history changes, source-reference writes, installs, registry commands, dependency-version edits or tracking-checkbox updates were performed. The existing dependency preparation was retained. ROADMAP.md, REQUIREMENTS.md and STATE.md are unchanged.

## Behaviour

- The narrow workspace renderer ports the retained source delimiter rules by intent: `\(...\)` inline math, `\[...\]` display math, multiline display content, and trailing prose after a display close. Dollar amounts and `$...$`/`$$` remain literal. Code spans/fences remain literal. Ordinary Markdown formatting, lists and line breaks are supported. No figure-gallery or source infrastructure was ported; the source tree was read only.
- Raw HTML and linkification are disabled. Image syntax emits escaped alt text with no image element, source URL or clickable image destination. Explicit links allow HTTP, HTTPS, mailto and relative destinations; other schemes, protocol-relative destinations, backslashes and control/whitespace-obfuscated schemes are refused.
- KaTeX runs with `trust: false`, `strict: 'error'`, `throwOnError: true`, `maxExpand: 100`, `maxSize: 10`, and fresh per-render macro state. Errors become escaped formula text. Trusted resource/HTML commands and authored colour commands fall back to escaped text. Expanded output is also checked for authored colours; KaTeX's default black MathML rule background becomes `currentColor`. No arbitrary HTML sanitization or caller-supplied KaTeX options are exposed.
- Input is bounded at 100,000 UTF-16 code units, with a visible refusal above that limit. Formulas over 4,096 code units become escaped text. More than 128 delimiter openings cause the whole bounded passage to render as escaped text, limiting aggregate formula work. Large dimensions are capped at 10 em. No passage is silently cut through a formula.
- The only new HTML sink is SafeMath's labelled region. Its `html` prop requires the private-symbol branded `SafeMathHtml` returned by `renderMathMarkdown`; plain strings fail TypeScript. The renderer owns the only brand-producing casts. A compile-time negative test checks that boundary.
- Authorized homework prompt text uses this reader. Plain writing input and released feedback remain text. Required prompt-image failure continues to block submission; Markdown never fetches protected files. Existing authenticated feature services and server authorization remain authoritative.
- CSS is imported through the workspace package's `./styles.css` export, which resolves the installed KaTeX stylesheet and its relative local font files. There is no remote stylesheet or runtime font URL. App styles use semantic foreground/link tokens, list spacing and contained formula/code overflow. Actual production asset bundling and loading must still be confirmed by the browser run.
- The browser math scenario checks an authorized prompt, formulas, literal currency, escaped script text, suppressed images/unsafe links, a safe reference link, zero external requests, a loaded KaTeX font face, no writes, foreign-homework refusal, accessibility and 1440/375/320 px reflow. Existing discovery assertions now target the labelled passage rather than a plain paragraph.
- Read-only, contract-typed fixture responses prepare owned question sets and supplied due-item order for the next tracer. Students have separate subjects; Tutors without enrolment are refused; foreign subjects are absent; pagination is bounded; non-GET requests are refused. Due dates establish response order independently of authored item order. No practice route, navigation, grant, materialization or answer action was added.
- The 06-02 editor interactivity guard and 06-03 Refresh feedback submit-button fix are untouched. Their writing unit regressions pass.

## Dependency provenance

The supplied completed audit on a networked host is accepted as this run's provenance outcome; no registry or network recheck was attempted in the offline sandbox.

| Dependency | Supplied reviewed outcome |
| --- | --- |
| `katex` 0.19.1 | `github.com/KaTeX/KaTeX`, MIT, first published 2014, no install scripts, owns its declarations; only runtime dependency is commander. No `@types/katex` added. |
| `markdown-it` 14.3.3 | `github.com/markdown-it/markdown-it`, MIT, first published 2014, no install scripts; reviewed release patches all four currently open advisories affecting earlier 14.x. The 14 line matches the source's `^14` intent and reviewed declarations. |
| `@types/markdown-it` 14.2.0 | Existing reviewed pinned declarations for the selected 14 line, retained unchanged. |

`packages/math-markdown/package.json`, the LMS workspace dependency, lockfile and installed modules were already prepared. Only the renderer package's stylesheet export was added to its manifest. No dependency was added or changed by this execution. The export avoids adding KaTeX directly to LMS.

## Changed files

Paths are repository-relative.

| Files | Purpose |
| --- | --- |
| `packages/math-markdown/package.json` | Retain prepared pins/scripts/direct renderer export; add stylesheet export |
| `packages/math-markdown/tsconfig.json`, `vitest.config.ts` | Strict package build/typecheck and Node-domain tests |
| `packages/math-markdown/src/render-math-markdown.ts`, `render-math-markdown.test.ts` | Curated delimiter renderer, branded output, resource/security boundaries and 50 domain tests |
| `packages/math-markdown/src/styles.css` | Import installed local KaTeX CSS/fonts through package ownership |
| `apps/lms/src/features/content/safe-math.tsx`, `safe-math.test.tsx` | Typed labelled reader; rendering, malicious-content and negative typing tests |
| `apps/lms/src/features/writing/writing-view.tsx`, `writing-view.test.tsx` | Integrate authorized prompt reader and verify full escaped prose and mathematical content |
| `apps/lms/src/app/globals.css` | Local stylesheet import, semantic styling and contained overflow |
| `apps/lms/e2e/student-fixtures.ts`, `writing.spec.ts` | Math scenario, discovery assertion updates and future read-only set/due fixtures |
| `apps/lms/package.json`, `pnpm-lock.yaml` | Pre-existing dependency preparation, retained unchanged during execution |
| `.planning/workstreams/lms/phases/06-student-journeys/06-04-SUMMARY.md` | This execution record |

No backend, shared authorization, API contract, catalogue, design-token package or CSRM product file changed.

## Verification

Every pnpm invocation used `pnpm_config_verify_deps_before_run=false`. Results are final targeted selections, not full-suite evidence; overlapping selections must not be summed.

| Actual command / selection | Result |
| --- | --- |
| `pnpm --dir packages/math-markdown build` | Exit 0, strict TypeScript |
| `pnpm --dir packages/math-markdown lint` | Exit 0; 1 package / 5 source-config files / 0 boundary violations |
| `pnpm --dir packages/math-markdown test` | 50 passed, 1 file; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/content/safe-math.test.tsx src/features/writing/writing-service.test.ts` | 21 passed, 2 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/content/safe-math.test.tsx src/features/writing` | 130 passed, 10 files; 0 failed/skipped; includes editor, save/submit, release validation and feedback-view regressions |
| `pnpm --dir apps/lms typecheck` | Exit 0 |
| `pnpm --dir apps/lms lint` | Exit 0; 601 files scanned (88 LMS / 513 CSRM), 0 semantic-style violations |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json --incremental false` | Exit 0, final browser specifications/helpers compile |
| `pnpm --dir apps/csrm typecheck` | Exit 0, route type generation and TypeScript |
| `IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'math\|discovery' --list` | 38 cases collected, desktop/mobile; 0 executed |
| Same collection with `IDAMBOX_LMS_THEME=bproton` | 38 cases collected; 0 executed |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts --list` | 76 cases collected in 3 files; 0 executed |
| `git -c core.whitespace=cr-at-eol diff --check` | Exit 0 |

Initial checks caught two consumer assertions (image syntax became a link when the image parser was merely disabled, and Markdown trims trailing paragraph whitespace), and a fixture `satisfies` line-break syntax error. Image syntax now renders inert alt text, and the assertions/types were corrected. An additional colour-output guard initially refused a default MathML rule background; mapping the fixed generated default to currentColor restored the capped-dimension test. These failing iterations are not claimed as passing checks. No strict test-first red/green sequence is claimed.

## Not run here

The sandbox cannot bind local sockets. No server, browser run, build needing a local listener or port probe was attempted. Collection with `--list` does not execute tests or prove accessibility, reflow, loaded fonts, production CSS resolution or real HTTP admission. Both theme runtime gates remain pending; no critical test was skipped to manufacture a passing gate.

Run these commands serially from the repository root on a socket-capable host. The first two are the exact plan acceptance selections. The next two cover the reached writing/editor/release regressions. Playwright config uses separate repository-owned `.tmp/e2e-edbright` and `.tmp/e2e-bproton` build directories and builds the selected theme. Save and restore `apps/lms/next-env.d.ts` around browser builds if Next rewrites it.

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'math|discovery'
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'math|discovery'
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts e2e/writing-release.spec.ts
```

The existing actual-Strapi writing journey is an additional reached runtime check after its compiled backend prerequisites from 06-03 are available. It is not replaced by fixture UI tests:

```sh
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing
```

## Deviations and limits

- Explicit run restrictions override phase-wide execution, commits, tracking updates and the plan's registry/install instructions. Work stayed inline and stopped after 06-04. The supplied provenance result closes that prerequisite without network activity.
- Rather than disabling the image parser and accidentally leaving image destinations as normal links, the image renderer consumes image syntax into escaped alt text. Images cannot render or fetch.
- Only the retained block renderer is exported; no unused inline variant, gallery or infrastructure was copied. Additional package Vitest configuration, stylesheet and existing-view test changes are necessary support files.
- The future read fixtures are preparation explicitly owned by 06-04. Their HTTP behavior has not executed here; no practice implementation from 06-05 was started.
- The 100,000-character refusal is explicit. Mathematical content outside the supported strict subset remains escaped text. Private prompt-image delivery remains the later private-file plan's responsibility.
- Static tests prove the installed stylesheet references local existing fonts. Runtime bundle resolution, actual loading, browser accessibility/reflow and both-theme acceptance require the commands above. This summary does not close the plan's runtime gates or all STU-04/STU-06/STU-09 journeys.
- No full LMS/backend/CSRM suite, production application build, blanket CSRM browser suite or measured-performance run was selected. The change does not reach backend production authorization or CSRM/shared measured paths.

## Orchestrator verification (2026-11-12, macOS host)

Dependency provenance was checked on the host before anything was installed (registry metadata on 2026-11-12, repository-pinned Node 24.20.0 and pnpm 11.24.0):

| Package | Version | Finding |
| --- | --- | --- |
| katex | 0.19.1 | github.com/KaTeX/KaTeX, MIT, first published 2014, seven long-standing maintainers; no install scripts; ships its own type declarations; one dependency (commander). Latest release, published 2026-10-23. |
| markdown-it | 14.3.3 | github.com/markdown-it/markdown-it, MIT, first published 2014; no install scripts. 14.3.3 (2026-10-16) is the release that patches all four advisories open against earlier 14.x; the 14 line is kept because the reviewed declarations target it and the source used it. |
| @types/markdown-it | 14.2.0 | DefinitelyTyped, development only. |

`pnpm audit --prod` after the install lists no advisory against the installed katex or markdown-it 14.3.3 or their dependencies; the markdown-it advisories it reports are for older copies already in the tree under the backend's own tooling. The lockfile gained 73 lines and six packages.

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored. All passed on the first run; no change was needed in review.

| Check | Result |
| --- | --- |
| `packages/math-markdown` build, lint, test | clean; 50 passed |
| LMS content and writing unit tests | 130 passed |
| LMS typecheck, LMS lint (0 style violations), CSRM typecheck | clean |
| `writing.spec.ts` + `writing-release.spec.ts` + `writing-submit.spec.ts`, edbright, journey fixture | **76 passed, 0 failed, 0 skipped** |
| Same three specs, bproton | **76 passed, 0 failed, 0 skipped** |

The whole of the three writing specs was run, not only the `math|discovery` selection, because every writing page now renders its prompt through the new reader. KaTeX fonts are emitted into the application build (60 local font files); no remote stylesheet or font is referenced.

Limits: writing prompts are now read as restricted Markdown with mathematics, so prompt text that happens to contain Markdown markers is formatted rather than shown literally. STU-04, STU-06 and STU-09 stay Pending: this plan supplies the renderer they need, and their journeys arrive in later plans. Backend tests, CSRM tests, performance specs and full suites were not run: nothing in `apps/backend` or in a package CSRM imports changed.

Delegated token use for this plan: 1.76M input (1.67M cached), 17K output.
