---
phase: 04-architecture
plan: 02
status: complete
completed: 2026-12-17
requirements: [ARCH-01, ARCH-07]
---

# Plan 04-02 summary: Domain docs, explore and decide

**The repository now describes four contexts, and every architecture candidate has one entry with its evidence and decision. Dylan's answer on A6 is open.**

- `CONTEXT-MAP.md` lists CSRM, LMS, IAM and the platform. `CONTEXT.md` stays at the root as the CSRM context, because about 50 files cite its terms.
- App rules moved from `AGENTS.md` to `docs/agents/csrm.md` and `docs/agents/lms.md`. They aren't in `apps/csrm/AGENTS.md`, because Next.js writes that file and git ignores it.
- `docs/architecture/overview.md` covers both applications and the shared backend. ADR 0013 records the import direction.
- `04-CANDIDATES.md` holds the 24 candidates from the brief and six from the exploration. A9 is rejected.

## Deviations

- The plan ran while 04-01's baseline suite was running. It changed documents only.
- The exploration measured imports, change history and size, and read the modules involved. It wrote no HTML report; the candidate list holds the result.

## Checks

Documents only, so no tests ran. Links in the new documents resolve.
