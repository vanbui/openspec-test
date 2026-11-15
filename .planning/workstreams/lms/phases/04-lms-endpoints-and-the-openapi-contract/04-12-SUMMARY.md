# 04-12 summary: own progress and linked-class Tutor aggregates

**Status: COMPLETE 2026-11-08.** Tasks 1-2 are committed with progress observations 33-34. The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Serve Student mastery, score trend and subject-level statistics | `275608ec` | 33 | both type checks; progress HTTP 9/9 |
| 2. Serve linked-class test score statistics and KP cohort | `85689ec9` | 34 | both type checks; progress HTTP 22/22; served-operations 14 pass, 0 fail, 1 skip |

Task 1 results:

- `GET /v1/lms/progress/mastery`, `score_trend` and `subject_level_stats` aggregate only the admitted Student's own submitted module-test attempts. Subject, level and inclusive date filters apply in the query before grouping; owner, denominator and score keys from the client are refused with 400.
- Ported source rules (`$LMS_SOURCE/apps/backend/src/api/`): mastery counts each answer–knowledge-point link and leaves the ratio unrounded (`onlinetestanswer/controllers/kp-mastery-helpers.ts`, `combined-mastery-helpers.ts`); entrance tests never contribute (source `#857`); the trend keeps stored percentages in submission order (`onlinetestsubmission/controllers/score-trend-helpers.ts`); subject-level statistics take the unweighted submission mean rounded to two decimals and default to the latest eligible subject-level (`subject-level-score-stats-helpers.ts`).
- Empty mastery and trend are `[]`; empty statistics are null with count 0; zero-point ratios are null. No source correction beyond those record-defined cases was needed. No index was added.

Task 2 results:

- `GET /v1/lms/online_tests/{testId}/score_stats` and `kp_cohort` admit a Tutor through the existing `tutored-module-test` rule. The cohort is the current Students of the test's own class, only while that class is explicitly linked to the Tutor, and it is resolved before any attempt is read. Responses are summaries only: count, mean, min and max score; per knowledge point correct, total and mastery.
- Review fix before commit: the first version took Students from all of the Tutor's linked classes, so a Student of another linked class with an attempt on this test entered the cohort. A new subtest proved the leak (it fails against the first version) and passes with the fix.
- Ported source rules: the unweighted mean rounded to two decimals (`onlinetestsubmission/controllers/score-stats-helpers.ts`) and pooled answer–knowledge-point denominators with unrounded ratios (`onlinetestanswer/controllers/kp-cohort-helpers.ts`).
- Entrance and foreign tests, Students, a CSRM token and a revoked class link are refused with no record or audit change. The inventory lists 42 served and 3 pending LMS operations; only its `lms` section and timestamp changed.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `cdfaf9d6` (macOS): 3,855 tests, 3,816 pass, **0 fail**, 39 skipped (PostgreSQL-gated and POSIX-only), 5,506 s. The CSRM authorization matrix passes unchanged.

Evidence limits: PostgreSQL cases are gated and were skipped on this host.
