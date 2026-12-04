---
phase: 20-oversight-registers-and-post-release-tracking
plan: 22
subsystem: web register risk detail after release (post-release panel, close and reopen, residual review, control delivery, withheld states); the analyst released record's caption and register links
tags: [web, D-06, D-13, D-14, D-15, D-16, D-29, G-1, G-11, G-14, X-57, RISK-04, RISK-05, UAT-046]
status: complete
requires: [20-08, 20-10, 20-16, 20-17, 20-18, 20-21]
provides:
  - "features/risks/post-release: PostReleasePanel, CloseRiskDialog, ReopenRiskDialog, ResidualReviewSheet, ControlDeliverySheet, post-release-domain"
  - "risk-service: closeRisk, reopenRisk, recordResidualReview, recordControlDelivery, listRiskProgressNotes; risk-actions: their Server Actions"
  - "the analyst released record's §8 caption and /app/risks/{id} links"
affects: [20-23]
tech-stack:
  added: []
  patterns: ["post-release panel and its dialogs and sheets loaded with next/dynamic from the client risk detail", "notes for the analyst read from the analyst's own risk history (progress-noted rows)"]
key-files:
  created:
    - apps/csrm/src/features/risks/post-release/post-release-panel.tsx
    - apps/csrm/src/features/risks/post-release/post-release-domain.ts
    - apps/csrm/src/features/risks/post-release/close-risk-dialog.tsx
    - apps/csrm/src/features/risks/post-release/residual-review-sheet.tsx
    - apps/csrm/src/features/risks/post-release/control-delivery-sheet.tsx
    - apps/csrm/src/features/risks/post-release/post-release-panel.test.tsx
    - apps/csrm/src/features/risks/post-release/residual-review-sheet.test.tsx
  modified:
    - apps/csrm/app/(app)/app/risks/[documentId]/page.tsx
    - apps/csrm/src/features/risks/risk-details.tsx
    - apps/csrm/src/features/risks/risk-details.test.tsx
    - apps/csrm/src/features/risks/risk-service.ts
    - apps/csrm/src/features/risks/risk-actions.ts
    - apps/csrm/src/features/risks/mitigation-control-list.tsx
    - apps/csrm/src/features/treatment/progress-notes.tsx
    - apps/csrm/src/features/treatment/evidence-section.tsx
    - apps/csrm/src/features/assessments/released-assessment.tsx
    - apps/csrm/src/features/assessments/released-assessment.test.tsx
    - docs/references/served-operations.json
decisions:
  - "Notes for the analyst come from the analyst's own history read (progress-noted rows, at most 500 rows), because the register detail serves no notes (20-10)"
  - "The withholding part is named from the analyst's own my_risks read, which succeeds exactly when they hold a part"
  - "Close and reopen are composed from the shadcn AlertDialog primitives at 640px, since ConfirmDialog has one 480px size and a generic Reason field"
  - "Record delivery lives on the existing Mitigation controls rows (an optional onRecordDelivery on MitigationControlList), not duplicated in the panel"
  - "The analyst released record is released-assessment.tsx's analyst branch, not assessment-detail.tsx (the analyst request page)"
metrics:
  completed: 2026-12-02
actuals:
  tokens: 33359
  tasks: 3
  commits: 8
---

# 20-22 Summary: the analyst's post-release panel, close and reopen, residual review, control delivery, and the released record's links

A released risk's register detail now carries its living treatment for the Security Analyst: Treatment (20-16's tracking panel, 20-17's progress notes and evidence), Decision review read-only, and Residual review with `Record residual review`; each mitigation control gains `Record delivery`, and the header adds `Close risk` or `Reopen risk` before `Show history`, each behind a governance confirmation with a reason. Every act is drawn from the server's `allowedActs`; an analyst withheld by separation of duties reads §7.5's line in place of every act. The analyst's released record says it stands as released and links each risk number to the register.

## Commits

| Task | SHA | Subject |
| --- | --- | --- |
| 1 RED | `c9edcfb9` | test(20-22): expect the analyst's post-release panel with close and the withheld states |
| 1 GREEN | `82640093` | feat(20-22): close and reopen released risks from the register |
| 1 fix | `b39f47c4` | fix(20-22): keep the refusal-copy guard's literal out of the post-release folder |
| 2 RED | `a9e53dbf` | test(20-22): expect residual reviews and control delivery after release |
| 2 GREEN | `87100492` | feat(20-22): record residual reviews and control delivery from the register |
| 3 RED | `0a713f49` | test(20-22): expect the analyst's released record to link to the register |
| chore | `24cffff3` | chore(20-22): record the register's analyst acts as web callers in the served-operations inventory |
| 3 GREEN | `97813980` | feat(20-22): link the analyst's released record to the living register |

