# Phase 22 — Review disposition (pilot, 2026-12-13)

This disposition covers the following reports, read at `635e71877`:
- `22-REVIEW-BACKEND.md` (B)
- `22-REVIEW-WEB-FEATURES.md` (F)
- `22-REVIEW-WEB-ROUTES.md` (R)
- `22-UI-REVIEW.md` (UI)
- `22-SECURITY.md` (S)
- `22-VERIFICATION.md` (V)

**Rules for fixing:**
- A behaviour fix needs a failing test first, then the fix.
- A copy or style fix needs a test that asserts the new copy or token.
- An item marked **accept** is recorded here and not changed.
- A Strapi response or parameter change goes through `specification.json`, `api:check`, `served-operations:write` (with `lms` unchanged) and the Phase 22 contract delta. Earlier phases' pins are read through the Phase 22 strip.

## Lane C: Strapi and served facts (fix first)

| Item | Ruling |
|---|---|
| B HI-01: stored AI proposals stop parsing after a scale or appetite change | **Fix.** Read stored proposals without re-deriving ratings against the configuration in force. Confirming an item re-checks under the current configuration. Test a stored run across a band change. |
| B MD-01: `subjectLabel` is not truncated (a Control can't be written) | **Fix.** Truncate it the way `actorLabel` is truncated. Test with a 511-character Control. |
| B LW: shared-view transfer Undo skips owner eligibility | **Fix.** Undo re-checks eligibility and refuses with the forward transfer's own reason. |
| B LW: the change-log export names any user passed as changed-by, LMS-only users included | **Fix.** Resolve the name only within the review population (ruling 19). Otherwise use the raw reference, or refuse as the read does. |
| B LW: a request's list values are checked before the request lock | **Fix** if the check can move under the lock cheaply. Otherwise **accept** as a residual, and say why. |
| B LW: clearing the division while keeping the unit is refused under the wrong field | **Fix.** Name `businessUnit`. |
| B LW: reference writes are checked only by the route policy | **Accept.** The route policy is Strapi's authoritative gate, and the matrix covers every caller. |
| B LW: role holders says "since before" when a grant row is unreadable | **Accept.** It is display-only, and the case needs a corrupt row. |
| B Info: `%` and `_` are not escaped in the subject filter | **Fix.** Escape them, and test a literal `%`. |
| B Info: stale comments (`aiPolicySourceNotice`, `fieldLines`) | **Fix.** |
| B Info: no wait limit on AI provider call slots | **Accept** as a residual. The slot count bounds load, and the job queue has its own timeouts. |
| F HI-01: the AI data policy page shows the deployment ceiling as "Not set", and saving drops it | **Fix.** Strapi serves the ceiling in force and where it comes from (stored or deployment). The editor starts from that ceiling, and the confirmation always shows the ceiling row. Test that saving only the unclassified field keeps the deployment ceiling. |
| F MD-01 / R MD-02: the web decides "development" from its own environment (D-10) | **Fix.** Strapi serves the policy's runtime fact, using its own rule. The web only words it. |
| R MD-01: the Risk Types export ignores the Active/Retired filter | **Fix.** Add a closed `status` parameter to the export, matching the list's filter. The dialog's count and the file then agree. |
| S T-22-32a: R-08-36 has no residual for per-instance export slots | **Fix (docs).** Add the dated 22-12 sentence to R-08-36. |
| V: `request-lifecycle.ts:669-673`, a lower-numbered open round | **Fix.** Make the intended branch explicit. |

## Lane D: web, UI and browser tests (after C)

| Item | Ruling |
|---|---|
| UI 1 / F MD-03: the Admin's usage counts in the reference list columns link to routes the Admin can't open | **Fix (blocker).** Show plain text for the Admin, as `UsagePanel` does. |
| F MD-02: undefined `text-caption` / `text-heading-2` classes | **Fix.** Use the theme's defined tokens (see `docs/design/csrm-design-direction.md`). Correct the two tests that assert the broken classes. |
| F Lows: confirmation reopens showing an error; "Take theirs" on an empty value; Undo overwriting a later edit or a changed view | **Fix** each, test-first. Undo must never overwrite a later change: refuse it, or re-check the version. |
| F remaining Lows and Infos | **Fix** where it is a one-file change. Otherwise **accept**, with a one-line reason in the closing report. |
| R MD-03: the import journeys aren't restored in the browser (22-04 → 22-18) | **Fix.** Restore them, signed in as the Admin, with axe on each step. |
| R MD-04: the browser doesn't show a setting's effect on an analyst (SC2, D-27) | **Fix.** The phase spec changes the peer-review threshold or the appetite, then shows the effect on Bob's readiness, then restores the setting. |
| R LW: capability test still exempts five reads "awaiting a web caller" | **Fix.** Remove the exemptions. |
| R LW: export-dialog chips show raw ids | **Fix.** Use names, as the page does. |
| R LW: the appetite test finds its row by a fixed reason, and checks "when" by year | **Fix.** Use a unique reason per viewport, and assert the date. |
| R LW: SC2's teardown isn't robust to one failure | **Fix.** Restore each setting independently, and collect the errors. |
| R LW: "Administration records are managed by Security Analysts." | **Fix.** Use AA3's Admin sentence. |
| R LW: the Admin's reference pages have no performance budget | **Fix.** Add the routes for the Admin actor. |
| R LW: "Changed by" can't find a departed Admin | **Accept.** The filter covers the review population. The row still shows the stored actor label. |
| R LW: no negative browser tests for the draft manual start, or for the Admin at analyst record pages | **Fix.** Add both. |
| R LW: the import helper retries a non-repeatable POST | **Fix.** Don't retry it. |
| UI 2: phone layouts on four pages are checked only at class level | **Fix.** Add 375 px journeys with axe for divisions, shared views, appetite edit mode and the asset owner line. |
| UI 3: "Apply change" is silently disabled while the reason is empty | **Fix.** Pressing it shows the field error and focuses the reason. |
| UI 4: index cards lift on hover | **Fix.** Animate the border colour only. |
| UI 5: impact-area headings | **Fix.** Use `text-heading-sm`, or the theme's defined equivalent. |
| UI 6: the divisions name-length error | **Fix.** "Keep this to 100 characters or fewer." |
| UI 7: shared views undo-failure line | **Fix.** Add "Try again." and the action. |
| UI 8: manual start 403 line | **Fix.** "Only the assigned Security Analyst can start this without AI." |
| UI 9: `sm:max-w-[800px]` | **Fix.** Use the direction's complex-dialog size. If none exists, record the exception in the direction. |
| UI 10: UI-SPEC amendments | **Fix (spec).** §4.1 History is the Admin's only (D-12). §13's G-4 row: rename waits for the server. §6.1 / X-54: the edit-mode bar. §9: "Everyone in the review". Update the verbatim approved copy in `apps/csrm/src/lib/performance/approved-copy/` the same way, so `cmp` holds. |
| UI 11: shared `alertRef` | **Fix.** Give each alert its own ref. |

## Closure (pilot, 2026-12-13)

- **Lane C** is done in `52de14941`..`8521a49a2`. B LW-04 is accepted as a residual and recorded in R-08-37: a stale label on one request, which only a PostgreSQL `forShare` lock would prevent.
- **Lane D** is done in `5873a07ba`..`8fbf8d4b6`. Checks at the end: web unit 11,126; full Playwright 406 passed, 0 unexpected, 0 flaky, 40 skipped; static gate passed; form 17 OK.
- **R LW-06 is accepted, not fixed.** The frozen gate holds the performance budgets to exactly Phase 22's eleven Admin routes. The Admin's reference pages share their analyst route's budget, which the run measured within its limit. A gate amendment for one more budget line is not worth reopening the frozen gate. The item is carried to the next milestone's performance pass.
- **AA3, first sentence only.** The refusal uses only "Reference data is maintained by the Admin.", because the second sentence would be false for a first-line person. Accepted.
