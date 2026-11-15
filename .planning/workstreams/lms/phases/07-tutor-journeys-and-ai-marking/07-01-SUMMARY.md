---
phase: 07-tutor-journeys-and-ai-marking
plan: "01"
subsystem: lms-marking
status: complete
requirements-completed: []
requirements-addressed: [TUT-01]
actuals:
  tokens: 7270
  tasks: 2
  tasks-attempted: 3
  commits: 0
tech-stack:
  added: []
  patterns: [request-owned typed reads, strict aggregate validation, protected return validation]
provides:
  - Protected direct Marking route with scoped submission counts
  - Strict marking returns and session refresh protection
pending:
  - TUT-01 stays Pending until the approved queue (07-08, 07-09)
completed: 2026-11-13
---

# 07-01 execution summary

The direct `/marking` route now reads caller-bound full aggregates from the existing count operation. The navigation task is blocked by an out-of-scope shell dependency, so this plan and TUT-01 are **not complete**. No other plan was started by this execution.

## Task outcomes

| Task | Outcome | Evidence and limit |
| --- | --- | --- |
| 1: Typed count tracer | Implementation complete; host runtime acceptance pending | Strict generated-compatible schema requires all three safe non-negative integer totals and submitted = unreleased + released. Exact Function plus count operation admission; no Student membership predicate. Request-owned memoisation and private/no-store typed transport. RSC labels full Submitted / Awaiting publish / Published values, distinguishes zero from refusal/failure, and streams an independent count loading state. Queue remains explicitly unavailable without calling the mixed list. Six synthetic OIDC fixture cases authored; browser execution and collection not run. |
| 2: Navigation | Partial, blocked | Operation-specific count/detail/save constants and bounded workspace current-route matching implemented. Marking stays in the future seam; no link is published. Shell limitation below prevents safely completing this task within the allowed files. Existing Student navigation is preserved. |
| 3: Returns and refresh | Complete in permitted local checks | `/marking` and descendants are protected. Safe returns accept opaque 24-character lowercase alphanumeric detail IDs and unique page 1–9999 / pageSize 1–100 / classId. Unknown/repeated keys, hashes, unsafe paths and prototype keys refuse. Existing `/tests` protection and refresh behavior pass. |

## Changed files

Only these eleven plan-listed product/test files and this summary were written by this execution:

- `apps/lms/src/features/marking/marking-schema.ts`
- `apps/lms/src/features/marking/marking-service.ts`
- `apps/lms/src/features/marking/marking-service.test.ts`
- `apps/lms/src/app/(protected)/marking/page.tsx`
- `apps/lms/e2e/tutor-marking.spec.ts`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/proxy-refresh.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/lib/auth/proxy-refresh.test.ts`

## Reached files and selection reasons

- Existing LMS shell access, typed server client, aggregate result handling and navigation: selected count-service and navigation units prove caller credentials, scope, full aggregates, explicit capability and preserved Student menus.
- Existing LMS return validation, proxy and session handling: selected auth and proxy-refresh units prove strict return intent and refresh-before-render behavior, including unchanged Student/test routes.
- `apps/lms/src/components/shell/mobile-navigation.tsx`: inspected because navigation typecheck reached its fixed icon lookup. **Not edited.** The same NavigationLinks renders desktop and mobile shell links.
- Existing backend `apps/backend/src/lms/writing/feedback-jobs.ts`: read-only inspection confirms the three full scoped aggregates and their arithmetic. No backend, shared contract, generated client, package or provider changes belong to this execution; no backend/performance rerun selected.
- Unchanged CSRM caller-token/private transport: selected both transport unit files plus whole-application typecheck as the plan's standing gate. No CSRM source/tests edited.

## Verification

Latest results, without adding repeated runs together:

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/marking/marking-service.test.ts src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/lib/auth/proxy-refresh.test.ts` | **4 files, 112 tests passed**, 0 failed, 0 skipped; 2.14 s |
| `pnpm --dir apps/lms typecheck` | Pass, exit 0 on final rerun |
| `pnpm --dir apps/lms lint` | Pass, exit 0 on final rerun; semantic scanner 678 files (165 LMS), 0 violations |
| `pnpm --dir apps/csrm typecheck` | Pass, exit 0; route type generation and tsc |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | **2 files, 98 tests passed**, 0 failed, 0 skipped; 5.96 s |
| `pnpm --dir apps/lms exec tsc --noEmit --target ES2022 --module commonjs --moduleResolution node --esModuleInterop --skipLibCheck --strict e2e/tutor-marking.spec.ts` | Pass, exit 0; compilation only, no browser or HTTP execution |
| `node scripts/lms/check-semantic-styles.mjs` | Pass, 0 violations |
| Python standard-library JSON parsing of specification.json, LMS package.json and tsconfig.json | 3 existing files valid; no JSON files changed by this execution |
| `git diff --check` | Pass |

