---
phase: 03-showcase-scenarios-on-the-local-stack
plan: 01
requirements_completed: [SCEN-01, SCEN-02, SCEN-03, SCEN-04, SCEN-05, SCEN-06]
---

# Plan 03-01 summary

`node docker/showcase/showcase.mjs scenarios` runs the five Showcase scenarios in a real browser against the local stack, with Keycloak sign-in and Strapi authorisation, and `--headed` turns the run into a live walkthrough. The suite is `apps/csrm/e2e/showcase/`, under its own Playwright config.

## Deviations from the plan

- **Risk Types for the AI draft.** The production image seeds the control library but not the Risk Types, which only the development fixtures create, so the deterministic AI drafted an assessment with no Risks. `demo:bootstrap` gained a `reference-data` command that reuses the development seed's reconcile, now exported as `reconcileAssessmentRiskTypes`. It is additive: no content type, route or grant changes, and the development seed behaves as before. `git log HEAD..main -- apps/backend` was empty, so nothing needed merging. This reverses D-12's "no backend change".
- **An Internal asset.** CSRM refuses to send the seeded Restricted asset to an AI approved up to Internal, which is the policy working. The Assessment therefore has Bob register an asset classified Internal in each run, and the request helper in `apps/csrm/e2e/helpers/requests.ts` can name a specific asset. Its default is unchanged.
- **Pick up.** A Security Analyst picks a request up before generating its questionnaire.
- **Mailpit through the browser.** Node does not resolve `*.localhost`, so the set-password email is read from a browser tab on Mailpit's origin, which also shows the inbox in a walkthrough.
- **Code review.** Five warnings fixed, one accepted (`03-REVIEW.md`, "Resolution").

## Notes for later phases

- Phase 5: add the `demo` operator in `apps/csrm/e2e/showcase/lib/operator.ts` (over SSM), reach Mailpit through the console gate, and check the AI ceiling against the Demo data, since a real provider has the same Internal ceiling. The questionnaire is answered without relying on its wording.
- Phase 6: the `@browser-only` scenarios (Assessment, Access refused) need no operator, so they are the natural smoke set. Both create run-scoped records.
- CSRM: extend the Assessment when a risk owner decision or CSRM Phase 17 lands.
