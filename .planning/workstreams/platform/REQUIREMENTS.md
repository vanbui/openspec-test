# Requirements: IdamBox Platform Codebase Health

**Defined:** 2026-12-16
**Core Value:** There is less code to maintain, review and reason about, with no change in behaviour.

Scope: `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md`, as settled by the Phase 1 discussion (`phases/01-codebase-cleanup/01-CONTEXT.md`).

## v1 Requirements

### Codebase cleanup

- [ ] **CLEAN-01**: A maintainer can read one candidate list in which every item has a label, two independent signals, an owner and a decision, next to recorded baseline metrics, before anything is deleted.
- [ ] **CLEAN-02**: A maintainer can work in `apps/csrm` without provably unused dependencies, files, exports, dead branches or commented-out code, and every removed screen has Dylan's recorded decision.
- [ ] **CLEAN-03**: A maintainer can work in `apps/lms` without provably unused dependencies, files, exports, dead branches or commented-out code, in both theme builds, and every removed screen has Van's recorded decision.
- [ ] **CLEAN-04**: A maintainer can work in `apps/backend` without provably unused custom code, and every removed endpoint is proven to have no consumer on any side.
- [ ] **CLEAN-05**: A maintainer finds one implementation per responsibility where near-duplicates existed. *Moved to Phase 4 on 2026-12-16; Phase 1 only reports the duplicates.*
- [ ] **CLEAN-06**: A maintainer can run test suites without redundant tests, and every pruned test names the test that now protects its behaviour.
- [ ] **CLEAN-07**: A maintainer finds no schema attribute, component or content type that nothing reads or writes, each removed under an approved `docs/contract-gaps/` record.
- [ ] **CLEAN-08**: A contributor who adds new unused code gets a CI finding, and `AGENTS.md` tells them to search the shared modules before adding a helper.
- [ ] **CLEAN-09**: A maintainer can work in `packages/*` without dead exports or unused dependencies, each checked against every app and package that imports it.

### Security review, hardening and architecture

Not defined yet. Each phase's requirements are added when it is scoped.

## Out of Scope

| Item | Reason |
|------|--------|
| Behaviour changes and UI redesign | Design restructuring belongs to Phase 4, and UI changes to the v3.0 rebuilds |
| Security fixes during cleanup | A finding is written down for Phase 2, not fixed in Phase 1 |
| `docker/`, `infra/` and the midPoint E2E tools | Owned by `demo` and `iam`. Only edits forced by a deletion, after asking |
| Tailwind or CSS purge warnings | Unused class strings are not dead code |
| `design-mock-up/` | Redesign mock-ups outside the workspace |
| Windows test fixes and the backend test speed-up | Moved to Phase 3 |
| Untracked `public/` assets and font files | A separate, lower-risk pass |
| Generated code | Changes only by regeneration |
| Historical `.planning/` records | They record what was true at the time |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLEAN-01 | Phase 1 | Pending |
| CLEAN-02 | Phase 1 | Pending |
| CLEAN-03 | Phase 1 | Pending |
| CLEAN-04 | Phase 1 | Pending |
| CLEAN-05 | Phase 4 | Pending |
| CLEAN-06 | Phase 1 | Pending |
| CLEAN-07 | Phase 1 | Pending |
| CLEAN-08 | Phase 1 | Pending |
| CLEAN-09 | Phase 1 | Pending |

**Coverage:**
- v1 requirements: 9 total
- Mapped to phases: 9 (8 to Phase 1, 1 to Phase 4)
- Unmapped: 0
- Phases 2 and 3 have no requirements yet, and Phase 4 has only CLEAN-05

---
*Requirements defined: 2026-12-16*
*Last updated: 2026-12-16 after the Phase 1 discussion*
