# Phase 2 — CSRM visual baseline (before set)

**Status: COMPLETE.** The frozen before set exists and validates; plan 02-08 may start token work against it.

## Frozen inputs

- Manifest: `apps/csrm/e2e/phase2-visual.manifest.json`, manifest digest `85fd5dd7ece0b769e004a14b8be70c32039eee3da33569ecdbd4d2a6c09ff9a8`, frozen at commit `2e0b457b` before any capture completed and before any CSS, font, token or theme input changed (`git diff a3190d9e~1 2e0b457b -- apps/csrm/app` is empty).
- Matrix: 9 states (Requestor shell, Security Analyst shell, list, form, detail, overlay, keyboard focus, refusal, empty) × 375×812 and 1440×900 × OS colour preference light and dark = **36 cells**. Device scale 1, desktop Playwright project, Chromium 145.0.7632.6 headless, no masks.
- The capture spec skips unless `PHASE2_VISUAL_MODE` is set, so the ordinary CSRM E2E suite does not run it.

## Before run

- Run id: `before-20261022T204343Z`, git HEAD `2e0b457b211fa31cb2cecd9cb5c142efd2652b86`, tree digest `011ae0f9fda6af9b1f639bb7a4a9d9173a5727485e766a5012200b770023fa2a`.
- Command: `PHASE2_VISUAL_MODE=before PHASE2_VISUAL_RUN=before-20261022T204343Z pnpm --dir apps/csrm exec playwright test e2e/phase2-visual.spec.ts --project=desktop` → 36 passed (2.3 min).
- Evidence: `evidence/before-20261022T204343Z/visual/before/` (36 PNGs and `run.json`).
- Validation: `node scripts/lms/verify-visual-evidence.mjs --before before-20261022T204343Z` → "Visual evidence verified: before before-20261022T204343Z, 36 cells".
- Spot check by eye: Security Analyst Home at 1440 light and the delete-question dialog at 375 with dark OS preference both render real seeded data, and the dark preference renders the light theme (CSRM ships light only).

## Attempts that do not count

- Attempt 1 (run `before-20261022T204114Z`) stopped at cell 17 of 36: at 375 px the spec asserted the detail URL before the client-side navigation landed. The spec now waits for the URL (`2e0b457b`) and the manifest digest was re-frozen. The partial run produced no `run.json`, so it is not evidence; its images were kept outside the repository.

## Conditions for the after set (plan 02-08)

- Capture it with `PHASE2_VISUAL_MODE=after PHASE2_VISUAL_BEFORE=before-20261022T204343Z` and judge it with `node scripts/lms/verify-visual-evidence.mjs --after before-20261022T204343Z <after-run>`; zero tolerance, no new masks, never regenerate this before set.
- Several cells show server-computed relative dates ("Treatment overdue by 30 days", due-soon counts). Capture the after set on the same local calendar day as a fresh before set if the day has changed, or record each differing cell's cause; an unexplained difference blocks the token move.
- The manifest pins the platform release and browser version; an OS or Playwright update between sets invalidates the comparison.
