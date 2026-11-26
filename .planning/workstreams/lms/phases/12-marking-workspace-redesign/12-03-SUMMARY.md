# 12-03 Summary: desktop workspace and single action bar

Completed only plan 12-03 under `12-CONTEXT.md` and `12-UI-SPEC.md`. Below 1280px remains a single-column stack. Plan 12-04 tabs, RadioGroup conversion and growing editors are not included. Phase 12 is not marked complete.

## Implementation and decisions

- `marking-workspace.tsx` supplies `workspaceStatus` and `publishBlockingReason` with current coordinator inputs. JSX does not calculate publication readiness. Detailed failures use `FailureNotice`, separate from the concise live status. Existing save, mutation, reconciliation, departure, polling, epoch and sequence ownership remains in the coordinator; `mutate()` retains its independent readiness/capability recheck.
- `marking-header.tsx` places the unchanged full-navigation `/marking` anchor in PageHeader's breadcrumb slot, with the departure/beforeunload source comment. Student and acknowledged publication timestamp use DescriptionList. The introductory warning paragraph and duplicate publication metadata line are removed.
- `marking-workspace-layout.tsx` measures the single persistent bar with ResizeObserver and exposes its height through a workspace-local property. Its flex layout reserves the viewport remainder; workspace content and focus targets reserve measured bottom clearance. No breakpoint listener, duplicate content tree, new persistence owner or new dependency is introduced.
- Workspace-scoped CSS supplies the 2:3 start-aligned desktop grid, 24px outer gap, equal Feedback/suggestions tracks with 16px gap, and full-width Correction/Rubric. The essay stays natural height when short and uses bounded, labelled, keyboard-accessible scrolling when long, below the topbar plus 16px and above bar clearance. The marking form uses document scrolling. Desktop suggestion panel padding is removed locally so its heading starts beside Feedback.
- Suggestions occupy a presentation slot inside the single real form. All existing suggestion Buttons default to `type="button"`; none becomes an implicit submit control. Their handlers, lifecycle and advisory ownership are unchanged.
- `marking-action-bar.tsx` is the only workspace footer/action set. Save is an external outline submit button associated through `form="reviewed-marking-form"`, with visible Save and accessible Save marking. Reset is a separated ghost button with visible Reset and accessible Reset marking. Busy labels retain task-specific accessible names. Review and publish is the bar's only filled primary action, remains focusable when blocked, exposes its visible reason via `aria-describedby`, and returns early before invoking its callback. The coordinator rechecks the selector before opening review.
- The bar is an explicitly labelled region within its footer, rather than a page-level contentinfo landmark inside the main landmark. Its opaque semantic surface, safe-area padding, wrapping controls, minimum target height and reduced-motion rules are scoped to this workspace. Shared theme definitions are unchanged.
- The exact unsaved warning appears only in the bar during dirty/save-in-flight states, including after a late acknowledgement that leaves newer typing unsaved. Recovery replaces protected content and retains one bar with unavailable controls and a visible reason, without protected metadata.

## Every changed existing test expectation

All paths in this section are relative to `apps/lms/`. Existing value, score, sequence, call-count and release assertions are retained.

| File / test or helper | Changed expectation and reason |
| --- | --- |
| `src/features/marking/marking-workspace.test.tsx`: `serializes save, keeps mounted focused editor and later typing, then sends the acknowledged revision` | `Editing — changes not saved` becomes `Not published · Changes not saved`; `Marking saved` becomes `Not published · Marking saved`. These are selector copy for dirty and saved incomplete work. Added warning persistence/removal assertions; the existing busy Save disabled, editor identity/focus/value and revision assertions remain. |
| Same file: `derives an exact zero score and saves it without an arbitrary score input` | `Marking saved` becomes `Ready to review and publish`, because an acknowledged complete zero with capability is ready. Exact zero and save payload assertions remain. |
| Same file: both `retains drafts on $status and compares without overwriting` cases | Dirty status becomes `Not published · Changes not saved`. Conflict/unavailable values and write counts remain unchanged. |
| Same file: `reconciles an uncertain acknowledgement to the sent snapshot while preserving later typing` | Dirty status becomes `Not published · Changes not saved`; later typing and single-write assertions remain unchanged. |
| Same file: `requests explicitly, polls the safe status, confirms completion and adopts locally without saving` | Dirty status becomes `Not published · Changes not saved`. Suggestion lifecycle copy, request/poll counts, local adoption/Undo, and zero save/publish calls remain unchanged. |
| Same file: `reviewPublish` helper | The wait for native enabled becomes a wait for `aria-disabled="false"`. A natively enabled button may still be publication-blocked, so the helper must wait for the actual admission signal before opening review. |
| Same file: `requires a separate persisted review, accepts zero, serializes publish and makes released fields read-only` | Post-publication native disabled assertion becomes `aria-disabled="true"` plus attempted activation opening no dialog and making no additional publication call through `expectBlockedPublish`. All saved-snapshot, zero, explicit confirmation, duplicate-flight and revision assertions remain. |
| Same file: `blocks publishing dirty and incomplete drafts` | Native disabled becomes the same guarded activation assertion. The visible reason gains the contracted final full stop: `Save marking before publishing.` Existing zero publication-call assertion remains; a separate new case covers an acknowledged incomplete rubric. |
| Same file: `keeps publication unconfirmed when reread fails and only allows another status check` | Native disabled becomes the same guarded activation assertion, preserving the existing publication call count rather than incorrectly expecting zero after the first uncertain attempt. Read-only reconciliation and no replay assertions remain. |
| Same file: `retains unsaved values until reset acknowledgement, then clears marking and keeps the submitted essay` | `form button[type=submit]` becomes Save captured by role/name before opening reset review. The same button must remain disabled during reset. Capturing before opening preserves the assertion while the modal hides background controls from accessible queries. All acknowledgement, clearing, essay and reset-count assertions remain. |
| `e2e/tutor-marking.spec.ts`: `manual: save reviewed text and zero tier through the protected page with long reading content` | Exact `Marking saved` becomes exact `Ready to review and publish` for acknowledged complete zero. Payload, no suggestion request and accessibility assertions remain. |
| Same file: `manual: pending acknowledgement preserves later typing and permits only one mutation` | Dirty status becomes `Not published · Changes not saved`; later typing, sent snapshot and single mutation remain. |
| Same file: `manual: failed save retains text and requires comparison before retry` | Exact `Marking saved` becomes exact `Not published · Marking saved` for saved incomplete feedback after explicit comparison/reapply. Failure and retained-text assertions remain. |
| Same file: `saveComplete` helper | Exact `Marking saved` becomes exact `Ready to review and publish` after acknowledged complete zero. All callers retain their confirmation and release checks. |
| Same file: both `publish and reset: ${outcome} response uses acknowledged zero and no duplicate transition` cases | Native disabled after publication becomes `aria-disabled="true"`, attempted activation, no dialog, and unchanged publication request count. Existing one publish/one reset, read-only, reset acknowledgement and retained essay checks remain. |
| Same file: `suggestion: explicit request polls safe status, then adopt locally with confirmation and undo, saving only on Save marking` | Dirty status becomes `Not published · Changes not saved`; post-save `Marking saved` becomes exact `Ready to review and publish` because adopted complete rubric selections and saved score are acknowledged. Existing zero writes before Save, single write afterwards, rubric payload, unreleased state and one request remain. |
| Same file: `suggestion: unavailable request keeps manual marking usable and creates nothing` | `Marking saved` becomes exact `Not published · Marking saved` for incomplete manual feedback. Suggestion unavailability still does not block Save or create a job. |
| `e2e/tutor-accessibility.spec.ts`: workspace accessibility journey | No existing expectation was replaced or removed. Added one labelled bar, short visible Save/Reset labels with task-specific accessible names, matching visible reason association, keyboard Enter/Space blocked activation, no dialog and no publication requests at every existing width. Existing axe, reflow, rubric keyboard, replacement and value assertions remain. |

