# API Coverage — Phase 17.2 (contest points and rework rounds)

No external API integration: Phase 17.2 adds CSRM's own Strapi operations for contest points, sending back and the assessment history; it integrates no external API or service.

## Notes

- The coverage detector fires on CSRM's own operation names: the contest points and their acts (`contest_points`, their `replies`, `answers`, `resolve`, `withdraw` and `undo`), sending a round back (`acceptance_rounds/{roundNumber}/return`) and the assessment history (`history`). Each is a Strapi operation served under `/api/v1` on the shared `idambox-keycloak` bearer, published in `docs/references/specification.json`, catalogued as a FunctionApi and listed with its web caller in `docs/references/served-operations.json`; none calls a third party.
- Phase 17.2 adds no AI operation: a contest point is a person's challenge and the Security Analyst's answer is a person's; the AI neither raises, answers nor decides anything, and cannot release an assessment. Every suite pins the deterministic providers, so no data reaches a hosted provider in any test.
- Phase 17.2 adds no package and changes no dependency file (T-17.2-SC; the gate checks every manifest, the lockfile and the workspace file).
