---
phase: 20-oversight-registers-and-post-release-tracking
plan: 17
subsystem: web owner risk page (change sheets, progress notes, evidence, decision review, post-release history), the body limit, the history sheet's owner source
tags: [web, D-11, D-12, D-17, D-18, D-19, D-29, RISK-04, RISK-05, RISK-06]
status: complete
requires:
  - 20-16 the owner risk page, its tracking panel and the treatment feature
  - 20-06 to 20-09 the treatment acts, evidence, decision review and owner history operations
provides:
  - "features/treatment: treatment-change-sheet, progress-notes, evidence-service, evidence-actions, evidence-section, decision-review"
  - "features/risk-curation: the history sheet's source prop (analyst | owner), readMyRiskHistoryAction, the trigger's page variant"
  - "treatment-service: getMyRiskHistory with OwnerRiskHistoryResponse's parser (narrowed pagination)"
  - "action-body-limit: /app/my-risks/{id} and /app/risks/{id} multipart paths"
affects: [20-18, 20-20, 20-22, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 8
---

# 20-17 Summary: the owner page's changes, notes, evidence, decision review and post-release history

## Commits

| Commit | What |
|---|---|
| `6fb415ef` | Task 1: the three reasoned change sheets (resolve date, plan, treatment owner), the panel's change row from `allowedActs`, `changeTreatment` and its action |
| `462fb380` | Task 2: progress notes, evidence (list, upload, download, removal, restore), the body limit's two paths |
| `cb5312fa` | Task 3, first half: the decision review for its reviewer only (`Review acceptance`, `Renew exception`, `Stop accepting`), the `RiskReviewStateResponse` parser |
| `d73aa079` | The served-operations inventory records the owner page's treatment and evidence services as web callers |
| `c1302b95` | Task 3 RED: the owner history cases |
| `465b99fb` | Task 3 GREEN: the owner history source, `getMyRiskHistory`, the owner page's `History` action |
| `14135acd` | The owner history action beside the analyst's; two guards 20-16 missed (below) |

Tasks 1 and 2 and the decision review landed in the session of 2026-11-30 morning (`20-17-PROGRESS.md` records them); this summary covers the whole plan.

## What now exists

- **Change sheets** (D-12; §4.4): the risk owner and a Security Analyst change the resolve date, plan or treatment owner with a required reason; an overdue treatment's sheet says that moving the date clears Overdue; no Undo.
- **Progress notes** (D-11) and **evidence** (D-18) on Phase 14's components; both freeze when the risk closes.
- **Decision review** (D-17; X-64): only its reviewer sees the form, behind the confirmation; analysts never see it, enabled or disabled.
- **Post-release history** (D-19; §12): the history sheet takes `source`.
  - `analyst` (the default) is unchanged: its read, description, honest start and attribution.
  - `owner` reads `GET /v1/my_risks/{riskId}/history` through `readMyRiskHistoryAction` (in `risk-curation-actions.ts`) and `getMyRiskHistory` (in `treatment-service.ts`, whose parser is the analyst history's, with the contract's open `pagination` narrowed to its four counts in the parity guard). The frame reads `Changes since this risk was released, newest first.`, the last page ends `Changes before release aren’t shown here.`, each row reads `{instant} by {name} · {part}`, a person the reader may not see reads by their part, and a `scheduled-run` row with no actor reads `{instant} by CSRM`.
  - The owner page's header carries `History` (outline, the trigger's new `page` variant), loaded on demand as before.
- **Body limit** (R-08-04, for the demo workstream's reverse proxy): multipart posts to `/^\/app\/my-risks\/[^/]+$/` and `/^\/app\/risks\/[^/]+$/` may carry up to the attachment ceiling; `proxy.ts` is unchanged.

## Verification

- Task 3's verify, with ruling P20-E3's `--first-parent` merge walk substituted into its `$S` copy: **EXIT=0** at `14135acd` (vitest treatment, risk-curation and the copy guard 23 files, 735 tests; typecheck; the style check; `lint`; the section and sheet copy greps; form 17's `lms-fixed-inputs` and `e2e-helpers` groups; the clean tree).
- Wider related set (every test importing the changed modules, the web's guard tests under `src/lib`, the parity guard and the risk-link grep test): 39 files, 1,696 passed, 0 failed.
- Tasks 1 and 2's verifies passed when they landed (`20-17-PROGRESS.md`).
- 20-16's outstanding E-1 (`e2e/performance.spec.ts`) ran first this session: **16/16 passed** (4.6 min), so 20-16's routes are within their budgets.
- Not run: Strapi (no `apps/backend` change in this plan) and Playwright beyond E-1. The plan's budgets are measured by 20-18's full run (forms 14 and 15). The browser walk of the owner page at 375 and 1440 is left to the phase gate (20-23).

## Deviations

1. **Two guards 20-16 missed, fixed here.** The risk-link grep test (18-17) found the owner page's hand-built `#risk-` link; it now goes through `participantRiskCardHref` (the same address). The zod boundary test did not list `/app/my-risks/{documentId}`; it now does, so the route is proved to download no zod. Neither was in 20-16's or this plan's verify list.
2. **The owner action's home.** The plan put the owner history's action in `treatment-actions.ts`. Imported from the client sheet, that pulled the `server-only` treatment service into the analyst surfaces' tests (the assessment editor and the risk sheet cards). It lives in `risk-curation-actions.ts`, beside the analyst's, which those tests already mock.
3. **The owner header's action** reads `History` (outline), as §3.1 names it, through a new trigger variant; the analyst header's `Show history` is unchanged.

## Executor decisions, pending the pilot's confirmation

1. The evidence row's note link reads `Progress note` (§3.5 names the column, not the link's words).
2. A pending upload or removal holds its row's buttons disabled while it runs; these are not acts withheld by part (UI-D5).
3. The not-confirmed line (`{name} didn’t confirm the acceptance on {date}: “{reason}”. …`) is not drawn: the owner read serves no reason for it.
4. **Earlier reviews ({k})** in the decision review: not drawn as a list. The owner read serves `lastConfirmation` only; every earlier review is a `decision-reviewed` row in the post-release history the same page opens, so no contract field is added (a contract change would be an operator gate).
5. A person the owner may not see is named by their part (`Risk owner`), with no second `· {part}`; a row with no actor and no part keeps 16's `a Security Analyst`.
