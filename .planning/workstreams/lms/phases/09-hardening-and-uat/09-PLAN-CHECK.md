# Phase 9 - Plan Check

**Checked:** 2026-11-18, by the pilot (single-agent session; research, planning and checking done in session rather than by separate agents, as in Phase 8).
**Verdict:** PASS (one issue found and fixed before the verdict)

| Dimension | Result |
|---|---|
| Requirement coverage | QA-01 (09-01, 09-08), QA-02 (09-02), QA-03 (09-03), QA-04 (09-04, 09-05, 09-06), QA-05 (09-07, 09-09) |
| Decision coverage | P9-01..03 → 09-01; P9-04..05 → 09-02; P9-06 → 09-03; P9-07 → 09-06; P9-08 → 09-04, 09-05; P9-09 → 09-07; P9-10..11 → 09-08 (P9-11's merge check also in 09-04 Task 1); P9-12 → 09-04, 09-05, 09-06; P9-13..14 → 09-09; P9-15 (skip REA) and P9-16 (handoffs) recorded in 09-09's decision list |
| Dependencies and waves | Wave 1: 01, 02, 04, 05. Wave 2: 06 (after 04, 05), 07 (after 01, 02, 04, 05). Wave 3: 03 (after 04-07, so the baseline measures final code), 08 (after 03, 06, 07). Wave 4: 09 (after 08). Every `depends_on` points to an earlier wave |
| Operator gate | 09-09 Task 2 is a blocking human checkpoint (UAT). 09-04, 09-05 and 09-06 route any contract need to P9-12 (a record and a stop) or a recorded deferral |
| Verify-command probe | `check verify-command-paths 9`: no unresolved target |
| Failing-direction probe | `check verify-failure-directions 9`: 18 commands, 0 flagged |
| Threat IDs | `threat_id_duplicate_count` 0; T-09-01..T-09-13 |
| Validation scope | Plans 01-07 name their change set and the targeted checks it reaches; only 09-08 runs full suites (milestone close, "Validation scope" item 6) |
| Structure | Each plan has frontmatter, must_haves, tasks with read_first, action, automated verify with fails_when, and acceptance criteria, a threat model, verification, success criteria, "Artifacts this phase produces" and output |

**Issue fixed:** 09-04's two backend verify commands passed an `ls` glob result straight to `node --test`. An empty match would have made `node --test` discover and run the whole backend suite. Both now fail on an empty selection (`test -n "$F"`).

**Advisories (INFO):**
- 09-04 and 09-05 use directory globs in `files_modified`, because the exact files are named in `08-REVIEW.md` and are read first.
- 09-03 and 09-08 need a quiet machine and long runs. Each checks usage before it starts.
