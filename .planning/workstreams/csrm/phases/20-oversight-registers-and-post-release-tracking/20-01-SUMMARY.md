---
phase: 20-oversight-registers-and-post-release-tracking
plan: 01
subsystem: contract-records
status: complete
tags: [contract-gap, g-6, treatment-tracking, reminders, email, shared-mailer, decision-review, design-direction, glossary, affected-workstreams]
requires:
  - "20-PLAN-CHECK.md 'The base' (the pilot's base line, read by form 5; never copied here, ruling 1)"
  - "the direction anchors Decision record, Contest markers, Figure links, Dates and times and Record picker"
  - "the ten records amended: phase-07-derived-insights, phase-14-request-attachments, phase-16-risk-withdrawal-and-history, phase-17-participant-read, phase-17.1-release-and-close, phase-17.1-acceptance-rounds-and-decisions, phase-18-saved-views, phase-18-risk-scales-and-rating-override, phase-19-exports-and-export-log, phase-19.1-notifications"
  - "apps/backend/src/platform/mailer (createMailer, readMailConfig; read only)"
provides:
  - "docs/design/csrm-design-direction.md: X-62 to X-67 (CSRM extensions, 2026-10-01)"
  - "CONTEXT.md: Treatment (tracked), Progress note, Overdue (treatment), Closed (Risk), Decision review and Reminder"
  - "docs/contract-gaps/phase-20-treatment-tracking.md (R1, approved by the pilot on 2026-11-23)"
  - "docs/contract-gaps/phase-20-reminders-and-email.md (R2, approved by the pilot on 2026-11-23)"
  - "ten dated Phase 20 amendments A1 to A10, each approved by the pilot on 2026-11-23"
  - "form 11's two checks passing, the precondition of 20-03 and every later schema, catalogue, specification or Strapi source change"
affects: ["20-02", "20-03", "20-04", "20-05", "20-06", "20-07", "20-08", "20-09", "20-10", "20-11", "20-12", "20-13", "20-14", "20-15", "20-16", "20-17", "20-18", "20-19", "20-20", "20-21", "20-22", "20-23", "lms", "iam", "demo"]
tech-stack:
  added: []
  patterns:
    - "Record, then approval, then schema (D-01, G-6): the pilot writes every approval line; the executor only checks them (form 11)"
    - "Affected Workstreams before Approval in each record, and in every amendment, with the day's five greps, counts and exit statuses"
    - "Email for csrm over the shared platform/mailer with a csrm capture transport under the development identity only (ruling 4 (A), RC2-B1)"
key-files:
  created:
    - docs/contract-gaps/phase-20-treatment-tracking.md
    - docs/contract-gaps/phase-20-reminders-and-email.md
  modified:
    - docs/design/csrm-design-direction.md
    - CONTEXT.md
    - docs/contract-gaps/phase-07-derived-insights.md
    - docs/contract-gaps/phase-14-request-attachments.md
    - docs/contract-gaps/phase-16-risk-withdrawal-and-history.md
    - docs/contract-gaps/phase-17-participant-read.md
    - docs/contract-gaps/phase-17.1-release-and-close.md
    - docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md
    - docs/contract-gaps/phase-18-saved-views.md
    - docs/contract-gaps/phase-18-risk-scales-and-rating-override.md
    - docs/contract-gaps/phase-19-exports-and-export-log.md
    - docs/contract-gaps/phase-19.1-notifications.md
