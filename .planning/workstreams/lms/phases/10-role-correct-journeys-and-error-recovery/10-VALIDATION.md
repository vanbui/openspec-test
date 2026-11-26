---
phase: "10"
slug: role-correct-journeys-and-error-recovery
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-11-25"
---

# Phase 10 — Validation Strategy

Planning contract only: no implementation tests have run and no acceptance is claimed. Recommended unattended choice: use the installed Vitest/Playwright infrastructure and introduce tests within each vertical slice before its behavior changes; no new dependency is needed. The planner must finalize the per-task map against the four plans.

## Test Infrastructure

| Property | Value |
|---|---|
| Framework | Installed Vitest, Testing Library, Playwright and axe |
| Config | `apps/lms/vitest.config.ts`, `apps/lms/playwright.config.ts` |
| Quick command | `pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts` |
| Full unit command | `pnpm --dir apps/lms test` |
| Static checks | `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint`, `pnpm --dir apps/csrm typecheck` |
| Timing | Target quick feedback below 60 seconds; measure during execution, do not claim an observed duration |

## Sampling Rate

After each task run its targeted Vitest tests without watch mode; after each completed slice run the touched-route Playwright/axe matrix plus static checks. A command fails on non-zero exit or zero selected tests. Before phase verification all planned checks must pass. New test files are pending implementation, never existing passing evidence.

## Per-Task Verification Map

| Slice | Requirements | Automated coverage | Status |
|---|---|---|---|
| 10-01 class/Profile | UIX-01/02 | Feature/component tests; new exhaustive `e2e/role-correct-journeys.spec.ts` | Pending |
| 10-02 context/retry | UIX-03 | Typed recovery, class-context and deterministic/transient/rate-limit matrix | Pending |
| 10-03 public boundaries | UIX-03/08 | PublicFrame components, public/fatal route production-build scenarios | Pending |
| 10-04 exam outcomes | UIX-03/08 | Trusted outcome/clock tests and existing `e2e/exam-link.spec.ts` extensions | Pending |

## Wave 0 Requirements

Existing frameworks need no installation. Each task creates its missing tests before implementation. Add a 768px case explicitly: existing projects cover 375px and 1440px only. `e2e/accessibility-sweep.spec.ts` does not exist and must not be treated as an available command. Reuse or extend `e2e/accessibility.spec.ts` and the route inventory.

## Browser and Standing Gates

Each plan names its exact Vitest files and touched routes. Playwright plus WCAG 2.2 AA axe, keyboard/skip-focus, overflow and before/after screenshots run at 375/768/1440 under independently built EdBright default and BProton themes. Use production-equivalent build/start for root/global boundaries; development overlays are not evidence. Preserve token confidentiality in exam artifacts. Configure existing enrol and journey fixture modes separately rather than assuming one mode covers both.

Acceptance criterion 1 traverses every own class and paginated module page for Student One, Student Two, Tutor One and Tutor Analyst, clicks every actionable item and asserts a role-correct destination. Every intentional Tutor material/announcement/Writing homework non-link is separately enumerated and checked for title, explanation and absence of href, click action, focus stop and Retry. Include the isolated Tutor/Student fixture and no learner read/wording on Tutor Profile.

Scope, server authorization/record isolation, semantic tokens/four sizes/weights 400/500, shadcn reuse, dependency rationale, advisory-only assistance/publish-only release and JDL terminology are verified in each plan. No backend/contract/shared-package/shared-lint change is planned. CSRM typecheck remains a standing gate; backend/performance and unrelated CSRM suites are not reached by app-only work. If shared lint scope is later authorized, capture its baseline and require CSRM lint unchanged, reached checks and renewed plan review before continuing.

## Exam Acceptance Interpretation

Binding P10-14 resolution: fresh-visit cause distinction is deliberately not shown because of the uniform-refusal contract. A fresh unusable link shows neutral branded copy listing possible causes and centre/new-link/sign-in next steps without Retry; malformed shape is locally invalid before any request. Distinct expired/closed/used states require admitted trusted times or acknowledged submission. Test actual expiry independently of the 60-second autosubmit margin; preserve saved answers, resumable redemption and token-only/no-store/no-referrer/noindex transport. No endpoint probes, decoding or backend changes.

## Manual-Only Verifications

No operator acceptance is invented. Automated screenshots and accessibility checks are required; deferred v1.0 operator UAT remains outside this phase. Any behavior that automated checks cannot establish must remain explicitly unverified.

## Validation Sign-Off

- [ ] Planner finalizes per-task commands and missing-test prerequisites.
- [ ] Every task has an automated check and observable failing direction.
- [ ] No three consecutive tasks lack automated verification.
- [ ] Both themes and all three widths have evidence.
- [ ] Execution results recorded before any compliance claim.

Approval: pending execution; planning review is separate from implementation acceptance.
