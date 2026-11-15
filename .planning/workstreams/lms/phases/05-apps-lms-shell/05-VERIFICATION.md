---
phase: 05-apps-lms-shell
workstream: lms
verified: 2026-11-11T13:30:00Z
status: passed
score: 6/6 roadmap success criteria verified (7/7 SHELL requirements satisfied)
covered_files: [".planning/workstreams/lms/phases/05-apps-lms-shell/05-01-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-01-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-02-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-02-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-03-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-03-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-04-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-04-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-05-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-05-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-06-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-06-SUMMARY.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-07-PLAN.md",".planning/workstreams/lms/phases/05-apps-lms-shell/05-07-SUMMARY.md","apps/backend/src/api/lms-class/controllers/academic.ts","apps/backend/src/api/lms-class/routes/academic.ts","apps/backend/src/lms/http/membership.ts","apps/lms/.env.example","apps/lms/.gitignore","apps/lms/components.json","apps/lms/e2e/accessibility.spec.ts","apps/lms/e2e/auth.spec.ts","apps/lms/e2e/csrm-token-regression.spec.ts","apps/lms/e2e/fixtures.ts","apps/lms/e2e/harness.ts","apps/lms/e2e/responsive.spec.ts","apps/lms/e2e/scope-isolation.spec.ts","apps/lms/e2e/shell-journey.spec.ts","apps/lms/e2e/shell.spec.ts","apps/lms/e2e/states.spec.ts","apps/lms/e2e/themes.spec.ts","apps/lms/eslint.config.mjs","apps/lms/next.config.ts","apps/lms/package.json","apps/lms/playwright.config.ts","apps/lms/postcss.config.mjs","apps/lms/scripts/check-api-schema.mjs","apps/lms/scripts/check-api-schema.test.mjs","apps/lms/scripts/verify-theme-builds.mjs","apps/lms/scripts/verify-theme-builds.test.mjs","apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx","apps/lms/src/app/(protected)/classes/[classId]/page.tsx","apps/lms/src/app/(protected)/classes/page.tsx","apps/lms/src/app/(protected)/dashboard/page.tsx","apps/lms/src/app/(protected)/error.tsx","apps/lms/src/app/(protected)/layout.tsx","apps/lms/src/app/(protected)/loading.tsx","apps/lms/src/app/(protected)/profile/page.tsx","apps/lms/src/app/api/auth/[...nextauth]/route.ts","apps/lms/src/app/globals.css","apps/lms/src/app/layout.tsx","apps/lms/src/app/page.tsx","apps/lms/src/app/sign-in/actions.ts","apps/lms/src/app/sign-in/development-chooser.tsx","apps/lms/src/app/sign-in/page.tsx","apps/lms/src/components/shell/account-menu.tsx","apps/lms/src/components/shell/app-shell.tsx","apps/lms/src/components/shell/mobile-navigation.tsx","apps/lms/src/components/ui/alert.tsx","apps/lms/src/components/ui/breadcrumb.tsx","apps/lms/src/components/ui/button.tsx","apps/lms/src/components/ui/card.tsx","apps/lms/src/components/ui/dropdown-menu.tsx","apps/lms/src/components/ui/pagination.tsx","apps/lms/src/components/ui/separator.tsx","apps/lms/src/components/ui/sheet.tsx","apps/lms/src/components/ui/skeleton.tsx","apps/lms/src/features/access/access-schema.ts","apps/lms/src/features/access/access-service.ts","apps/lms/src/features/access/membership-schema.ts","apps/lms/src/features/access/membership-service.test.ts","apps/lms/src/features/access/membership-service.ts","apps/lms/src/features/access/navigation.test.ts","apps/lms/src/features/access/route-registry.ts","apps/lms/src/features/classes/class-card.tsx","apps/lms/src/features/classes/class-detail-view.tsx","apps/lms/src/features/classes/classes-schema.ts","apps/lms/src/features/classes/classes-service.test.ts","apps/lms/src/features/classes/classes-service.ts","apps/lms/src/features/classes/classes-view.tsx","apps/lms/src/features/dashboard/dashboard-service.ts","apps/lms/src/features/dashboard/dashboard-view.tsx","apps/lms/src/features/profile/profile-schema.ts","apps/lms/src/features/profile/profile-service.test.ts","apps/lms/src/features/profile/profile-service.ts","apps/lms/src/features/profile/profile-view.tsx","apps/lms/src/features/shell/result.test.ts","apps/lms/src/features/shell/result.ts","apps/lms/src/features/shell/state-panel.tsx","apps/lms/src/lib/api/generated/schema.d.ts","apps/lms/src/lib/api/server-client.test.ts","apps/lms/src/lib/api/server-client.ts","apps/lms/src/lib/auth/actions.ts","apps/lms/src/lib/auth/auth.test.ts","apps/lms/src/lib/auth/configuration.ts","apps/lms/src/lib/auth/cookies.ts","apps/lms/src/lib/auth/development-adapter.test.ts","apps/lms/src/lib/auth/development-adapter.ts","apps/lms/src/lib/auth/oidc.ts","apps/lms/src/lib/auth/proxy-refresh.test.ts","apps/lms/src/lib/auth/proxy-refresh.ts","apps/lms/src/lib/auth/return-to.ts","apps/lms/src/lib/auth/runtime.ts","apps/lms/src/lib/auth/session-adapter.ts","apps/lms/src/lib/security/csp.ts","apps/lms/src/lib/testing/actors.ts","apps/lms/src/lib/testing/runtime-attestation.ts","apps/lms/src/lib/testing/scaffold.test.ts","apps/lms/src/lib/testing/setup.ts","apps/lms/src/lib/theme/build-theme.test.ts","apps/lms/src/lib/theme/build-theme.ts","apps/lms/src/lib/theme/fonts.ts","apps/lms/src/lib/utils.ts","apps/lms/src/proxy.ts","apps/lms/tsconfig.e2e.json","apps/lms/tsconfig.json","apps/lms/vitest.config.ts","docs/references/specification.json","packages/design-tokens/edbright.css","packages/design-tokens/fixtures/theme.spec.ts","packages/design-tokens/theme.test.mjs","scripts/lms/verify-phase5-contract-batch.mjs","scripts/lms/verify-phase5-evidence.mjs","scripts/lms/verify-phase5-evidence.test.mjs"]
covered_digest: "v2:sha256:032124cc8b5be1b46afc9bf7365db15b5effbf7d9ed2d495392e2dad73cf250d"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "IdamBox LMS renders in the edbright theme with the Linotte font by default"
    reason: "P5-01: the 2026-10-23 operator typography amendment, confirmed in accepted ADR 0009, replaces the Linotte wording in D-12, PHASES, SHELL-03 and ROADMAP criterion 3 with the system sans stack. This was authorized before Phase 5, not a new waiver. The code follows the amendment: packages/design-tokens/edbright.css sets the system stack, and apps/lms/e2e/themes.spec.ts plus packages/design-tokens/theme.test.mjs assert that no Linotte or font asset is referenced."
    accepted_by: "operator (2026-10-23 typography amendment, ADR 0009)"
    accepted_at: "2026-10-23T00:00:00Z"
