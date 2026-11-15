# LMS shell EdBright contrast and evidence proposal

Affected workstreams: **csrm**, **lms**. No identity-contract change is proposed; iam is excluded. Status: **PENDING — pending whole-batch approval**. This is a proposal only; no shared implementation is authorized. Earlier phase decisions and the approved UI specification do not approve this batch.

## Exact definition delta

The four definition replacements below resolve five current failures together. `--warning` continues to reference `--destructive`; `--ring` and `--sidebar-focus-ring` continue to reference `--focus-ring`. All link/decoration/hover/active, destructive-solid and risk aliases remain as listed. All foregrounds/backgrounds, typography, layout and motion stay unchanged. `packages/design-tokens/bproton.css` and shared semantic mapping are immutable. Preserve the default EdBright system stack and existing local BProton fonts.

In the same approved 05-05 Task 2 change, set `knownConflicts.edbright` to an empty list, retain the empty BProton list and remove the related conditional axe contrast allowances in `packages/design-tokens/fixtures/theme.spec.ts`. Preserve every sample, measured pair and rule. Update exact-value/alias regression tests in `packages/design-tokens/theme.test.mjs`; revise exception wording in `packages/design-tokens/README.md` only when real orchestrator proof exists. No waiver, rounding a failed threshold or new baseline hides a failure.

```json
{
  "ownerPlan": "05-05",
  "tokenFile": "packages/design-tokens/edbright.css",
  "baselineSha256": "9dbe4b1cf5f7f0d07f7de218db5137e6a7a46fd7aec1c47f56f71bd6ca497363",
  "replacements": {
    "--primary": {
      "before": "oklch(0.6442 0.1663 152.76)",
      "after": "oklch(0.52 0.15 152.76)"
    },
    "--focus-ring": {
      "before": "oklch(0.841 0.238 128.85)",
      "after": "oklch(0.52 0.15 152.76)"
    },
    "--success": {
      "before": "oklch(0.527 0.154 150.069)",
      "after": "oklch(0.43 0.11 150.069)"
    },
    "--destructive": {
      "before": "oklch(0.577 0.245 27.325)",
      "after": "oklch(0.52 0.20 27.325)"
    }
  },
  "preservedAliases": {
    "--line-ink-15": "var(--border)",
    "--line-ink-20": "var(--border)",
    "--grid-line": "var(--border)",
    "--selection": "var(--accent)",
    "--line-on-dark-button": "var(--line-on-dark-strong)",
    "--fill-on-dark-button": "var(--fill-on-dark)",
    "--surface": "var(--card)",
    "--surface-muted": "var(--muted)",
    "--surface-hover": "var(--accent)",
    "--surface-selected": "var(--accent)",
    "--foreground-secondary": "var(--muted-foreground)",
    "--text-link": "var(--primary)",
    "--text-link-decoration": "var(--primary)",
    "--border-strong": "var(--border)",
    "--primary-hover": "var(--primary)",
    "--primary-active": "var(--primary)",
    "--primary-subtle": "var(--muted)",
    "--sidebar-foreground": "var(--foreground)",
    "--sidebar-muted": "var(--muted-foreground)",
    "--sidebar-active": "var(--accent)",
    "--sidebar-focus-ring": "var(--focus-ring)",
    "--sidebar-border": "var(--border)",
    "--info-bg": "var(--muted)",
    "--info-border": "var(--border)",
    "--warning": "var(--destructive)",
    "--warning-bg": "var(--muted)",
    "--warning-border": "var(--border)",
    "--destructive-bg": "var(--muted)",
    "--destructive-border": "var(--border)",
    "--destructive-solid": "var(--destructive)",
    "--destructive-foreground": "var(--background)",
    "--risk-low": "var(--success)",
    "--risk-low-bg": "var(--success-bg)",
    "--risk-medium": "var(--warning)",
    "--risk-medium-bg": "var(--warning-bg)",
    "--risk-high": "var(--destructive)",
    "--risk-high-bg": "var(--destructive-bg)",
    "--risk-critical": "var(--destructive)",
    "--risk-critical-bg": "var(--destructive-bg)",
    "--risk-critical-solid": "var(--destructive)",
    "--radius-lg": "var(--radius)",
    "--shadow-overlay": "var(--shadow-button-hover)",
    "--card-foreground": "var(--foreground)",
    "--popover": "var(--card)",
    "--popover-foreground": "var(--foreground)",
    "--secondary": "var(--muted)",
    "--secondary-foreground": "var(--accent-foreground)",
    "--input": "var(--border)",
    "--ring": "var(--focus-ring)",
    "--chart-grid": "var(--border)"
  },
  "preservation": "Every other declaration, foreground, background, font, radius, geometry and motion value stays identical. Only the four listed definition values may change.",
  "immutableBproton": {
    "path": "packages/design-tokens/bproton.css",
    "sha256": "4363be7733c55aa946f16c324b7f5b1c99eb31f01fd3c994b30910f32df21212"
  },
  "knownConflicts": {
    "bproton": [],
    "edbright": []
  },
  "axe": "Remove related color-contrast conditional allowances; keep all samples and rules enabled.",
  "pairs": {
    "foreground": 4.5,
    "primary": 4.5,
    "info": 4.5,
    "success": 4.5,
    "warning": 4.5,
    "destructive": 4.5,
    "focus": 3
  },
  "evidence": "Stable double-captured CSRM before matrix must precede token edits; unchanged after matrix, both-theme fixture and separate actual LMS builds required."
}
```

