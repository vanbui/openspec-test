# Phase 17 — UI Review

**Audited:** 2026-11-08 at HEAD `2b7bbb70`
**Baseline:** `17-UI-SPEC.md` with Review amendment R1 (2026-11-08); `docs/design/csrm-design-direction.md` X-36 to X-41, §3, §4; `apps/csrm/AGENTS.md`
**Screenshots:** captured through the Playwright harness (two runs; see Captures)
**Interaction captures:** from the Playwright journey (nominate, release, respond, submit, close, decide, reassess) and from the code.

Out of scope as already fixed or ruled: the 94 code review findings in `17-REVIEW.md` and their fixes (`5a608752..HEAD`, 184 commits), including R1 items 1 to 6. None is re-reported here.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | The contract strings match (stage notice, round panel, `Respond to round 1`, My risk assessments, Home). The `Added as` decision note repeats the control code: `Added as 8.24 · 8.24 — Use of cryptography` (F1) |
| 2. Visuals | 3/4 | Clear focal points: the round panel, the stage badge and the `Your risk` tag. At 375 the decision note's `Check` icon wraps onto a line of its own (F2) |
| 3. Color | 4/4 | Ink appears only on the contract's primary pills (`Submit response`, `Release for response`, `Add to`, `Reassess`), the checked segments and record links. The stage badges use the §1 tones (info, warning, success). No hard-coded colours in `features/responses` |
| 4. Typography | 3/4 | Only `text-sm`/`text-xs` with weights 400 and 500 in `features/responses`. The participant page mixes two definition-label styles: uppercase 500 `text-xs` in the overview and Request summary, `.micro-label` 400 in the response and controls, and sentence-case 500 `Evidence` in the response items (F4) |
| 5. Spacing | 3/4 | The nomination sheet's groups are 20px apart; the spec says 24px (F5). The participant page's definition cards have 48px at the top and 24px at the bottom (F6) |
| 6. Experience Design | 3/4 | Every state reached renders, with the expected toasts and confirmations. While released for response, the participant page also shows a lifecycle stepper reading `Current lifecycle state: In review` and `Assessment status: In review` beside the `Released for response` badge (F3) |

**Overall: 19/24**

---

## Top 3 Priority Fixes

1. **F3: the participant page states two stages.** While a round is open, the page shows the `Released for response` badge and the round notice. It also shows the assessment lifecycle stepper, `Current lifecycle state: In review` (Drafted, In review, Released, Closed), and `Assessment status: In review` in the overview. §6.1 lists neither, and X-39's single status mapping is meant to keep a reader from seeing two stages. Fix: hide the stepper and the `Assessment status` row while the stage is `released-for-response` or `with-security-analyst`, or show the stage there. The stepper was kept in place by deviation c74ae38a, so this needs the pilot's ruling.
2. **F1: the `Added as` note repeats the control code.** The note reads `Added as 8.24 · 8.24 — Use of cryptography` (captured at 1440 and 375). §8.2 says `Added as {control label}`. Fix: make the label stored in `decision.controlLabel` the one `controlLabel()` produces (`8.24 · Use of cryptography`), not the option label with its code added in front.
3. **F2: at 375 the decision note's icon sits on its own line.** In `DecisionNote`, the `p` uses `flex-wrap`, so the whole span wraps under the 16px `Check` icon. Fix: drop `flex-wrap`, keep the icon `shrink-0` and let the span wrap inside its own box (`items-start`, icon `mt-0.5`).

---

## Findings

| ID | Severity | File:line (HEAD) | Spec section | Blocks? |
|---|---|---|---|---|
| F1 | WARNING | `apps/csrm/src/features/responses/response-decision-domain.ts:63` (prints `decision.controlLabel`, which is stored as `8.24 · 8.24 — Use of cryptography`) | §8.2 `Added as {control label}`; X-38 | No |
| F2 | WARNING | `apps/csrm/src/features/responses/response-items.tsx:283-284` (`flex flex-wrap` on the note line) | §8.2 (X-11 note style); §8.3 density at 375 | No |
| F3 | WARNING | `apps/csrm/src/features/assessments/released-assessment.tsx:314` (stepper), `:321` (`Assessment status`) | §6.1 order and frame; §1 / X-39 single status mapping; §14.5 / X-41 | No (needs a pilot ruling: deviation c74ae38a) |
| F4 | WARNING (minor) | `released-assessment.tsx:66`, `:320`, `:331` (`text-xs font-medium uppercase tracking-wide`) against `response-form.tsx:434` (`.micro-label`) and `response-items.tsx:264` (`text-xs font-medium`, sentence case) | Typography: definition labels are micro-label 400; §6.1 item 4 (`.micro-label`) | No |
| F5 | WARNING (minor) | `apps/csrm/src/features/responses/nomination-sheet.tsx:162` (`gap-5`, 20px) | Spacing: 24px between sheet groups (X-13); "Exceptions: none" | No |
| F6 | WARNING (minor) | `released-assessment.tsx:319`, `:540`, `:558` (`CardContent pt-6` inside `Card py-6`: 48px at the top, 24px at the bottom; `dl gap-5` is 20px) | Spacing: 16px card padding, §3.9 steps; §6.1 items 4 and 5 | No |