advisory:
  - finding: "The development identity adapter signs a user in to IdamBox LMS, but against the real Strapi backend every LMS read through the development bridge is refused"
    category: other
    reason: "apps/backend/src/middlewares/csrm-development-identity.ts:52 binds every bridge caller to application csrm (P1-22). apps/backend/src/platform/function-api-gate.ts:54 refuses when the binding application differs from the route's, so GET /api/v1/me/access?application=lms (csrm-authorization with application 'requested') and every /api/v1/lms/* route return 403. The LMS shell then shows 'Access unavailable'. The development-mode E2E (lms-e2e-shell) passes only against the loopback API fixture. 05-03-SUMMARY.md documents the limitation. Success criterion 2 says only that the adapter signs the user in, which holds. It matters for the operator's planned post-phase change that defaults LMS_DEV_IDENTITY to true (STATE.md), because local development identities will not reach a working shell until the bridge can bind to lms."
    evidence_status: "code-path reasoning; no live backend run (guardrail)"
  - finding: "Two development-adapter.test.ts cases fail on Windows hosts"
    category: other
    reason: "apps/lms/src/lib/auth/development-adapter.test.ts:28 stubs TMPDIR, but os.tmpdir() on Windows reads TEMP/TMP. Line 61 calls symlinkSync, which Windows refuses without privilege. Reproduced here: 2 failed, 5 passed. The operator accepted this on 2026-11-11 as a host limitation. A portable fix would stub TEMP/TMP as well and skip the symbolic-link sub-case when link creation raises EPERM."
    evidence_status: "reproduced by a targeted Vitest run; accepted by operator ruling"
