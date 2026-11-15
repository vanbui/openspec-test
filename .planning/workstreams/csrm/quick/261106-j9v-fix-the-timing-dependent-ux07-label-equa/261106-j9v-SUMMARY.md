---
phase: quick-261106-j9v
plan: 01
status: complete
workstream: csrm
commits:
  plan: baa99507
  fix: 4fcf5a6d
  plan_extension: 22915f2c
  notify_scan_wait: ef253f81
  outline_reads: b0a4fb9a
---

# Quick 261106-j9v: fix the timing-dependent UX07_LABEL_EQUALS_HEADING E2E test

This task fixed two timing-dependent reads in the e2e suite. Only test code changed; no product code changed.

- UX07_LABEL_EQUALS_HEADING now reads each sidebar label from the link's label element, leaving out the hidden comma
  that joins a count to it. The read no longer depends on when the counts stream in.
- NOTIFY01_SC3_PAGE_MARKS_AND_UNREAD_VIEW's axe scan of the Unread view now waits until the notification panel has
  finished closing. It no longer measures the panel's half-faded text.
- The two sidebar outline helpers read the collapsed section button the same way UX07 reads a link.

The full suite is green at `b0a4fb9a`: 291 passed, 40 skipped, 0 failed and 0 flaky.

**Scope extension: pilot-authorised (2026-11-06).** The brief allowed changes to `navigation-and-home.spec.ts` only.
After the UX07 fix, the full suite stopped at NOTIFY01 (see "NOTIFY01's scan during the popover's fade-out"). The pilot
then authorised three things:
- the NOTIFY01 change in `notification-centre.spec.ts`;
- a sweep of `apps/csrm/e2e/` for the same race;
- the same label read in `navigationOutline` and `sectionsOf`.

The plan's extension is in `22915f2c`.

## UX07's label read

**Cause.** The test signs in, then reads the `textContent` of every visible Primary navigation link once, through
`evaluateAll`. It strips the count with the frozen helper `navigationLabel` (`e2e/helpers/navigation.ts`), which removes
only a trailing ", N meaning".

A counted link holds three parts: its label element (`.nav-link-label`), the hidden comma inside it (`CountSeparator`),
and then the count (`CountTag`). The comma and the count each wait for the streamed counts in their own Suspense
boundary, with no fallback (`LabelWithCount` in `src/components/shell/capability-navigation.tsx`). So the two parts can
be revealed separately. Between the two reveals, the link reads "Requests 10 waiting for pick-up" (the count without its
comma) or "Requests," (the comma without its count). The pattern strips neither form, so the count stays in the label.

**Evidence from the baseline trace.** The failing test's `trace.zip` was extracted before this task's first run cleared
`apps/csrm/test-results/`.
- The Security Analyst's one read (`call@29888`) returned "Assigned to me", "Requests 10 waiting for pick-up" and
  "Alerts, 5 overdue". So in one synchronous read, one counted link had neither part, one had its count but not its
  comma, and one had both.
- Four DOM snapshots over about 8 ms show the Requests count (`data-nav-count-state="ready"`, value 10) without any
  `.nav-count-separator`.
- The page was right: the failure snapshot names the link "Requests, 10 waiting for pick-up".
- The sign-in is a server action whose response carries the new page. So the split happened in a client render, not
  only while streamed HTML was being revealed.

**The product is correct.** The comma sits inside the label element so that the link's name reads "Requests, 10 waiting
for pick-up" (UI-SPEC §1.3). Each part waits in its own boundary so that no link waits for the counts (D-11).

**The split is rare.** A temporary probe spec, deleted afterwards and never committed, never produced it in a targeted
run on this host:
- in 100 sign-ins, the old and new reads, taken in one evaluation, always agreed;
- in 50 sign-ins observed by a MutationObserver, no committed state had a comma without a count or a count without a
  comma;
- in 50 more sign-ins with the CPU throttled 4×, neither happened.

The analyst's counts were still absent at 28 of the 50 analyst reads, so the read often lands while the counts stream
in. The proof that the fix holds is the replay below, and the fact that the new read does not read the counts at all.

