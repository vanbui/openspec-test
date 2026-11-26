# Phase 9: Hardening and UAT - Context

**Gathered:** 2026-11-18
**Workstream:** lms
**Status:** Ready for planning
**Decision method:** Unattended session; the pilot made each choice under the run instructions (`SingleAgentPrompt.md`, `ClaudeCodexPrompt.LMS.md`). P9 decisions settle implementation preferences only. They approve no contract change and accept no UAT: both stay operator gates. D-01..D-30 stay fixed; none is reopened.

<domain>
## Phase Boundary

Deliver QA-01..QA-05 and the four Phase 9 success criteria in `.planning/workstreams/lms/ROADMAP.md`. IdamBox LMS v1.0 is proven end to end, with CSRM unchanged:

1. Playwright journeys pass: a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; the cross-application person cannot cross applications.
2. Every LMS page passes the axe sweep, and an LMS performance baseline is recorded with the CSRM Phase 8 method.
3. The security review (`/gsd-secure-phase`) of the LMS threat model closes with no open threats.
4. The UI review (`/gsd-ui-review`), UAT (`/gsd-verify-work`) and the milestone audit (`/gsd-audit-milestone --ws lms`) pass.

This is a hardening phase: it proves, measures and fixes what Phases 1 to 8 shipped. It adds no new capability. Scope is `docs/migration/lms/PHASES.md` § Phase 9.
</domain>

## What already exists (inspected 2026-11-18)

| Surface | State | Phase 9 work left |
|---|---|---|
| LMS E2E | 37 files in `apps/lms/e2e`, `desktop` (1440×900) and `mobile` (375×812) projects. Journey-shaped specs: `student-journey`, `student-real-backend`, `tutor-real-backend`, `writing-release`, `online-test-result`, `exam-link`, `enrol`, `scope-isolation`, `csrm-token-regression` | One milestone journey on the real backend that chains the QA-01 steps, and a run where none of the journey specs skips. `scope-isolation` skips without the isolated OIDC journey fixtures; `csrm-token-regression` runs only through `scripts/lms/capture-phase5-csrm-visual.mjs`. |
| axe | Used in 17 specs, plus `accessibility.spec.ts`, `student-accessibility.spec.ts` (with `student-accessibility-matrix.ts`) and `tutor-accessibility.spec.ts` | One inventory that covers every page: the 27 `page.tsx` routes under `apps/lms/src/app`, public ones (`/`, `/sign-in`, `/enrol`, `/exam/[token]`) included, in both themes at both widths. |
| Performance | CSRM: `apps/csrm/e2e/performance.spec.ts`, `apps/csrm/src/lib/testing/performance-metrics.ts`, record `docs/performance/phase-08-baseline.md` (Windows host, 2026-09-26). LMS: none. | The LMS baseline spec and its record. |
| Threat model | `threat_model` sections in 111 LMS plan files (Phases 1 to 8); only `05-SECURITY.md` exists as an audit | One LMS threat register and its audit. |
| Deferred review findings | `08-EVIDENCE.md`, "Review findings not planned (deferred to Phase 9)": 11 warnings (A-WR-02..04, B-WR-02..04, B-WR-06..08, B-WR-10, C-WR-06) and the infos | Fix or explicitly defer (P9-08). |
| Open UAT | Phase 7 `07-UAT.md` (8 tests, deferred by the operator 2026-11-15); Phase 8 `08-UAT.md` tests 6 to 9 (exam-link sitting, DOCX authoring, OMR, LMS-off admin) | Carried into the Phase 9 UAT script (P9-13). |
| Operator notes | `OMML2MML.XSL` states no licence (08-08); Phase 7 eval review 59.76/100, five critical gaps deferred by the no-live-provider decision; Tutor reviewer for the 24 corpus records not named | Listed for the operator at the UAT stop. Not decided here. |

<decisions>
## Implementation Decisions

