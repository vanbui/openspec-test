# Phase 16 plan check

Date: 2026-11-27. This is a planning review only. No implementation ran and no application tests ran. The review was done inline by the orchestrating session against the fourteen drafts written earlier on 2026-11-27, the binding inputs (`16-CONTEXT.md` P16-01..24, `16-UI-SPEC.md` UI16-01..24, `docs/contract-gaps/lms-phase-16-student-clarity.md`, `ROADMAP.md` Phase 16, `REQUIREMENTS.md` STU-18..25) and the current repository. Phase 15's plan check (`15-P2-PLAN-CHECK.md`) was the model for depth and format. No independent review is claimed.

## Coverage

| Requirement (condensed) | Plans | Success criteria |
| --- | --- | --- |
| STU-18: own test state (Not started, In progress, Submitted with score, Missed) on lists, class pages and the dashboard, with a result link | 01 (backend item 1), 07, 08, 10 | SC1, SC2 |
| STU-19: To do grouped Overdue, This week, Later, each with its class | 01, 08 | requirement check |
| STU-20: one writing page with prompt, open rubric with total, and the editor | 09 | SC3 |
| STU-21: one result page with n of m (x%), right and wrong answers, explanations, topics to practise, auto-submit label | 04, 10 | SC4 |
| STU-22: one trend per subject with test names; strongest and weakest topics with a practise button | 06, 12 | SC5 |
| STU-23: practice counts towards mastery, any subject and topic, missed questions join practice automatically | 02, 03, 05, 06, 11, 12 | SC6, SC7, requirement check |
| STU-24: working announcement links, an all-announcements list, no internal metadata or refresh buttons | 13 | requirement check |
| STU-25: summary first and collapsed secondary detail on phones | 07 (shared disclosure), 08..13 | requirement check |

Plan 14 proves all eight against the real Strapi service and writes `16-VERIFICATION.md`.

Every P16-01..24 and UI16-01..24 identifier is cited by at least one plan's must-haves after the corrections below. All six approved contract items are assigned: item 1 (own attempt state on the test list) to 01; item 2 (topic catalogue, explicit bank selection, practice filters) to 02 and 03; item 5 (result after close, durable submission origin) to 04; item 6 (automatic mistake materialisation) to 05; items 3 (practice in mastery) and 4 (named trend points) to 06. No plan changes a content type, the JDL, the identity bridge, the grant loader or a shared package, and none adds a dependency.

## Dependencies and waves

| Wave | Plans | Reason |
| --- | --- | --- |
| 1–6 | 01, 02, 03, 04, 05, 06 | Backend contract items in sequence; each extends the same checker, schemas and specification |
| 7 | 07 | Shared web foundations (own test state, complete collections, disclosures) on the finished contract |
| 8 | 08 | To do and dashboard on 07 |
| 9 | 09, 11 | Writing page and practice: no shared files |
| 10 | 10, 12 | Result/player and Progress: no shared files; both read 11's link helper |
| 11 | 13 | Announcements |
| 12 | 14 | Real-service journeys and verification |

Same-wave file intersections are empty, rechecked after the corrections. Plans that edit the same shared file (route inventory, the Student accessibility matrix) are ordered by dependencies. Every path a plan names either exists or is created by that plan. Every backend test named in a command exists under `apps/backend/tests/`, and the new LMS specs follow the default Playwright match (plan 14 correctly puts real-service cases in the already-matched `student-real-backend.spec.ts`). The scripts and flags used (`grading:build`, `refuse-maintenance-switches.mjs`, `check-phase4-contract.mjs --contract|--complete`, `api:generate`, `api:check`) exist. `main` has no backend commits missing from this branch on 2026-11-27; B0 still repeats the check before each backend plan.

## Findings and corrections

