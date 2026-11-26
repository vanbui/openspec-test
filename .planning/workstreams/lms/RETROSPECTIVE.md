# Project Retrospective (lms workstream)

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — LMS Migration

**Shipped:** 2026-11-19 (override closeout)
**Phases:** 9 | **Plans:** 141 | **Sessions:** not tracked in the planning records

### What Was Built
- Application-scoped authorization for a second application (Role → Function → FunctionAPI per application, `me/access?application=`, token audience binding), decided on measurement at a go/no-go gate (ADR 0007).
- Shared web-auth, strapi-client and design-token packages with swappable EdBright and BProton themes, and a platform job runner in place of pg-boss (ADRs 0008, 0009).
- The `lms-*` domain model with record scoping that strips unreleased marks, and every `/api/v1/lms/*` operation in the shared OpenAPI contract (ADR 0010).
- `apps/lms`: Student homework, writing, online tests and progress; the Tutor marking queue with advisory AI feedback and publish as the only release; enrolment approval, exam links, and DOCX, OMR and video authoring.
- Phase 9 hardening: the milestone journey on real Strapi, an axe sweep of 27 routes in both themes, a performance baseline, and a security review with 238 threats and 0 open.

### What Worked
- Measurement first. The Phase 1 go/no-go on real benchmarks meant LMS never had to argue its CSRM cost after the fact.
- Contract-gap records with operator approval kept shared changes to `apps/backend` reviewable across three workstreams. Batching them early (07-07 moved to wave 1) let approval run alongside other plans.
- Release gating enforced in Strapi, not the client. The integration check found no path where AI output or an unpublished mark reaches a Student.
- Targeted validation from 2026-11-11 kept phase gates affordable. The full suites ran once, at the Phase 9 gate.

### What Was Inefficient
- Verification bookkeeping lagged delivery again (the same lesson as `iam` v1.0). Six phases closed on EVIDENCE.md with no VERIFICATION.md, and Phase 5's went stale, so the close had to be an override.
- Operator UAT was deferred three times (Phases 1, 2 and 7, then consolidated into Phase 9) and finally accepted for a deferred run. Human verification queued up rather than shrinking.
- Work after the gate: the Vimeo upload quick task landed after the Phase 9 milestone gate. The audit then found it parsed up to 501 MiB before admin authentication (F1, fixed at close).
- Gate pitfalls each cost a re-run: runner `--only` overwrites summary.json, the default E2E mode fails by design, and Playwright picked up the Vitest `*.test.ts` files. The CSRM E2E failures belonged to `csrm` commits but took time to attribute.
- Delegated executors hit usage limits in Phases 6 and 7, leaving partial work in a stash.

### Patterns Established
- `scripts/lms/verify-*` validators read published evidence from `phases/`, so the phase directories stay in place at archive time (as in `iam`).
- Route-scoped body parsers for oversized uploads instead of raising the global `strapi::body` limits pinned by CSRM and IAM tests. These parsers must authenticate before parsing.
- Journey-mode E2E (`LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`) as the only valid gate for journey-fixture specs.

### Key Lessons
1. Write VERIFICATION.md at each phase end, and refresh it if covered files change. This is now the second milestone that closed on an override for this reason alone.
2. Anything merged after the milestone gate needs its own gate or audit pass before the close. A quick task is not exempt from the security review.
3. Run operator UAT per phase while the context is fresh, or plan the deferral explicitly in the roadmap rather than accumulating it.
4. Before treating another workstream's red suite as your problem, check whether its own gate has run since its latest commits.

### Cost Observations
- Model mix: not recorded.
- Notable: the full backend suite takes about 4 hours on this laptop with the PostgreSQL gate up. Delegated token use per phase was recorded in STATE.md (for example, Phase 7 planning 5.9M tokens).

---

## Milestone: v1.1 — LMS UI Consistency and Usability

