# Phase 20: Parents, families and consent - Discussion Log

**Date:** 2026-11-28
**Mode:** Unattended (`--auto`). Each area took the option that fails closed and stays nearest the approved contracts. Human reference only; downstream agents read `20-CONTEXT.md`.

| Area | Options considered | Selected | Notes |
|---|---|---|---|
| Gates | Plan ahead of approval; stop at the gates | Stop at the gates (P20-01) | Decisions 1, 5 and 8 are open; new types, Role and operations need an approved record |
| Parent identity (decision 1) | A Parent Role and link; the child's login; defer | A recommended, operator to decide (P20-03, P20-04) | `lms-phase-20-parent-role.md` |
| Birthright for parents | Exclude Parents from the Student birthright; leave it with empty scope | Leave it (P20-05) | No birthright change; empty scope fails closed |
| Branch selection | Keep "any explicit Role is Tutor"; bind branches to Roles | Bind to Roles (P20-06) | Otherwise a Parent lands in the Tutor branch |
| Family reads | Parent branches on Student reads with a child parameter; new child operations | New child operations (P20-07) | Additive; existing operations keep their parameters |
| Online link for parents | Include; withhold | Withhold (P20-08) | Stays with class members; reversible |
| Consent model (decision 5) | Enrolment consent with AI blocked; centre notice | A recommended (P20-10) | `lms-phase-20-ai-consent.md` |
| Existing learners | Given until withdrawn; not given | Not given (P20-11) | Fails closed; seeds keep AI journeys working |
| Drafts after withdrawal | Delete; keep as advisory | Keep (P20-12) | They never released anything |
| Family form | Extend the single-learner operation; a new family operation | New operation (P20-15) | The old one stays served |
| Child without email | Provision onto the parent's email; store and refuse approval | Store and refuse (P20-17) | Decision 6 is Phase 25 |
| Personas (decision 8) | Add five now; Students and Tutors only; defer | A recommended (P20-18) | `lms-phase-20-personas.md` |
| Access history | Log every read; log per-learner reads, deduplicated hourly | Per-learner, hourly (P20-20) | Bounded writes |
| Retention | None; 24 months for record-opened events | 24 months, operator to confirm (P20-21) | First deletion from the event log |

## Deferred

COM-03; Phase 21 notifications; children without email (Phase 25); ADM-03 web administration; adult self-consent; a parent-facing access history; migrating the guardian strings.
