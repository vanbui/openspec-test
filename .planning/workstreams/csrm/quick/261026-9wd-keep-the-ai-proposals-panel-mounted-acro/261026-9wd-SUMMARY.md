---
phase: quick-261026-9wd
plan: 01
status: complete
workstream: csrm
ordered_by: pilot (19.1-PILOT-RULINGS.md, "The gate on the merged HEAD (2026-10-25)", last two bullets)
commits:
  plan: 9691c172
  red_mount: 5f217fcc
  green_mount: e35b7a6a
  red_focus: da2ad35a
  green_focus: 6f335f6e
---

# Quick 261026-9wd: keep the AI proposals panel mounted across `SafeReviewState`'s transitions

On `/app/review/questionnaires/{documentId}`, the AI proposals panel is now one mounted panel in every state that shows it. A release, a return to analyst review from awaiting submission and a return to draft re-render it in the new state's view instead of mounting a new one. With `#ai-proposals` in the URL, focus lands on the panel's status line after each, never on the `#ai-proposals` region. A fresh load still lands on the region. There is no copy change and no backend change.

## Cause

`QuestionnaireReview` returned its analyst-review and submitted layouts as a `QuestionFormScope` tree, with the AI proposals slot keyed `ai-proposals` by the gate fix `61b77d6c`. It returned the awaiting-submission view, and the safe states, through the `SafeReviewState` component. Every transition into or out of the awaiting-submission view therefore changed the root element type (`QuestionFormScope` to `SafeReviewState`, or back), so React unmounted the whole review:

- the new panel's `useHashLanding` landed on `#ai-proposals` again and took focus to the region;
- the panel's client state was lost;
- without the fragment, focus fell to the page.

## Fix

### The mount: RED `5f217fcc`, GREEN `e35b7a6a`

- **RED.** Every new test failed on today's code:
  - `questionnaire-workflow.test.tsx`, beside `7612dd0d`'s test: the stand-in panel stays the same element, with its focus, across a release, a return to analyst review from awaiting submission and a return to draft. All three failed with "the same panel, not a remounted copy".
  - `questionnaire-review-transitions.test.tsx` (new) uses the real panel, the real dialogs and `#ai-proposals` in the URL. A fresh load lands on the region (a guard, which passes). After the panel's and the governance panel's `Return to analyst review` from awaiting submission, and the refresh into analyst review, focus stays on the status line. Both failed with "a remounted panel lands on #ai-proposals again", which is the pilot's symptom.
  - `QUES12_TAKE_BACK_RECOVERY`: the take-back from awaiting submission lands on the panel's status line.
- **GREEN.** `SafeReviewState` is now `safeReviewState`, a hook-free render function. Every state of the review returns the same `QuestionFormScope` root, and the awaiting-submission slot carries `AI_PROPOSALS_SLOT_KEY` like the other two layouts. The rendered markup of every state is unchanged.

### Focus after a release and a return to draft: RED `da2ad35a`, GREEN `6f335f6e`

Once the panel stays mounted, it no longer lands on `#ai-proposals` after a release or a return to draft. Both dialogs return focus to their trigger, which the transition removes, so focus fell to the page. With the fragment, focus would have gone from the region to the page body, so this pair keeps the change from losing focus.

- **RED.** These failed on `e35b7a6a`, with focus on `body`:
  - in the transitions file, a release and a return to draft with `#ai-proposals` land on the same, still-mounted status line;
  - a release with a requesting analyst's panel, which has no status line, lands on `Released to Requestor`;
  - in `questionnaire-governance.test.tsx`, a successful release lands on the mounted status line (it failed with focus back on the trigger);
  - a guard: a refused, then dismissed, release still returns focus to `Release questionnaire` (passes);
  - `QUES11_QUES12_JOURNEY`'s release, with `#ai-proposals` in the URL (asserted first), lands on the panel's status line.
- **GREEN.** Both dialogs take the return dialog's D3 rule (15-PILOT-RULINGS):
  - the governance panel's release and return dialogs share one landing, `landFocus` (from `returnFocus`): the panel's status line, else the governance heading, which a release keeps mounted;
  - the review's `Return to draft` lands on the status line when the review has one, and otherwise keeps Radix's return to its trigger;
  - `focusAiProposalsStatus` is in `questionnaire-governance.tsx`, which the review already imports, so the review's first load gains no module.
  - Only a successful action moves focus. A dismissed or refused dialog still returns focus to its trigger.

### Focus by transition

| Transition | Before, with `#ai-proposals` | Before, without it | After (with or without) |
|---|---|---|---|
| Release | the region (remount) | the page body | the status line; the governance heading when the panel has none |
| Return to analyst review from awaiting submission (the panel's or the governance panel's dialog) | the region (remount) | the page body | the status line |
| Return to draft | the region (remount) | the page body | the status line, when the review has one |
| Return to analyst review from submitted | the status line (`61b77d6c`) | the status line | unchanged |
| A fresh load | the region | none | unchanged |

## Gate (on `6f335f6e`, dev mode, nothing listening on 1337 or 3000)

