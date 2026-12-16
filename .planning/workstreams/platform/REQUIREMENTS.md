# Requirements: IdamBox Platform Codebase Health

**Defined:** 2026-12-16
**Core Value:** There is less code to maintain, review and reason about, with no change in behaviour.

Scope: `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md`, as settled by the Phase 1 discussion (`phases/01-codebase-cleanup/01-CONTEXT.md`).

## v1 Requirements

### Codebase cleanup

- [x] **CLEAN-01**: A maintainer can read one candidate list in which every item has a label, two independent signals, an owner and a decision, next to recorded baseline metrics, before anything is deleted.
- [x] **CLEAN-02**: A maintainer can work in `apps/csrm` without provably unused dependencies, files, exports, dead branches or commented-out code, and every removed screen has Dylan's recorded decision.
- [x] **CLEAN-03**: A maintainer can work in `apps/lms` without provably unused dependencies, files, exports, dead branches or commented-out code, in both theme builds, and every removed screen has Van's recorded decision.
- [x] **CLEAN-04**: A maintainer can work in `apps/backend` without provably unused custom code, and every removed endpoint is proven to have no consumer on any side.
- [ ] **CLEAN-05**: A maintainer finds one implementation per responsibility where near-duplicates existed. *Moved to Phase 4 on 2026-12-16; Phase 1 only reports the duplicates.*
- [x] **CLEAN-06**: A maintainer can run test suites without redundant tests, and every pruned test names the test that now protects its behaviour.
- [x] **CLEAN-07**: A maintainer finds no schema attribute, component or content type that nothing reads or writes, each removed under an approved `docs/contract-gaps/` record.
- [ ] **CLEAN-08**: A contributor who adds new unused code gets a CI finding, and `AGENTS.md` tells them to search the shared modules before adding a helper.
- [x] **CLEAN-09**: A maintainer can work in `packages/*` without dead exports or unused dependencies, each checked against every app and package that imports it.

### Security review

- [x] **SEC-01**: A maintainer can read one list of the code's security weaknesses, each with evidence, a severity and the change that fixes it.
- [x] **SEC-02**: The operator can trust that each Critical, High and Medium finding is real, because it was traced and then re-read for a control that would disprove it.
- [x] **SEC-03**: A maintainer can see every known vulnerability in the dependencies, images, providers and actions, with its exposure and fix.
- [x] **SEC-04**: The operator knows which accepted risks still hold and which do not.
- [x] **SEC-05**: The operator can see what the review covered, how, and what it did not.

### Hardening

- [x] **HARD-01**: A stranger can't take over the Demo through its edge: no open administrator registration, SCIM or master-realm sign-in, and no cloud credentials for containers that don't need them.
- [x] **HARD-02**: A signed-out caller can't stop either web application with a known Next.js or image-library weakness.
- [x] **HARD-03**: A caller can't fill the backend's disk with uploads, or hang it with a crafted Word document.
- [x] **HARD-04**: A maintainer runs a supported Strapi release with no override that only holds back a fix.
- [x] **HARD-05**: A person's password can't be guessed without a lockout, and the identity provider is a supported version.
- [x] **HARD-06**: A flood of public LMS reads doesn't make other callers wait for one table lock.
- [ ] **HARD-07**: A contributor gets a CI finding for a new high or critical advisory, and CI runs only pinned code with read-only rights.
- [x] **HARD-08**: The operator can read which risks remain, why each is accepted and what triggers a re-check.

### Architecture

Not defined yet, apart from CLEAN-05.

## Out of Scope

| Item | Reason |
|------|--------|
| Behaviour changes and UI redesign | Design restructuring belongs to Phase 4, and UI changes to the v3.0 rebuilds |
| Security fixes during cleanup | A finding is written down for Phase 2, not fixed in Phase 1 |
| `docker/`, `infra/` and the midPoint E2E tools | Owned by `demo` and `iam`. Only edits forced by a deletion, after asking |
| Tailwind or CSS purge warnings | Unused class strings are not dead code |
| `design-mock-up/` | Redesign mock-ups outside the workspace |
| Untracked `public/` assets and font files | A separate, lower-risk pass |
| Generated code | Changes only by regeneration |
| Historical `.planning/` records | They record what was true at the time |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLEAN-01 | Phase 1 | Complete |
| CLEAN-02 | Phase 1 | Complete |
| CLEAN-03 | Phase 1 | Complete |
| CLEAN-04 | Phase 1 | Complete |
| CLEAN-05 | Phase 4 | Pending |
| CLEAN-06 | Phase 1 | Complete |
| CLEAN-07 | Phase 1 | Complete |
| CLEAN-08 | Phase 1 | Partial: the CI step is unproven (D-16) |
| CLEAN-09 | Phase 1 | Complete |
| SEC-01 | Phase 2 | Complete |
| SEC-02 | Phase 2 | Complete |
| SEC-03 | Phase 2 | Complete |
| SEC-04 | Phase 2 | Complete |
| SEC-05 | Phase 2 | Complete |
| HARD-01 | Phase 3 | Complete |
| HARD-02 | Phase 3 | Complete |
| HARD-03 | Phase 3 | Complete |
| HARD-04 | Phase 3 | Complete |
| HARD-05 | Phase 3 | Complete |
| HARD-06 | Phase 3 | Complete |
| HARD-07 | Phase 3 | Partial: the workflows have not run (D-16) |
| HARD-08 | Phase 3 | Complete |

**Coverage:**
- v1 requirements: 22 total
- Mapped to phases: 22 (8 to Phase 1, 5 to Phase 2, 8 to Phase 3, 1 to Phase 4)
- Unmapped: 0
- Phase 4 has only CLEAN-05

---
*Requirements defined: 2026-12-16*
*Last updated: 2026-12-16 when Phase 3 was scoped*
