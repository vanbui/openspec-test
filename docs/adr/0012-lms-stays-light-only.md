# ADR 0012: IdamBox LMS stays light-only; dark mode is an optional later phase

- **Status:** Accepted (2026-11-26, LMS Phase 14 decision P14-07)
- **Date:** 2026-11-26
- **Requirement:** UIX-18 (`.planning/workstreams/lms/REQUIREMENTS.md`); finding UX-15 (`.planning/workstreams/lms/audits/2026-11-25-ui-review/UI-REVIEW.md`)

## Context

IdamBox LMS ships two build-time themes on CSRM's semantic token names: EdBright (the default) and BProton (ADR 0009). Both declare `color-scheme: light`. The 05-UI-SPEC contract says there is no runtime theme picker and no dark mode. The 2026-11-25 review confirmed that the OS dark preference is ignored without visual breakage (`os-dark__dashboard__desktop.png`), so this is not a defect. The review did ask for an explicit decision, because `packages/design-tokens` already holds dark values for CSRM, and the EdBright source has dark variables that the LMS theme does not map.

Dark mode would add a scheme axis to every visual check. Each phase already verifies two themes at four widths (320, 375, 768 and 1440) through the full-inventory gate. A dark scheme would double that matrix. It would also need a dark palette designed and contrast-checked for both themes, including the status Badge tones, the chart, the PDF canvas surround and the marking workspace's sticky bars.

## Decision

LMS stays light-only in both themes for milestone v1.1. `color-scheme: light` remains, and `prefers-color-scheme: dark` is ignored.

`prefers-color-scheme` support is recorded as an **optional later phase** in the LMS backlog. It is not scheduled. If it is taken up, it is its own phase with its own UI-SPEC. That spec defines the dark token set for each theme in `packages/design-tokens`, never in feature components. The full-inventory gate then runs each theme in both schemes.

CSRM's own dark values in `packages/design-tokens` are unaffected.

## Alternatives considered

| Option | Why not now |
|---|---|
| Follow `prefers-color-scheme` in v1.1 | No designed or contrast-checked dark palette for EdBright or BProton LMS surfaces. It doubles the QA matrix in a milestone about consistency, not new appearance. |
| A runtime theme or scheme picker | The 05-UI-SPEC rules out a runtime picker, and the themes are compiled at build time (ADR 0009). |
| Schedule dark mode as Phase 15 now | Students and Tutors have not asked for it, and nothing else in v1.1 depends on it. It stays in the backlog until there is demand. |

## Consequences

- Forced colours (Windows High Contrast) remain the supported high-contrast path. They are already checked in the Student accessibility matrix.
- Users who prefer a dark OS scheme see the light theme. This is consistent and readable, and the review recorded no breakage.
- A later dark-mode phase changes tokens only. Feature components already use semantic tokens exclusively, as the semantic-style guard enforces, so no component rewrite is expected.