**The fix (`4fcf5a6d`).** The `evaluateAll` read takes each visible link's label element, removes the hidden comma
(`.nav-count-separator`) from a copy, and keeps the trimmed text. A new assertion names any visible link that has no
label element. The intent is unchanged: each visible label equals the level-one heading of the page it opens, and that
page is titled "{label} | IdamBox CSRM".

**Why the label element rather than a wait (executor decision, confirmed by the pilot).**
- It is deterministic by construction. Nothing polls and no timeout grows.
- A wait has no clean "settled" signal. The count's `data-nav-count-state` marker sits in the count's boundary, not the
  comma's, and a link with neither part looks like a link that never has a count.
- The test is about labels and headings. Other tests prove the counts.
- The cost is a dependency on two class names. A unit test (`mobile-navigation.test.tsx`) already pins
  `.nav-count-separator`. If `.nav-link-label` is ever dropped, the new assertion fails and names the link.

**The outline helpers (`b0a4fb9a`).** `navigationOutline` (UX07_SECTIONS_PER_ACTOR) and `sectionsOf`
(UX07_DRAWER_SAME_SECTIONS) used the same text-then-`navigationLabel` read on the analyst's collapsed My own requests
button. That button holds the same two boundaries. Both helpers live in `navigation-and-home.spec.ts`, which is not
lms-frozen, so both now read the button's label element without the hidden comma. A group is still named by its
`aria-label`. `ungroupedLinks` is unchanged, because it reads only Home and New request, which carry no count.

## NOTIFY01's scan during the popover's fade-out

**The failure.** After the UX07 fix, both full runs had 288 passed, 3 failed and 40 skipped.
- NOTIFY01_SC3_PAGE_MARKS_AND_UNREAD_VIEW at 1440 failed its axe scan of the Unread view. Axe reported `color-contrast`
  on the notification panel's own text: 1.76 in the first run and 1.39 in the second.
- COLLAB01_REPLY_FLAGGED_FOR_REQUESTOR failed after it, once on desktop and once on mobile. It found "New notes on 2
  requests" and then "3 requests". NOTIFY01 had stopped before its clean-up, which marks Bob's note read for Jane.

**The cause, seen in both traces.** The scan started about 230 ms after the click on the panel's "N unread notifications"
link. At that moment the panel's popover was still in the DOM, with `data-state="closed"`, part-way through its exit
motion (`notification-popover-out` in `globals.css`; the drawer motion of `sheet-motion.ts` below 768px).

**Why it showed only now.** Playwright replaces a worker after any failed test (`dispatcher.js`:
`if (result.didFail) void worker.stop(true)`).
- In the baseline, UX07 failed at test 90, so NOTIFY01 ran 22 tests into a fresh worker.
- With UX07 fixed, NOTIFY01 ran 112 tests into a single worker.

| Run on this host | Tests before NOTIFY01 at 1440 in its worker | NOTIFY01 at 1440 |
| --- | --- | --- |
| Baseline at `a3695eb9` (UX07 failed at test 90) | 22 | passed |
| Full runs 1 and 2, after `4fcf5a6d` | 112 | failed, 2 of 2 |
| The test alone, 3 repeats | 0 to 2 | passed, 3 of 3 |
| `navigation-and-home` and `notification-centre` together | 31 | passed |
| The full run's desktop files up to `notification-centre`, plus a temporary spec just before it that fails once, so the worker restarts | 13 | passed |

The race had been hidden by UX07's failure, not caused by its fix.

**The fix (`ef253f81`).** In `pageMarksAndUnreadView`, the scan now waits until the panel has gone. It uses
`toHaveCount(0)` on the same dialog locator, as `openNotificationFromPanel` already does after an item. A half-faded
popover is a transient frame, not the settled page that the scan judges. No animation changed.

## The sweep for the same race

**What I looked for.** An axe scan straight after the test closes a popover, sheet, dialog or menu that has an exit
animation, with nothing waiting for the overlay to go.

**How.** Scripts listed all 192 axe call sites in `apps/csrm/e2e/` and flagged a site when:
- the same block closed an overlay before the scan (a click inside one, an Escape, or a Close or Cancel button); or
- one of the 8 lines before it called a helper that closes one.

I read every flagged site. Every unflagged site, the ~150 other scans, has no overlay closed in its block before the
scan.

Only one case was the same race. It is fixed, and no other file changed. Each case I looked at:

