# 20-17 progress (in progress, 2026-11-30)

20-17 is not complete. This file records what has landed and what is left, for the next session; the SUMMARY is written when the plan completes.

## Landed

- **Task 1** (`6fb415ef`): the three reasoned change sheets (`treatment-change-sheet.tsx`), the panel's change row drawn from `allowedActs`, `changeTreatment` and `changeTreatmentAction`; `treatment-change-sheet.test.tsx` (4 cases).
- **Task 2** (`462fb380`):
  - progress notes (`progress-notes.tsx`, with `addProgressNote` and `addProgressNoteAction`);
  - evidence (`evidence-service.ts`, `evidence-actions.ts`, `evidence-section.tsx`): the page loads the list for a tracked treatment;
  - the body limit's two paths, `/^\/app\/my-risks\/[^/]+$/` and `/^\/app\/risks\/[^/]+$/`, with `proxy.ts` unchanged;
  - tests: `progress-notes.test.tsx` (5), `evidence-section.test.tsx` (5), and `action-body-limit.test.ts` moved to the new paths.
- **Task 3, the decision review part** (`cb5312fa`): `decision-review.tsx`, the domain's `reviewAuthorityLine`, `reviewOpen` and `addCalendarMonths`, `reviewDecision` and `reviewDecisionAction` with the `RiskReviewStateResponse` parser; `decision-review.test.tsx` (5).
- Each module is in the copy guard's `guardedFiles`, and the parity guard lists `evidence-service.ts` (parsers and the download file response) and `evidence-actions.ts` (parser-free).
- Verified: the treatment feature, the attachments feature, the body limit, the copy, parity and boundary guards (Vitest), the web typecheck and the style check.

## Left

1. **The owner history** (Task 3's second half):
   - a parser for `OwnerRiskHistoryResponse`;
   - `getMyRiskHistory` and its action (`GET /v1/my_risks/{riskId}/history`, page and pageSize);
   - `risk-history-sheet.tsx`'s `source` prop (`analyst` unchanged, `owner` through the owner read);
   - the owner frame's description `Changes since this risk was released, newest first.` and the end line `Changes before release aren’t shown here.`;
   - a null-actor `scheduled-run` row reading `{instant} by CSRM` (check `nameOf` in `risk-curation-domain.ts`);
   - the `History` action in `owner-risk-view.tsx`'s header;
   - the `risk-history-sheet.test.tsx` cases.
2. **Earlier reviews ({k})** in the decision review. The owner read serves `lastConfirmation` only, not the earlier reviews; decide whether the history covers them or the read needs a field (a contract change would be a gate).
3. Form 17's two groups and `lint` before the plan's last commit; the SUMMARY; STATE and ROADMAP.

## Executor decisions so far, pending the pilot's confirmation

1. **The evidence row's note link** reads `Progress note`. §3.5 gives the column (`Note`, a link to the note it came with), not the link's words.
2. **A pending upload or removal** holds the row's buttons disabled while it runs. These are not change actions withheld by part, which UI-D5 is about.
3. **The not-confirmed line** (`{name} didn’t confirm the acceptance on {date}: “{reason}”. …`) is not drawn: the owner read serves no reason for it.