**Shipped:** 2026-11-26 (verified closeout)
**Phases:** 5 | **Plans:** 25 | **Sessions:** single-agent sessions, not counted in the planning records

### What Was Built
- Role-correct class journeys (Tutor items are labelled non-links), branded not-found, global-error and exam-link states on one `PublicFrame`, and Retry only for transient failures.
- One design-system layer (`PageHeader`, `DescriptionList`, `Field`, the StatePanel family), enforced by new `lms-*` rules in the shared semantic-style guard.
- A redesigned marking workspace: a sticky essay column on desktop, tabs on phones, and one sticky action bar.
- Next-up and To-mark dashboards, one work-list pattern, and an accessible progress chart.
- Drawer navigation, breadcrumbs, a compact PDF toolbar, local times, a voice guide, and a full-inventory axe and overflow gate. ADR 0012 keeps LMS light-only.

### What Worked
- Starting from an audit with screenshot evidence (`audits/2026-11-25-ui-review/`) gave each phase concrete findings to close, and gave the re-run review a baseline to score against.
- Landing the guard last, after the migration, meant it started green and has stayed green since.
- Every phase wrote a VERIFICATION.md at its end. This is the first LMS milestone to close as verified_closeout, which acts on v1.0's top lesson.
- Running the full suites once at the audit was worth it. It caught a gap that five targeted phase passes had missed (G-1).

### What Was Inefficient
- The real-backend specs were not in any phase's selection. Phase 12 changed the status copy they assert on, and nothing noticed until the milestone audit. The fix took two lines, but the release proof against real Strapi had been red since Phase 12.
- Several phases each spent a re-run on the same intermittent cases (`video-playback:29`, `tutor-marking:563`) without anyone owning them.
- The Phase 12 and 13 summaries had no `requirements:` frontmatter, so the audit had to trace those requirements by hand.

### Patterns Established
- Inventory-driven gates: `e2e/route-inventory.ts` plus `inventory-gate.ts`, with `route-inventory.test.ts` failing if a rendered route has no gate spec.
- Lint-owned UI contracts: one h1 owner and one state owner, each with named, reasoned exemptions.
- A copy guard test and `docs/guides/lms-voice-guide.md` for Student and Tutor wording.

### Key Lessons
1. When a phase changes copy or accessible names that a real-backend spec asserts on, add that spec to the phase's targeted selection (or at least run `--list` and grep its locators). A suite that "needs the live stack" is still affected by UI copy.
2. Give each intermittent test an owner and a quarantine decision when it first appears. Otherwise every later phase pays for it again.
3. Keep `requirements:` frontmatter in every SUMMARY, including single-summary phases.

### Cost Observations
- Model mix: not recorded.
- Notable: the whole fixture E2E suite takes about 40 minutes per theme, and the real-backend specs about 25 minutes, on this laptop. A full audit run is about 2.5 hours.

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v1.0 | — | 9 | Measurement-first go/no-go; contract-gap approval batches; targeted validation from 2026-11-11 |
| v1.1 | — | 5 | Audit-driven UI milestone; VERIFICATION per phase (first verified closeout); full suites once at the audit |

### Cumulative Quality

| Milestone | Tests | Coverage | Zero-Dep Additions |
|-----------|-------|----------|-------------------|
| v1.0 | backend 7,104 (Phase 9 gate, both engines); LMS unit 1,332; LMS E2E journey 788 per theme | not measured | — |
| v1.1 | LMS unit 1,547; LMS E2E fixture ~870 per theme; guard 66; real-backend 13 | not measured | 0 new runtime dependencies |

### Top Lessons (Verified Across Milestones)

1. Write phase verification at phase end. The `iam` v1.0 and `lms` v1.0 closes both needed an override because they lacked it, and `lms` v1.1, which wrote it, closed verified.
2. Targeted validation needs a milestone-level full run to catch suites that no phase selected: real-backend specs in `lms` v1.1 (G-1), and other workstreams' stale suites in v1.0.