decisions:
  - "A withdrawn risk reads not-tracked by the due rule's applicability, settling 16's BE1-02 (executor decision 1, confirmed by the pilot's G-6 ruling, 2026-11-23)."
  - "Completion Undo is for the completer only, within 120 s, as a treatment-reopened row with undo: true; COMPLETION_UNDO_UNAVAILABLE, TREATMENT_COMPLETE and TREATMENT_NOT_COMPLETE refuse the rest (executor decision 2, confirmed)."
  - "A not-confirmed decision review stays open to its reviewer without the seven-day gate; REVIEW_NOT_APPLICABLE refuses a risk with no standing Accept or exception (executor decision 3, confirmed)."
  - "Evidence after closure is refused with Phase 14's 409 ATTACHMENTS_CLOSED, other acts on a closed risk with RISK_CLOSED; blocked or pending files list without a download (executor decision 4, confirmed)."
  - "CONTROL_DELIVERY_NOT_ALLOWED refuses any delivery transition other than Planned to Implemented or Retired, and Existing to Retired (executor decision 5, confirmed)."
  - "Email sends hold a 15-minute lease on emailLastAttemptAt, stay pending until the third failure, then fail; skip reasons are no-address, not-configured, not-readable and superseded (executor decision 6, confirmed)."
  - "An unset mail provider under NODE_ENV=test is mode none, so the Strapi harness boots; MAIL_CAPTURE_NOT_ALLOWED means an explicit IDAMBOX_MAIL_PROVIDER=stub or the capture transport outside the double development key (executor decision 7, confirmed)."
  - "Direction entries follow the local separator, and Reminder follows the Closed (Assessment Request status) entry's trailing note (executor decision 8, confirmed)."
requirements-addressed: [RISK-03, RISK-04, RISK-05, RISK-06, ADMIN-06, NOTIFY-02]
metrics:
  duration: 32min
  completed: 2026-11-23
  tasks: 3
  files: 14
actuals:
  tokens: 33668
  tasks: 3
  commits: 2
---

# Phase 20 Plan 01: The Treatment-Tracking and Reminders-and-Email Records, Their Ten Amendments and the Tracking Extensions Summary

Two contract-gap records now fix every stored shape, operation, Function, reason, bound and rule that Phase 20 adds. Both records and the ten amendments carry the pilot's dated G-6 approval.
- **R1, treatment tracking:** eight `CsrmRisk` attributes, `CsrmTreatmentEvidence`, the `release-baseline` overlay, the one due-state rule on `COALESCE(treatmentResolveDate, targetDate)` with `not-tracked`, the risk's people and the act table, the residual and decision reviews, closure, 24 operations and six Functions.
- **R2, reminders and email:** `CsrmReminderDelivery` with its unique `reminderKey`, the eight kinds, the daily, start-up and per-act run, and email through the shared `platform/mailer` with a csrm capture transport under the development identity only, under RC2-B1's boot posture.
- **The direction and the glossary:** the direction records X-62 to X-67, and the glossary gains six Phase 20 terms.

Requirements addressed: RISK-03 to RISK-06, ADMIN-06 and NOTIFY-02 (records only). They are ticked at the pilot's `phase complete`, not here.

## The base