Initial count test RED: suite import failed before the service existed, 0 collected tests; not a passing test result. Initial auth/proxy RED: 5 failed, 50 passed. Subsequent return validation exposed the prototype-key case, which was fixed with explicit allowed-key validation. Final selected suite above is green. Navigation coverage was added alongside implementation rather than as a separate recorded RED run. No gate commits were made because commits were prohibited.

Initial typecheck/lint caught a missing displayName in this execution's synthetic unit fixture; corrected. Publishing the Marking route also exposed the shell icon dependency, handled by withholding the link. Later runs encountered unfinished files from the concurrent plan (missing feedback modules/fixture import); those files were not edited here. Final whole-app typecheck and lint passed after those external edits settled.

## Deviations and blocking dependency

1. **Task 2 cannot be completed within the allowlist.** `NavigationLinks` indexes a closed `icons` object by `entry.href` and unconditionally renders the result. Adding `/marking` caused TS7053; at runtime the icon would be undefined for every admitted Tutor. The necessary file, `apps/lms/src/components/shell/mobile-navigation.tsx`, is not listed by 07-01. No type suppression, incorrect href, prototype mutation or out-of-scope edit was used. Fail-closed choice: keep navigation unpublished while the protected direct route works. The synthetic journey explicitly asserts that temporary absence; it does not claim completion of the planned navigation journey. Follow-up needs the shell icon mapping extended, then the planned routeRegistry entry and positive navigation assertions restored.
2. The route accepts only the existing count endpoint's optional bounded `classId`; Strapi decides whether it is currently tutored. No class list/selector was invented from incomplete metadata. Default is all tutored classes. Page/pageSize are validated return intent only; they do not enable an unapproved queue read and are rejected by the count route query.
3. Execution was inline and restricted to this single plan. Phase-wide hooks, review artifacts, state/progress updates, commits, pushes, installs and transition work were omitted under the explicit run conditions. This summary records partial status rather than treating missing navigation or pending runtime evidence as completion.
4. Theme/accessibility runtime evidence remains pending. Semantic classes and responsive count layout use the existing themes; no claim of visual verification is made.

## Not run here

The sandbox cannot bind sockets or reach the network. **0 Playwright tests executed, 0 collected by Playwright, 0 Strapi/HTTP tests executed.** Six fixture test cases are authored (three individually defined plus three failure variants); their collection and pass counts require the host.

Run on the host, first collect, then execute in each theme and both configured projects:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep counts --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep counts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep counts --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep counts
```

These are local OIDC protocol/API stand-in journeys through the actual protected RSC and typed transport, **not real backend evidence**. Host review must also check loading, expiry, keyboard access, both theme layouts, 320px reflow and 200% zoom. Restore a positive Tutor Marking navigation assertion after the blocked shell dependency is resolved. No real provider, Vimeo, Resend, S3, source-submission data or source checkout writes were used.

## Handoff

No STATE.md, ROADMAP.md or REQUIREMENTS.md updates; no commits or pushes. Existing concurrent-plan files were left alone. Keep 07-01 partial until task 2 and host acceptance are satisfied. Requirement TUT-01 also depends on later approved queue work and is not marked complete here.

## Orchestrator review and host verification (2026-11-13)

Review closed Task 2 and fixed one product fault:

- **Navigation (Task 2):** Marking is now a published registry entry (`/marking`, between My Classes and Homework) gated by the explicit `Marking:Marking` Function plus the counts operation, with no Student-membership condition. The shell icon map gained `ClipboardCheck` for `/marking` (`apps/lms/src/components/shell/mobile-navigation.tsx`, one line outside the plan's file list, taken by the orchestrator). The unit test now asserts publication for a Tutor and absence without the operation or Function; the E2E asserts a current-page Marking link for the Tutor and none for a Student.
- **Fault fixed:** the page rendered its queue section and heading for a caller without the Marking capability (only the counts region refused). The page now checks `getShellAccess()` and `hasCapability(..., markingCapability)` first and renders only the refusal. Strapi still decides every read; this is presentation, not authorization (D-25). The Student E2E case asserts the queue heading is absent.

Host results (macOS), `apps/lms/next-env.d.ts` saved and restored around the runs:

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` | pass |
| `vitest run src/features/marking src/features/access src/lib/auth` | 9 files, 270 passed |
| OIDC journey fixture, `e2e/tutor-marking.spec.ts e2e/shell-journey.spec.ts`, EdBright | 20 passed |
| same, BProton | 20 passed |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1`, `e2e/shell.spec.ts` (icon map reached) | 67 passed, 1 skipped (baseline) |

Standing gate selection: no backend, shared package, contract or CSRM file changed, so no backend or CSRM tests run beyond the executor's unchanged CSRM transport units and typecheck. These are fixture stand-in journeys; the real-Strapi Tutor journey belongs to 07-17. Not checked here: 320px reflow and 200% zoom by hand (07-17 accessibility matrix).
