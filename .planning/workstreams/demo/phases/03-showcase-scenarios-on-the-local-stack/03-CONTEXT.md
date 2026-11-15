# Phase 3 context: Showcase scenarios on the local stack

Workstream `demo`. Requirements: SCEN-01, SCEN-02, SCEN-03, SCEN-04, SCEN-05, SCEN-06.

## Findings

- The showcase stack from Phase 2 runs every scenario's moving part: HR CSV in the `midpoint` container, the HR tasks, SCIM to the backend, provisioning into Keycloak, Keycloak's set-password email to Mailpit, and the Keycloak sync job that disables a leaver's account and ends their sessions.
- `docker/midpoint/hr-publish.sh` validates a complete snapshot and replaces the live file atomically. HR live sync (task `…300`) runs every five minutes and can be run at once over midPoint's REST API, as the IAM journey does.
- The IAM journey (`journey.mjs`, `iam-journey.spec.ts`) proves the same lifecycle on the development stack, but owns its services and evidence gate, so the showcase cannot reuse it (REQUIREMENTS, Out of Scope).
- CSRM's merged workflow covers: request, questionnaire generation and release, Requestor answers, assessment draft with AI proposals, the Security Analyst confirming each proposal, risk ratings with a risk owner and treatment, and release. Release stays blocked while any AI proposal is unreviewed. There is no separate risk owner decision step: the analyst names the risk owner and the treatment. CSRM Phase 17 is paused.
- The existing helpers in `apps/csrm/e2e/helpers/requests.ts` and `assessment-release.ts` take a signed-in page and relative URLs, so the showcase can reuse them. `switchTo` and `signInAs` use the development identity bridge, so it cannot.
- No CSRM screen shows an IdamBox User's department. The IdamBox side of a move is visible over SCIM.

## Decisions

- **D-01 Suite and config.** The suite lives in `apps/csrm/e2e/showcase/` with its own `apps/csrm/playwright.showcase.config.ts`. The default config ignores the folder, as it ignores the IAM journey. One worker, in file order, so a headed walkthrough tells one story.
- **D-02 Target as a named URL set.** `SHOWCASE_TARGET` is `local` (`idambox.localhost`) or `demo` (`demo.bproton.com`), and gives the `csrm`, `auth` and `mail` URLs. Nothing else in the suite names a host. Local ignores the edge's internal certificate.
- **D-03 Runner.** `node docker/showcase/showcase.mjs scenarios [playwright args]` reads `docker/.env.showcase`, hands the persona and console secrets to Playwright through the environment, and passes every other argument through, so `--headed` gives the live walkthrough and `--grep` picks a scenario. `SHOWCASE_SLOW_MO` slows a headed run for an audience.
- **D-04 Operator actions behind one seam.** What a browser cannot do (read and publish the HR snapshot, run an HR task, read the IdamBox User over SCIM) goes through `operator.ts`. Locally it uses `docker exec` against the fixed container names, through `hr-publish.sh` for publishing, so the snapshot is validated exactly as an operator's is. The `demo` operator arrives with Phase 5 (over SSM); until then it refuses with a clear message instead of simulating.
- **D-05 Run-scoped data.** Every scenario that changes data creates its own: Joiner, Mover and Leaver follow one HR person created for the run, the Assessment uses a request titled with the run id, and Access refused uses a draft Sam creates in that run. No scenario needs a reset first, and a reset clears them all.
- **D-06 Mover evidence.** The department and job title are checked on the IdamBox User over SCIM, from inside the `midpoint` container, the same way bootstrap checks HR provisioning. The person's sign-in still works after the move.
- **D-07 Leaver evidence.** The person's open CSRM session is refused, and a new sign-in is refused by Keycloak. Both are shown in the browser.
- **D-08 Assessment coverage.** The scenario runs to release. The AI-cannot-release rule is shown, not assumed: release readiness lists the AI review as outstanding until the Security Analyst confirms each proposal. The risk owner decision is recorded as not covered: the analyst names the risk owner and treatment, which is what is merged. It is annotated in the report, not simulated.
- **D-09 Access refused.** Jane opens Sam's draft by direct URL, the analyst review queue and the admin area, and each is refused by the server. Sam's draft is created through the UI in the same run.
- **D-10 Pure logic tested without the stack.** CSV snapshot edits and target URL sets are pure functions with a `logic` Playwright project that needs no browser or stack.
- **D-11 Tags.** Access refused and Assessment need no operator action and carry `@browser-only`, so Phase 5 can run them against the Demo target before its operator exists, and Phase 6 can choose its smoke set from them.
- **D-12 No backend or CSRM product change.** Only the default Playwright config's ignore list changes in `apps/csrm`. Revised during execution: `demo:bootstrap` gained an additive `reference-data` command for the Risk Types (`03-01-SUMMARY.md`).

## Handoff

- Phase 5: a `demo` operator in `operator.ts` (SSM run-command or Session Manager), Mailpit behind the console gate (`SHOWCASE_CONSOLE_PASSWORD`), and real-provider AI wording, which the Assessment scenario does not depend on.
- Phase 6: the smoke set, from the `@browser-only` scenarios.
- CSRM: extend the Assessment scenario when CSRM Phase 17 or a risk owner decision lands.