Additional workspace assertions verify the header anchor's location/href and restored departure focus, and the unavailable bar after both expired/refused access. These strengthen existing tests without replacing expectations.

## Added coverage and protected assertions

- New `marking-action-bar.test.tsx`: one bar/three actions; short labels and task-specific names; real external form association and one submit; focusable, visibly described blocked publication with pointer, Enter, Space and programmatic activation invoking no callback.
- Six new workspace cases cover those four blocked activation modes with no dialog and zero save/publish/reset calls, an acknowledged incomplete rubric, and a queued draft edit after review opens being rejected by `mutate()` while the review still displays the acknowledged snapshot.
- Release assertions R remain: incomplete saves, exact complete zero, persisted-snapshot review and explicit confirmation, duplicate flights/revisions, ambiguous publish/reset reads without replay, late acknowledgements after access loss, reset retaining the essay, and existing Student HTML/RSC release-gate assertions. The browser release-gate assertions remain in their original test; they were not executed here.
- Advisory assertions A remain: explicit requests, status-only initial reads, unchanged values/score/release on lifecycle activity, completed-current-job validation, local-only adoption and sequence-limited Undo, poller/epoch protection and manual marking during suggestion unavailability. `feedback-controls.test.tsx`, `marking-state.test.ts` and `feedback-state.test.ts` were not edited.

## Validation and execution boundary

Every pnpm invocation used `pnpm_config_verify_deps_before_run=false`.

| Required gate | Result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | PASS |
| `pnpm --dir apps/lms lint` | PASS; zero semantic-style violations |
| `pnpm --dir apps/lms exec vitest run src/features/marking src/components/ui/tabs.test.tsx` | PASS; 14 files, 474 tests |

Final checks ran after implementation and test additions. A subsequent edit only restored a comment's arrow encoding. UTF-8 status/action expectations were corrected during implementation without changing the underlying assertions.

No Playwright run, build, browser geometry inspection or screenshot capture was performed. The orchestrator owns browser gate B, including both themes, desktop geometry and release evidence. No browser acceptance is claimed here. No dependency or lockfile edits, repository-history operations, commits, STATE/ROADMAP updates or workstream switching were performed.

## Orchestrator review and browser gate (2026-11-26)

Fixes after review:
- The action bar was `<footer role="region">`, an axe `aria-allowed-role` violation that failed ten browser cases in both themes. It is now a labelled `<section>` (same region role and name).
- `tutor-marking.spec.ts` "publish and reset": Playwright refuses to `click()` an `aria-disabled` control, so the blocked-activation check dispatches the click event; the assertions (no dialog, no extra publish request) are unchanged.
- Blocked Review and publish looked identical to the available primary action. It now uses a neutral surface, border and foreground text while blocked (still focusable and legible, no opacity).
- The status line always showed a check icon, including for "Changes not saved". The decorative icon now follows the status (spinner while busy, alert when unsaved or failed, dashed circle before any save, check when saved, ready or published).
- Files written with CRLF line endings were normalised to LF.

Browser gate B (isolated OIDC journey fixture, desktop and mobile projects, `tutor-marking.spec.ts` + `tutor-accessibility.spec.ts`): EdBright 74 passed, BProton 74 passed. Unit gate U: typecheck, lint (0 violations), 474 tests passed.
