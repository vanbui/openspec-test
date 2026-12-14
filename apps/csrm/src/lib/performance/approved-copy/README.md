# Approved interface copy (interface-copy guard reference)

`interface-copy-guard.test.ts` admits the export, report and import copy only when one of these contracts approves it
(Phase 19 review amendment R1 part 1, FE4-06). The guard reads these checked-in copies, never the planning records, so
archiving or moving the csrm phase directories (`/gsd-cleanup`) cannot break it.

| File | Copied verbatim from the csrm workstream's phase record | Last changed there |
| --- | --- | --- |
| `19-UI-SPEC.md` | `phases/19-csv-export-and-import-hardening/19-UI-SPEC.md` | `0e9190fd` (2026-10-17, review amendments R1 and R2) |
| `10-UI-SPEC.md` | `phases/10-existing-flow-gap-closure/10-UI-SPEC.md` | `5a3c94bf` (2026-10-04) |
| `06-UI-SPEC.md` | `phases/06-administration-and-csv-imports/06-UI-SPEC.md` | `5a3c94bf` (2026-10-04) |
| `17-UI-SPEC.md` | `phases/17-mitigation-response-and-residual-reassessment/17-UI-SPEC.md` | `c0cefe5c` (2026-11-08, review amendment R1, items 1 to 6) |
| `18-UI-SPEC.md` | `phases/18-risk-table-and-spreadsheet-interoperability/18-UI-SPEC.md` | `444b5dba` (2026-11-22, pilot amendments 19 and 20, execution rulings E-10 and E-11) |
| `20-UI-SPEC.md` | `phases/20-oversight-registers-and-post-release-tracking/20-UI-SPEC.md` | 2026-12-02, the commit `docs(20-review): items 2, 3, 9 and 13 …` (the worker amendments after the code review, the pilot's rulings; it also carries ruling P20-E6's §6.1 note) |
| `21-UI-SPEC.md` | `phases/21-management-dashboards-and-metrics/21-UI-SPEC.md` | 2026-12-05, the commit `fix(21-17): name the trend's now link from its visible text …` (pilot amendments 12 to 14, approved at P21-E10; items 1 to 11 at `c3977132`, 21-01's G-6 checkpoint) |
| `22-UI-SPEC.md` | `phases/22-admin-role-and-configurable-lists/22-UI-SPEC.md` | 2026-12-13, the commit `docs(22): UI-SPEC amendments after verification …` (the review disposition's UI 10, amendments 1 to 4; pilot amendments 1 to 11 at `5cf5c919`, P22-E2) |

Phase 18 (18-05; 18-UI-SPEC pilot amendment 7) checks in `18-UI-SPEC.md` with the first Phase 18 route title, the Risks
route's `{assessment number} risks | IdamBox CSRM`, in the commit of the code that ships it.

Phase 18 (18-09; pilot amendments 16 and 17, execution rulings E-3 and E-8) refreshes `18-UI-SPEC.md` from the phase record in
the commit that serves the risk import's files and the risk table export's About sheet, as amendment 7's rule asks. That
copy is written by Strapi into the files it serves, not by a web module, so no module the guard lists shows it yet; the
copy here keeps the guard's reference whole for the plans that show it.

Phase 18 (18-12; pilot amendment 18, execution ruling E-9) refreshes `18-UI-SPEC.md` from the phase record in the commit
that ships the risk table's bulk withdraw and reinstate, the kept change set's restore line and `Confirm AI values ({a})`'s
result, as amendment 7's rule asks. Their modules are under `features/risk-table/` and `features/risk-curation/`, which the
guard already reads.

Phase 18 (18-17; pilot amendment 7) ships the Overview's title, `{assessment number} overview | IdamBox CSRM`, with the record's
layout, in the commit `feat(18-17): split the analyst's assessment into Overview and Risks under one gated layout`. The phase
record has not changed since 18-12's refresh (`cc1c1c2e`), so `18-UI-SPEC.md` stays as checked in and its row is unchanged;
the guard reads the layout, the Overview page and the record header from this commit on.

Phase 18 (18-19; pilot amendments 7, 10 and 17) ships the risk import route, its title `{assessment number} import | IdamBox CSRM`,
and the risk table's Export in the commit `feat(18-19): export the risk table's view and import spreadsheets back through a
preview`. From that commit the guard reads `18-UI-SPEC.md` as `phase18Contract`, whose strings join the approved set, and
checks the import route, the import flow and the export copy among the export, report and import modules. The phase record
has not changed since 18-12's refresh (`cc1c1c2e`), so the copy was re-read against it, is identical, and its row is unchanged.

Phase 18's code review (WD-07 with TE-03; pilot amendment 19, execution ruling E-10) refreshes `18-UI-SPEC.md` from the phase
record in the commit that ships §9.2's singular export note, `Your unsaved change isn’t in the file. Save it first to include
it.`. The record then holds pilot amendments 19 (`6d7000a9`) and 20 (`444b5dba`, execution ruling E-11), so the copy carries
both; amendment 20's strings are shipped by the review's later fixes.

Phase 17 (decision 8, approved by the pilot on 2026-11-06) admits through `17-UI-SPEC.md` the report route's state before
release (§6.6, family U7) and U7's sentence in the export dialog (§13).

These copies are now the guard's source of approved copy. When the pilot approves, rewords or retires a string, change
the copy here in the same commit as the code it admits (and the phase record too, while that phase is still open).
Never edit a copy only to make the guard pass: copy that no contract writes goes to `awaitingThePilot` instead.

Phase 20 (20-16; F-W15) checks in `20-UI-SPEC.md` with the owner risk page, its tracking panel and its forms, in the commit
that ships them. From that commit the guard reads it as `phase20Contract`, whose strings join the approved set, and covers
every module under `src/features/treatment/`. 20-17 and 20-18 add their modules.

Phase 21 (21-04; F-B14, ruling 19) checks in `21-UI-SPEC.md` with the first Phase 21 copy, the stage, ageing band, run
outcome and statistics words of `features/reports/metrics-format.ts` and `metrics-status-presentation.ts`, in the commit
that ships them. From that commit the guard reads it as `phase21Contract`, whose strings join the approved set. The trend
tile module, the trend chart and the risk matrix join `guardedFiles` with the 21-04 tasks that add them. A later plan that
changes the phase record refreshes this copy in the commit of the code that ships the change, as the Phase 18 paragraphs do.

Phase 22 (22-18; D-W1) checks in `22-UI-SPEC.md` with the first Phase 22 copy the web shows, the reference-data permission
states and the read-only list description, in the commit that pins them. From that commit the guard reads it as
`phase22Contract`, whose strings join the approved set. Later Phase 22 plans that ship copy refresh it from the phase record
in the same commit, as Phase 18's amendment 7 rule asks.
