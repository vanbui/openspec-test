---
phase: 11-design-system-foundation
plan: 11-03
status: complete
completed: 2026-11-26
commits: [afa31929, 8a54df84]
requirements: [UIX-06]
---

# 11-03 Summary — Forms on Field

**Part 1 (`afa31929`, 2026-11-25)**
- `features/progress/progress-filters.tsx`: Subject and Level use `Field` + `NativeSelect`; From and To use `Field` + `Input`. The date error is the To field's announced Field error, so it reaches `aria-describedby` and `aria-invalid`.
- `features/marking/marking-queue.tsx`: the class filter uses `Field` + `NativeSelect` (P11-02); the "first page" note is its hint.
- `features/media/pdf-viewer.tsx`: the page input uses `Input` and `Label`, keeping its `aria-invalid` and `aria-describedby` wiring.
- `features/practice/practice-session.tsx`: **deviation**, see below.
- `features/announcements/announcement-refresh.tsx` and `app/sign-in/development-chooser.tsx` render only hidden inputs and buttons: nothing to migrate.

**Part 2 (`8a54df84`, 2026-11-26)**
- `features/enrolment/enrolment-form.tsx`: every learner, guardian and campus control is a `Field` with `Input` or `NativeSelect`. The `*` required convention, the `enrol-*` ids and the `enrol-*-error` ids are kept; optional fields get Field's "(optional)" suffix. The campus select still points `aria-describedby` at the live class list when it has no error. The one-off `.lms-enrol-input`, `.lms-enrol-field`, `.lms-enrol-optional` and `.lms-enrol-error` styles are removed.
- `features/writing/writing-editor.tsx`: the response box is `Textarea` with a `Label` that keeps its section-title size (`.lms-label.lms-section-title`). Autosave, the leave warning, the count, help and status descriptions are unchanged.
- `features/marking/marking-workspace.tsx`: feedback, correction and both recovery textareas use `Textarea` (recovery ones through `Field`); labels use `Label`; the rubric legend uses `.lms-label`. The layout is unchanged (Phase 12).
- `features/tests/test-player.tsx` (online test and exam player): the answer options take `.lms-choice-row` and `.lms-native-choice`, and the legend uses `.lms-label`.

**Deviation (recorded):** the practice options, the marking rubric and the test/exam player options keep native radio and checkbox inputs instead of Radix `RadioGroup`. Answer locking, single and multiple modes, the autosave queue and the workspace's focus target (`#rubric input[type="radio"]`) are bound to the native inputs, and the Phase 10 journeys assert them. They share the RadioGroup row contract instead: a whole-row label, at least the control height, a 20px indicator and a `--primary` border when checked, never colour alone.

**Control height note:** enrolment inputs were a fixed 44px. They now use `--lms-control-height`, which is 36px in BProton at 768px and up, as every other BProton control (Phase 5 geometry).

**Validation (targeted)**
- typecheck pass; lint 0 violations.
- `vitest related --run` on the part 2 files: 5 files, 56 tests pass. Part 1: progress 9, PDF 7, practice 6, marking queue 18.
- Part 1 E2E (2026-11-25, `afa31929` build): EdBright desktop and mobile 318 passed; BProton desktop 317 passed, 1 failed (`student-accessibility.spec.ts:94`, class-detail empty at 320px, axe `target-size` — the known Phase 14 item).
- Part 2 E2E: see `11-VERIFICATION.md` (the phase union ran once at the final commit).