The base is read only from "The base" at the end of `20-PLAN-CHECK.md` (form 5; ruling 1). Every Phase 20 plan and the gate read it there, so this summary deliberately records no base line (the plan's `<output>`).

## The pilot's answer at Task 2 (verbatim)

The pilot approved in commit **`0c87b913`** ("docs(20): the pilot's G-6 approval of 20-01's records R1 and R2 and amendments A1 to A10"), dated **2026-11-23**. The answer is the section "### The pilot's G-6 ruling at 20-01 (2026-11-23)" at the end of `20-PLAN-CHECK.md`, verbatim:

> The pilot approves all twelve as written: records R1 (`phase-20-treatment-tracking.md`) and R2 (`phase-20-reminders-and-email.md`), and amendments A1 to A10 (`c76887d7`), with the direction's X-62 to X-67 and the glossary entries (`ea1b8997`). The approval lines are in the pilot's own commit.
> - **The nine points the plan asks the pilot to confirm are confirmed as the records state them.** They are:
>   - tracked treatments include closed ones, as `complete-or-closed`;
>   - Close Risk's corrected description;
>   - event kinds write no delivery row;
>   - 403 `TREATMENT_ACT_NOT_PERMITTED`;
>   - the shared mailer under RC2-B1;
>   - the widened history enums;
>   - the `idambox-keycloak` routes with lms's counts as disclosed;
>   - the override-reason columns and rows;
>   - A6's and A8's amendments.
> - **The executor's decisions 1 to 8 are confirmed.**
>   - Decision 1: a withdrawn risk reads `not-tracked`, which settles 16's BE1-02.
>   - Decision 2: completion Undo is for the completer only, within 120 s.
>   - Decision 7: an unset provider under `NODE_ENV=test` is mode none, so the harness boots.
> - **Deviation 1 is fixed by the pilot.** 20-01's three stale "refusing to start" lines (:35, :267, :337) now read RC2-B1's posture.
> - **Deviation 2 (Task 2 as the checkpoint, not Task 4)** is accepted. The plan's numbering wins.
> - **Deviation 3 is carried to the operator's report.** lms's `lms-platform-delivery.md` still reads PROPOSED, although the mailer is committed lms code. Phase 20 changes nothing there.
> - **Deviation 4 is carried as a known blocker for 20-15.** The secret-read guard blocks reading `apps/backend/.env.example`, although the brief tells executors to read `.example` templates.
>   - 20-15's executor appends its two settings with a write that never reads the file (a shell append, after a `grep -c` existence check, if the guard allows that).
>   - If the guard blocks that too, 20-15 stops at that task. The operator decides whether the guard should admit `.example` files. The pilot doesn't change a security guard.

**The approval commits:**
- `0c87b913` (2026-11-23 08:59 +1100) is the pilot's approval commit. It touches 14 files: one line in each of the twelve items, three lines in `20-01-PLAN.md` (deviation 1's fix) and 24 lines in `20-PLAN-CHECK.md` (the ruling).
- `35b639dc` (2026-11-23 09:03 +1100, "docs(20): close (G-6) straight after G-6 in 20-01's twelve approval lines (form 11)") is the pilot's rewording of the same twelve lines (12 files, one line each). It closes `(G-6)` straight after `G-6`, so that form 11's pattern reads them (deviation 1 below).

**The twelve approval lines.** All twelve read `**approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. ...`:

| Item | File | Line |
| --- | --- | --- |
| R1 | `phase-20-treatment-tracking.md` (`Status:` in `## Approval` :416) | :420 |
| R2 | `phase-20-reminders-and-email.md` (`Status:` in `## Approval` :176) | :180 |
| A1 | `phase-07-derived-insights.md` | :412 |
| A2 | `phase-14-request-attachments.md` | :495 |
| A3 | `phase-16-risk-withdrawal-and-history.md` | :436 |
| A4 | `phase-17-participant-read.md` | :274 |
| A5 | `phase-17.1-release-and-close.md` | :190 |
| A6 | `phase-17.1-acceptance-rounds-and-decisions.md` (2026-11-23 amendment, ruling 16) | :423 |
| A7 | `phase-18-saved-views.md` | :141 |
| A8 | `phase-18-risk-scales-and-rating-override.md` (2026-11-23 amendment, ruling 16) | :262 |
| A9 | `phase-19-exports-and-export-log.md` | :439 |
| A10 | `phase-19.1-notifications.md` | :480 |

The executor wrote, completed and reworded none of them.

**Names changed at the pilot's request:** none. The twelve were approved as written, so no name in "Recorded planning decisions" changed.

## What was built

- **The design direction** (`docs/design/csrm-design-direction.md`, `ea1b8997`) gained six entries. Their wording was extracted by script, byte for byte, from 20-UI-SPEC's "Exact wording to record", and nothing else in the file changed:

  | X | Entry | Line | Placed after |
  | --- | --- | --- | --- |
  | X-66 | `Email (CSRM extension, 2026-10-01)` | :36 | Dates and times (§2) |
  | X-64 | `Decision review (CSRM extension, 2026-10-01; amends Decision record)` | :402 | Decision record |
  | X-62 | `Tracking panel (CSRM extension, 2026-10-01)` | :404 | X-64 |
  | X-63 | `Tracking and review values (CSRM extension, 2026-10-01)` | :414 | Contest markers |
  | X-67 | `Suggestion field (CSRM extension, 2026-10-01; amends Record picker)` | :441 | Record picker (`### Forms`) |
  | X-65 | `Used in (CSRM extension, 2026-10-01; extends Figure links)` | :532 | Figure links (`### Record links`) |

