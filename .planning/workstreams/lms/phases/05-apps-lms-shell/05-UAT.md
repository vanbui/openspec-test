---
status: complete
phase: 05-apps-lms-shell
source: [05-01-SUMMARY.md, 05-02-SUMMARY.md, 05-03-SUMMARY.md, 05-04-SUMMARY.md, 05-05-SUMMARY.md, 05-06-SUMMARY.md, 05-07-SUMMARY.md]
started: 2026-11-11T12:24:04Z
updated: 2026-11-11T12:26:50Z
---

## Current Test

[testing complete]

## Tests

### 1. App builds, typechecks and its checks pass on CSRM's configuration
expected: apps/lms typecheck, lint, Vitest, both production builds, Playwright and api:check pass; api:check fails when the generated client is stale.
result: pass
source: automated
evidence: 05-07 standing gate (apps/lms/.tmp/gate/results.tsv) — lms-typecheck, lms-lint, lms-build, lms-build-bproton, lms-api, lms-e2e PASS; lms-stale-schema PASS; lms-unit 192/194 with the two Windows-only failures accepted by operator ruling 2026-11-11.

### 2. Sign-in through packages/web-auth stays signed in across a refresh
expected: Authorization-code sign-in, server-side token refresh, sign-out and failed-refresh handling work for Student and Tutor in both themes.
result: pass
source: automated
evidence: lms-e2e-oidc (EdBright) PASS; lms-e2e-oidc-bproton 16/16 on rerun (shell-journey, scope-isolation).

### 3. Live Keycloak sign-in to IdamBox LMS
expected: With the local Keycloak realm running and the LMS OIDC flags turned on only in your git-ignored apps/lms/.env, open http://localhost:3001 and choose Sign in. Keycloak's login page appears; after signing in as an LMS Student you land on /dashboard with "Welcome back, <your name>" and only your own classes. Reloading keeps you signed in. Account > Sign out returns you to the sign-in page, and the back button does not show the dashboard again.
result: pass

### 4. Development identity adapter signs a user in
expected: In development mode the adapter offers the fixed actors and signs one in; it fails closed outside development.
result: pass
source: automated
evidence: lms-e2e-shell (development mode) PASS; development-adapter unit cases pass apart from the accepted Windows-only cases.

### 5. Both themes render (EdBright default, BProton when built with IDAMBOX_LMS_THEME=bproton)
expected: EdBright with the system sans stack (ADR 0009 supersedes Linotte) by default, BProton when built with the theme variable; the selected theme is fixed at build time.
result: pass
source: automated
evidence: lms-theme-builds PASS (both builds, swapped-variable server runs); screenshots reviewed in apps/lms/.tmp/uat/shots/ (git-ignored).

### 6. Navigation follows LMS effective access; Student menus only with an enrolment
expected: Dashboard, My Classes and Profile appear per access; a user with no enrolment sees no Student class menus (UX only, D-25); server-side refusal still holds.
result: pass
source: automated
evidence: shell.spec.ts navigation cases (lms-e2e-shell), shell-journey no-enrolment journey and scope-isolation (lms-e2e-oidc both themes).

### 7. Dashboard, profile (identity read-only), My Classes and class detail at 375 and 1440
expected: Each page renders real (fixture) Strapi-shaped data as a Server Component at both widths, with deliberate loading, empty, populated, error and permission-denied states.
result: pass
source: automated
evidence: states.spec.ts and responsive.spec.ts in both themes; screenshots of every page at both widths reviewed by the orchestrator.

### 8. Shell passes axe and responsive checks
expected: axe WCAG 2.2 AA with no rule exclusions reports no violations on every page and open menu; 320 px reflow, 200% zoom, reduced motion and forced colours hold.
result: pass
source: automated
evidence: accessibility.spec.ts and responsive.spec.ts, both themes (lms-e2e-oidc, lms-e2e-oidc-bproton).

### 9. EdBright contrast pairs meet WCAG 2.2 AA
expected: All seven pairs pass in both themes and the design-tokens fixture has no expected-failure list.
result: pass
source: automated
evidence: design-tokens-themes PASS; the evidence validator checks the fixture has no expected-failure list.

### 10. Visual sign-off of both themes against the UI-SPEC
expected: Open the screenshots in apps/lms/.tmp/uat/shots/ (13 per theme: sign-in, dashboard, mobile drawer, profile, classes, class detail and unavailable class, at 1440 and 375). EdBright shows the light shell with green accents and the system sans font; BProton shows the dark sidebar, warm off-white canvas and its serif headings. Spacing, hierarchy and copy look right to you.
result: pass

## Summary

total: 10
passed: 10
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none yet]
