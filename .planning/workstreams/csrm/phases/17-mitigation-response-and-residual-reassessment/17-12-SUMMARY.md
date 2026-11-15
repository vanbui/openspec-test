---
phase: 17-mitigation-response-and-residual-reassessment
plan: 12
subsystem: notifications
tags: [notifications, responses, rounds, readability, contract, web, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-07's whereAssessmentReadable, whereReleasedAssessmentReadable, participantsOf, participationFactsFrom and withParticipationFacts; 17-09's openResponseRound and closeResponseRound; 17-11's submitMyResponse; 17-01's Phase 19.1 amendment"
  - phase: 19.1-in-app-notifications
    provides: "the notification registry, facts envelope, projection, notify, the readability predicate and its oracle, the acting and reversal reads, and the web's closed parser"
provides:
  - "Registry: kinds response-requested and response-submitted; part risk-owner; recipient rules response-participants and release-participants; acting read submit-response; reversal reads open-response-round and close-response-round; response-submitted in change-assignee (B10); assessment-released told in the risk-owner part"
  - "The actor-round facts envelope (roundNumber) with its closed parser; SentenceForms receiving the parsed facts; the 17-UI-SPEC §12 sentences; #your-response and #participants destinations; NotificationProjectionOptions.recipientIsHumanAnalyst (decision 10) from the list controller"
  - "NotificationEvent.roundNumber and .participants; notify's response-participants and release-participants rules"
  - "readableQuery's third branch whereRiskOwnerPartReadable; response-requested readable now in the requestor branch; every new condition tied to the request's own assessment (TE-03)"
  - "Emissions: openResponseRound (the open read, then notify), closeResponseRound (the close read), submitMyResponse (notify, then the acting read), and the v1 release reaching every current owner once the gate is open"
  - "Specification: NotificationKind's two values and Notification.destination's widened assessment alternative; the web's two kinds, closed assessment destination and NOTIFICATION_KIND_ICONS"
affects: [17-13, 17-15, 17-16, 17-17, 17-18, 17-19]

actuals:
  tokens: 21000  # chars/4 over the realised diff 435d4ba9..37a3a5da (83,935 bytes of added lines, 16 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A reversal read that runs before the event's own notify, so order alone (not a round filter) keeps each read to the open round's notifications"
    - "A recipient rule resolved in the notification service from the participation module, so the emitting workflow (the v1 release) is unchanged"
    - "A semantic oracle that applies participationOf to the loaded assessment, beside the SQL readability predicate"

key-files:
  created: []
  modified:
    - apps/backend/src/api/csrm-notification/notification-kinds.ts
    - apps/backend/src/api/csrm-notification/notification-facts.ts
    - apps/backend/src/api/csrm-notification/services/notification-projection.ts
    - apps/backend/src/api/csrm-notification/services/notification-service.ts
    - apps/backend/src/api/csrm-notification/services/notification-repository.ts
    - apps/backend/src/api/csrm-notification/controllers/notifications.ts
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-assessment/services/round-responses.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/notifications/notifications-domain.ts
    - apps/csrm/src/features/notifications/notification-item.tsx
    - apps/csrm/src/features/notifications/notifications-service.test.ts
    - apps/backend/tests/notification-kinds.unit.test.ts
    - apps/backend/tests/notification-readability.integration.test.ts
    - apps/backend/tests/notification-events.integration.test.ts

key-decisions:
  - "release-participants is resolved in notify from the assessment's participation facts (participantsOf once the gate is open, the Requestor alone on a legacy assessment), so assessment-workflow.ts's release hook is unchanged"
  - "openResponseRound runs the open-response-round read, then notify, then the gate pair write, all in the round's transaction; submitMyResponse notifies, then reads the submitter's own request"
  - "A response notification whose row lacks its assessment falls back to the request page its recipient reads: the analyst request page for a human Security Analyst, the Requestor's otherwise"
  - "The two kind icons use 19.1's shared icon element (16px, aria-hidden), as every other kind does"

requirements-completed: []

duration: 62min
completed: 2026-11-07
---

# Phase 17 Plan 12: Response notifications Summary

**Each participant is now told in the app when a response waits for them, and the assigned analyst when one arrives, through Phase 19.1's notification centre, and nobody is told about an assessment they may not read.** Releasing for response tells the Requestor in the `requestor` part and each other current owner in the new `risk-owner` part, once each, in the round's own transaction. A submission tells the assigned analyst, named with the round, and reads the submitter's own request. Closing a round reads what no longer waits, and opening the next round reads only the earlier rounds' requests. A v1 release once the gate is open reaches every current owner as well. The response kinds and the `risk-owner` part are read through the "readable now" half of the one record-read check, never the released half, so a former owner's notifications disappear with their access. The web's closed parser accepts exactly the new destination shapes and refuses every other anchor.

## Performance

- **Duration:** about 62 minutes (2026-11-06T19:59Z to 21:01Z), of which the full Strapi suite took 33 minutes and the route measurement about 2.
- **Tasks:** 3 of 3, each test-first (RED then GREEN).
- **Files:** 16 changed, exactly the plan's list (none created).

## Commits

| Task | Gate | Commit | Subject |
| --- | --- | --- | --- |
| 1 | RED | `0a5419a1` | test(17-12): expect participants told when a response waits |
| 1 | GREEN | `51ae5006` | feat(17-12): tell participants when a response waits |
| 2 | RED | `da2cbf66` | test(17-12): expect analysts told when a response arrives, and readable notifications only |
| 2 | GREEN | `3ec55155` | feat(17-12): tell the analyst when responses arrive and keep notifications readable |
| 3 | RED | `13307581` | test(17-12): expect the response kinds in the web |
| 3 | GREEN | `37a3a5da` | feat(17-12): publish the response notification kinds |

## Verification

Every `<automated>` verify was run byte for byte from a file in the session scratchpad under bash. Ports 1337 and 3000 were free before every Strapi and Playwright run.

| Step | Result | Log |
| --- | --- | --- |
| Task 1 RED | tsc refused only the new seams (24 errors, exit 1); emitted despite them (exit 2), 16 failing of 73, as intended: 10 unit cases and the 6 mounted cases | `17-12-T1-red.log` |
| Task 1 `<automated>` | exit 0; 86 tests, 86 pass, 0 fail, 0 skipped; 37.0 s (45 s with tsc) | `17-12-T1.log` |
| Task 1 acceptance | exit 0 (12 greps) | `17-12-T1-accept.sh` |
| Task 1 tracer gate | the verify passed end to end on the GREEN content before its commit; expanded (the plan is autonomous, auto mode off; 17-09's precedent) | `17-12-T1.log` |
| Task 2 RED | 11 failing of 89, as intended (see deviation 1 for the twelfth's cause, fixed in this commit) | `17-12-T2-red.log` |
| Task 2 `<automated>` | first run 83 of 84 (deviation 2); after the fix exit 0; 84 tests, 84 pass, 0 fail, 0 skipped; 67.4 s (70 s with tsc) | `17-12-T2.log` |
| Task 2 extra (the unit file Task 2's RED changed, and the rounds file) | exit 0; 48 tests, 48 pass, 0 fail | `17-12-T2-extra.log` |
| Task 2 acceptance | the four greps all OK | (inline) |
| Task 3 RED (web) | 8 failing of 45, as intended | `17-12-T3-red.log` |
| Task 3 pre-checks before the commit | vitest 8 files, 447 pass; typecheck exit 0; style check exit 0 | `17-12-T3-pre.log` |
| Task 3 `<automated>` (on the committed tree) | exit 0. `api:check` clean; vitest 8 files, 447 tests, 447 pass; typecheck and the style check exit 0; **full Strapi suite 3,872 tests, 3,836 pass, 0 fail, 36 skipped, 1,982 s** | `17-12-T3.log` |
| Task 3 acceptance | exit 0; spec keys changed: exactly `schemas.NotificationKind` and `schemas.Notification`; `contract-catalogue.integration.test.ts` and `phase17-contract-before.json` unchanged | `17-12-T3-accept.log` |
| Route bytes (committed tree `37a3a5da`) | Playwright `e2e/performance.spec.ts` desktop: 12 passed, exit 0 | `17-12-route-bytes.log` |

Plan-level verification: the notification kinds, events, readability and notifications files, the rounds and responses files, Phase 19's ownership scan, the full Strapi suite, `api:check`, the web notification and parity tests, typecheck and the style check all pass. The Strapi suite went from 3,818 passed (17-11) to 3,836, with 0 failed and 36 skipped.

## What the plan asked the summary to record

- **Identifiers and lines that differed from the plan** (cited at `a3695eb9`, measured at `435d4ba9`): the policy's per-route `humanAnalyst` is `csrm-authorization.ts:628` (cited :578) and `notificationAnalystKinds` :502 (:452-457); `PHASE19_1_CONTRACT_DELTA.schemas` holds `NotificationKind` and `Notification` at `contract-catalogue.integration.test.ts:2958` (:2953-2956). As cited: every `notification-kinds.ts`, `notification-facts.ts`, `notification-projection.ts`, `notification-service.ts`, `notification-repository.ts` and `controllers/notifications.ts` line; `CSRM_ASSESSMENT_OPERATIONS.findOne` `operations.ts:9`; the 19.1 pins in `notification-kinds.unit.test.ts` (:78, :89, :100, :310, :348, :388, :401, :408, :443, :449-469); the web's `NOTIFICATION_KINDS` :8-14, `ASSESSMENT_PAGE` :69 and `isInAppNotificationDestination` :76-79, `kindIcons` :42 (now `NOTIFICATION_KIND_ICONS`, exported) and the destination lists :82-100. The v1 release hook's `notify` is at `assessment-workflow.ts:846` (cited :719), unchanged by this plan.
- **The order of reads (W17)** is pinned by "opening round 2 leaves round 2's new notifications unread": round 1 is closed straight through the Document Service, so the opening's read alone runs, and it reads round 1's two requests at round 2's opening instant and leaves round 2's two unread.
- **The analyst-participant exception (decision 10)** is proven in the unit assumption-delta test (flag absent, then flag true for every kind and part) and mounted: the second analyst, a risk owner, lists `/app/review/assessments/{id}#your-response`, while Jane lists `/app/assessments/{id}#your-response`.
- **`PHASE17_CONTRACT_DELTA` and the before-image** are unchanged: both specification changes sit inside 19.1's stripped `NotificationKind` and `Notification` keys.

## Worker instructions, and how each was met

1. **The route budget (ruling 9).** No server-only code reaches a client path: the web changes are the domain module's two kinds and one regular expression (no schema library) and two `lucide-react` icons in the panel's lazily loaded item. Measured on the committed tree with no Strapi suite running and the ports free (`w-route-bytes.sh`, T0 after the build):

   | Route | Actor | Bytes | Budget | Headroom |
   | --- | --- | --- | --- | --- |
   | `/app/risks/{documentId}` | Security Analyst | 266,889 | 295,000 | 28,111 |
   | `/app/requests/{documentId}` | Requestor | 293,021 | 295,000 | 1,979 |
   | `/app` | Requestor | 232,714 | 300,000 | 67,286 |
   | `/app/review/assessments/{documentId}` | Security Analyst | 414,184 | 460,000 | 45,816 |

   `/app/requests/{documentId}` grew 72 bytes over 17-10's 292,949. Every route is within budget. The Playwright boot rewrote `apps/backend/types/generated/contentTypes.d.ts` (+198 −0, only Phase 17's generated types: the round, round response and response item content types, the gate pair and their user relations); it was restored with `git checkout --` and never staged (deviation 4).
2. **Copy.** Every sentence and destination is 17-UI-SPEC §12's, verbatim, with no closing full stop: `A Security Analyst released a risk assessment for your response: {record}`, `A Security Analyst asked for your response as a risk owner: {record}`, `Response requested: {record}`, `{Responder} submitted a response to round {n}: {record}`, `A participant submitted a response to round {n}: {record}`, `Response submitted: {record}`; the risk-owner release reads 19.1's release sentences, as the plan says. No other user-facing copy was added. The service's new error messages are developer-facing (executor decision 5).
3. **The assignment-offer gap.** `allowedAssignmentActions`, `pickUpState`, `projectAnalystReviewRequest`'s `pickUp`, the view's `actions` and `request-summary-facts.ts`'s `pickUp` are untouched: `git diff 435d4ba9..HEAD` over `request-assignment-policy.ts`, `request-assignment.ts`, `collection-scope.ts` and `request-summary-facts.ts` is empty. The gap stays for the post-execution pass.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] 19.1's readability matrix pinned the human analyst's three kinds**
- **Found during:** Task 2 RED. Task 1's GREEN made `response-submitted` a kind every human Security Analyst reads (its analyst read is `CSRM_ASSESSMENT_OPERATIONS.findOne`), and `notification-readability.integration.test.ts`'s matrix pinned `SECOND_ANALYST_KINDS` to three. Task 1's verify does not run that file.
- **Fix:** the pin gains `response-submitted`, with a comment, in Task 2's RED commit. The policy unit test's pin is unaffected (its fixture role grants only the three 19.1 reads).
- **Commit:** `da2cbf66`.

**2. [Rule 1 - Bug] The risk-owner release had no sentence or destination**
- **Found during:** Task 2's first verify run (83 of 84: `RELEASE_NOT_LISTED_FOR_risk-owner`). The release was written and readable (the oracle reads ids), but the projection held no `assessment-released`/`risk-owner` entry, so the list dropped it.
- **Fix:** `notification-projection.ts` (outside Task 2's file list) gains one release sentence set and one participant page shared by both parts. The rerun passed 84 of 84.
- **Commit:** `3ec55155`.

**3. [Scope] Task 2's RED changed the unit file**
- The plan puts every 19.1 pin in `notification-kinds.unit.test.ts`, which is in Task 1's list only, but `release-participants`, `submit-response` and `close-response-round` land in Task 2 ("each in the task that adds its read"). Task 2's RED changed those pins, and the unit file ran beside Task 2's verify (`17-12-T2-extra.log`, 48 of 48).
- **Commit:** `da2cbf66`.

**4. [Tooling] The Playwright boot rewrote the generated Strapi types**
- `apps/backend/types/generated/contentTypes.d.ts` +198 −0, only Phase 17's own generated types; restored with `git checkout --`, never staged (the brief's generated-types rule; 19.1-02 and 17-06 precedent).

### No change needed

- No Strapi test boot rewrote the generated types; `git status --short` stayed clean after every Strapi run.

## Executor decisions, pending the pilot's confirmation

1. **Task 1's RED evidence.** tsc refused the tests' new seams (24 errors naming only them), so the RED script also compiled with `--noEmitOnError false` and ran the emitted tests to show the runtime failures. The committed tests use the new seams directly, with no casts.
2. **Where the release's recipients are resolved.** `release-participants` is resolved in `notify` from the assessment, read with the record read's participation facts and no fields list (the gate is private): once the gate is open, `participantsOf` (the Requestor first, in the requestor part; each other current owner of a non-withdrawn Risk in the risk-owner part); a legacy assessment tells the Requestor alone. `assessment-workflow.ts`'s release hook, which is not in the plan's list, is unchanged.
3. **Order inside the round's transaction.** `openResponseRound`: the responses, the `open-response-round` read, `notify`, then the gate pair (so the mounted case injects a failure after `notify` as the gate's update and proves everything rolls back). `submitMyResponse`: the items and the frozen response, `notify`, then the `submit-response` acting read. `closeResponseRound`: the round and the responses, then the `close-response-round` read. Each read and notification is stamped with the operation's own instant.
4. **Fallback destinations.** A response request whose row lacks its assessment opens the request page its recipient reads (the analyst request page with the flag, the Requestor's without); a response submission the analyst request page; a risk-owner release the Requestor's request page, as 19.1's release does. Readability requires the assessment for every one of these, so a listed row always carries it.
5. **New developer-facing service messages** (never shown; the web shows only the server's sentences): `CSRM notification participants are missing.`, `CSRM notification participant is invalid.`, `CSRM notification round is invalid.`, `CSRM notification kind carries no round.`, `CSRM notification assessment was not found.`, `CSRM notification assessment is invalid.`.
6. **`notify`'s participants rule** tells each person once, in the first part the event names them in, and refuses a part other than `requestor` or `risk-owner`.
7. **The specification's two descriptions.** Inside the two changed keys only, `NotificationKind`'s description cites Phase 17 D-57 and `Notification`'s names the two assessment anchors, so the contract text matches the widened pattern.
8. **Icon size.** The plan says 12px; 19.1's item renders every kind's icon through one element at 16px (`size={16}`, `notification-item-icon`). The two new icons use that element, so every kind matches.
9. **The tracer gate.** Task 1 is a tracer task; the plan is autonomous and auto mode is off. Following 17-09, the verify passing end to end before the GREEN commit is the gate, and expansion followed.

## Threat Flags

None. No new endpoint, auth path or schema change; the destination parser widens only to the closed assessment shapes (T-17-33).

## Self-Check: PASSED

- All 16 changed files exist and are committed; commits `0a5419a1`, `51ae5006`, `da2cbf66`, `3ec55155`, `13307581` and `37a3a5da` are on the branch.