- **The glossary** (`CONTEXT.md`, `ea1b8997`) gained six entries in the three-line form, and the diff adds lines only:
  - `**Treatment (tracked)**:` (:53), `**Progress note**:` (:57) and `**Overdue (treatment)**:` (:61), after Accept and Treat;
  - `**Closed (Risk)**:` (:109) and `**Decision review**:` (:113), after Withdrawn (Risk);
  - `**Reminder**:` (:147), after Closed (Assessment Request status).
- **Record 1, `phase-20-treatment-tracking.md`** (new, 420 lines; `c76887d7`), D-01 to D-24:
  - **On `CsrmRisk`:** eight optional attributes after `acceptanceState`: `treatmentProgress`, `treatmentCompletedAt`, `treatmentCompletedBy`, `treatmentEvidence`, `closedBy`, `closureReason`, `decisionReviewDate` and `decisionReviewOutcome`, with the link tables `csrm_risks_treatment_completed_by_lnk` and `csrm_risks_closed_by_lnk`.
  - **The new type** `CsrmTreatmentEvidence` (`csrm_treatment_evidence`), on Phase 14's pipeline through the csrm shims.
  - **After release:**
    - The released record is immutable (`ASSESSMENT_NOT_MUTABLE`).
    - The `release-baseline` row is written once, under BB-03's lock order, with 409 `ASSESSMENT_CHANGED`.
    - The baseline is overlaid by the released views, `loadAnalystAssessmentRiskDetails`, Phase 18's read-only table and Phase 19's export and report.
  - **The one due-state rule:** `COALESCE(treatmentResolveDate, targetDate)` and `not-tracked`, with Overdue written by the server. It amends Phase 07's items 1 and 6 (G-16).
  - **The risk's people and the act table**, with 403 `NOT_RISK_PERSON` and `TREATMENT_ACT_NOT_PERMITTED`.
  - **The analyst acts:** the residual review through `resolveRatingWrite`, and close and reopen with Close Risk's corrected description.
  - **Control delivery** after release.
  - **Decision reviews** by 17.1 D-58's authority. A Security Analyst never reviews.
  - **History:** 14 kinds and 2 sources, with the `unrecognised` read fallback.
  - **Owner views, and registers by type**, with the `risk-register` view key, suggestions and Used in.
  - **The surface:** 24 operations on `idambox-keycloak` routes, six Functions and four `.api.03` usage reads, the reasons and the bounds.
  - **The closing sections:** write discipline, non-additions, audit semantics, and the migration (none; additive).
- **Record 2, `phase-20-reminders-and-email.md`** (new, 180 lines; `c76887d7`), D-25 to D-28 as amended, with ruling 4 (A) and RC2-B1:
  - **The delivery type:** `CsrmReminderDelivery` (`csrm_reminder_deliveries`), whose `reminderKey` has `"column": { "unique": true }`, claimed by `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id`.
  - **The kinds:** eight, plus the `treatment-owner` part. Six are system kinds that send email; the two event kinds write no delivery row.
  - **The run:**
    - daily, through `strapi.cron.add` at `CSRM_REMINDER_SCHEDULE` in `Etc/UTC`, off by default under the development identity;
    - once at start-up, after the seeds, and per risk inside each act;
    - gated by `isApplicationEnabled` for csrm.
  - **Email:** through `createMailer` and `readMailConfig` (`IDAMBOX_MAIL_PROVIDER`, `IDAMBOX_MAIL_FROM`, `IDAMBOX_MAIL_API_KEY`) with `{ application: "csrm" }`. The capture transport is injected as `stub` under the development identity only.
  - **The boot posture (RC2-B1):**
    - on `MAIL_NOT_CONFIGURED`, the sender builds no mailer, deliveries are `skipped`/`not-configured` and the application runs;
    - `MAIL_CAPTURE_NOT_ALLOWED` fails boot outside the double development key.
  - **No new dependency**, and no change to `platform/mailer` or `config/plugins.ts`.
  - **Settings:** two new ones, `CSRM_WEB_PUBLIC_ORIGIN` and `CSRM_REMINDER_SCHEDULE`.
