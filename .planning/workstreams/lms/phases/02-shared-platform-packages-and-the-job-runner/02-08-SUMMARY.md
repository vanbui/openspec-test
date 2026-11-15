---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "08"
status: complete
completed: 2026-10-23
---

# 02-08 Summary: scoped design tokens

Workstreams affected: **csrm** (stylesheet source moved, document theme attribute), **lms** (EdBright theme and build-time selection for Phase 5), **iam** (none).

## What changed

- **`@idambox/design-tokens`** (new private package): `bproton.css` holds CSRM's token values byte for byte, scoped to `html[data-theme="bproton"]`. `semantic.css` holds the Tailwind v4 `@theme inline` alias block unchanged. `edbright.css` defines every BProton semantic name from the source theme, with each alias marked where the source has no counterpart (status and risk colours reuse source chart greens and destructive red; there is no source amber). `theme.mjs` exports `resolveLmsTheme`: `edbright` when unset, `edbright` or `bproton` exactly, and refusal of blank, cased or unknown values without echoing them. The full export map was declared in Task 1.
- **CSRM:** `globals.css` imports both package files after Tailwind. `layout.tsx` and `global-error.tsx` set `data-theme="bproton"` after `className` (the global error renders its own document). Compiled CSS is byte-identical apart from the one selector change, `:root` → `html[data-theme="bproton"]`.
- **Fonts:** `semantic.css` inlines BProton's next/font variables into the font utilities. `edbright.css` therefore also defines those eight variables as system stacks, and the test compiles an EdBright entry to show that the font utilities and preflight resolve to system families first. No font asset is referenced.

## Visual gate

Recorded in `02-VISUAL-COMPARISON.md`. The zero-tolerance comparison did not pass. Six shell cells moved by one day because the seed follows the UTC day and the captures fell on different UTC days. Eleven cells show anti-aliasing changes of at most one colour level; a repeat after run of the same tree reproduces seven of them, and the three list cells are consistent but one level. Operator vanbui accepted the explanations on 2026-10-23. The follow-up is a deterministic harness (pinned seed clock, repeat-capture stability check) before the matrix is relied on again.

## Decisions and deviations

- `global-error.tsx` was admitted as an off-surface companion edit, so the global error page keeps its tokens.
- EdBright font variables: decided by the orchestrator within Task 2's file list, so the recorded `semantic.css` stays unchanged.
- **Visual exception file** (operator choice): 02-07 had changed `apps/csrm/playwright.config.ts`, a fixed input of the frozen manifest (credential environment only). `apps/csrm/e2e/phase2-visual.exceptions.json` names that change, and the verifier's own change, by exact digest; only an after run accepts them (commit `e980f6fd`). The frozen-input tests now read the manifest's commit, not the live tree.
- **Amendment 4** (operator): the Windows TEMP/TMP fix to `apps/csrm/src/lib/api/transport/server-client.test.ts` (`d92e1459`, a 02-07 file) was restored and re-applied in plan order (observation 17). That commit carries a co-author trailer; history is not rewritten.
- **Deviation:** Tasks 1 and 2 were committed before the visual comparison. The plan required the token files to stay uncommitted until the comparison passed. The comparison was later accepted with explanations, so no revert was needed, but the order was wrong.

## Commits and observations

Task 1: observation 15. Task 2: observation 16, plus 17 (amendment 4). Task 3: observation 18. Companion commits: global error theme, visual exception mechanism, after-run evidence.

## Targeted results

- `node --test packages/design-tokens/theme.test.mjs`: 7 / 7.
- `node --test scripts/lms/*.test.mjs`: 75 / 75.
- `node scripts/lms/check-package-boundaries.mjs`: 0 violations.
- CSRM `root-fallbacks` and `route-boundaries`: 93 / 93. Transport test: 94 / 94.
- Lockfile: only the `@idambox/design-tokens` link and importer.
- The plan's Task 3 verify command, `verify-visual-evidence.mjs --compare`, does not exist; the verifier's command is `--after <before> <after>`, which is what ran.

## Standing gate

At `472666ae` (later commits change only evidence, records and one test), on a quiet host with idle sleep blocked, 2026-10-23:

- Backend: unchanged by 02-08 (no `apps/backend` change since the 02-07 gate at `46107d1a`: 2,681 passed, 0 failed).
- CSRM E2E: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 44.2 min (21:05–21:49 AEDT).
- Phase 8 performance (same run, desktop, five samples, unchanged spec and budgets): **11 / 11 pass**. Samples: `evidence/02-08-perf-desktop-472666ae.json`. Every route delivers +10 CSS bytes (the longer selector) and +12 to +19 JS bytes (the `data-theme` attribute in the document payload) against 02-07.
- CSRM typecheck: clean. `api:check`: clean.
- CSRM unit: the first run had 1 failure out of 6,469. `self-hosted-fonts.test.ts` read the font tokens from `globals.css`, which no longer holds them. It now reads `@idambox/design-tokens/semantic.css` (off-surface companion commit). Re-run: **6,469 / 6,469**.

| Route | Actor | JS bytes (median / budget) | Δ JS | Δ CSS | TTFB ms | LCP ms |
|---|---|---|---|---|---|---|
| /app | Requestor | 230310 / 300000 | +12 | +10 | 15 | 456 |
| /app/requests | Requestor | 261802 / 300000 | +12 | +10 | 14 | 172 |
| /app/requests/{documentId} | Requestor | 289469 / 300000 | +15 | +10 | 14 | 448 |
| /app/questionnaires/{documentId} | Requestor | 363693 / 500000 | +15 | +10 | 14 | 160 |
| /app | Security Analyst | 230310 / 300000 | +12 | +10 | 19 | 464 |
| /app/review/assessments/{documentId} | Security Analyst | 412230 / 460000 | +19 | +10 | 21 | 468 |
| /app/risks | Security Analyst | 278704 / 300000 | +12 | +10 | 23 | 220 |
| /app/risks/{documentId} | Security Analyst | 262492 / 300000 | +14 | +10 | 15 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257278 / 300000 | +12 | +10 | 19 | 188 |
| /app/admin/controls | Security Analyst | 252011 / 300000 | +12 | +10 | 14 | 172 |

Gate: **pass** for 02-08.
