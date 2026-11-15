---
phase: 07-tutor-journeys-and-ai-marking
plan: "03"
workstream: lms
status: complete
requirements: [TUT-02, TUT-04]
---

# Plan 07-03 execution summary

Implemented the three tasks of 07-03 only, without committing. Runtime acceptance remains pending the host checks below. No other plan was started; phase progress and requirement status were not advanced.

## Delivered

1. **Persisted review and explicit publication.** Publishing requires an acknowledged current draft, submitted essay, prompt context, complete valid tier selections and an exact persisted score, including zero. A separate scrollable read-only confirmation shows saved feedback/correction, rubric and score. Keep reviewing receives initial focus. The server action validates strict input, fresh session scope, non-owner Tutor detail, exact operation capability, expected revision and publication prerequisites before the existing typed Strapi transition. It checks admission again before and after transport and validates the acknowledgement. Confirmed publication displays the release timestamp and makes reviewed fields read-only; authorized Reset remains available. Suggestions remain optional and unavailable.
2. **Acknowledged reset and explicit conflicts.** Reset confirmation names the cleared reviewed/advisory/release state, submitted-essay retention and eventual discard of local marking. Keep marking receives initial focus; only the confirmed reset action has destructive emphasis. Local values remain until a validated response clears marking, score, suggestions and publication while retaining the same submitted essay/Student/homework. Save, publish, reset and comparison share one in-flight guard. Conflicts freeze mutation and require separate admitted comparison. Confirmed Use latest can accept a published/reset record; Reapply stays unsaved and is disabled after publication, reset, changed structure or lost scope. Repeated conflicts repeat this process. Uncertain transitions read detail instead of replaying a write; unreadable publication remains unconfirmed with Check publication status.
3. **Memory recovery and departure.** Ordinary document/shell links, supported cancellable browser Navigation events and best-effort beforeunload are guarded. Save marking and leave waits for the captured current draft acknowledgement and stops on failure or newer typing; explicit discard describes lost local feedback/correction/rubric. Access loss removes server essay/prompt/advisory/comparison state, disables writes and retains only the dirty local draft for read-only recovery, user-initiated copy and selectable clipboard fallback. An epoch prevents late responses from restoring protected content. Sign-in opens a fixed same-origin return in a separate tab. Fresh reauthorization can admit the new session scope into a separate comparison; local values are never automatically reapplied across that scope change. Confirmed discard is required to resume from the latest record. Transition acknowledgement and successful reconciliation reads invalidate authorized page data through the server action boundary.

## Exact changed paths

Every source/test edit is in files_modified:

- `apps/lms/src/features/marking/marking-service.ts`
- `apps/lms/src/features/marking/marking-actions.ts`
- `apps/lms/src/features/marking/marking-state.ts`
- `apps/lms/src/features/marking/marking-workspace.tsx`
- `apps/lms/src/features/marking/marking-state.test.ts`
- `apps/lms/src/features/marking/marking-workspace.test.tsx`
- `apps/lms/src/features/marking/marking-actions.test.ts`
- `apps/lms/e2e/tutor-marking.spec.ts`

Additional permitted artifact: `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-03-SUMMARY.md`.

No package installation, external service, source-checkout write, socket binding, browser invocation, commit or push. STATE.md, ROADMAP.md and REQUIREMENTS.md remain unchanged. The explicit single-plan/file restrictions override the generic phase workflow's dispatch, tracking writes and completion hooks; execution stayed inline.

## Changed/reached selection

| Paths | Selection reason |
| --- | --- |
| Changed marking service/actions/state/workspace and their three unit/component test files | Revision fences, exact operation admission, persisted zero, acknowledgement validation, serialization, ambiguity, conflict/reset, memory masking, copy, fresh session comparison, focus and departure. |
| `apps/lms/src/features/marking/marking-service.test.ts` | Unchanged counts regression in the modified service module. |
| `apps/lms/src/features/writing/released-feedback.test.ts`, `released-feedback-view.test.tsx` | Unchanged Student projection interpretation/view; absent pre-release marks and advisory exclusion remain fail-closed. |
| `apps/csrm/src/lib/api/transport/server-client.test.ts`, `server-client-oidc.test.ts` | Unchanged caller-token/private transport standing selection. |
| `apps/lms/src/features/access/access-service.ts`, `route-registry.ts`, `apps/lms/src/lib/auth/session-adapter.ts`, `apps/lms/src/lib/api/server-client.ts` | Existing fresh admission, scope, exact capability and typed private transport, reused unchanged. |
| `apps/lms/src/components/ui/alert-dialog.tsx`, `button.tsx`, `apps/lms/src/features/media/private-image.tsx` | Existing semantic controls, focus containment and protected prompt media, reused unchanged. |
| `apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx`, `apps/lms/src/app/(protected)/submissions/[submissionId]/page.tsx` | Unchanged composed Tutor and Student page paths reached by the new browser scenarios. |
| `apps/backend/src/lms/writing/transitions.ts`, `apps/backend/src/lms/scope/projection.ts` | Read-only confirmation of existing revision-bound publication/reset and owner-first release projections; no backend changes or commands. |

## Offline evidence

Final six-file selection:

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-actions.test.ts src/features/marking/marking-state.test.ts src/features/marking/marking-workspace.test.tsx src/features/marking/marking-service.test.ts src/features/writing/released-feedback.test.ts src/features/writing/released-feedback-view.test.tsx
```

**6 files passed; 159 passed, 0 failed, 0 skipped** (9.25 seconds). Covers the implemented lifecycle and unchanged release/count readers.

```sh
pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts
```

**2 files passed; 98 passed, 0 failed, 0 skipped** (6.97 seconds). These files were unchanged. Distinct selected total: **257 passing tests**; reruns are not added to this total.

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
```

