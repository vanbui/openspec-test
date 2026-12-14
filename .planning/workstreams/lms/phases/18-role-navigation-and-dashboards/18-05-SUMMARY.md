# 18-05 Summary — Accessibility sweep, journeys and phase evidence

- `/results` joined the Student accessibility matrix (populated, empty, error; 158 cells) and the route inventory; `/students` and `/teaching/tests` joined the route inventory (Tutor, covered by `tutor-workspace.spec.ts`) and the Tutor-only exemption list.
- The inventory gate (320, 375, 768, 1440) found one real defect: the class-title link on My classes was 23 px tall at 320 px. It now has a 24 px minimum.
- Specs that counted class links on Home now count inside "Your classes" (Next class links to a class too; Home reads 25 classes, not 6).
- The navigation journeys were repeated in the browser through the E2E harness, with screenshots at 375 and 1440 and an assertion of no console errors (Student Home, Results, My classes, navigation drawer; Tutor Home, Students, Tests, navigation).
- Results and the selection are in `18-VERIFICATION.md`.