- **Ten amendments** (`c76887d7`). Each is the only `## Phase 20 amendment (DATE): …` section in its file, appended after the last line, with its own `### Affected Workstreams`:
  - A1, Phase 07 (2026-10-01): the treatment due state after release;
  - A2, Phase 14 (2026-10-01): the pipeline's second holder;
  - A3, Phase 16 (2026-10-01, with ruling 5's part): post-release history;
  - A4, Phase 17 (2026-10-01): released reads and the risk's people;
  - A5, Phase 17.1 release and close (2026-10-01): after release and close;
  - A6, Phase 17.1 acceptance (2026-11-23, ruling 16): decision reviews after release;
  - A7, Phase 18 saved views (2026-10-01): the risk-register view key;
  - A8, Phase 18 risk scales (2026-11-23, ruling 16): the residual review after release (`resolveRatingWrite`, `RATING_OVERRIDE_REASON_REQUIRED`);
  - A9, Phase 19 (2026-10-01, with ruling 11's part): the owner list export and the released baseline, with `Reason for overriding the inherent rating` and `Reason for overriding the residual rating` in `tables.released-assessment.risks`;
  - A10, Phase 19.1 (2026-10-01): reminders and post-release kinds.

**Affected Workstreams.** Record 1 states positions (1) to (6), record 2 states positions (1), (2) and (7), and each amendment refers to them:
- csrm is the only reader of the application data.
- lms's settings count stays 133. The non-SCIM served count goes from 171 to 195 in five steps: 20-06, 20-07, 20-08, 20-09 and 20-12.
- The human-analyst-only count goes from 65 to 73, through 69 at 20-08.
- `PHASE20_CONTRACT_DELTA` takes design note 19, with `phase20-contract-before.json`.
- `USER_BEARER_OPERATION_COUNT` stays 129, and both digests are unchanged.
- Only 20-03 changes `contentTypes.d.ts`.
- lms's generated client drifts until lms regenerates it.
- The shared mailer's owner is `vanbui`, and its existing caller stays unchanged.

## Affected Workstreams greps (2026-11-23, at `13f5f02f`)

`13f5f02f` is the base plus the pilot's base-record commit only, so its code equals the base's. The commands are `$S/phase20/20-01-greps.sh`, and the record quotes each one in full.

| Grep | Scope | Result | Exit |
| --- | --- | --- | --- |
| A (the shared files) | iam | 34 files | 0 |
| A | lms | 156 files | 0 |
| A | demo | 1 file, `01-REVIEW.md`: it names a shared file and no Phase 20 name | 0 |
| B (Phase 20's names) | iam, lms, demo | none in each | 1 each |
| Direct callers outside csrm | `apps packages docker scripts`, without `apps/csrm` and `apps/backend/src/api/csrm-*` | 3 files, all csrm-owned: the bootstrap catalogue copy, `pre-phase-19-catalogue.json` and `served-operations.integration.test.ts` | 0 |
| Mailer owners (`git log`) | `apps/backend/src/platform/mailer` | `vanbui` | 0 |
| Mailer callers (`git grep`) | `apps/backend/src` | `apps/backend/src/lms/exam/token-service.ts` | 0 |
| Showcase labels | `apps/csrm/e2e/showcase/` | none | 1 |

The plan names three stops for these greps, and none occurred:
- grep B printed no file;
- no direct caller owned by another workstream names a Phase 20 path;
- no new mailer caller appeared.

## Verification

- **Task 1's precondition:** met. The base read passed, the five direction anchors were present, and all ten records to amend existed.
- **Task 1 (tracer):**
  - The `<verify>` was extracted byte for byte into `$S/phase20/20-01-T1-verify.plan.sh` (7,241 bytes) and ran under bash after the second commit. **Exit 0** (`$S/phase20/20-01-T1.log`).
  - The acceptance checks passed:
    - the direction and the glossary gained lines only since the base;
    - every listed heading and string is present in R1 and R2;
    - the surface check found nothing under `apps/`, `docs/references`, `packages/` or `docker/`.
- **Task 2:** a blocking-human `checkpoint:decision`, answered by the pilot as above.
  - The acceptance surface check (`SURFACE=$(git diff --name-only "$BASE"..HEAD -- docs/references apps/backend/src/api apps/backend/src/bootstrap apps/backend/src/platform apps/backend/config apps/backend/types apps/csrm apps/lms packages docker) && test -z "$SURFACE"`) is empty at `35b639dc`.
  - No path under `apps/`, `packages/`, `docker/`, `docs/references` or the lockfile changed since the base.
- **Task 3:**
  - **Run 1**, at `0c87b913`: **exit 1** (`$S/phase20/20-01-T3.log`). All twelve lines read `(G-6; …)`, so form 11's `[(]G-6[)]` did not match. The continuation executor stopped and changed nothing (deviation 1).
  - **Run 2**, at `35b639dc` (this run): **exit 0** (`$S/phase20/20-01-T3-run2.log`).
    - The script ran unchanged: `$S/phase20/20-01-T3-verify.plan.sh`, 2,260 bytes, sha256 `1c2c712e59bf2b90cd80083f91fca48238741f2b7c8ab8c4e9ee93e044c7030f`, never edited.
    - Re-extracted by `$S/phase20/20-01-T3-extract.js`, it gives byte-identical output (`cmp`, same sha256).
    - It ran with `source "$S/node24.sh"` (Node v24.22.2, pnpm 11.24.0) from the root.
    - It read the twelve pilot-written lines and found no pending line in any of the twelve sections.
  - Task 3 changed nothing and made no commit.
- **Form 17** (`lms-fixed-inputs` and `e2e-helpers` of the frozen `20-gate-static.sh`). `$S/phase20/20-01-form17.sh` (sha256 `e984edb9…aa42c9`) extracts them read-only from the base's copy and is reused unchanged:
  - **The first executor:** exit 0, before the Task 1 commit and inside Task 1's verify after it.
  - **The first continuation:** `FORM17_OK`, `EXIT=0` (`$S/phase20/20-01-cont-form17.log`).
  - **This run:** before the SUMMARY commit, `FORM17_OK`, `EXIT=0` (`$S/phase20/20-01-cont2-form17.log`), and again before the STATE commit.
  - No run printed a `GATE_STATIC` line. No lms fixed input or frozen helper changed.
- **Plan-level:** the six direction entries, the six glossary entries, the two records and the ten amendments all exist with the strings in each task's acceptance criteria. All twelve items carry the pilot's dated approval, read in form 11. No file under `apps/`, `docs/references`, `packages/` or `docker/` and no dependency has changed.
- **Suites:** none. The plan runs no tests, Strapi or Playwright, and it measures no route. The baselines stay at the base's (20-PLAN-CHECK "The base").

## Deviations from Plan

**1. [Process] Task 3's first run failed on the approval lines' wording (fixed by the pilot)**
- **Found during:** Task 3, run 1, at `0c87b913`.
- **Issue:** all twelve lines read `(G-6; 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01)`. Form 11's pattern, in Task 3, in 20-03's precondition and in the frozen gate, needs `(G-6)` closed straight after `G-6`. The verify exited 1.
- **Action:** the continuation executor stopped, as Task 3 instructs, and wrote or reworded no line. The pilot reworded all twelve in their own commit, `35b639dc`, to `(G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. …`. Task 3's unchanged verify then exited 0 (run 2).
- **Files:** the twelve items, one line each, in the pilot's commit only.

**2. [Plan text] Stale "refusing to start" lines (fixed by the pilot)**
- The must_haves truth (:35), Task 2's context (:267) and T-20-54 (:337) still read csrm's sender "refusing to start" on `MAIL_NOT_CONFIGURED`. RC2-B1's fix had touched only :149 and :228.
- Record 2 follows RC2-B1. The pilot corrected the three lines in `0c87b913`. This was the pilot's deviation 1.

**3. [Common rules] Task 2 is the checkpoint, not "Task 4"**
- `executor-common-20.md` and form 11 name "20-01 Task 4". The plan has three tasks, and its Task 2 is the G-6 checkpoint.
- The pilot accepted the plan's numbering. This was the pilot's deviation 2.

**4. [Carried to the operator's report] lms's `lms-platform-delivery.md` still reads PROPOSED**
- Its status line reads "PROPOSED; pending whole-batch approval", although the mailer is committed lms code.
- Record 2 discloses this, and Phase 20 changes nothing there. This was the pilot's deviation 3.

**5. [Carried to 20-15 as a known blocker] The `.env*` read guard blocks `apps/backend/.env.example`**
- The records describe the two new settings as the plan states them, and they claim nothing about the file's contents.
- 20-15 appends without reading the file, or stops at that task for the operator. This was the pilot's deviation 4.

**Information only:**
- Grep A's counts (iam 34, lms 156, demo 1) are recorded for the first time.
- Task 1 is two commits because the plan names two subjects.
- No cited line had drifted.
- The first continuation's diagnostics (`$S/phase20/20-01-T3-diag.*`) are in the scratchpad only.

**Total deviations:** 5. Two were fixed by the pilot, one was accepted, and two were carried. None changed the plan's scope.

## Executor decisions (now ruled)

The pilot's G-6 ruling at 20-01 (2026-11-23) confirmed all eight. They are listed in the frontmatter's `decisions`.
1. A withdrawn risk reads `not-tracked`, which settles 16's BE1-02. *Confirmed.*
2. Completion Undo is for the completer only, within 120 s. *Confirmed.*
3. A not-confirmed decision review stays open to its reviewer, and `REVIEW_NOT_APPLICABLE` refuses the rest. *Confirmed.*
4. `ATTACHMENTS_CLOSED` refuses evidence after closure, and `RISK_CLOSED` refuses other acts. *Confirmed.*
5. `CONTROL_DELIVERY_NOT_ALLOWED` and its allowed transitions. *Confirmed.*
6. The email lease, the attempts and the four skip reasons. *Confirmed.*
7. An unset provider under `NODE_ENV=test` is mode none, so the harness boots. *Confirmed.*
8. The placement readings in the direction and the glossary. *Confirmed.*

**New executor decision in this continuation, pending the pilot's confirmation:**
1. The 32 min duration runs from the first executor's launch (08:39 +1100, the common rules written) to this SUMMARY (about 09:11 +1100). It includes the pilot's time at Task 2 and at the rewording, as 18-01's metric did.

## Known Stubs

None. This plan writes records only.

## Threat Flags

None. The records are the governance record of the threat surface (T-20-01, T-20-02, T-20-54), and nothing outside the plan's `<threat_model>` was added.

## Commits

| Commit | Subject |
| --- | --- |
| `ea1b8997` | docs(20-01): record the tracking, review, usage, email and suggestion extensions and the Phase 20 glossary entries |
| `c76887d7` | docs(20-01): record the Phase 20 contract-gap records and their amendments |
| `0c87b913` | docs(20): the pilot's G-6 approval of 20-01's records R1 and R2 and amendments A1 to A10 (the pilot's commit) |
| `35b639dc` | docs(20): close (G-6) straight after G-6 in 20-01's twelve approval lines (form 11) (the pilot's commit) |

This plan changes docs only, so it has no RED or GREEN commits.

## Next

20-02, wave 1's eight pure modules, each RED-first: `treatment-facts.ts`, `risk-people.ts`, `decision-review.ts`, the three reminder modules, and the email config and content. They need no route, schema, bootstrap, `platform/` or specification change. 20-03 onward may now run, because form 11's two checks pass.

## Self-Check: PASSED

- FOUND: both records, `docs/design/csrm-design-direction.md`, `CONTEXT.md` and the ten amended records.
- FOUND: commits `ea1b8997`, `c76887d7`, `0c87b913` and `35b639dc`.
