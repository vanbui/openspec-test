---
phase: 06-student-journeys
plan: "02"
requirements: ["STU-02"]
status: browser-verification-pending
date: 2026-11-12
---

# 06-02 — Acknowledged writing drafts and confirmed submission

Implementation is in the working tree for review. Browser verification remains pending; this is not a claim that every plan acceptance gate passed. Only 06-02 was executed. No commits, history changes, tracking-checkbox updates, or work on 06-03 were made.

## Behaviour

- Opening homework or an own draft performs reads only. A homework with no submissions offers the labelled, vertically resizable plain-text editor (256px minimum); existing own submissions remain explicit links. Prompt and editor form two columns on desktop and stack on mobile. Missing essential prompt text/media blocks editing/submission.
- First explicit Save draft creates; acknowledged subsequent saves retain the returned id and update only `submissionText`. Text is limited to 100,000 characters on both sides; the advisory word count has no invented minimum. Blank drafts are allowed; blank submission is refused.
- Local revision and accepted revision are separate. Editing during save preserves newer text and cannot produce “Draft saved” from an older acknowledgment. An immediate in-memory lock prevents overlapping saves, duplicate creates and repeated confirmations. Failure retains text and offers Retry draft save; no persistent browser essay copy is written. Unacknowledged text receives a best-effort unload warning.
- An uncertain create cannot automatically create again. Recovery uses a fresh scoped homework read and requires an explicit candidate choice, even for one candidate. Multiple candidates are not treated as unique. Selecting a draft retains the current local text; the following explicit save updates that selected own draft. No candidates means reload/check homework, rather than another blind create.
- Submit writing opens the local Radix AlertDialog with Keep writing/Submit writing. Confirmation freezes editing, awaits the exact current save acknowledgment, then invokes only the dedicated submit operation with an empty data object. Failed flush prevents submission. Lost submit/update responses are reconciled against a fresh own record; only the exact text and expected persisted state establish success. Already-submitted matching text is accepted without another transition. Submitted writing is read-only, with its supplied timestamp and an unreleased-feedback notice.
- Every action validates strict input, current session, Student membership, homework capability, operation admission and editor/session binding. Submission ids must appear in the fresh own-homework projection; detail identity and parent must match. Combined-role Tutor visibility does not authorize restoring another student's writing. Strapi remains the authoritative record/mutation boundary, reached exclusively through the typed client and current credentials, with no-store requests.
- Editor scope binds the authenticated subject and session-cookie generation; display names do not establish identity. A changed scope clears local text and blocks further writes. An expired mutation uses the existing safe action reload path when available, otherwise sign-in; it never replays a mutation. Expiry clears local text before full navigation so the unload warning cannot prevent reauthentication.

## Changed files

All paths below are relative to the repository root.

| Files | Purpose |
| --- | --- |
| `apps/lms/src/features/writing/editor-state.ts`, `editor-state.test.ts` | Strict draft inputs, counts and revision-aware acknowledgment proof |
| `apps/lms/src/features/writing/submission-service.ts` | Server-only typed reads/mutations, own-record proof, session binding and reconciliation |
| `apps/lms/src/features/writing/writing-actions.ts`, `writing-actions.test.ts` | Validated save/submit entry points and boundary tests, including foreign/combined-role and session cases |
| `apps/lms/src/features/writing/submit-state.ts`, `submit-state.test.ts` | Save-before-submit ordering and refusal after failed/stale acknowledgment |
| `apps/lms/src/features/writing/writing-editor.tsx`, `writing-editor.test.tsx` | Editor, confirmation, serialized writes, recovery selection, failure retention and read-only completion |
| `apps/lms/src/components/ui/alert-dialog.tsx` | Local shadcn-style primitive using installed Radix, semantic tokens and trigger focus restoration |
| `apps/lms/src/app/(protected)/homework/[homeworkId]/page.tsx` | Server-authorized new editor alongside existing prompt/criteria/links |
| `apps/lms/src/app/(protected)/submissions/[submissionId]/page.tsx` | Reauthorized own-draft restoration and submitted text |
| `apps/lms/e2e/fixtures.ts`, `student-fixtures.ts` | Opt-in signed-token journey fixture request-body access and stateful scoped writing operations/failures |
| `apps/lms/e2e/writing.spec.ts`, `writing-submit.spec.ts` | Draft and submit browser journeys, including persistence, uncertain outcomes, expiry, revocation and read-only revisit |
| `.planning/workstreams/lms/phases/06-student-journeys/06-02-SUMMARY.md` | This execution record |

## Verification

Run from the repository root. Validation commands used the installed dependencies with:

```sh
export pnpm_config_verify_deps_before_run=false
export pnpm_config_update_notifier=false
```

These settings disable automatic dependency installation/checking and update notifications; they change no project configuration or dependency version.