### Journeys (QA-01, criterion 1)
- **P9-01:** Add one milestone journey spec, `apps/lms/e2e/milestone-journey.spec.ts`, on the real-backend harness (`real-backend.ts`, isolated `strapi develop` with the deterministic AI provider and the seeded D-27 people). It chains, in one seeded class: the Student opens the writing homework and submits; before release the Student sees no mark, AI feedback or tutor feedback; the Tutor opens the marking workspace, requests AI assistance, edits it, and publishes; the Student then sees the released mark. Then the Student takes an online test (start, autosave, submit) and sees only the release-allowed result. Existing specs stay as they are; the new spec reuses their actions (`student-actions.ts`) and fixtures rather than copying them.
- **P9-02:** The cross-application person is a seeded IdamBox User holding a CSRM role and the LMS birthright. Prove both directions at the Strapi boundary and in the browser: an LMS-audience token is refused on CSRM routes, a CSRM-audience token on LMS routes (D-06), and neither web app accepts the other's session. Reuse `scope-isolation.spec.ts` and `csrm-token-regression.spec.ts` with the fixtures they need rather than writing a second copy.
- **P9-03:** A skipped journey test has not passed. Run each QA-01 spec with the environment it needs (OIDC journey fixtures, both projects) until it runs unskipped, and record the commands in the phase directory. A spec that can only run through a capture script gets its environment documented next to the command.

### Accessibility sweep (QA-02, criterion 2)
- **P9-04:** One route inventory, `apps/lms/e2e/route-inventory.ts`, lists every `page.tsx` route with its actor, fixture and the states to check. A unit test fails when a `page.tsx` exists without an inventory entry, so a later page cannot skip the sweep. `accessibility-sweep.spec.ts` drives every entry at 375 and 1440 in both themes (`edbright`, `bproton`) with the WCAG 2.2 AA tag set the existing specs use. Zero violations. No rule is disabled unless the inventory records why.
- **P9-05:** The sweep checks the populated state of every route, plus the empty, error and permission-denied states where the route has them. States already covered by a passing spec are referenced, not repeated.

### Performance baseline (QA-03, criterion 2)
- **P9-06:** Follow the CSRM Phase 8 method exactly: production build (`next build` then `next start`), five samples per route in fresh contexts, HTTP cache disabled over CDP, first load attributed by the document, the completeness self-check, medians, zero CSP violations, the `desktop` project at 1440×900, trace recording off. Port the metric arithmetic into `apps/lms` with its unit tests rather than importing from `apps/csrm` (an app does not import another app) or extracting a package (that would change CSRM for no CSRM gain; recorded as a deferred idea). Routes: dashboard, classes, class detail, homework list, writing homework, online-test player, test result, marking list, marking workspace, progress. Record `docs/performance/lms-phase-09-baseline.md` with host, runtime and results. Budgets are set from the measured medians with stated headroom. They are a baseline for this macOS host, not an SLA. Run on a quiet machine and repeat a noisy run.

### Security review (QA-04, criterion 3)
- **P9-07:** Build one LMS threat register, `09-SECURITY.md`, from the `threat_model` sections of every LMS plan (Phases 1 to 8) and `05-SECURITY.md`, deduplicated by threat. `/gsd-secure-phase 9 --ws lms` audits that register against the code. The core value comes first: record scope (Student own records and enrolled classes only, Tutor linked classes only), the release gate (`ai*`, `tutor*`, `finalScore`, `isCorrect`), the exam-attempt token (never a session, uniform refusals), cross-application refusal, and the LMS-off posture. An open threat is fixed in this phase. If its fix needs a contract or schema change, it joins the P9-12 batch. Nothing is closed by being marked "accepted" without the operator.

