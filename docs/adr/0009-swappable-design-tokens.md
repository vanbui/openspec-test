# ADR 0009: Shared, swappable design-token themes

- **Status:** Accepted (2026-10-25, operator vanbui; see "Acceptance")
- **Date:** 2026-10-20
- **Decision:** D-12 in `docs/migration/lms/MIGRATION-BRIEF.md`
- **Relates to:** ADR 0001 (BProton design system for CSRM)

## Context

IdamBox LMS must keep EdBright's look (green oklch primary, the Linotte font) and be able to switch to BProton (https://claude.ai/artifact/QaGDSeesQHocAe3yvoGpAx, `docs/design/csrm-design-direction.md`). The EdBright source has token variables but rarely uses them: about 1,068 raw Tailwind palette classes and 23 hex literals against about 235 token classes. CSRM already uses semantic tokens.

## Decision

- `packages/design-tokens` defines one set of semantic token names (CSRM's), with two themes: `bproton` and `edbright`. Each theme is a CSS file of token values, including fonts and radii. The Tailwind v4 `@theme inline` mapping is shared.
- An application chooses its theme at build time (`IDAMBOX_LMS_THEME=edbright|bproton`), which sets `data-theme` on `<html>`. CSRM uses `bproton`.
- A codemod moves `apps/lms` to semantic tokens. A lint rule bans raw palette classes, arbitrary colour values and hex literals in feature code of either application.

## Consequences

- Swapping a theme is a one-line configuration change, proven on two applications.
- Both themes are tested for contrast (axe) and visual regression.
- CSRM must render unchanged after moving onto the package (screenshot diff in LMS Phase 2).

## Acceptance (2026-10-25)

Accepted on 2026-10-25 by operator vanbui, who settled the Phase 2 decisions. The status change is made by 02-18 Task 2 after `node scripts/lms/verify-phase2-evidence.mjs --all` reported no blocking item; the evidence model is pinned at `e29a06cf`.

**As implemented** (02-08, 02-09; `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/`):

- **Package:** `@idambox/design-tokens` carries CSRM's semantic token names, the shared Tailwind alias block, the `bproton` theme (CSRM's values unchanged, scoped to `html[data-theme="bproton"]`), the `edbright` theme and `resolveLmsTheme`. CSRM consumes `bproton`.
- **Fonts:** by operator direction (2026-10-23), EdBright uses the documented system sans stack. No Linotte asset is copied or referenced, so the Context's mention of Linotte is superseded.
- **Lint guard:** `@idambox/eslint-config/semantic-styles` bans raw palette classes, arbitrary colour values and hex literals in feature code. Only the two theme-definition files are exempt. It runs in CSRM lint (469 files, 0 violations at 02-09).

**Evidence:**

- **Theme fixture:** 4 / 4 in Chromium at 375 and 1440, with all seven semantic contrast pairs measured and axe on WCAG 2.2 AA (02-09).
- **Packages:** every package script passes at `3968dfb7`.
- **Standing gate at `0d0e2989`:** CSRM unit 6,510 / 6,510, E2E 268 / 0, Phase 8 11 / 11.

**Accepted exceptions** (operator vanbui, 2026-10-25; `02-OPERATOR-DECISIONS.md`):

- **CSRM unchanged.** The zero-tolerance visual comparison did not pass at `472666ae`: a seeded-date shift, and one-level anti-aliasing, including three list cells with unexplained one-level corners (`02-VISUAL-COMPARISON.md`). The explanations were accepted on 2026-10-23, and that evidence is final for this ADR. A deterministic visual harness (pinned seed clock, double capture, refusal of unstable cells) is required before the matrix is used again.
- **EdBright contrast.** Five source pairs fail WCAG 2.2 AA: primary foreground on primary 2.98, success 3.54, warning 4.33 and destructive 4.33 against 4.5, and the focus ring 1.54 against 3. They stay unchanged in Phase 2. The fixture pins exactly these five, so none can worsen unnoticed. Phase 5 success criterion 6 requires all five fixed before any LMS screen ships.

**Still to come (Phase 5):** the codemod that moves `apps/lms` to semantic tokens, the lint guard in LMS lint, the `IDAMBOX_LMS_THEME` build switch on a real application, and both-theme accessibility on real screens.