| Actual command / selection | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts` | 35 passed, 2 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/submit-state.test.ts src/features/writing/writing-actions.test.ts` | 39 passed, 2 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts src/features/writing/submit-state.test.ts` | 42 passed, 3 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts src/features/writing/submit-state.test.ts src/features/writing/writing-editor.test.tsx src/features/writing/writing-service.test.ts src/features/writing/writing-schema.test.ts src/features/writing/writing-view.test.tsx` | 94 passed, 7 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/writing-editor.test.tsx` | Final dialog-trigger/focus change: 8 passed, 1 file; 0 failed/skipped |
| `pnpm --dir apps/lms typecheck` | Exit 0, no diagnostics |
| `pnpm --dir apps/lms lint` | Exit 0; 597 files scanned (84 LMS / 513 CSRM), 0 semantic-style violations |
| `pnpm --dir apps/csrm typecheck` | Exit 0; route generation and TypeScript passed |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json --incremental false` | Exit 0, no diagnostics; includes the browser specs |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/writing-submit.spec.ts --list` | Exit 0; 62 cases collected in 2 files: writing 46, submit 16, across desktop/mobile. Collection only; 0 browser cases executed |
| `git -c core.whitespace=cr-at-eol diff --check` | Exit 0; preserves the existing fixture file's CRLF convention |

Counts overlap between selections and must not be summed. The final dialog-trigger change was followed by its rendered tests and both LMS/E2E typechecks and lint. CSRM source and shared code did not change after its passing check.

## Not run here

The sandbox cannot bind local sockets. No browser/server startup was attempted in this run. Execute the following commands serially on a socket-capable host, from the repository root, using the validation environment above. The existing configuration builds each selected theme into its repository-owned `.tmp/e2e-<theme>` directory. Save and restore `apps/lms/next-env.d.ts` around these commands if Next rewrites its generated type reference.

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-submit.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-submit.spec.ts
```

Task 2's exact filtered command is also unrun:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep 'draft|editor'
```

Both-theme runtime behaviour, browser accessibility/focus/reflow, and the real-server admission/release gate remain unverified here. The deterministic journey fixture is not proof of actual Strapi admission or release. No full LMS/backend/CSRM suite, blanket CSRM browser run, production build or measured-performance run was selected or run; this application-only diff changes no backend route, shared contract, grant or measured shared path.

## Deviations and limits

- Server-only mutation/loading logic lives in the additional `submission-service.ts`, rather than expanding the discovery-only `writing-service.ts`. It reuses the existing validated homework service. Additional rendered-editor tests exercise the asynchronous UI behaviours the pure state tests cannot prove.
- Recovery deliberately uses bounded own-submission references from the known homework instead of scanning the general submission list, which can also contain Tutor-visible records. It always asks for an explicit candidate choice; it does not infer uniqueness or create again when evidence is missing. Concurrent tabs can overwrite an own draft because the API offers no revision precondition; exact-text acknowledgment and submit readback refuse to claim a mismatching result.
- Session-cookie renewal conservatively invalidates the editor scope. A reload may be needed after renewal, and unsaved text is not promised to survive session changes, navigation or reload. Best-effort unload warnings cannot cover all client navigation or browser shutdown cases.
- Required prompt images remain blocked until the separate planned private-media delivery work; no image route or feedback-release implementation was added here.
- Tests were added and exercised during implementation, but no strict test-first red/green sequence or commit evidence is claimed. Early check failures (test query typing and pnpm's automatic dependency check) were corrected before the final successful runs. The initial plain pnpm invocation attempted an automatic registry metadata/dependency check and stopped without installing or changing dependencies; subsequent commands disabled that behaviour. No intentional network research, dependency addition or source-reference write occurred.
- Browser execution is deferred under the run constraint. STU-02 acceptance remains pending that evidence. ROADMAP.md, REQUIREMENTS.md and STATE.md are unchanged. Plan 06-03 was not started.

## Orchestrator verification (2026-11-12, macOS host)

The browser commands under "Not run here" were run on the host, serially, with no other dev server running. `apps/lms/next-env.d.ts` was saved and restored around each run.

| Check | Result |
| --- | --- |
| `e2e/writing.spec.ts`, edbright, OIDC journey fixture | first run 46 passed, 0 failed |
| `e2e/writing-submit.spec.ts`, edbright | first run 14 passed / **2 failed**; repeated three times, 42 passed / **6 failed** across three tests; after the fix below, repeated three times **48 passed, 0 failed** |
| `e2e/writing.spec.ts`, bproton | first run 46 passed, 0 failed |
| `e2e/writing-submit.spec.ts`, bproton | first run 16 passed, 0 failed |
| Final code, both specs together, edbright | **62 passed, 0 failed, 0 skipped** (desktop 1440 and mobile 375, axe included) |
| Final code, both specs together, bproton | **62 passed, 0 failed, 0 skipped** |
| Writing unit tests, LMS typecheck, LMS lint (0 style violations), CSRM typecheck | 94 passed; all clean on the final code |

Changes made in review:

1. **Editor input before it is interactive.** Text typed into the server-rendered textarea before the editor became interactive could be merged with the loaded draft ("Latest confirmed writing.An acknowledged draft."), and an early button press was lost. The textarea and both actions now stay disabled until the editor is interactive. This was the cause of the intermittent `writing-submit.spec.ts` failures.
2. The Retry draft save label follows an explicit failed-save state rather than matching message text.
3. The submitted time is shown formatted in UTC, as due dates are, not as a raw timestamp.
4. A homework page without an editor keeps the full-width layout; the editor and submitted panels align to the top of their column, and the submitted text sits in a bordered panel.

Screenshots of the new-draft editor, the confirmation dialog and the submitted view were taken at 375 and 1440 in both themes and reviewed (git-ignored, `apps/lms/.tmp/06-02/shots-*`).

Remaining limits:

- After submitting on the submission page, the list beside the editor still reads "View draft 1" until the page is reloaded; the editor panel itself shows Submitted. Left for 06-03, which reworks the submitted view.
- The browser evidence uses the deterministic journey fixture. Admission and record scope against a running Strapi are not proven by this plan. STU-02 stays Pending until that proof and the prompt-image path (06-08) land.
- Backend tests, CSRM unit and E2E tests, performance specs and full suites were not run: the change set is `apps/lms` only (CSRM typecheck passed).

Delegated token use for this plan: 2.69M input (2.59M cached), 32K output.