### Deferred Phase 8 findings
- **P9-08:** Fix the 11 deferred warnings in this phase, because this is the hardening phase and each is a defect in shipped work: A-WR-02 (LMS off: non-canonical exam paths answer 403 instead of 404), A-WR-03 (`createMany` bypasses the delivery-field guard), A-WR-04 (sending before the test window opens fails as an opaque admin error), B-WR-02 (DOCX import drops option images), B-WR-03 (no delivery-mode or order controls; edited offline tests become unsaveable), B-WR-04 (deleting a test orphans assignments and tokens), B-WR-06 (offline exam date defaults to the UTC date), B-WR-07 (MathInput echoes external changes into onChange and undo), B-WR-08 (assignment lookup swallows errors), B-WR-10 (impossible-state guard in `parseConfirmBody`), C-WR-06 (image questions on exam links cannot be answered, with no warning). The uniform 404 for token routes (P8-11) stays: A-WR-04's fix is on the admin send path only. A fix that needs a contract or schema change joins the P9-12 batch; if that record would be its only reason to stop, defer the fix to v2 with the reason recorded. The infos are triaged: fix the ones the security or UI review also raises, and list the rest as v2 backlog. CSRM-side info A-IN-05 is a handoff to `csrm`.

### UI review (QA-05, criterion 4)
- **P9-09:** `/gsd-ui-review 9 --ws lms` audits the implemented LMS against the Phase 5 UI-SPEC in both themes. The pass bar: no pillar scored below 3 of 4, and every finding that breaks WCAG 2.2 AA, colour-only status or marks, or `prefers-reduced-motion` is fixed. Lower findings are fixed if they are polish on shipped screens (for example the 08-08 ID pickers, file control and pluralisation). Otherwise they go to the v2 backlog with the score that stands.

### Milestone exit gate
- **P9-10:** The full standing gate runs once at the end, against the final Phase 9 commit, as milestone-close validation ("Validation scope" item 6): the full backend suite, the CSRM unit tests, typecheck, API check and the full CSRM E2E suite, the CSRM Phase 8 performance spec, every package's tests, and the full LMS typecheck, lint, API check, builds, unit tests and E2E (default, OIDC in both themes, shell). It runs as one background script on a quiet machine, with dev servers stopped and logs under a git-ignored location. Backend cases gated on PostgreSQL run against the compose PostgreSQL so they do not skip. The comparison is with the last full run (Phase 5's, `05-EVIDENCE.md`): CSRM's nine decision-9 E2E failures are named as pre-existing, not passed. Any other failure is fixed and its tests re-run.
- **P9-11:** Before execution, merge the default branch if it has backend changes this branch lacks (`git log HEAD..main -- apps/backend`), and re-run the plan check. During execution, each plan runs only the tests its changes reach. Only the P9-10 gate runs full suites.

### Contract gaps
- **P9-12:** Phase 9 expects no content-type, JDL or `specification.json` change. If a security or warning fix needs one, write one `lms-` record batch naming `csrm` and `lms`, commit it, and stop once for the whole batch. Plans that need no approval run first.

### UAT and the milestone audit (QA-05, criterion 4)
- **P9-13:** `/gsd-verify-work 9 --ws lms` writes `09-UAT.md`: the v1.0 journeys as operator tests, with the automated evidence for each, and the open items from Phase 7 (`07-UAT.md`, 8 tests) and Phase 8 (`08-UAT.md` tests 6 to 9) carried in, so one script covers everything still owed. It lists the operator decisions still open: the `OMML2MML.XSL` licence, the Phase 7 eval gaps and the Tutor reviewer for the corpus records, the accessible-media alternatives, and the `demo` and `csrm` handoffs. The acceptance is the operator's (an operator gate). Commit the script, update `STATE.md`, and stop there.
- **P9-14:** `/gsd-audit-milestone --ws lms` runs after the operator accepts UAT, in the session that resumes the phase. It uses the P9-10 gate as the milestone's exit evidence. Completing and archiving the milestone (`/gsd-complete-milestone`) is a separate later step.

