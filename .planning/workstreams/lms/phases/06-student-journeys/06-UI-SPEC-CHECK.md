# Phase 6 UI specification check

Date: 2026-11-12. Workstream: lms. Status: APPROVED — document contract only.

## Scope and method

Separate authoring and adversarial checking passes performed inline. Seven dimensions were checked against the written contract and fixed context. No runtime conformance is inferred. The initial working tree was clean. Phase 6 and STU-01..09 were confirmed through the roadmap and read-only initialization query; context exists, research/plans do not. UI phase is enabled. The unsupported initialization alias was corrected to the supported query. No state or configuration was changed.

Explicit unattended instruction selects recommended options UI6-01..08 without questions. User scope overrides default workflow continuation/commit/session-state updates: only the UI specification and this check record are written. Source reads remain read-only. No implementation, plan, shared contract approval, commit or push is included.

## Seven-dimension review

| Dimension | Verdict | Contract evidence |
| --- | --- | --- |
| 1 Copywriting | PASS | C01..C37 supply named actions, journey-specific empty/failure/refusal recovery, irreversible writing/test confirmations, ambiguous outcome reconciliation and no generic application action labels. Native media controls keep accessible platform names. |
| 2 Visuals | PASS | Layout table gives focal point and composition for every journey at 375/1440; mobile question sheet preserves context, full labels and focus. Explicit state matrix covers each surface in both themes. |
| 3 Color | PASS | Semantic package roles only, 60/30/10 composition, enumerated accent uses, status tokens plus words/symbols. Pale chart fills are decorative; foreground outlines/labels, shapes and tables carry essential data. Actual feature contrast remains a release test. |
| 4 Typography | PASS | Four sizes per theme (EdBright 14/16/20/28, BProton 13/14/20/28), only 400/500, explicit leading and inherited local family aliases; no extra timer/chart/microtext scale. |
| 5 Spacing | PASS | Standard 4/8/16/24/32/48/64 scale. Existing gutter/header/sidebar/token chart geometry and radii are explicitly justified as inherited geometry, not new spacing values. |
| 6 Registry Safety | PASS | Existing local/official patterns only; proposed additions distinguished from installed primitives; no third-party registry, install or remote executable. |
| 7 Inventory Provenance | PASS | Live enumeration records command, nine components, local package/version and date before inventory; list explicitly is not a closed allowlist. |

All seven dimensions pass. No outstanding document BLOCK/FLAG. This is not operator approval of shared changes and does not resolve G6-01..05 or content accessibility prerequisites. Those conditions remain explicit, with unavailable states rather than unauthorized fallbacks.

## Scope and state traceability

| Requirement | Contract coverage |
| --- | --- |
| STU-01 | Homework list/detail layout, contextual return, bounded list and complete state row |
| STU-02 | Plain-text editor, character validation, acknowledged create/save, confirm/save/submit, ambiguous reconciliation and read-only outcome |
| STU-03 | Unreleased absence, released reviewed projection only, zero/null distinction, fresh access and reset/revocation |
| STU-04 | Intro/start/resume, continuous timer/warnings, serialized complete snapshots, navigation, manual flush and expiry accepted-answer semantics |
| STU-05 | Server-owned result and grouped analysis, missing data and cold-link prerequisite |
| STU-06 | Owned due items, acknowledged answer/feedback/next, identical-body request replay and completion |
| STU-07 | Actual aggregate units, filters, null/zero evidence, trend/KP labels, foreground graphics and full tables |
| STU-08 | Distinct PDF, recording and homework-video layouts/services; private delivery, alternatives and accessibility prerequisites |
| STU-09 | Bounded class-targeted announcements, safe body/media and partial failure |

All five roadmap success criteria map to these rows. Every state-matrix row applies to EdBright and BProton at 375×812 and 1440×900, with additional 320px reflow, 200% zoom, long text, forced colours, keyboard and reduced-motion acceptance. Persistence loss, deadline/authentication races and ambiguous mutations receive domain criteria beyond the finite taxonomy.

