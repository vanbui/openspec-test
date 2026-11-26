# API Coverage — Phase 17.1 (review, peer approval and risk acceptance)

No external API integration: Phase 17.1 adds CSRM's own Strapi operations for review, peer approval, acceptance rounds, decisions and release and close; it integrates no external API or service.

## Notes

- The coverage detector fires on CSRM's own operation names: the review and its undo (`review`, `review/undo`), the peer approver search, ask and approval (`peer_approvers`, `peer_approver`, `peer_approval`), the acceptance rounds (`acceptance_rounds`, their submission and `recall`), the risk decisions (`risk_decisions`) and release and close (`release`). Each is a Strapi operation served under `/api/v1` on the shared `idambox-keycloak` bearer, published in `docs/references/specification.json`, catalogued as a FunctionApi and listed with its web caller in `docs/references/served-operations.json`; none calls a third party.
- Phase 17.1 adds no AI operation: the AI's output stays reviewable assistance, the analyst's recommendation is advice, and only a risk owner or executive approver decides. Every suite pins the deterministic providers, so no data reaches a hosted provider in any test.
- Phase 17.1 adds no package and changes no dependency file (T-17.1-SC; the gate checks every manifest, the lockfile and the workspace file).