## What now exists

- **`features/risks/post-release/`**
  - `post-release-panel.tsx` (`PostReleasePanel`, client, loaded with `next/dynamic` from `risk-details.tsx`): §7.5's withheld `Alert` (info) first when `withheldReason` is set; h2 `Treatment` (the `Risk closed` alert, `TrackingPanel` or the accepted line, then h3 `Progress notes` and h3 `Evidence`); h2 `Decision review` (`DecisionReview` with `canReview={false}`, so no form, G-14); h2 `Residual review` (`Last reviewed by {name} · {date}` and the rationale, or `Not reviewed since release`, and `Record residual review`, outline small).
  - `close-risk-dialog.tsx` (`CloseRiskDialog`, `ReopenRiskDialog`): 640px confirmations from the shadcn AlertDialog primitives; §7.2's title, body and incomplete-treatment line, `Reason for closing`/`Reason for reopening` (required, ≤500), `Close risk` (`Closing…`)/`Keep open`, `Reopen risk`/`Keep closed`; Y2 refusals keep the reason; toasts `{n} closed.` and `{n} reopened. Tracking resumes.` (no Undo).
  - `residual-review-sheet.tsx` (`ResidualReviewSheet`): side sheet `Record a residual review of {n}` with 18's `MatrixPickerPanel` (derived rating, override and its reason), `Control effectiveness (optional)`, required `Rationale` with its hint and error, §7.1's three lines, `Record review`/`Keep current rating`; toast `Residual review of {n} recorded.`; a stale base shows §4.5's alert with input kept.
  - `control-delivery-sheet.tsx` (`ControlDeliverySheet`): side sheet `Record delivery of {control label}`; control, owner and due date read-only; `Status` offers the current status and only the allowed moves (Implemented, Retired from Planned; Retired from Existing; no field otherwise); `Implemented on`, `Review by`, `Effectiveness`, `Evidence`; only changed facts are sent on the values read; `Save delivery`/`Keep as it is`; toast `Delivery of {control label} recorded.`.
  - `post-release-domain.ts` (plain, zod-free, the only post-release module in the route's first load): `hasPostRelease`, `closureActOf`, `analystMayAct`, `treatmentIncomplete`, `decisionReviewerOf`, `withholdingPartOf`, `deliveryMovesOf`, `residualReviewLines`, `PostReleaseReads`.
- **`risk-details.tsx`:** mounts the panel after the released notice; header `Close risk`/`Reopen risk` (outline, before `Show history`); the close, reopen and delivery dialogs and sheets load on demand (`ssr: false`).
- **`mitigation-control-list.tsx`:** optional `onRecordDelivery` draws `Record delivery` (ghost small, named `Record delivery of {control label}`) on each row.
- **Typed layer:** `risk-service.ts` gains `closeRisk`, `reopenRisk`, `recordResidualReview`, `recordControlDelivery` (registered with the parity guard as `RiskReviewStateResponse`) and `listRiskProgressNotes`; `risk-actions.ts` gains `closeRiskAction`, `reopenRiskAction`, `recordResidualReviewAction`, `recordControlDeliveryAction` (closed zod schemas, `revalidatePath` of the register and the detail, `RiskReviewActionResult` with Strapi's status and reason).
- **Page (`/app/risks/[documentId]/page.tsx`):** for a released risk with its post-release block it reads, in parallel and each failing soft: the notes and evidence of a tracked treatment, the viewer's own `my_risks` read only when `withheldReason` is `holds-part` (to name the part), and the assessment's scale only when `record-residual-review` is allowed.
- **Analyst released record (`released-assessment.tsx`, analyst branch):** under `Identified risks`, `Risks as they stood at release. The Risk register shows each risk now.`; each risk number's h3 holds a `RecordLink` to `/app/risks/{id}`. Values stay the released read's; a participant keeps 20-18's caption and no link.
- **20-17's `ProgressNotes` and `EvidenceSection`** gain `closedLine` (default true), so a withheld analyst on an open risk is not told the risk was closed.
- **`docs/references/served-operations.json`:** the four operations record `src/features/risks/risk-service.ts` as their web caller (regenerated with `served-operations:write`; its check then passed 15/15 without the write flag).

## Verification

| Verify | `$S` file | Log | Result | Counts | Duration |
| --- | --- | --- | --- | --- | --- |
| Task 1 (first) | `22-T1-verify.sh` | `22-T1-verify-1.log` | `EXIT=1` | vitest 295/295; failed at the `lib/api/refusal-copy` grep (it found the panel test's own guard literal; fixed in `b39f47c4`) | <1 min |
| Task 1 | `22-T1-verify.sh` | `22-T1-verify.log` | `EXIT=0` | vitest 18 files, 295 passed; typecheck, style 0 violations; performance spec 18 passed (1.8m); form 14 all within | 16:59:40 to 17:01:42 |
| Task 2 | `22-T2-verify.sh` | `22-T2-verify.log` | `EXIT=0` | vitest 11 files, 273 passed; typecheck, style; performance 18 passed (1.9m); form 14 all within | 17:09:27 to 17:11:33 |
| Task 3 | `22-T3-verify.sh` | `22-T3-verify.log` | `EXIT=0` | web suite 351 files, 9,948 passed; typecheck, style, lint; full Playwright `364 passed (52.2m)`, 40 skipped; form 14; form 17 | 17:17:34 to 18:10:39 |

The full run's line: **`E2E expected=364 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`**. The tree was clean after every run.

Before Task 3's GREEN commit: full web suite 351 files, 9,948 passed (46.2s, `22-T3-websuite.log`; the first run, `22-T3-websuite-1.log`, failed only `contract-operation-chain` until the inventory chore `24cffff3`); `lint` (typecheck and style) passed; form 17's two groups (`22-form17.sh`, from `PHASE_20_GATE`'s copy) printed `FORM17_OK`.

### Verify substitutions

- **P20-E3:** `git rev-list --merges --first-parent "$BASE"..HEAD` in all three verifies.
- **P20-E5 (form 14):** the Risks route's entry reads `460000,460000` in all three.
- **P20-E5 (form 17):** Task 3 reads `GREF` from `PHASE_20_GATE` and extracts the script from `"$GREF":"$G"`; `BASE="$BASE" bash -c "$GX true"` as written.
- **Executor substitution, pending the pilot's confirmation:** Task 3's caption grep reads `AD=apps/csrm/src/features/assessments/released-assessment.tsx` for the written-ahead `assessment-detail.tsx`. As built, `assessment-detail.tsx` is the analyst's *request* page (`/app/review/requests/{id}`), which lists no risks; the analyst released record with `Identified risks` is `ReleasedAssessmentDetailView`'s analyst branch in `released-assessment.tsx`. The byte-for-byte grep against `assessment-detail.tsx` exits 1.

### Route bytes (E-1 and form 14)

| Route | Before T1 GREEN (`cbbd56f9`) | After T1 (`b39f47c4`) | Before T2 GREEN | After T2 (`87100492`) | Before T3 GREEN (`0a713f49`) | After T3, full run (`97813980`) |
| --- | --- | --- | --- | --- | --- | --- |
| `/app/risks/{documentId}` (limit 295,000) | 270,816 | 271,478 (+662) | 271,478 | 272,445 (+967) | 272,449 | 272,444 (−5) |
| `/app/requests/{documentId}` | 283,508 | 283,389 | 283,389 | 283,486 | 283,487 | 283,482 |
| `/app/risks` | 289,455 | 289,173 | 289,173 | 289,569 | 289,571 | 289,566 |
| Risks route (P20-E5 460,000) | 300,173 | 299,349 | 299,349 | 299,733 | 299,733 | 299,732 |
| `/app/assessments/{documentId}` | 284,597 | 284,314 | 284,314 | 284,709 | 284,712 | 284,809 (+97) |
| `/app` | 234,543 | 234,261 | 234,261 | 234,657 | 234,659 | 234,654 |

- `/app/risks/{documentId}` moved 270,816 → 272,444 over the plan (+1,628), 22,556 under its limit. The measured fixture (`RSK-DEV-MUTABLE-001`) is unreleased, so the panel's chunk is not on it; the growth is the header's act button, the plain domain module and the three `next/dynamic` loaders.
- **Task 2's pre-GREEN E-1** could not run at the RED commit: Next's build type-checks the tests, and the RED tests import the not-yet-written sheets (`Failed to type check`, `22-T2-e1-before-1.log` and `22-T2-e1-before.log`). The bundle-identical tree (`b39f47c4`, test files apart) measured by Task 1's verify stands as Task 2's before-figure. Task 1's E-1 ran before its RED commit (`cbbd56f9`), which also differs only in tests.
- No `HEADROOM_FAIL` or `FLOOR_STOP` at any measurement; no budget, override or gate change.

## Deviations from Plan

### Written-ahead names followed by the code

1. **The analyst released record** is `released-assessment.tsx` (analyst branch), not `assessment-detail.tsx`; Task 3's cases are in `released-assessment.test.tsx` (its own describe), not `risk-details.test.tsx`. See the verify substitution above.
2. **`TrackingPanel` takes no `viewer: "analyst"`;** as built it draws from `allowedActs`, so the panel passes the server's acts (none when withheld) and `viewerIsTreatmentOwner={false}`.
3. **`Record delivery` is on `MitigationControlList`'s rows** (§7 item 4), wired through `risk-details.tsx`, rather than in the panel, so the controls are not listed twice.

### Auto-fixed issues

1. **[Rule 3 - Blocking] Verify grep found the test's own literal** (`b39f47c4`): the panel test's guard string `lib/api/refusal-copy` sat in the post-release folder the verify greps; it is now built from parts.
2. **[Rule 3 - Blocking] The served-operations inventory** (`24cffff3`): `contract-operation-chain` requires the inventory's `webCallers` to match the web's calls; regenerated with `served-operations:write` (20-17's and 20-21's practice). No operation, grant or specification changed.
3. **[Rule 2 - Correctness] `closedLine` on `ProgressNotes` and `EvidenceSection`:** without it a withheld analyst on an open risk would read `Notes closed when this risk was closed.`
4. **[Rule 3] Sheet imports in tests are dynamic** (`await import`), because the plan's static-import check reads the whole feature folder, tests included (in `87100492`).
5. **[Rule 3] `closeRisk`'s body is passed `as never`:** openapi-fetch's body type drops the contract's null-only `base.closureDate`; the function's own signature types it.
6. **One panel assertion's matcher** (`toHaveTextContent` for the `Last reviewed by …` line, which spans a `<time>`) was adjusted in the GREEN commit; the behaviour asserted is unchanged.

## Executor decisions (pending the pilot's confirmation)

1. **Progress notes for the analyst** come from the analyst's own `GET /v1/risks/{id}/history` (`progress-noted` rows, the same rows the owner read lists), at most five pages of 100, oldest first. The register detail serves no notes (20-10), and no contract change was made; a failed read leaves the list out. A contract field for the notes would be the cleaner long-term source.
2. **The withholding part** (§7.5's `{part}`) is read from the analyst's own `my_risks` read, which Strapi admits exactly when they hold a part; the first of risk owner, executive approver, treatment owner is named. If that read fails, the alert shows Y2's approved fallback with the link.
3. **Withheld means no act at all** (§7.5): the panel passes no acts to the treatment sections, though Strapi still allows treatment work to a human analyst who raised the request.
4. **Close and reopen** use the AlertDialog primitives at 640px (ConfirmDialog has one 480px size and a generic `Reason` field); the reason error shows on pressing the primary, never a disabled control. Reopen's pending label is `Reopen risk` (no approved `Reopening…`).
5. **The residual sheet opens on the matrix picker**; `Apply rating` takes the picked values into the review (18's picker), and §7.1’s unchanged line stays until a different rating is applied, which warns before a pick left unapplied is recorded as unchanged. `Control effectiveness (optional)` starts at `Not specified` (the project's approved empty option) and is sent only when chosen.
6. **The delivery `Status` select** lists the current status first, then only the allowed moves, so recording evidence or a review date never forces a status change; a status with no moves draws no status field.
7. **After an act** the dialog or sheet toasts, closes and calls `router.refresh()`; the action's `revalidatePath` also returns the re-read page, so `allowedActs` (Reopen after Close) come from the server, never from the client.
8. **The released notice** (`Released assessment - read only … can no longer be changed.`) is unchanged: e2e pins it, and changing its copy needs an approved line.
9. **The residual review's scale** is the assessment's published scale from the analyst assessment read, read only when the review is allowed.

## Known Stubs

None.

## Threat Flags

None: the four operations, their grants and refusals are 20-08's; the web adds only their typed calls and Server Actions (T-20-48: acts only from `allowedActs`, the withheld alert in their place; T-20-48a: the panel, dialogs and sheets on demand, the route within 295,000; T-20-49: the close and reopen dialogs require a reason).

## TDD Gate Compliance

Each task has a `test(20-22)` RED commit before its `feat(20-22)` GREEN commit (`c9edcfb9` → `82640093`; `a9e53dbf` → `87100492`; `0a713f49` → `97813980`); each RED run failed for the missing behaviour.

## Self-Check: PASSED
