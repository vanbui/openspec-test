---
phase: 09-hardening-and-uat
plan: "09"
status: complete-with-deferred-uat
completed: 2026-11-19
requirements: [QA-05]
---

# 09-09 Summary: UAT prepared; operator accepted it for a deferred run

UAT script prepared and operator-accepted for a deferred run (vanbui, 2026-11-19).

## What was done

- **Task 1** (earlier, 2026-11-18): `09-UAT.md` written. It has the 6 v1.0 journeys, the 8 tests carried in from `07-UAT.md`, `08-UAT.md` tests 6 to 9, and decisions D1 to D8, each test linked to its automated evidence.
- **Task 2** (2026-11-19): the operator, vanbui, accepted the UAT script so the LMS v1.0 milestone can close. The acceptance is recorded in `09-UAT.md` ("Operator acceptance"), with name and date in the frontmatter (`accepted_by`, `accepted_on`, `acceptance: deferred-run`).

## What the acceptance does not cover

- **None of the 18 tests has been run.** Each `result:` stays `pending`, marked "accepted for a deferred run", and the UAT status is `partial`. The operator will run them after the milestone closes and report the results in `09-UAT.md`. An issue found then becomes a gap-closure plan or an input to the next milestone.
- **Decisions D1 to D8 are still open.** D8 (closing with CSRM's own E2E gate still red) is the one that bears on the milestone close itself.
- **The quick task 261119-cxl** (admin video upload to Vimeo, merged after the 09-08 milestone gate) is not covered by the gate evidence or by the UAT script.
- `07-UAT.md` and `08-UAT.md` keep status `partial` and their own pending rows. Their tests are the ones carried into `09-UAT.md`.

## Next

`/gsd-audit-milestone --ws lms`, then `/gsd-complete-milestone --ws lms`. At the close, the still-pending UAT rows show up as open items and need acknowledging as deferred. Do not start the next milestone yet; a brief for `/gsd-new-milestone` is being prepared first.