### Pillar notes

- **Copywriting:** Exact: the risk owner's stage notice (`…on your 1 risk. Nothing here is final.`), `Round 1: your response`, `1 of 1 risk has a response`, `Saved at {time}`, `Respond to round 1` and `Your part: Requestor · Risk owner · 3 risks` (§14.1), Home's `Round 1 · Released for response 8 Nov 2026` / `Respond to round 1.` (§14.2), the `With others` description, and `View all 1 in My risk assessments`. No `Submit`/`OK` generics.
- **Visuals:** The round panel and the `Your response` well (X-37) read as distinct zones. The phone sheet (`Your response: RSK-…`, `Close`, `Done`) opens over the card at 375 as §7.3 says. The X-36 participant panel keeps `Submit response` full width at 375.
- **Color:** The response well uses the inset colour; `Awaiting decision` uses the warning tone; the stage badges are info, warning and success. No `#hex` or `rgb()` in `features/responses`.
- **Typography:** `features/responses` uses `text-sm` 72 times and `text-xs` 22 times; its only weight is `font-medium` (22). Page titles are Instrument Serif.
- **Spacing:** The spacing classes are on scale apart from F5 and F6 (`gap-2` 31, `gap-1` 20, `gap-3` 15, `p-3` 10, `gap-4` 9, `p-4` 7). The 2px and 6px micro gaps (`gap-0.5`, `gap-1.5`) are icon and line alignments. There is no horizontal scroll at 375 on any captured page.
- **Experience:** The Undo toasts on nomination, the confirmations for release, submit and close-round, the editing pause, the `Saved at` autosave status and the round-closed state were all reached. The residual reassessment form and its running job were captured; its proposals did not arrive within 90s in either run (the harness's AI fixture), so the proposals view was not captured and is judged from code only.

Registry audit: 0 third-party blocks; the UI-SPEC lists none.

---

## Captures

Directory: the session scratchpad `17D-ui/` (outside the repository; never committed). Each state at 1440 and 375, full page:
- Analyst editor: `editor-participants-empty-*`, `nomination-sheet-*`, `release-card-*`, `release-confirm-*`, `round-panel-analyst-*`, `round-closed-editor-*`, `responses-awaiting-*`, `decision-add-form-*`, `decision-added-*`, `reassess-form-*`, `reassess-job-running-*`.
- Participant: `participant-released-for-response-*`, `response-form-1440`, `response-phone-sheet-375`, `round-panel-participant-*`, `participant-submitted-*`, `participant-with-analyst-*`.
- Lists: `my-assessments-*`, `home-awaited-*`.

Runs: one temporary spec under `apps/csrm/e2e/` in the `desktop` project, each test opening its actors at 1440x900 or 375x812. Run 1 failed both tests at `Submit response` (the spec proposed a Planned control without a due date, so the error summary showed instead of the dialog). It captured up to the participant round panel, and its participants step also met a strict-mode locator clash. Run 2 passed 2 of 2 in 4.7m. It captured every state except the reassessment proposals (90s wait). The spec was then deleted and `apps/backend/types/generated/contentTypes.d.ts` was restored.

## Files Audited
`apps/csrm/src/features/responses/{round-panel,response-form,response-items,response-dialog,decision-form,nomination-sheet,participants-section,release-for-response-card}.tsx`, `response-decision-domain.ts`; `apps/csrm/src/features/assessments/released-assessment.tsx`; `apps/csrm/src/components/ui/card.tsx`; `apps/csrm/app/(app)/app/assessments/**`; `17-UI-SPEC.md` §1, §6, §8.2, §14, Spacing, Typography, Color, R1.