1. **Blocker — Student accessibility coverage would break mid-phase.** `apps/lms/src/lib/testing/student-accessibility.test.ts` maps every protected `page.tsx` to a view in `e2e/student-accessibility-matrix.ts` and pins the cell count at 154. Plan 08 creates `/todo` and plan 13 creates `/announcements`, and neither owned those files. Plans 09 and 10 turn `/submissions/[submissionId]` and `/tests/[testId]/analysis` into redirects, which the existing `submission` and `analysis` views would scan as rendered pages. All of this was left to plan 14, so the unit test and spec would fail from plan 08 onwards. **Corrected:** plans 08, 09, 10 and 13 now own the matrix, its unit test and the spec for the routes they create or redirect, and each of those tasks runs the matrix and route-inventory unit tests. Plan 14 only reconciles them.
2. **Blocker — the CSRM declaration rule made contract acceptance impossible.** The drafts forbade regenerating `apps/csrm/src/lib/api/generated/schema.d.ts` and required a clean `pnpm --dir apps/csrm api:check`. That script regenerates the file from the full specification and checks its diff, so every additive LMS change makes it fail. Phase 15 settled this (`16a50775`: "Both generated clients are regenerated"). **Corrected** in `16-VALIDATION.md` B2 and plans 01..06: the orchestrator regenerates it on the host, accepts the diff only if it adds the approved LMS operations and schemas and changes no CSRM or SCIM path or schema, runs `pnpm --dir apps/csrm typecheck`, commits it with the contract change and reruns `api:check` clean. The executor never touches the file. Plans 01..06 now list it as an expected change.
3. **Major — announcement links had no implementation path.** Plan 13 said to "use the existing safe renderer". In fact the announcement detail renders the body as plain text, and `announcement-content.test.tsx` asserts that it creates no links. The shared `packages/math-markdown` renderer has `linkify: false`, allows `mailto:` and relative links, and pins that behaviour in its own tests. Changing it would reach every other content surface. **Corrected:** plan 13 adds a pure, app-local `features/announcements/announcement-body.ts` (with a test) that splits the plain body into text and http/https link segments rendered as React elements. It handles bare and labelled links, keeps other schemes as text, keeps trailing punctuation and line breaks, and replaces the old no-links assertion with the new rule. The shared package is unchanged and no dependency is added.
4. **Minor — wrong cross-reference.** Plan 08 task 2 told the executor to update `16-07-SUMMARY.md`. **Corrected** to its own summary. Removed a duplicated instruction in plan 07 task 1.
5. **Minor — missing or duplicated identifiers.** P16-08 (canonical homework page) was implemented by plan 09 but not cited; it is now. Duplicate `UI16-13` (plan 10) and `P16-13` (plan 12) entries were removed.
6. **Minor — shorthand file lists.** Plan 14 named files as "route-inventory.ts and test" and bare summary names. **Corrected** to full paths, including the matrix files it reconciles.

## Reviewed and kept as written

- **Verify fields in prose.** Each task's `<verify>` lists the cases to cover, and each plan's `<verification>` gives the exact commands with the executor-safe and host-only split. Phase 15 passed with this format, so it is kept. Tasks that gained a concrete unit command above say so.
- **Task files.** Both tasks in each backend plan list the same file set because they finish the same contract item. This is deliberate, and the tracer task is first.
- **Plan count and size.** Fourteen plans over twelve waves fits a size-L phase with six contract items. The backend sequence is long, but every item extends the same checker and specification, so running them in parallel would conflict.
- **Host obligations.** Playwright, HTTP integration, PostgreSQL concurrency and the CSRM API check are host-only, and a pending host check blocks task completion. The conditional CSRM performance run is correctly excluded for LMS-only paths, with a reassessment against the actual diff.
- **Known accepted limits** carried into verification: an honest empty bank, historical timer origin shown as UNKNOWN, and the existing whole-day date filters.

## Result

The plan check passed after the corrections above, and no planning blocker is outstanding. This is a judgement on planning quality only. It does not accept any implementation, test result, standing-gate pass or Phase 16 completion. Execution starts with B0 and plan 16-01.