---

# Phase 5: `apps/lms` shell verification report

**Phase goal:** A Student or Tutor signs in to IdamBox LMS with Keycloak and lands in a themed, responsive and accessible shell whose navigation follows their LMS access.
**Verified:** 2026-11-11
**Status:** passed
**Re-verification:** No. This is the initial verification; no earlier VERIFICATION.md existed.

## Method

Checked goal-backward against the code in `apps/lms` (src, e2e, scripts), `packages/design-tokens`, the backend membership route and `scripts/lms/verify-phase5-*.mjs`. Summaries were treated as claims to check, not as evidence. Browser and gate behaviour was confirmed from the raw logs of the 05-07 standing gate in `apps/lms/.tmp/gate/logs/` (git-ignored, run revision `d7ad3723`, fast-forwarded to `77c968eb` before the LMS steps). `git log 77c968eb..HEAD` shows no change to `apps/lms`, `packages`, `apps/backend/src` or `docs/references`, so those logs cover the code being verified. Playwright, builds, servers and full suites were not re-run, per the guardrails.

## Goal achievement

### Observable truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `apps/lms` builds on Next 16.3.6 and React 19.2.4 with strict TypeScript and shadcn/ui. Its typecheck, Vitest and Playwright runs pass on CSRM's configuration, and `api:check` fails when the generated client is stale. | ✓ VERIFIED | `apps/lms/package.json` pins `next 16.3.6` and `react`/`react-dom 19.2.4`. `tsconfig.json` sets `strict: true`. `components.json` uses shadcn new-york with RSC. Typecheck and lint were re-run here: both exit 0, lint scanned 71 LMS files with 0 semantic-style violations. `scripts/check-api-schema.mjs` compares a disposable regeneration byte for byte and throws "LMS API declarations are stale". The gate log `lms-stale-schema.log` shows 4/4, including the stale and altered-spec negative controls. Gate `results.tsv`: lms-build, lms-build-bproton, lms-api and lms-e2e exit 0. lms-unit is 192/194; the 2 Windows-only failures are accepted (see advisory). |
| 2 | A user signs in to IdamBox LMS with Keycloak through `packages/web-auth` and stays signed in across a refresh. In development, the development identity adapter signs them in. | ✓ VERIFIED | `src/lib/auth/oidc.ts` calls `createOidcAuthOptions` from `@idambox/web-auth/oidc`. `src/lib/auth/proxy-refresh.ts` uses `createProxySessionRefresh` from `@idambox/web-auth/proxy-refresh`, and `src/proxy.ts` calls it for OIDC mode. The behavioural tests passed in the gate logs: `lms-e2e-oidc.log` shows `auth.spec.ts` "handoff, safe browser session and private refresh", "failed refresh clears chunks…", "hostile returns…", "protocol sign-out…" and `shell-journey.spec.ts` "Student signs in, refreshes, and reads…", all ok at desktop and mobile. The BProton run passed 16/16 on rerun. The operator's live Keycloak sign-in, reload and sign-out passed in UAT test 3. Development: `src/lib/auth/runtime.ts` resolves development mode only for a development build with `LMS_ENVIRONMENT=development`, or for an attested runtime. `lms-e2e-shell.log` shows 63 passed. Targeted `auth.test.ts` and `proxy-refresh.test.ts` pass here. See the advisory on development-bridge admission. |
| 3 | IdamBox LMS renders in `edbright` by default and in `bproton` when built with `IDAMBOX_LMS_THEME=bproton`, and a check proves both themes render. EdBright uses the system sans stack in place of Linotte (override: P5-01, ADR 0009). | ✓ PASSED (override, typeface wording only); theme behaviour ✓ VERIFIED | `next.config.ts` resolves `resolveLmsTheme(process.env.IDAMBOX_LMS_THEME)` once at build time and aliases both the theme CSS and the font module. `env.IDAMBOX_LMS_COMPILED_THEME` feeds `<html data-theme={compiledTheme()}>` in `src/app/layout.tsx`. `scripts/verify-theme-builds.mjs` builds both themes and starts servers with a swapped `IDAMBOX_LMS_THEME`, asserting the root theme does not change (line 224). `e2e/themes.spec.ts` asserts `data-theme`, the system stack for EdBright, and Plus Jakarta Sans / Instrument Serif for BProton. Gate lms-theme-builds exits 0. No Linotte reference exists except negative assertions. |
| 4 | A signed-in user sees navigation built from their LMS effective access, with Student menus only when they have an enrolment (UX only, D-25). They can open the dashboard, their profile (identity read-only), My Classes and a class's detail at mobile and desktop widths. | ✓ VERIFIED | `access-service.ts` reads `GET /v1/me/access?application=lms` and validates the response with a strict schema. `route-registry.ts` `navigationFor` keeps only registry entries whose Function `menuPath` and operation are both granted; no server string becomes a URL. `(protected)/layout.tsx` renders `AppShell` with that navigation. Membership: the backend route `GET /v1/lms/me/membership` (`apps/backend/src/lms/http/membership.ts`) is gated by the app-enabled, function-api and lms-record-scope policies and returns `studentClassIds.size > 0`. The LMS consumer fails closed (`hasStudentNavigation`). Under P5-09, Phase 5 publishes no Student-only destination, so no user sees a Student menu; the eligibility predicate `studentCapabilityEligible` is tested (`navigation.test.ts`, passed here) as the seam for Phase 6. Pages are Server Components: no `'use client'` in any page, data comes from `server-only` services through the typed client, and the only client components are the shell, drawer, account menu and state panels. The profile shows identity as a `<dl>` with no form or input, plus "Identity details are managed by Keycloak". Gate logs: shell-journey Student, Tutor-without-membership, Tutor-and-Student and no-enrolment journeys are ok at 1440 and 375, and `responsive.spec.ts` "every page fits, shows one h1" is ok. |
| 5 | The shell passes axe accessibility and responsive checks. | ✓ VERIFIED | `e2e/accessibility.spec.ts` uses `AxeBuilder.withTags(...)` with no `disableRules` or `exclude` anywhere in `apps/lms/e2e`. Gate `lms-e2e-oidc.log`: sign-in, dashboard, profile, classes, class detail, class unavailable, open account menu and drawer, and the keyboard checks are ok at desktop and mobile. `responsive.spec.ts` (320 px reflow, 200% zoom, resize, reduced motion, forced colours) is ok. Both themes ran: the EdBright run and the BProton rerun. |
| 6 | The five EdBright contrast pairs meet WCAG 2.2 AA under an approved token change, and the design-tokens fixture's expected EdBright failure list is empty. | ✓ VERIFIED | `packages/design-tokens/fixtures/theme.spec.ts:18-21` sets `knownConflicts = { bproton: [], edbright: [] }` and asserts `axe.violations` equals `[]`. Commit `82b6c52b` changes only EdBright definitions (`edbright.css`, 8 lines); `bproton.css` was last changed in Phase 2. An independent OKLCH-to-sRGB computation here gives: primary foreground/primary 4.89, success/success-bg 5.51, warning/warning-bg 5.55, destructive/destructive-bg 5.55 (all at least 4.5), and focus ring/background 5.05 (at least 3). Gate design-tokens-themes passes 4/4 (both themes, 375 and 1440). The built-theme pair check in `accessibility.spec.ts:86` is ok. |

