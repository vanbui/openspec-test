# Phase 15 Part 2 plan check

Date: 2026-11-26. Planning review only; no implementation or application tests executed. Review performed inline under the repository's single-session instructions in SingleAgentPrompt.md. No independent review is claimed. The separate UI specification was intentionally skipped: binding context decisions and each plan's inline states/copy are the screen contract.

## Scope and coverage

| Requirement sentence, condensed without changing its meaning | Plan | Task evidence | Binding decisions |
| --- | --- | --- | --- |
| STU-10: drafts save while typing, visibly acknowledge Saved, and any unsaved departure asks first | P2-02 | 1 scheduler/acknowledgement; 2 all departures; 3 browser matrix | P15-P2-01, 09 |
| STU-13: every Student/Tutor time is centre local, without visible UTC | P2-01 | 1 all formatter consumers, SSR/no-script/hydration/zone checks | P15-P2-02, 09 |
| STU-14: writing scores use n out of m and the achieved criterion-tier description | P2-03 | 1 maxima/exact tier; 2 test earned/possible; 3 published/read/review evidence | P15-P2-03, 09 |
| STU-15: authored module order, calendar dates, actual class breadcrumbs, no empty descriptions | P2-01 | 1 calendar semantics; 2 all-page ordering; 3 admitted class labels/omissions | P15-P2-02, 04, 09 |
| STU-16: not-ready/unplayable recording copy never sounds like refusal | P2-04 | 2 successful not-ready versus ambiguous 503 and video/provider failure | P15-P2-05, 09 |
| STU-17: Year 3 editor/test/results copy, one release name per audience | P2-03 | 2 full affected copy and publication terminology; 3 journeys | P15-P2-06, 09 |
| QA-06: refusal document status, one queue link, successful product icon | P2-04 | 1 pre-stream 404 matrix; 3 queue and valid static ICO in both themes | P15-P2-07, 09 |
| QA-07: development-only runner reaches six fixture states through real services | P2-05 | 1 fail-closed boot/actors; 2 real transitions; 3 rerun/output verification | P15-P2-08, 09 |

Coverage: eight of eight Part 2 requirements; nine of nine binding decisions. STU-11, STU-12, TUT-06, TUT-07 and ENR-06 remain completed Part 1 work, with verification debt only. Their feature implementation is not replanned.

## Dependency and ownership check

| Wave | Plans | Dependency reason |
| --- | --- | --- |
| 1 | P2-01, P2-05 | Web time/class work and isolated backend scripts/tests have no file overlap |
| 2 | P2-02 | Depends on P2-01's editor-state formatter and shared journey fixtures |
| 3 | P2-03 | Depends on P2-02's editor state/copy; also follows P2-01's test-player formatting |
| 4 | P2-04 | Follows web page/view/copy/fixture work; final report consolidates P2-05 evidence too |

Same-wave path intersection is empty. Every later overlapping web change is ordered transitively. P2-05 does not write shared STATE/ROADMAP while another plan runs. Tasks inside a plan are sequential. Each plan has three tasks, complete files/action/verify/done fields, a leading executable tracer, reversible choices, must_haves, artifact wiring and targeted validation. Larger file inventories in P2-01/P2-04 are deliberate audits of repeated formatter/admission patterns within the operator's five-plan cap; they do not authorize unrelated feature work. Record any additional changed adapters and their tests in the actual execution change set.

## First check findings and corrections

1. **Path accuracy:** P2-01 named a nonexistent material-content component. Corrected to the existing material page and its targeted related-test command.
2. **Test accuracy:** P2-05 named a nonexistent exam-token integration test. Corrected to lms-exam-links.integration.test, which actually imports issueExamLink; build prerequisites retained.
3. **Run-mode accuracy:** the theme proof spec would skip in the ordinary journey environment; enrolment debt likewise needs its own fixture mode. Icon proof now lives in selected navigation-polish checks in both builds. Added an exact separate enrolment command and environment. Excluded real-backend cases remain explicit evidence limitations.
4. **Ownership completeness:** P2-04's page-admission task also reaches feature read/view adapters. Added their expected paths and explicit related-unit selection. Inherited loading files are explicitly listed as deletions, with skeleton reuse after admission.
5. **Fixture feasibility clarification:** local inspection shows ordinary guarded approval can create a local scenario account when optional remote provisioning is already off in the selected isolated development configuration. Recorded that concrete first path and retained nonzero blocked reporting if existing guards cannot be satisfied. Test-only overrides and externally configured targets cannot be bypassed.

These are plan corrections only. No production code was run or modified. A bounded post-fix artifact check confirms task structure, coverage, dependency order, expected-new versus existing paths and command filenames. No third review loop is authorized or needed.

## Guardrails and validation review

Plans stay in apps/lms except P2-05's backend scripts/tests/package command. No content-type, specification, JDL, grant, production service, identity bridge, policy or endpoint/URL change is planned. The static favicon adds no handler. No shared packages are edited. No new dependency, source-input write, external call, install, commit or execution is authorized by this planning output.

Inline state contracts cover loading, empty, populated, error and refused for affected screens; CLI states explicitly replace a nonexistent web UI in P2-05. P2-04 retains late-streaming risk as an actual document-status test, not a source-only claim. P2-02 requires history tests without Navigation API and explicit form/programmatic exits. P2-01 keeps Progress filter semantics and bounds full module collection; breadcrumbs require relationship proof. P2-03 retains exact tier matching and the existing publish gate. P2-05 cannot claim fixture completeness from direct protected writes or a blocked scenario.

Each plan requires whole-package static checks and only affected unit/journey tests, gives environment and selection rationale, excludes full suites/unaffected applications and records actual execution paths/results. Backend build prerequisites stay intact. No performance selection is justified by this planned diff. Final verification must carry Part 1's BProton/axe debt, reconcile 48 skipped cases and separately retain mobile marking intermittency, missing PostgreSQL concurrency evidence and the unproven pre-existing served-operations failure.

## Result

Plan check passed after the corrections above, with no outstanding planning blocker. This is a planning-quality result, not acceptance of implementation, six-scenario fixture success, a full test gate or completion of Phase 15. Application tests were not run because this session changes planning documents only.