| Check | Result | Duration |
|---|---|---:|
| `api:check` + `git update-index --refresh` on `schema.d.ts` | clean | 2 s |
| `typecheck` | clean | 3 s |
| `lint` | clean (semantic styles: 484 files scanned, 0 violations) | 4 s |
| `test` (web) | 257 files, **6,777/6,777** (Phase 19.1's 6,766 + 11 new) | 69 s |
| `apps/backend` test | **skipped**: nothing under `apps/backend` changed. Phase 19.1's final-gate figure at `443222b7` stands: 3,298 passed and 17 skipped of 3,315 | — |
| `test:e2e` (full, desktop and mobile) | **291 passed, 40 skipped** (331), 0 failed, **0 flaky**; the 40 skipped are Phase 19.1's | 36.2 min |
| `git status --short` | clean | |

`QUES11_QUES12_JOURNEY` and `QUES12_TAKE_BACK_RECOVERY` passed with their new focus assertions at both widths.

### Route bytes (desktop, five-sample median, `apps/csrm/.tmp/performance/baseline-desktop.json`)

| Route (actor) | `443222b7` | `6f335f6e` | Change | Limit | Headroom |
|---|---:|---:|---:|---:|---:|
| `/app/risks/{documentId}` (Security Analyst) | 264,799 | **264,813** | +14 | 295,000 | 30,187 |
| `/app/requests/{documentId}` (Requestor) | 291,965 | **291,977** | +12 | 295,000 | 3,023 |
| `/app` (Requestor) | 232,614 | **232,629** | +15 | 300,000 | 67,371 |

Every measured route moved by 12 to 17 bytes, including routes that load no questionnaire code (`/app/admin/controls` +15, `/app/notifications` +17). That is a shared-shell build difference, not this change. The questionnaire review route is not in the performance sweep.

## Decisions (worker decisions, pending the pilot's confirmation)

1. **The fix's shape.** I turned `SafeReviewState` into a render function rather than hoisting the awaiting-submission view into a branch of its own, which would have duplicated the header, the audit summary, the timeline and the back link. The identifier `10-UI-SPEC.md` §2 cites now names that function (`safeReviewState`). It must stay hook-free, and its comment says so.
2. **The return to draft is included.** It is a third transition into the awaiting-submission view, which the pilot's list did not name. The keyed slot keeps the panel mounted across it anyway.
3. **Focus after a release and a return to draft (the second pair).** This goes beyond the literal ask. Without it, keeping the panel mounted would have left focus on the page body after both. Each takes D3's rule: the status line.
   - A release falls back to the governance heading, because the governance panel stays mounted across a release.
   - A return to draft keeps Radix's default when there is no status line. The governance panel sits at a different position in the submitted and awaiting-submission layouts, so it remounts across that transition and its heading is no stable target.
4. **Siblings that now stay mounted.** The shared root keeps other children at an unchanged position: the governance panel across a release and a return from awaiting submission, and the page header, the request link and the provenance header across all three. One visible consequence: an `Answers cleared by this revision` notice now stays after a release until it is dismissed or the page reloads. Before, the remount cleared it. Its copy is unchanged.
5. **Tests.** I used the stand-in tests, as `7612dd0d` did, and added an integration file with the real panel, the real dialogs and `#ai-proposals`, because the RED criterion names focus landing on the region.
6. **Browser proofs.** Two e2e assertions went into the RED commits but were not run red, because a full Playwright run costs about 35 minutes. The gate proved both green at both widths.
7. **Bookkeeping.**
   - I ran the quick task myself (`init.quick` gave `261026-9wd`, with worktrees off), as 261018-1al did, rather than through a nested planner and executor.
   - The PLAN was committed first (`9691c172`), so `git status --short` stays clean after every commit, as the brief requires; 261018-1al committed its PLAN with its SUMMARY.
   - The STATE row was added by hand, because `gsd-tools quick-tasks-append` resolves only the root `.planning/STATE.md` and ignores `--ws`.

## Deviations and observations

- STATE.md's frontmatter `stopped_at` and `last_activity_desc` were refreshed by hand, so they no longer send the next session back to this task.
- During the Playwright run, the web server printed `The destination stream closed early.` 185 times and the forged-ID server-action refusals; no test failed (261018-1al recorded 886 of the former).
- **Not changed (pre-existing edge):** the governance return from *submitted* falls back to the governance heading when the panel has no status line (a requesting analyst, or a failed read). The governance panel remounts across that transition, so its fallback focus is lost there.

## Pilot review (2026-10-26)

**Accepted.** The pilot checked the evidence itself:
- the six commits (`9691c172..cf8891c3`);
- the clean tree;
- the e2e log, which ends `EXIT=0` with 291 passed and 40 skipped, and none failed or flaky;
- that the change stays in `apps/csrm/src/features/questionnaires/` and one e2e spec, so skipping the Strapi suite holds (Phase 19.1's figure at `443222b7` stands).

**The worker's seven decisions are confirmed.**
- Decision 3 lands focus on the status line after a release and after a return to draft, with the governance heading as the release's fallback. It applies Phase 10's D3 rule to transitions that would otherwise drop focus to `body`, which is the accessible outcome.
- Decision 4 lets the `Answers cleared by this revision` notice stay after a release until it is dismissed. It no longer vanishes because of a remount; its copy is unchanged, and it can still be dismissed.

The pre-existing edge on the governance return from *submitted* is a Phase 10 behaviour this task did not cause. It is left for the operator's walk, and no follow-up is opened.