| Site | What closes before the scan | Verdict |
| --- | --- | --- |
| `notification-centre.spec.ts:884` (now 890), the Unread view | The notification panel, closed by its own link | **The same race: fixed** |
| `notification-centre.spec.ts:207`, the open panel or sheet | Nothing; it scans the open panel once its entrance has settled | Not this race |
| `notification-centre.spec.ts:931` (now 937), the All view | Nothing; a toast's Undo, and the helper already waits for toast motion | Not this race |
| `request-attachments.spec.ts:969` and `:1164` | The actions sheet, through `closeAiControl`, which waits with `toHaveCount(0)`. Before 969, the text preview is also closed by Escape, then `toHaveCount(0)`. | Already waits |
| `request-attachments.spec.ts:1220` and `:1225` | At 1220: the "What the AI used" sheet, then `toHaveCount(0)`, then a new page. At 1225: the actions sheet, through `removeListedFile`, which waits with `toHaveCount(0)`. | Already waits |
| `request-pick-up.spec.ts:286` | The assign picker, closed by Control+Enter, then `toHaveCount(0)` | Already waits |
| `ai-context-provenance.spec.ts:442` and `:538` | The "What the AI used" sheet and the source popover, each followed by `toBeHidden()` | Already waits |
| `questionnaire-ai-proposals.spec.ts:467` | The Return to analyst review dialog, followed by `toBeHidden()` | Already waits |
| `questionnaire-ai-proposals.spec.ts:395`; `ai-context-provenance.spec.ts:801`; `accessibility.spec.ts:1011`; `request-attachments.spec.ts:1091` | A dialog or the filters, then `page.goto` (or a persona switch) to a new page | New page: not this race |
| `questionnaire-workflow.spec.ts:318`; `request-notes.spec.ts:257` and `:354`; `request-pick-up.spec.ts:455`; `questionnaire-generation-workflow.spec.ts:124` | The phone Navigation sheet, through the Menu or `openFromNavigation` | Not this race. `.sheet-content` has only an entrance animation, so Radix removes it at once on close, and each scan also follows a further navigation or wait. |
| `risk-curation.spec.ts:298`, `:415`, `:424`, `:489` and `:541` (the curation journey); `:609` (PH16_NEG_REQUESTING_ANALYST) | Card menus (`cardAction`), confirm dialogs, the filters dialog or sheet, and the actions menu, closed by a click or Escape | Not this race. Both tests emulate reduced motion, and the global reduced-motion rule shortens every animation to 0.01 ms. |
| Open-overlay scans: `accessibility.spec.ts:602`, `:941`, `:978`, `:987`, `:994`, `:1004` and `:1091`; `ai-context-provenance.spec.ts:414`, `:506`, `:509` and `:525`; `quick-find.spec.ts:146`; `questionnaire-ai-proposals.spec.ts:150`, `:196`, `:208`, `:236` and `:252`; `questionnaire-generation-workflow.spec.ts:181` and `:314`; `request-attachments.spec.ts:916`, `:931`, `:948`, `:983`, `:1146` and `:1208`; `request-notes.spec.ts:621`; `request-pick-up.spec.ts:269` and `:496`; `risk-curation.spec.ts:325` and `:606` | Nothing closes. These scan an overlay that is open on purpose, after its entrance. | Not this race |

`expectNoSeriousViolations` (`helpers/request-collaboration.ts`) already waits for Sonner's toast motion before every
scan. A general wait there for any overlay's exit motion would also close this class of race. Instead I made the
per-site change the pilot ruled for. None of the files touched is an lms-frozen input under
`apps/csrm/e2e/phase2-visual.manifest.json`.

## Verification

All web runs used the application code of the commit named in each row. Another worker's commits in the same period
touch nothing under `apps/`.

