---
phase: 20-oversight-registers-and-post-release-tracking
plan: 19
subsystem: web sidebar and counts, the two Homes, the control-effectiveness report, the navigation and insights specs
tags: [web, D-09, D-20, D-22, D-29, UI-D10, RISK-03, RISK-05]
status: complete
requires:
  - 20-18 My risks and treatments, myRisksSummary, listMyRisks, my-risks:read
  - 20-10 mitigationStatus=not-provided; 20-11 exposureByAssessmentType
provides:
  - "navigation: My risks and treatments (count myRisksNeedingYou, countHref ?show=needs-you) in My work and the analyst's My own work"
  - "Requestor Home: treatments and reviews in Needs your action, View all {t} in My risks and treatments"
  - "analyst Home: Treatments due copy, No resolve date, By assessment type, Your own work's My risks row"
  - "report: the Not provided implementation status row header opens its Risks"
affects: [20-20, 20-22, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 8
---

# 20-19 Summary: My risks and treatments on the sidebar and both Homes, exposure by type, and Not provided linked

## Commits

| Commit | What |
|---|---|
| `a81c1c8f` | Task 1 RED: the sidebar item and its count |
| `b272dfaa` | Task 1 GREEN: the item, the count from `myRisksSummary().needsYou`, `My own work` |
| `d464cea7` | Task 2: treatments and reviews on the Requestor Home, the analyst Home's copy, `By assessment type` and `Your own work`, with their tests |
| `938a766b` | Task 3 RED: the Not provided row header |
| `ed5b37b9` | Task 3 GREEN: the row header opens `/app/risks?mitigationStatus=not-provided&state=open`; the exception is retired |
| `8921ab04` | Task 3: the navigation, Home and insights specs follow Phase 20 |
| `b661afd0` | Spec fixes found by the run (below) |

## What now exists

- **Sidebar** (D-20; UI-D10; pilot amendment 13):
  - The Requestor's `My work` ends with `My risks and treatments` (`ClipboardCheckIcon`, already imported, so the `lucide-react` block equals the base's). Its count is `myRisksNeedingYou` (`needs you` / `need you`), and while the count shows the item opens `/app/my-risks?show=needs-you`.
  - The analyst's collapsible section is now `My own work`, and holds the same item.
  - The count reads `myRisksSummary().needsYou`. Zero shows no badge, and a failed read shows no count.
- **Requestor Home** (§9.2):
  - Needs your action reads `listMyRisks(show=needs-you, 25)` beside its other reads, as an enhancement: a failed read leaves the items out.
  - After 17.1's decision items it lists overdue treatments, then due-soon treatments, then reviews, each by date. Each item has `{risk number} · {assessment number}`, `Treatment · Resolve by {date}` or `Acceptance review · Review by {date}`, the badge, and `Update the treatment or mark it complete.` or `Review the acceptance.`, and opens `/app/my-risks/{id}#treatment` or `#decision-review`. Decisions are never repeated.
  - The footer adds `View all {t} in My risks and treatments`.
  - The description and cleared copy are §9.2's.
- **Analyst Home** (§9.3):
  - `Treatments due` reads `Tracked treatments past their resolve date or due within 14 days, most overdue first. Released Risks only.`.
  - Undated High and Critical rows read `No resolve date`.
  - Risk exposure shows `By assessment type`, a fixed-width table (Project, BAU, Other, Not set × Critical, High, All ratings) placed after the rating rows and before Under assessment. Each non-zero cell opens `/app/risks?state=open&stage=released&assessmentType={type|none}[&residualRating=]`, named `{n} {Risk|Risks}: {type}, {rating}`.
  - `Your own work` adds `My risks and treatments` {n}, which opens the needs-you list and is absent when the summary fails.
- **Report** (ruling 14; F-B25): the control-effectiveness report's `Not provided` implementation status row header opens 20-10's list. Its exception is gone, the two D-36 exceptions stay, and the audit's "cites" test now allows D-36, D-37 or a navigation count.

## Verification (targeted)

- **Web unit suite:** 9,817 passed, 2 failed. The two are `risk-table-saving` and `risk-table-views` timeouts under full-suite load; both passed alone this session and are a known flake.
- **Typecheck, lint and the style check:** clean. Static checks: `STATIC_OK` (the plan's text checks, the unchanged `lucide-react` block, and form 17's two groups under P20-E3's `--first-parent` walk).
- **E2E** (`navigation-and-home.spec.ts` in both projects, `analyst-insights.spec.ts` and `performance.spec.ts`): 59 passed and 7 failed in 11.0 min.
  - The three navigation failures in each project came from the change and are fixed in `b661afd0`; the rerun passed 6/6 in 2.7 min.
  - The 2 remaining `analyst-insights` failures are `ALERT_FIXTURE_ROW_MISSING:RSK-E2E-P7-OVERDUE-001`, finding F-1 (below), which is not caused by this plan.
- **Routes** (form 14), after GREEN: every route is within its limit.

  | Route | Figure (bytes) |
  |---|---|
  | the Risks route (`/app/review/assessments/{id}/risks`, floor 299,850) | 299,563 |
  | `/app` | 234,423 |
  | `/app/requests` | 279,514 |
  | `/app/risks` | 297,199 |
  | `/app/my-risks` | 278,220 |
  | `/app/my-risks/{id}` | 267,656 |

- **Not run:** form 12's full detached Playwright run. It is replaced by the targeted selection above under the single-agent prompt's "Validation scope", and left for 20-23's gate.

## Deviations

1. **No before-GREEN E-1** for Task 1, because the RED tests reference the new count key and `next build` type-checks them. The before figures are 20-18's at `a9e46d35`.
2. **Task 2's tests and code are in one commit.**
3. **The Home's line 1 reads `{risk number} · {assessment number}`:** `MyRiskItem` serves no request title. Adding one would be a contract change, which is an operator gate.
4. **`My own work` counts two meanings** (requests needing action, and treatments and reviews needing the analyst). Its collapsed button shows their sum under the first's `need your action`, which is true of both. The collapsible-section guard names this one exception.
5. **`No resolve date`** went to the High and Critical list's undated rows: the analyst's Treatments due list is alert rows and always dated, so those are the only undated rows on the analyst Home.
6. **Tests the plan did not list but its change reaches:** `mobile-navigation.test.tsx` (the rename), `analyst-dashboard-service.test.ts` (the new unit), `analyst-dashboard.test.tsx` (the call order and the new row), `report-views.test.tsx` (the new header), and three navigation cases in `navigation.test.ts`. In `navigation-and-home.spec.ts`:
   - the label test now finds counted links by label, because a counted item's `href` changes once its count loads;
   - Maya's count is compared before and after Jane's draft, because 20-14's seed gave Maya requests of her own;
   - the drawer's count is checked as the sum of its items.
7. **The e2e helper's comment** still says `My own requests`. Form 17 freezes the helpers.

## Finding for the pilot

- **F-1 is still open.** Ruling P20-E2 made the Phase 7 seed fix 20-16's first step, but 20-16 did not do it: `seed-analyst-insights.ts` is unchanged since Phase 17.
  - Failing now: `analyst-insights.spec.ts` (2 here) and, by the local CI baseline, `analyst-insights-seed.integration`, `accessibility.spec.ts` (phase 07) and `risk-register-workflow.spec.ts` (×2).
  - It is carried as the next unit of work in this session, before 20-20.