### Optional and handoffs
- **P9-15:** REA parity capture (D-08) is skipped: it is optional, it is not a v1 requirement (DEP-02 is v2), and the session's usage budget is better spent on QA-01..QA-05.
- **P9-16:** Handoffs are recorded, not built: to `csrm`, the optional `LmsAdminApproveEnrolmentResponse.data.passwordSetup` field in its regenerated client and info A-IN-05; to `demo`, `${LMS_PUBLIC_URL}/sign-in` in the showcase realm's `idambox-lms` redirect URIs.

### Claude's Discretion
- How plans are split and ordered, within this order: journeys, sweep and baseline; the warning fixes; the security review and its fixes; the UI review and its fixes; code review; the P9-10 gate; the UAT script and the stop.
- File names inside `apps/lms/e2e` and the phase directory.
- The headroom used for the LMS performance budgets, as long as the record states it.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/workstreams/lms/ROADMAP.md` § Phase 9: goal and success criteria
- `.planning/workstreams/lms/REQUIREMENTS.md`: QA-01..QA-05
- `docs/migration/lms/MIGRATION-BRIEF.md`: D-06, D-08, D-14, D-17, D-20, D-21, D-25
- `docs/migration/lms/PHASES.md` § Phase 9 and the standing gate
- `docs/performance/phase-08-baseline.md`: the method the LMS baseline copies
- `apps/csrm/e2e/performance.spec.ts`, `apps/csrm/src/lib/testing/performance-metrics.ts`: the reference implementation
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-SECURITY.md` and the `threat_model` sections of the LMS `*-PLAN.md` files
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md`: the last full gate, the comparison for P9-10
- `.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-EVIDENCE.md`, `08-REVIEW.md`, `08-UAT.md`: the deferred findings and open UAT
- `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-UAT.md`, `07-EVAL-REVIEW.md`, `07-REVIEW.md`: the open Phase 7 items
- The Phase 5 UI-SPEC in `.planning/workstreams/lms/phases/05-apps-lms-shell/`: the UI review's contract
- `ClaudeCodexPrompt.LMS.md` and `SingleAgentPrompt.md`: hard constraints, landmines, validation scope
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable assets
- `apps/lms/e2e/real-backend.ts`, `harness.ts`, `fixtures.ts`, `student-fixtures.ts`, `student-actions.ts`: the real-backend harness and journey actions.
- `apps/lms/e2e/student-accessibility-matrix.ts`: the existing per-route axe matrix to grow into the inventory.
- `apps/lms/playwright.config.ts`: the `desktop` and `mobile` projects.
- `apps/csrm/src/lib/testing/performance-metrics.ts`: median and budget arithmetic to port.
- `scripts/lms/capture-phase5-csrm-visual.mjs`: how `csrm-token-regression.spec.ts` gets its environment.

### Integration points
- `apps/backend/src/lms/exam/*`, `apps/backend/src/lms/admin/*` and `apps/backend/src/admin/*`: where most Phase 8 warning fixes land.
- `apps/lms/src/app/**/page.tsx`: the 27 routes the inventory must cover.
</code_context>

<specifics>
## Specific Ideas

- The journey reads like the operator's UAT: the same seeded class, people and homework, so UAT tests can cite it as evidence.
- The sweep fails loudly on a new, unlisted page, so the inventory stays complete after v1.0.
</specifics>

<deferred>
## Deferred Ideas

- A shared `packages/performance-metrics` used by both apps (it would change CSRM; v2).
- REA parity capture of the EdBright journeys (D-08, DEP-02 in v2).
- The Phase 8 infos not raised again by the security or UI review (v2 backlog, listed in the Phase 9 evidence).
- A live AI provider and the Phase 7 eval's critical gaps (operator decision; nothing leaves the machine).
</deferred>

---

*Phase: 09-hardening-and-uat*
*Context gathered: 2026-11-18*