Typecheck passed with exit 0. Lint passed with exit 0, no TypeScript diagnostics and 0 semantic-style violations across 686 scanned files. Lint includes TypeScript checking. Final timestamp-display verification is recorded below.

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-workspace.test.tsx
```

Final workspace rerun after adding the supplied release timestamp: **1 file passed; 25 passed, 0 failed, 0 skipped** (17.18 seconds).

Earlier failures and reruns are retained:

- `pnpm --dir apps/lms exec vitest run src/features/marking/marking-state.test.ts`: initial red gate **14 passed, 3 failed**, because publication/reset helpers were not implemented. Following implementation: **17 passed, 0 failed**.
- `pnpm --dir apps/lms exec vitest run src/features/marking/marking-workspace.test.tsx src/features/marking/marking-state.test.ts src/features/marking/marking-actions.test.ts`: **65 passed, 1 failed**. The pending-reset assertion queried background content hidden by the modal. It now checks the retained labelled field without requiring modal background accessibility.
- Initial LMS typecheck failed with two diagnostics: the controls reader could return a conflict outside its result type, and the existing Button has no destructive variant. Corrected by mapping that impossible reader conflict to malformed failure and using semantic destructive text/border on the existing outline Button. Later typecheck and lint passed.
- The six-file selection passed twice at **153 tests**, then at **157 tests** as scope recovery/departure coverage was added.
- The expanded six-file selection initially had **158 passed, 1 failed**: identical publication failure copy appeared in both status and alert. The test now scopes its assertion to the alert. The complete **159-test** rerun passed.
- LMS typecheck and lint were rerun during these changes and passed after the two diagnostics above were fixed. No skipped or zero-collection run is counted as success.

## Evidence limits and host pending

Browser scenarios were authored for normal/lost-response publish and reset, pending reset preserving local input, repeated conflict, safe departure failure, in-page expiry and Student HTML/RSC sentinels before publication and after reset. These are synthetic contract fixtures; they do not prove production Strapi authorization or atomic transitions. No browser command, including collection, was attempted here. Browser fixtures have not been independently typechecked in this run because the permitted commands were limited to offline Vitest and the LMS typecheck/lint scripts.

Every browser command below is **HOST-PENDING**, not executed and not accepted as a pass. Collect and run in both configured projects and both themes:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep 'publish|reset|conflict|expiry|departure' --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep 'publish|reset|conflict|expiry|departure'
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep 'publish|reset|conflict|expiry|departure' --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep 'publish|reset|conflict|expiry|departure'
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep 'publish|reset|conflict|expiry|departure'
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts
```

The last command is the unchanged Student release browser regression reached by this lifecycle. The unthemed Tutor command is the exact plan command. Host must reject zero collection or skips as runtime evidence. Verify 375×812/1440×900 layouts, 320px reflow, 200% zoom, long dialog scroll, keyboard/focus restoration, reduced motion and forced colours in both themes. Browser-managed history interception depends on support for cancellable Navigation events; other departures have best-effort beforeunload only. Reload/tab closure can lose the memory-only draft. Actual separate-tab session recovery, successful Save and leave/Leave without saving navigation and composed cache refresh need host runtime confirmation.

The plan's standing `pnpm --dir apps/csrm typecheck` was not run: this run explicitly permits only LMS typecheck/lint and offline Vitest selections. It remains host-pending. No backend, full application, performance or real-service suite ran. Production Student API/list/nested/RSC/stream/DOM release proof and actual database transition races remain host-owned evidence; the unchanged release unit selection and new fixture scenarios do not replace that proof. No additional plan was executed.

## Final verification

Final workspace rerun passed all 25 tests. Final LMS lint passed (exit 0; 0 TypeScript diagnostics; 0 semantic-style violations across 686 files). `git diff --check` passed. The tracked/untracked file-scope audit found exactly the eight allowed source/test paths plus this summary, with no paths outside the allowed list. All work remains uncommitted for orchestrator review; host verification and phase acceptance remain pending.

## Host verification and review (2026-11-13)

Run on the macOS host after review of the whole diff.

- Review fixes:
  - **Product fault:** the Navigation API departure guard treated the router's own same-page history updates as a departure. A dirty draft plus `revalidatePath` inside the `readMarking` comparison read opened the "Leave unsaved marking?" dialog over the comparison, so "Reapply my marking" could not be reached. The guard now ignores navigations whose destination is the current path and query, and the plain comparison read no longer revalidates the layout. Publish and reset still revalidate, to refresh queue counts.
  - The publication time showed as a raw ISO string. It now uses the shared UTC label (`submittedLabel`).
  - **Spec fixture fault:** the Student homework read in `tutor-marking.spec.ts` did not link the submission, so the Student page correctly refused it (fail closed). The fixture now returns the link for the Student actor only.
- First host run, before the fixes (EdBright): 6 failures, the three cases above in both projects.
- LMS marking unit tests: 256 passed (after the fixes). The wider selection (marking, released feedback, Student accessibility matrix): 442 passed, 0 failed. LMS typecheck and lint pass (0 semantic-style violations). CSRM typecheck passes; CSRM transport tests 98 passed.
- Browser, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, both projects (1440 and 375):
  - EdBright: `tutor-marking.spec.ts` 40 passed, 0 failed (after the fixes). `tutor-tests`, `shell-journey` and `scope-isolation` passed in the first run.
  - BProton: `tutor-marking`, `tutor-tests`, `shell-journey` and `scope-isolation` 98 passed, 0 failed, 0 skipped (after the fixes).
- Not run: backend suites (no backend path changed), CSRM E2E, performance spec, real-Strapi browser proof (owned by 07-17). This is fixture evidence only; TUT-02 and TUT-04 stay Pending until 07-17.