## Compiled state-coverage evidence

Engine: shipped ui-consideration-probe.cjs, exported proposeElements/analyzeCoverage functions. JSON below contains exact manually authored descriptions and kind overrides. Each override was reviewed against all six possible kinds; PDF/chart roles do not depend on prose heuristic recall. No opt-out or dismissal is used.

Coverage: 101 applicable, 101 resolved with explicit criteria, 0 backstop, 0 unresolved, 0 unclassified. All eight taxonomy categories occur. The specification UI Considerations table stores each resolution once. Reproduce by loading the JSON below, parsing table rows into category, element id and resolution, then calling analyzeCoverage(elements, resolutions) with status resolved, verification explicit, reason null. Reject malformed/missing/duplicate rows or anything unresolved.

```json
[
  {"id": "E01", "text": "Homework list and detail", "elements": ["list-collection", "nav", "static-content"]},
  {"id": "E02", "text": "Writing editor and submission confirmation", "elements": ["form", "interactive-control", "static-content"]},
  {"id": "E03", "text": "Released writing feedback and rubric", "elements": ["list-collection", "static-content"]},
  {"id": "E04", "text": "Assigned test list and intro", "elements": ["list-collection", "nav", "interactive-control", "static-content"]},
  {"id": "E05", "text": "Online-test question player and question navigation", "elements": ["form", "list-collection", "nav", "media", "interactive-control", "static-content"]},
  {"id": "E06", "text": "Test result and analysis", "elements": ["list-collection", "nav", "media", "interactive-control", "static-content"]},
  {"id": "E07", "text": "Practice subjects and answer form", "elements": ["form", "list-collection", "nav", "media", "interactive-control", "static-content"]},
  {"id": "E08", "text": "Progress filters, score trend and data table", "elements": ["form", "list-collection", "interactive-control", "static-content"]},
  {"id": "E09", "text": "KP mastery chart and data table", "elements": ["list-collection", "interactive-control", "static-content"]},
  {"id": "E10", "text": "PDF viewer and page controls", "elements": ["form", "media", "interactive-control", "static-content"]},
  {"id": "E11", "text": "Class recording viewer", "elements": ["media", "interactive-control", "static-content"]},
  {"id": "E12", "text": "Homework-video viewer", "elements": ["media", "interactive-control", "static-content"]},
  {"id": "E13", "text": "Targeted announcement list and detail", "elements": ["list-collection", "nav", "media", "static-content"]},
  {"id": "E14", "text": "Shell navigation, access states and dialogs", "elements": ["nav", "interactive-control", "static-content"]}
]
```

## Validation scope and limits

Documentation-only selection under SingleAgentPrompt.md § Validation scope and P6-23: check changed paths, whitespace, links, named token existence, inventory count, scope/state coverage and compiled probe. No backend/application tests, build, typecheck, browser/axe run or performance suite is required for this change. Their absence is deliberate, not passing implementation evidence. Planned verification remains targeted by changed/reached files and the dated standing-gate amendment; historical full-suite language is not copied forward.

No product files, source inputs, approval records, STATE, ROADMAP, config or generated clients are changed. No stage beyond UI specification/checking is started.

## Executed validation result

- Compiled probe recomputed from the retained element JSON and final specification table: 101 applicable/resolved, 0 unresolved/unclassified/backstop; 14 elements and all eight categories.
- Scope traceability: all nine STU requirements and 37 copy rows present; no placeholder remains.
- All 25 individually named semantic token references exist in shared token CSS/current inherited aliases; live primitive enumeration remains nine.
- Relative Markdown links resolve; explicit trailing-whitespace and portable-content checks pass for both new files.
- `git diff --check` passes. Final status lists only `06-UI-SPEC.md` and `06-UI-SPEC-CHECK.md` as new files in this phase directory.

Document checks complete. No product tests were run for this documentation-only change. Stop here; no workflow advance, state change, commit or push.
