# Phase 10 plan check

**Date:** 2026-11-25. Done by the session that executes the phase, after the earlier independent check stopped partway (see `STATE.md`).

## Verdict

PASS with three revisions, which apply during execution:

1. **10-05 Task 1 (exam token shape).** Validate the token shape in the server `app/exam/[token]/page.tsx` before the session call, instead of adding a client `ExamAdmission` gate and a `loadExam` server action. A malformed token still causes zero exam API requests, the page stays a Server Component (D-11), and no new client-to-server surface is added.
2. **Theme runs.** The plans run every browser command in both themes after every task. Instead, each plan runs its own specs in the default EdBright build while it is being executed, and once in BProton before its summary. Each of those runs is a separate production build.
3. **10-01 audience rule.** The plan calls for a "Tutor-first" audience. Execution uses the rule the existing app already applies to Student-only reads: an item becomes a labelled non-link only for a viewer who holds the Marking capability and has no Student enrolment. A Student whose membership lookup fails keeps their links, and a dual-role person with Student enrolment keeps Student links (Strapi still scopes each record).

The plans otherwise cover UIX-01, UIX-02, UIX-03 and UIX-08, the P10-01..P10-16 decisions and the binding P10-14 reading. Scope stays in `apps/lms`.