| Check | Result | Duration |
| --- | --- | --- |
| Replay of UX07's read on the trace's DOM: a scratch script loads snapshot `before@call@29888` into Chromium, using the frozen `navigationLabel` unchanged | The old read returns "Requests 10 waiting for pick-up", the exact failure. The new read returns all 12 analyst labels correctly. Across the four states one counted link can be in, the old read is wrong in 2 and the new read is right in all 4. | seconds |
| Replay of the new `navigationOutline` and `sectionsOf` reads, with the collapsed button in each of its four count states | The right outline in all 4 states for both helpers. The old text gives "My own requests 2 need your action" and "My own requests,". | seconds |
| Targeted desktop `navigation-and-home.spec.ts` at `4fcf5a6d`, runs 1, 2 and 3 | 18 passed, 0 failed, 0 skipped, 0 flaky, each time | 1.4, 1.4 and 1.3 min (82, 82 and 81 s) |
| `api:check` at `4fcf5a6d`, then at `b0a4fb9a` | exit 0; `schema.d.ts` unmodified | 1 s; 2 s |
| `git update-index --refresh -- …schema.d.ts`, both times | Exit 1, only because `--refresh` checks the whole index whatever the pathspec, and it reports the modified, never-staged `.verification-ledger.json` (as 261002-drq recorded). `schema.d.ts` is clean, and nothing is staged. | 0 s |
| `typecheck`, both times | exit 0 | 2 s |
| `lint`, both times | exit 0 (semantic styles: 490 files, 0 violations) | 2 s |
| `test` (unit), both times | 257 files, 6,777 tests passed | 31.5 s; 30.9 s |
| Full `test:e2e`, runs 1 and 2, at the UX07 fix only | 288 passed, **3 failed**, 40 skipped, 0 flaky, each time (see "NOTIFY01's scan during the popover's fade-out") | 31.3 min (1,878 and 1,881 s) |
| NOTIFY01 at 1440 alone, `--repeat-each=3` | 3 passed | 65 s |
| `navigation-and-home` and `notification-centre`, desktop | 35 passed | 4.5 min |
| Desktop prefix plus the deliberate restart spec | 112 passed, 1 failed (the deliberate one), 4 skipped | 12.4 min |
| Targeted `notification-centre.spec.ts` in both projects, at `b0a4fb9a` | 17 passed, 0 failed, 0 skipped, 0 flaky. The mobile project matches no test of this spec: its 375 cases set their own viewport in the desktop project. | 3.8 min (228 s) |
| Targeted desktop `navigation-and-home.spec.ts` at `b0a4fb9a` | 18 passed, 0 failed, 0 skipped, 0 flaky | 1.3 min (81 s) |
| **Full `test:e2e` at `b0a4fb9a`** | **291 passed, 0 failed, 40 skipped, 0 flaky**. UX07_LABEL_EQUALS_HEADING passed at test 90, NOTIFY01 at 1440 at test 113 (112 tests into one worker) and COLLAB01_REPLY_FLAGGED_FOR_REQUESTOR at tests 202 and 307. | 30.9 min (1,853 s) |
| `pnpm --dir apps/backend test` | Not run: nothing under `apps/backend` changed (precedent: quick task 261026-9wd) | — |

Before every Playwright run, `lsof -nP -iTCP:1337 -iTCP:3000 -sTCP:LISTEN` printed nothing, and the portable probe in
`prompts/phase-executor-rules.md` exited 0 with no output. No run changed `git status --short`.

## Deviations and observations

- **I ran the quick task myself, with no nested planner or executor.** `init.quick` gave `261106-j9v`, with worktrees
  off, as in 261026-9wd. I committed the PLAN first (`baa99507`) and its extension next (`22915f2c`), so none of this
  task's files was left uncommitted between commits. The pilot accepted this.
- **Temporary probe specs were never committed.** `e2e/j9v-probe.spec.ts` and `e2e/nb-j9v-restart-probe.spec.ts` existed
  only during their own runs. They were never staged, and neither was present during a static check, a targeted gate
  run or a full run.
- **Earlier failure artefacts.** Every Playwright run clears `apps/csrm/test-results/`, so the baseline's failure
  artefacts there are gone. They were extracted to the session scratchpad first, along with the failure artefacts of
  full runs 1 and 2. The kept databases and builds of the failed runs, under `apps/backend/.tmp` and `apps/csrm/.tmp`,
  are left in place.
- **STATE.md: only two edits.** I changed only this task's row in Quick Tasks Completed and the `Last activity:` line,
  by hand, as the brief asks.
- **Another worker's commits.** Phase 17 planning landed during this task (`22b87a55` to `e9e0465e`). This task did not
  touch or stage those files.