**Score:** 6/6 truths verified (0 present but behaviour-unverified; 1 override, which covers the typeface wording only)

### Required artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/lms/package.json`, `tsconfig.json`, `components.json`, `vitest.config.ts`, `playwright.config.ts` | Scaffold on the CSRM configuration | ✓ VERIFIED | Pins confirmed. Port 3001. |
| `apps/lms/src/lib/auth/*`, `src/proxy.ts`, `src/app/api/auth/[...nextauth]/route.ts` | Keycloak through web-auth, refresh, development adapter | ✓ VERIFIED | Wired through the proxy and route. The only route handler is the Auth.js handler. |
| `apps/lms/next.config.ts`, `src/lib/theme/*`, `src/app/layout.tsx` | Build-time theme | ✓ VERIFIED | One resolution feeds the CSS alias, the font alias and the root attribute. |
| `apps/lms/src/features/access/*` | Effective-access navigation and membership | ✓ VERIFIED | Consumed by the protected layout. |
| `apps/lms/src/app/(protected)/{dashboard,profile,classes,classes/[classId]}/page.tsx` + `features/*` | RSC pages | ✓ VERIFIED | Server Components backed by real typed reads of `/v1/lms/classes`, `/v1/lms/classes/{classId}`, `/v1/lms/modules` and `/v1/lms/me/profile`. |
| `apps/lms/scripts/check-api-schema.mjs`, `src/lib/api/generated/schema.d.ts` | `api:generate` / `api:check` | ✓ VERIFIED | The generated file contains `/v1/lms/me/membership`, matching `docs/references/specification.json`. |
| `packages/design-tokens/edbright.css`, `fixtures/theme.spec.ts` | Contrast fix, empty failure list | ✓ VERIFIED | See truth 6. |
| `apps/backend/src/lms/http/membership.ts`, `routes/academic.ts` | Membership contract | ✓ VERIFIED | Policies chained; returns a self-only boolean. |