## Deterministic evidence and affected paths

Before any token input changes, 05-05 Task 1 introduces the independent CSRM capture runner and negative controls. Resolve the existing fixed CSRM actors/routes, pin seed clock at seed creation, browser/version, fonts-ready wait, 375x812 and 1440x900, device scale 1, locale/timezone and reduced motion. Capture every cell twice independently and reject unstable or incomplete matrices. Refuse changed clock/route/browser/token hashes and single captures. Freeze images, hashes, provenance, commands, baseline revision/tree and working-tree digest manifests under repository-owned ignored paths. Assert original token/fixture hashes before and after the before capture. Do not modify CSRM source, harness or fixtures.

After the approved four-definition change, the orchestrator repeats the identical CSRM matrix and requires unchanged results. Separate actual LMS production builds prove default EdBright and explicit BProton; assert computed and SSR theme/font/radii/control/focus, invalid-theme rejection, no remote fonts and environment immutability after build. Isolated CSS fixture arithmetic is insufficient. 05-07 expands all screen/state/accessibility/responsive cases. All seven pairs must meet raw text 4.5:1 or focus 3:1 in both themes, with unrestricted axe. Auth/screen-dependent cells stay pending until their prerequisite plans deliver them.

The complete scope is below; overlapping theme/scaffold and lockfile paths are also included in the membership record and single manifest. No token edit occurs in 05-02.

- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md`
- `apps/lms/e2e/accessibility.spec.ts`
- `apps/lms/e2e/csrm-token-regression.spec.ts`
- `apps/lms/e2e/responsive.spec.ts`
- `apps/lms/e2e/states.spec.ts`
- `apps/lms/e2e/themes.spec.ts`
- `apps/lms/next.config.ts`
- `apps/lms/scripts/verify-theme-builds.mjs`
- `apps/lms/scripts/verify-theme-builds.test.mjs`
- `apps/lms/src/app/globals.css`
- `apps/lms/src/app/layout.tsx`
- `apps/lms/src/lib/theme/build-theme.test.ts`
- `apps/lms/src/lib/theme/build-theme.ts`
- `apps/lms/src/lib/theme/fonts.ts`
- `packages/design-tokens/README.md`
- `packages/design-tokens/edbright.css`
- `packages/design-tokens/fixtures/theme.spec.ts`
- `packages/design-tokens/theme.test.mjs`
- `pnpm-lock.yaml`
- `scripts/lms/capture-phase5-csrm-visual.mjs`
- `scripts/lms/capture-phase5-csrm-visual.test.mjs`
- `scripts/lms/verify-phase5-evidence.mjs`
- `scripts/lms/verify-phase5-evidence.test.mjs`

## Verification, rollback and exclusions

The exact package gate is `pnpm --dir packages/design-tokens test`, `pnpm --dir packages/design-tokens lint`, `pnpm --dir packages/design-tokens test:themes`; the orchestrator also runs `node scripts/lms/capture-phase5-csrm-visual.mjs --before` before token edits, `node scripts/lms/capture-phase5-csrm-visual.mjs --after` afterwards, and `node apps/lms/scripts/verify-theme-builds.mjs` for separate actual LMS builds. The per-plan backend/CSRM standing gates remain mandatory and are listed in the membership record and committed plans. None of those future/live proofs is claimed by preparation checks. Current five failures block acceptance until corrected and measured.

Rollback restores the complete baseline EdBright stylesheet and its matching fixture/tests/README together; preserve failed run evidence and frozen before matrix, then verify BProton/semantic hashes unchanged, re-run package tests, identical CSRM comparisons and relevant app gates. Reverting the correction restores known failures and therefore blocks screen acceptance; it cannot be reported as shipped compliance. Do not modify unrelated work or rebaseline a visual failure. If newer authorized work overlaps, stop for a reviewed amendment.

No BProton/CSRM styling change, runtime theme picker, new dark mode, feature-level raw color override, identity schema, dependency download, source checkout access, permanent enable flag, persistent membership field or grant widening is proposed. All future build/evidence/browser profiles and process temp roots stay in repository-owned ignored directories. Any uncovered path/behavior returns to the same whole-batch checkpoint.
