# 08-02 Summary: public enrolment page (ENR-01)

**Completed:** 2026-11-15. No approval needed: the page uses the Phase 4 approved operations only (`docs/contract-gaps/lms-public-enrolment-api.md`).

## What landed
- `apps/lms/src/app/(public)/layout.tsx` and `(public)/enrol/page.tsx`: a public page outside the protected layout. `/enrol` was never a protected path, so the proxy needed no change; `/` keeps its D-23 behaviour.
- `apps/lms/src/lib/api/public-client.ts`: an anonymous client over `@idambox/strapi-client` that allows only `GET /v1/lms/public/campuses`, `GET /v1/lms/public/classes` and `POST /v1/lms/enrolments`, and strips `authorization`, `cookie` and `x-lms-dev-identity`. No package change was needed.
- `apps/lms/src/features/enrolment/`: schema (exactly the request's fields), service, form state and the client form; `(public)/enrol/actions.ts` server action.
- Sign-in page: an "Enrol here" link.
- Styles in `globals.css` on semantic tokens only (lint guard clean).

## Decision recorded
- **Class choice.** The approved request carries `campus` and no class field, and the approved record says "no class preference" is accepted. The page therefore asks for a campus and lists that campus's classes for information ("the centre places you in a class after reviewing your enrolment"). Letting visitors pick a class would be a content-type and contract change for the operator to decide; it is not proposed here.
- **No form reset.** React's automatic form reset after an action cleared the campus after a refused submit (found by the E2E). The form now dispatches the action itself, so every value stays as typed after any failure.

## Validation (targeted)
Change set: `apps/lms` only (pages, feature, client, styles, sign-in page, `e2e/enrol.spec.ts`).

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck`, `lint` (semantic styles guard) | clean, 0 violations |
| `vitest run src/features/enrolment` | 8/8 |
| `vitest related` for the changed files, plus `student-accessibility.test.ts` and `src/lib/auth` | 223/223 |
| `e2e/enrol.spec.ts`, EdBright, 1440 and 375 (`LMS_E2E_ENROL_FIXTURE=1`, loopback fixture) | 10/10 |
| `e2e/enrol.spec.ts`, BProton, 1440 and 375 | 10/10 |
| Sign-in cases of `accessibility`, `auth`, `responsive`, `themes` specs, each theme | 4 passed, 2 skipped per theme |

The spec covers: anonymous reads and submit (no `authorization` or development identity on any request, no app cookie), the exact request body, uniform confirmation without contact echo, field errors with focus on the first, values kept after 429 and 503, closed and unavailable states, axe WCAG 2.2 AA at both widths, no console errors, no horizontal scroll.

**Themes proof (rerun 2026-11-15, after the operator removed `apps/lms/.env`): FAILED, not caused by this plan.** `node apps/lms/scripts/verify-theme-builds.mjs` with `IDAMBOX_LMS_THEME=edbright` and `bproton` both stop in the first variant (`edbright-original`), at `themes.spec.ts:90` `expect(computed.faces).toEqual([])`: the page declares 82 KaTeX font faces (all `unloaded`, none downloaded). They come from `@import "@idambox/math-markdown/styles.css"` in `apps/lms/src/app/globals.css`, added in Phase 6 (`63d8a979`, 2026-11-12), after the proof last passed at the Phase 5 close (`40d4e4a8`); the proof had not run since. Because the run stops at that assertion, the later sign-in geometry, focus and semantics checks did not run, and the BProton variants were not reached: the sign-in change in this plan is **not yet verified by the theme proof** (it is covered by the accessibility, auth and responsive sign-in cases above).
**Not run here:** a real-Strapi submit (the plan's real-backend case). Phase 4's `lms-endpoints-enrolment.integration` already proves the backend write; 08-11 re-checks the full journey live. No backend, package or CSRM file changed, so none of their tests run.

## Theme proof fix (2026-11-15, operator request)
The first rerun failed for two reasons that both predate Phase 8 (the proof had not run since the Phase 5 close, `40d4e4a8`):
1. **KaTeX font faces on every page.** `globals.css` imported `@idambox/math-markdown/styles.css` (Phase 6, `63d8a979`), so every page declared 82 KaTeX faces, and the EdBright build without Linotte failed `themes.spec.ts:90`. The import moved to `apps/lms/src/features/content/safe-math.tsx`, the one component every math renderer uses, so the stylesheet and its faces load only on pages that render math.
2. **Logo resizing wrote into the build output.** The BProton sign-in logo (`components/shell/brand-lockup.tsx`, from `89f5a32e`) went through the image optimiser, which wrote a resized copy into the build's cache at run time, so the runner's final output check refused the BProton manifest. The 20px static mark is now `unoptimized`.

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck`, `lint` | clean, 0 violations |
| `vitest related` for `safe-math.tsx` and `globals.css` | 55/55 |
| Math pages, EdBright (`writing`, `practice`, `online-test-player`, `online-test-result`, `tutor-marking`, `tutor-tests` specs; `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`), 1440 and 375 | 328 passed, 0 failed, 0 skipped (includes `writing.spec.ts` asserting KaTeX_Main loads on a math page) |
| Same specs, BProton (built with the logo change) | 328 passed, 0 failed, 0 skipped |
| `node apps/lms/scripts/verify-theme-builds.mjs` (builds and proves both themes, original and changed) | exit 0; sign-in case 2/2 in each of the four builds; 8 skipped per build are the runner's required Phase 5 pending cells |