### Key link verification

| From | To | Via | Status |
|------|----|-----|--------|
| `(protected)/layout.tsx` | `GET /api/v1/me/access?application=lms` | `getShellAccess` → `createAccessService` → `createLmsServerClient` (`@idambox/strapi-client`) | WIRED |
| `getShellAccess` | `GET /api/v1/lms/me/membership` | `getMembership` | WIRED (a notice shows on failure; navigation stays fail-closed) |
| `AppShell` / `MobileNavigation` | `navigationFor(access)` | `navigation` prop | WIRED |
| `src/proxy.ts` | `@idambox/web-auth/proxy-refresh` | `refreshedRequest` | WIRED |
| `src/lib/api/server-client.ts` | session bearer token | `currentRequestCredentials` → `privateAccessToken` | WIRED (per request; no module state) |
| `next.config.ts` | `@idambox/design-tokens/{edbright,bproton}.css` | `@lms-theme.css` alias, imported in `layout.tsx` | WIRED |

### Data-flow trace (level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Dashboard | greeting and class preview | `me/access` displayName; `GET /v1/lms/classes?page=1&pageSize=6` | Yes (typed Strapi read, strict schema) | ✓ FLOWING |
| Profile | identity and learner fields | session + access displayName; `GET /v1/lms/me/profile` (a 404 means absent) | Yes | ✓ FLOWING |
| My Classes | class cards and pagination | `GET /v1/lms/classes` with validated page and pageSize | Yes | ✓ FLOWING |
| Class detail | class, description, safe meeting URL, modules | `GET /v1/lms/classes/{classId}`, `GET /v1/lms/modules?classId=` | Yes | ✓ FLOWING |

