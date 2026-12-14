---
phase: 22-admin-role-and-configurable-lists
plan: 17
subsystem: web
status: complete
tags: [nextjs, development-identity, playwright, gate, pin-amendment]

requires:
  - phase: 22-04
    provides: "Avery Quinn (avery.quinn@idambox.com) seeded with the Admin role and the Requestor birthright; strapi-api.ts's Admin identity"
  - phase: 17.1-17
    provides: "Morgan Lee's web entries, the form this plan follows"
provides:
  - "the Admin development role: developmentRoles, the fixture identity, the capabilities entry (the Requestor's until 22-18), the role switcher's option and the sign-in's Continue as Admin"
  - "signInAsPersona(page, 'Admin') in e2e/helpers/persona-sign-in.ts"
  - "the Admin's email in production-hardening.spec.ts's fixtureEmails"
  - "the frozen gate's persona-sign-in.ts pin, and PHASE_22_GATE moved to it"
affects: [22-18, 22-19, 22-20, 22-21, 22-29, 22-22, 22-30, 22-23, 22-24, 22-25]

actuals:
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A development persona is added in five web places (roles, fixture identity, capabilities, switcher, sign-in) plus the production fixture-email scan, as 17.1-17 did"

key-files:
  created: []
  modified:
    - apps/csrm/src/lib/auth/session-adapter.ts
    - apps/csrm/src/lib/auth/development-session-adapter.ts
    - apps/csrm/src/lib/auth/development-session-adapter.test.ts
    - apps/csrm/src/lib/capabilities/development-capabilities.ts
    - apps/csrm/src/lib/capabilities/capability-adapter.test.ts
    - apps/csrm/src/components/shell/role-switcher.tsx
    - apps/csrm/src/components/shell/role-switcher.test.tsx
    - apps/csrm/app/sign-in/page.tsx
    - apps/csrm/src/lib/auth/sign-in-page.test.tsx
    - apps/csrm/e2e/helpers/persona-sign-in.ts
    - apps/csrm/e2e/production-hardening.spec.ts
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-gate-static.sh
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-PLAN-CHECK.md

key-decisions:
  - "E-1 measured on the pre-RED tree, rebuilt in the working tree from the RED commit's parent for the five test files only, because the build type-checks the RED tests"

requirements-completed: []

completed: 2026-12-12
---

# Phase 22 Plan 17: The Admin to sign in as Summary

**Developers and Playwright can sign in as the Admin without Keycloak (D-26).** The development sign-in offers `Continue as Admin` after `Continue as Chief Operating Officer`, and the role switcher lists `Admin` last of seven. `developmentFixtureIdentityForRole('Admin')` names `avery.quinn@idambox.com`, the persona 22-04 seeded in Strapi. Until 22-18 the Admin's development capabilities are the Requestor's, with no analyst grant (D-05). `signInAsPersona(page, 'Admin')` signs in through the helper, and the production build's fixture-email scan now also looks for the Admin's email.

## Accomplishments

- **Task 1.** The web entries above, byte for byte as "Web" and "The helper line" say. `persona-sign-in.ts`'s diff from the base hashes to `bf01fe6214559ae98b92c9f4b6077c24445c8d6662838c2584432580c217e7b0`, the plan's expected value. `navigation.ts`, `strapi-api.ts`, `playwright.config.ts` and the journey spec are untouched.
- **Task 2.** The frozen gate's `e2e-helpers` pin for `persona-sign-in.ts` moved from `unchanged` to that hash in `9b7179f88` (the script alone, that one value). `PHASE_22_GATE` moved from `dfdb2d131773afcaed0e0877f411560c09ed285f` to `9b7179f8853a388bba3d51ec874cbf336d15a571` in `08493820c`, with the 22-17 line beneath it. Then the full Playwright run.

## Task Commits

1. Task 1: `c2f458f36` (test, RED), `e3156727a` (feat, GREEN)
2. Task 2: `9b7179f88` (chore: the pin), `08493820c` (docs: `PHASE_22_GATE`)

## Verification

| Run | Result | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| Task 1 RED (four Vitest files, `c2f458f36`) | fails as intended | 60 | 52 | 8 | 0 |
| E-1 first attempt (RED commit) | webServer "Failed to type check" (the RED tests) | | | | |
| E-1 (pre-RED tree, `performance.spec.ts --project=desktop`) | EXIT=0 | 25 | 25 | 0 | 0 |
| Task 1 GREEN Vitest, typecheck, style check (0 violations over 1,105 files), lint | pass | 1,041 | 1,041 | 0 | 0 |
| Task 1 verify (`e3156727a`) | EXIT=0 | 1,041 | 1,041 | 0 | 0 |
| Task 2 static proof, alone (`08493820c`) | STATIC_OK | | | | |
| Task 2 verify (`08493820c`): amendment proof, form 17, full Playwright, 18 routes | EXIT=0 | 421 | 381 | 0 | 40 |

- **The full run** (54.6 minutes, both projects): `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`, the same figures as the base's 381 and 40.
- **The amendment proof** (the pilot's revised form, with P22-E6 as a recorded amendment) passed at `PHASE_22_GATE=9b7179f88`. Every recomputed helper hash equals the gate's: `persona-sign-in.ts` `bf01fe62…`, and 22-04's `strapi-api.ts` and `response-journey.ts`. `requests.ts` stays `unchanged`, and the `e2e-helpers` group fails against the base, as it should. No `PIN_DISAGREES` was printed.
- **Form 17.** `lms-fixed-inputs` and `e2e-helpers`, extracted from `PHASE_22_GATE`'s copy, both pass.
- **Counts.** No Strapi source, specification or lms/iam-owned file changed.

## Route bytes

| Route, actor | E-1 (before GREEN) | After (Task 2's run) | Delta |
| --- | --- | --- | --- |
| `/app`, Requestor | 239,973 | 239,979 | +6 |
| `/app`, Security Analyst | 239,973 | 239,979 | +6 |

Each of the 18 measured routes is within its limit, with no `HEADROOM_FAIL` or `FLOOR_STOP`. The largest is `/app/review/assessments/{documentId}` at 414,092 (limit 460,000). `/app/risks/{documentId}` measures 274,093 (limit 295,000). No budget or override changed. The 6 bytes on `/app` are the role switcher's added `<option>`.

## Deviations from Plan

1. **[Rule 3, the 20-22 and 21-16 precedent] E-1 could not run at the RED commit.** Its first attempt ended with the web server's "Failed to type check", because the build type-checks the RED tests, which name `'Admin'` before `DevelopmentRole` has it. Unlike those plans, no earlier measurement was bundle-identical: the last `baseline-desktop.json` dated from 2026-12-07, before 22-16 and the fast-forward. So I checked out the RED commit's parent copies of the five RED test files into the working tree. That made `apps/` identical to `4fb315fed`. I ran E-1 there, then restored HEAD's copies; nothing was committed, and the tree was clean afterwards.

## The pilot's ruling during this plan

- **P22-E6 as a recorded amendment (`4fb315fed`).** Before any 22-17 work, the plan's first Task 2 proof refused `dfdb2d131`: its check that P22-E4's amended groups change only in pin values failed on `owned-tests`' four added names. I stopped and reported. The pilot recorded `PHASE_22_P22E6_GATE` and revised the proofs of 22-17, 22-18, 22-29 and 22-25. The revised proof passes at this plan's gate.

## Issues

- No Playwright spec signs in as the Admin yet. The helper's type admits `'Admin'`, and the sign-in button is proven by the unit tests and typecheck. The first browser sign-in as Avery Quinn comes with the later Admin screen plans (22-18 onward).
