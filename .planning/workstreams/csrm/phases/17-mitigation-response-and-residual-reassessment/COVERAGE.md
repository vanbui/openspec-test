# API Coverage — Phase 17 (mitigation response and residual reassessment)

No external API integration: Phase 17 adds CSRM's own Strapi operations and uses the existing AI provider through Phase 12's adapter; it integrates no new external API or service.

## Notes

- The coverage detector fires on CSRM's own operation names: the risk owner nomination (`risk_owners`), the response rounds (open, close, list and decide), the participant's own response (`my_response`, its save and its submission), the residual reassessment and the two-letter people search. Each is a Strapi operation served under `/api/v1` on the shared `idambox-keycloak` bearer, published in `docs/references/specification.json`, catalogued as a FunctionApi and listed with its web caller in `docs/references/served-operations.json`; none calls a third party.
- The residual reassessment (17-14) reaches the configured AI provider through the existing OpenAI-compatible chat-completions adapter and the closed residual adapter, exactly as Phase 16's risk proposals do; every suite pins the deterministic provider, so Phase 17 sends no data to a hosted provider in any test.
- Phase 17 adds no package and changes no dependency file (T-17-SC; the gate checks every manifest, the lockfile and the workspace file).