### Behavioural spot-checks (run here)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Gate evidence accepted | `node scripts/lms/verify-phase5-evidence.mjs` | `{"accepted": true, "blockers": []}`, exit 0 | ✓ PASS |
| Evidence validator controls | `node --test scripts/lms/verify-phase5-evidence.test.mjs` | 44/44 pass | ✓ PASS |
| Strict typecheck | `pnpm --dir apps/lms typecheck` | exit 0 | ✓ PASS |
| Lint + semantic styles | `pnpm --dir apps/lms lint` | exit 0; 0 violations (71 LMS files) | ✓ PASS |
| Auth, navigation, membership, theme, proxy-refresh units | `vitest run` on 5 targeted files | all pass | ✓ PASS |
| Development adapter units | `vitest run src/lib/auth/development-adapter.test.ts` | 5 pass, 2 fail (TMPDIR stub and symbolic links on Windows) | ? accepted host limitation |
| EdBright contrast | independent OKLCH ratio computation | 4.89 / 5.51 / 5.55 / 5.55 / focus 5.05 | ✓ PASS |

### Probe execution

There are no `scripts/*/tests/probe-*.sh` probes for this phase. The phase-declared validators, `verify-phase5-evidence.mjs` and its tests, were run above.

### Requirements coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| SHELL-01 | Next 16.3.6 / React 19.2.4, strict TS, shadcn, Vitest, Playwright | ✓ SATISFIED | Truth 1 |
| SHELL-02 | Keycloak sign-in through web-auth, refresh, development adapter | ✓ SATISFIED | Truth 2 (advisory on development bridge) |
| SHELL-03 | EdBright default, BProton by build variable, both checked | ✓ SATISFIED | Truth 3 (typeface per ADR 0009) |
| SHELL-04 | Navigation from LMS effective access, Student menus only with enrolment, mobile and desktop | ✓ SATISFIED | Truth 4 |
| SHELL-05 | `api:generate` / `api:check` stale detection | ✓ SATISFIED | Truth 1 |
| SHELL-06 | Dashboard, profile (read-only identity), My Classes, class detail as RSC | ✓ SATISFIED | Truth 4, data-flow table |
| SHELL-07 | axe and responsive checks | ✓ SATISFIED | Truth 5 |

No orphaned requirements: REQUIREMENTS.md maps exactly SHELL-01..07 to Phase 5.

### Anti-patterns found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (scan of `apps/lms/src`, `e2e`, `scripts`, `packages/design-tokens`, `scripts/lms/verify-phase5-*`) | none | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, placeholder | none | None found |
| `apps/lms/src/lib/auth/development-adapter.test.ts` | 28, 61 | Test is not portable to Windows (TMPDIR-only stub; `symlinkSync`) | ℹ️ Info | Accepted by operator ruling 2026-11-11 |
| `apps/lms/src/lib/theme/fonts.ts` | 6+ | BProton fonts loaded from `apps/csrm/app/fonts` by relative path | ℹ️ Info | Allowed by P5-16 (reuse the existing assets); couples LMS to CSRM's asset location |

### Human verification

None outstanding. The two checks that needed a person, live Keycloak sign-in (UAT test 3) and visual sign-off of both themes against the UI-SPEC (UAT test 10), were completed and passed by the operator in `05-UAT.md`, 10/10.

### Notes for later phases (not gaps)

1. **Development bridge admission (advisory).** The development adapter signs a user in, but the backend bridge binds callers to `csrm` (P1-22), so a development identity cannot reach LMS data on a real Strapi. Resolve this before, or together with, the planned post-phase default `LMS_DEV_IDENTITY=true`. Otherwise local development lands on "Access unavailable".
2. **Student-only navigation seam.** `studentCapabilityEligible` in `apps/lms/src/features/access/route-registry.ts` is tested but not yet called by `navigationFor`, because Phase 5 has no Student-only route (P5-09). Phase 6 (which lists D-25) must route its Student-only entries through it.
3. **Batch verifier drift.** STATE notes that `verify-phase5-contract-batch.mjs --approved` counts `05-UAT.md` as unlisted drift. This report adds `05-VERIFICATION.md`, which will be counted the same way unless the verifier is amended to exempt phase verification artefacts.

### Gaps summary

No gaps. All six roadmap success criteria and all seven SHELL requirements hold in the code, backed by test and gate evidence. Criterion 3's Linotte wording is covered by the already-authorized ADR 0009 typography amendment (P5-01). The two advisories do not block the phase goal.

---

_Verified: 2026-11-11_
_Verifier: gsd-verifier_
