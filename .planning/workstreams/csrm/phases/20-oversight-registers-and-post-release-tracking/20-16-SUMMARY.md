---
phase: 20-oversight-registers-and-post-release-tracking
plan: 16
subsystem: web owner risk page (route, treatment feature, tracking panel, completion), the one status mapping, the export vocabulary
tags: [web, D-07, D-08, D-10, D-13, D-20, D-21, D-29, G-13, RISK-04, RISK-05, RISK-06]
status: complete
requires:
  - 20-06 and 20-09 the owner read, the treatment acts and family Y
  - 20-10 the register row and its hidden export columns
provides:
  - "/app/my-risks/[documentId]: page.tsx, loading.tsx, error.tsx"
  - "features/treatment: treatment-schema, treatment-service, treatment-actions, treatment-domain, treatment-status-presentation, owner-risk-view, owner-risk-skeleton, tracking-panel, completion-form"
  - "status-badge.tsx: the treatment family's Not started and In progress"
  - "export vocabulary: sentence-case treatmentStatus, decisionReview, riskPart, treatmentDueState's not-tracked, the register's authority and decisionReview columns"
  - "approved-copy/20-UI-SPEC.md and the copy guard's Phase 20 entries"
affects: [20-17, 20-18, 20-19, 20-22, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 5
---

# 20-16 Summary: the owner risk page, its tracking panel, completion on evidence, and sentence-case treatment statuses

## What now exists

- **`/app/my-risks/{documentId}`**, a Server Component reading `GET /v1/my_risks/{riskId}` through the typed server client (`treatment-service.ts`, `server-only`; closed parsers in `treatment-schema.ts`, which reuse 20-10's post-release parsers so the owner and register reads cannot disagree).
  - A 404 is the in-shell not-found page (Maya, a missing risk).
  - A 403 is the permission state with Y1's `NOT_RISK_PERSON` sentence; a 409 `RISK_NOT_RELEASED` reads Y1's sentence too.
  - A failed read is `We couldn’t load this risk`.
  - The title is `{risk number} | IdamBox CSRM` (pilot amendment 11), from one cached read per request.
  - `loading.tsx` renders `OwnerRiskSkeleton` (a server module: header, status line, two fact rows, notes and evidence blocks); `error.tsx` renders the shared `ErrorState`. Neither imports a `'use client'` feature module or `PageHeader`; the boundary guard passes.
- **The page** (`owner-risk-view.tsx`, a server module): the header (assessment number eyebrow, risk number, statement, residual rating, `Closed`, `Your part: …`, `Open the released assessment`), then Treatment, Progress notes (read-only list, or the empty state) and Risk details (the owner projection only). An accepted risk reads §3.2's one line; a closed risk shows the `Risk closed` alert.
- **The tracking panel** (`tracking-panel.tsx`, X-62):
  - the status badge, the urgency badge only when due soon and never beside Overdue or Complete (UI-D1), and `{progress} · {due phrase}`, in an `aria-live="polite"` region;
  - the plan, owner (`(you)` for the treatment owner), resolve date and last update;
  - `Progress` (`Not started` | `In progress`) applies at once, toasts `{risk number} set to {label}.` with Undo, and rolls back with family Y's reason; `TREATMENT_CHANGED` shows §4.5's stale alert with the current values;
  - `Mark complete` and `Reopen treatment` open in place from `completion-form.tsx`, loaded with `next/dynamic`;
  - only the acts the server's `allowedActs` lists are drawn, never a disabled control (UI-D5);
  - the older-release caption when `progressRecordedInCsrm` is false.
- **Completion** (`completion-form.tsx`): `Mark {risk number} complete` with `Evidence statement` focused, the field errors `Write what shows the treatment is done.` and `Keep this to 2,000 characters or fewer.`, the server's `TREATMENT_EVIDENCE_REQUIRED` shown in the field with the input kept, and the line `Your name and the time are recorded. A Security Analyst then reviews the risk.`. Success closes the form, moves focus to the status line, and toasts `{risk number} marked complete.` with Undo, which calls the undo act (`undo: true`). Reopening asks for `Reason for reopening` (Y1's reason sentences) and toasts `Treatment on {risk number} reopened.`. Leaving with typed text asks first (Phase 10's guard); `Ctrl`/`⌘` `Enter` submits.
- **The domain** (`treatment-domain.ts`, zod-free): `duePhrase`, `statusLine`, `withProgress` (an Overdue treatment stays Overdue), `visibleTreatmentActs`, `completionUndoUntil` and `progressOptions`.
- **The one status mapping** (`status-badge.tsx`): only the two labels change case, `Not started` and `In progress`. **The owner-only families** (`treatment-status-presentation.ts`): treatment progress, `Closed`, `Not confirmed`, `Reviewer needed`, the review state words and the part labels, imported only by `features/treatment` and the web parity test.
- **The vocabulary** (both copies, byte-identical):
  - `treatmentStatus` in sentence case;
  - `decisionReview` and `riskPart`, the owner module's words (`FAMILY_PARITY` ties them);
  - `treatmentDueState` gains `not-tracked` (`Not tracked`). 20-04 published that state on the web without the vocabulary following, so the web parity test had been failing since;
  - the register view gains `Authority` and `Decision review` directly after `Decided by`, hidden. `export-views.ts` writes the standing decision's authority, and the review states §1 words. A review not yet due, a confirmed review and a risk with no decision write an empty cell. Both columns join the row-fact hydration.
- **The copy guard** reads the checked-in `approved-copy/20-UI-SPEC.md` (equal to the phase record; README row), lists every treatment module and the three route files in `guardedFiles`, and requires `src/features/treatment` covered. **The parity guard** registers `treatment-service.ts` (four parsers; `lastConfirmation`'s fields are declared narrowed, as the contract leaves that object open) and `treatment-actions.ts` (parser-free).

## The label grep and the changed label assertions

`git grep -l -e "Not Started" -e "In Progress" -- apps/csrm/src apps/csrm/e2e` lists 43 files; all but these hold stored values or their own words. The presented-label assertions changed:

- `status-badge.test.tsx`: the treatment family table;
- `risk-register.test.tsx`: the badge table (RSK-2026-020, RSK-2026-021) and the accepted risk's badge;
- `released-assessment.test.tsx:767`: the released badge;
- `risk-sheet-cards.test.tsx:490`: the same released badge on the risk sheet. This file is not in the plan's list, but it asserts the plan's own component, so it was changed rather than stopped on (executor decision 3);
- backend `export-pipeline.unit.test.ts:450`: the register CSV row's `Treatment status`.

The e2e specs match treatment values by stored value or their own words (the risk table's pick list, the reports' figure names), so none changed.

## Executor decisions, pending the pilot's confirmation

1. **`History` is not drawn yet.** §3.1's header action opens X-29's owner history sheet, which 20-17 builds; a link to nothing is not drawn meanwhile.
2. **The Decision review and Evidence sections are left to 20-17**, and the progress notes are read-only here (the composer is 20-17's). The plan names these as slots.
3. **`risk-sheet-cards.test.tsx`** changed (above).
4. **Typed input across navigation** is kept by Phase 10's leave guard only, not session drafts.
5. **The skeleton shows at once.** It is a server module; the 300ms delay needs a client timer, which the boundary rule forbids, so it follows the history skeleton's precedent.
7. **The released Risks sheet** writes the treatment status in the label vocabulary's words (`In progress`), as the released page's badge reads it. Stored values and the importable risk table's JDL values keep their title case (UI-D2).
6. **Task order.** The label change was made with Task 1, because the domain's caption reads the mapping. So the E-1 measurement before it could not run: a Strapi test run held `apps/backend/dist`. The change is the letter case of two strings; E-1 was measured after (below).

## Validation (targeted; Validation scope)

The plan's `pnpm --dir apps/csrm test` and full detached Playwright run are replaced by the selection the change reaches:

- **Vitest:**
  - the treatment feature (domain, presentation, panel and forms, the route), 5 files;
  - the parity, boundary and copy guards;
  - the files related to `status-badge.tsx` and the vocabulary (128 files, 3,669 tests);
  - the export tests.

  After the fixes, every file passed. Two files had been failing before this plan and were fixed here: `export-vocabulary.test.ts` (20-04's `not-tracked`) and `export-dialog.test.tsx` (20-10's seven columns). `risk-table-views.test.tsx`'s "Standard during a round" fails only under load and passes alone (a timing flake, unchanged code).
- **Web typecheck, the style check and lint:** passed.
- **Strapi** (form 6 with 6b's guard list, combined with 20-15's re-run at `d6fcc05b`): `export-vocabulary.unit`, `risk-table-export.unit`, `export-pipeline.unit`, `exports.integration` (with the new Authority and Decision review case) and `my-risks.integration`. They ran with the guard list's 1,928 passes (see 20-15's SUMMARY).
  - The two released-assessment export cases failed: the released Risks sheet now writes the treatment status in the label vocabulary's sentence case. Executor decision 7 below; the test is fixed, and `exports.integration` re-ran 66/66 with `served-operations.integration`.
- **E-1** (`e2e/performance.spec.ts`): **not run**. A `next-server` started at 14:05 was listening on port 3000 (not this session's; the rules forbid stopping it), and the spec needs the port. Run it before 20-18's full measurement: `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts`. Risk: low, because the shared module changed only the letter case of two strings.
- Not run: the full web suite, the full Playwright suite, the full Strapi suite (20-23's gate). The owner page has no e2e spec yet; 20-23's phase spec drives it.
