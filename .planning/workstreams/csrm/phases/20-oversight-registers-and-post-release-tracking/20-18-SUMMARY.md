---
phase: 20-oversight-registers-and-post-release-tracking
plan: 18
subsystem: web My risks and treatments (route, list, export, capability), the released page's Track this risk, route budgets
tags: [web, D-20, D-21, D-29, ADR-0004, CSV-01, RISK-05, RISK-06, UAT-058]
status: complete
requires:
  - 20-09 the my_risks list, summary and export operations
  - 20-14 the RSK-E2E-P20-* fixtures
  - 20-16 and 20-17 the owner risk page
provides:
  - "/app/my-risks (route group (list)): page.tsx, loading.tsx, error.tsx"
  - "features/my-risks: my-risks-domain, my-risks-schema, my-risks-service (listMyRisks, myRisksSummary, trackableRiskIds, exportMyRisks), my-risks-list"
  - "capability my-risks:read; heading myRisks; description myRisks; exportMyRisksAction; DataTable countLabel"
  - "released-assessment: Track this risk and its caption on the viewer's own released risks"
  - "performance.spec: /app/my-risks and /app/my-risks/{documentId} in KEY_ROUTES at the default budget"
affects: [20-19, 20-20, 20-22, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 6
---

# 20-18 Summary: My risks and treatments, and Track this risk from the released assessment

## Commits

| Commit | What |
|---|---|
| `9b19ccf2` | RED (Tasks 1 and 2): the domain and list tests, the capability cases, the copy guard's entries |
| `de1e1505` | GREEN (Tasks 1 and 2): the list, filters, sort, export, capability, heading, the `(list)` route group, the inventory's web callers |
| `ebdb8a41` | Task 3: the two `KEY_ROUTES` entries, alone |
| `e3d13a76` | Task 3 RED: Track this risk |
| `a9e46d35` | Task 3 GREEN: Track this risk on the viewer's own released risks |
| `2b67bdb4` | Fix after the browser check: each phone card is one stretched risk link with the chevron |

## What now exists

- **`/app/my-risks`** (in the route group `(list)`, so its loading boundary never wraps `/app/my-risks/{documentId}`; `list-boundary-scope.test.ts` found this). The page checks `my-risks:read` before any read, closes the URL's query with `buildMyRisksQuery` (an unknown parameter or value is dropped), reads `GET /v1/my_risks` through the typed server client, and passes the server's UTC date.
- **The list** (`my-risks-list.tsx`):
  - From 768px: §2.2's nine columns, with one link per row (`Risk`): to the owner page once released, to `#your-decisions` before.
  - Below 768px: one card per risk. The risk number is the one link, stretched over the card, with the chevron.
  - The toolbar: `Search risks`, `Show` (Needs you, Open, Closed; Open by default, kept out of the address), the Part, Status, Due state and Stage selects with chips and `Clear filters` (which keeps Show), and a full-screen `Filter my risks` sheet on phones with `Show {n} risks`.
  - The count reads `{n} {risk|risks}`, through the DataTable's new optional `countLabel`; every other list still reads `{n} results`.
  - Sorting: Risk, Residual rating, Treatment (the resolve date; §2.2 has no `Resolve by` column) and Review by. With no sort, the server's needs-you order.
  - The states: `No risks yet`, `No risks need you`, `No risks match these filters`, `We couldn’t load your risks` with `Try again`, the permission state, and a server-module skeleton.
- **Export** (X-30; F-W17): a plain `Export` button. Its click imports 19's `ExportButton` and mounts it with `openOnMount`, titled `Export my risks and treatments`, with the `my-risks` view and the list's closed query. `exportMyRisksAction` refuses an unknown Show, select, sort or key, and `exportMyRisks` calls `GET /v1/my_risks/export`.
- **Capability** `my-risks:read`, anchored to `GET /api/v1/my_risks` and its summary. Every development role holds it.
- **Released page** (§8): for a released assessment, a participant who holds `my-risks:read` gets `trackableRiskIds`. These are read from `my_risks?assessment=` across every page, Open and Closed, and a failed read gives none. The page then shows the caption and `Track this risk` on exactly those risks; the section keeps `id="released-risks"`.
- **`myRisksSummary()`** is in the service, unused by this plan; 20-19's Home reads it. The capability needs both anchors called by the web, and the inventory records it.
- **Served-operations inventory**: `served-operations:write` recorded the web callers of the my_risks list, summary, export and `{riskId}/history` (20-17's owner read). The check run passes 15/15.

## Verification (targeted; "Validation scope" of the single-agent prompt)

Change set `e1ca5126..2b67bdb4`: `apps/csrm` (the my-risks feature, the route, `data-table.tsx`, `page-headings.ts`, `page-descriptions.ts`, the capabilities, the export action, `released-assessment.tsx` and its page, `performance.spec.ts` and the tests) plus `docs/references/served-operations.json`. No `apps/backend` source changed.

- **Web unit suite:** 9,801 passed and 4 failed on the first run, which is wider than the selection, because `data-table.tsx` and `page-headings.ts` reach most lists.
  - Two failures were guards this plan's change reaches: the headings map, and the list boundary that wrapped the owner page. Both were fixed.
  - Two were `risk-table-saving` and `risk-table-views` timeouts under load. They pass alone, and they are the known load flakes on this host.
  - The rerun of the affected files: 750/750.
- **Typecheck, the style check and `lint`:** clean.
- **E2E**, one desktop harness run at `a9e46d35`: 27/27 passed in 5.8 min. It ran:
  - `performance.spec.ts` (every `KEY_ROUTES` entry);
  - `assessment-release-workflow.spec.ts` (the participant's released page);
  - `risk-table.spec.ts:1499` ("read-only and participants");
  - a temporary browser check, not committed, of both my-risks routes and the released link at 375 and 1440, with axe (no serious or critical violations), no console errors, and screenshots.
- **Route figures** (form 14), before at `966221e9` and after at `a9e46d35`:

  | Route | Before | After |
  |---|---|---|
  | `/app/review/assessments/{id}/risks` (floor 299,850) | 299,525 | 299,522 |
  | `/app/risks` | 297,032 | 297,152 |
  | `/app/requests` | 279,369 | 279,467 |
  | `/app/assessments/{id}` | 284,272 | 284,330 |
  | `/app/my-risks` | new | **278,125** |
  | `/app/my-risks/{id}` | new | **267,609** |

  Every route is within its limit. No budget or override changed.
- **Backend:** `served-operations.integration` 15/15 in check mode.
- **Static:** the plan's text checks, the unchanged budgets, and form 17's `lms-fixed-inputs` and `e2e-helpers` groups, under P20-E3's `--first-parent` walk: all pass (`STATIC_OK`).
- **Not run:** form 12's full detached Playwright run. It is replaced by the targeted selection above, as the single-agent prompt's "Validation scope" requires, and left for 20-23's phase gate. The whole Strapi suite was not run either (no backend source changed).
- **After the E2E run:** the phone-card fix (`2b67bdb4`) changed only the card's markup, and its unit tests passed. The routes are measured again by 20-19's E-1.

## Deviations

1. **The E-1 before Task 1's GREEN** could not build at the RED commit, because `next build` type-checks the RED test files, which import modules not yet written. The before-figures are this session's E-1 at `966221e9`, 16/16.
2. **Tasks 1 and 2 shared one RED and one GREEN commit**: the toolbar, filters and export are one module.
3. **The list route is in `(list)`** (`app/(app)/app/my-risks/(list)/`), so its loading boundary does not wrap the owner page. The copy guard and the zod boundary name the new paths.
4. **Files beyond the plan's list:**
   - `export-actions.ts` and its test (the action the export needs);
   - `page-descriptions.ts` (§2.1's description);
   - `data-table.tsx` (`countLabel`);
   - `navigation.test.ts` (the heading);
   - `capability-adapter.ts` and its test;
   - the served-operations inventory.
5. **The resolve-date sort is on the `Treatment` column**, because §2.2 lists no `Resolve by` column.
6. **The Treatment caption** uses 20-16's short date (`Resolve by 30 Dec 2026`), as the owner page does.

## For later plans

- At 1440 with the sidebar, the nine columns overflow, and `Treatment owner`, `Review by`, `Next step` and `Assessment` sit behind the table's horizontal scroll. This is for 20-23's UI review: a column chooser (18-03's `columnChoice`) or narrower columns.
- The owner history's empty state reads 16's `No changes recorded yet · Changes to this risk are listed here from now on.`. An owner-specific line may be wanted.
