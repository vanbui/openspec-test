---
phase: 20-oversight-registers-and-post-release-tracking
plan: 13
subsystem: backend notifications (registry, facts, service, projection, readability, emitters), web notification vocabulary
tags: [notifications, D-12, D-17, D-25, NOTIFY-02]
status: complete
requires:
  - 20-05 to 20-09 the acts, the released risk's people and the decision review
  - 19.1's notification service and registry
provides:
  - "notification-kinds.ts: eight Phase 20 kinds, the treatment-owner part, the risk subject, the explicit recipient rule, actor and email flags, NotificationReadSubject"
  - "notification-facts.ts: the system envelopes (null actor) and decision-review-not-confirmed's reviewerPart"
  - "notification-service.ts: notify's null actor, explicit recipients, risk subject and NotifiedRecipient[] return"
  - "notification-projection.ts and notification-repository.ts: the eight kinds worded, linked and read by the part held now"
  - "emitters: release and close and a treatment owner change (treatment-assigned), a decision review not confirmed (decision-review-not-confirmed)"
affects: [20-14, 20-15, 20-17, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 2
---

# 20-13 Summary: the Phase 20 notification kinds, their recipients and their read-time readability

## What now exists

- **The registry** holds eight new kinds and the `treatment-owner` part. The kind spec gains an optional `actor` and an optional `email` flag, the subject `risk` and the recipient rule `explicit`.
  - The six reminders take `actor: "system"` and `email: true`: `treatment-due-soon`, `treatment-overdue`, `treatment-overdue-escalated`, `decision-waiting`, `decision-review-due` and `assessment-review-due`.
  - The two acts' kinds are `treatment-assigned` and `decision-review-not-confirmed`.
  - `namesActor` is now partial. A kind lists only the parts it is told in, so no existing row changed.
  - The three new analyst-part kinds join `change-assignee`'s reversal list, as the rule's pin requires.
- **The facts envelopes:**
  - the system kinds store `actorDocumentId: null`, which the builder and the parser accept for those kinds only;
  - each system kind holds its own values: `dueDate`, `treatmentOwnerDocumentId`, `roundNumber` and `daysWaiting`, `reviewDate`, `stage` and `subjectKind`;
  - `decision-review-not-confirmed` holds the actor and `reviewerPart`.
- **`notify`** now:
  - takes `actorDocumentId: null` for a system kind;
  - takes `recipients: [{ userDocumentId, part }]` for an `explicit` kind;
  - takes `riskDocumentId` for a risk kind, and sets the notification's existing `risk` relation;
  - returns `{ recipientDocumentId, notificationId }[]`. No caller read the old count; three test helpers now count `.length`.

  It still refuses outside a transaction, drops the actor, the service identity and inactive users, and tells each person once.
- **The projection** words the eight kinds exactly as 20-UI-SPEC §13 gives them, with dates as `12 Mar 2027`.
  - A risk is named `{risk number} · {request title}`.
  - The escalation's analyst form names the treatment owner from its facts. The controller resolves that person with the actors.
  - Destinations:
    - a treatment owner or risk owner on a risk: `/app/my-risks/{id}#treatment` (or `#decision-review`);
    - an analyst on a risk: `/app/risks/{id}#treatment` (or `#decision-review`);
    - `decision-waiting`: 17.1's `#your-decisions`;
    - `assessment-review-due`: the analyst assessment page.
- **Readability at read time.** The one readable query left-joins the notification's risk (`rk`).
  - A `treatment-owner`, `risk-owner` or `executive-approver` risk notification is listed and counted only while the recipient holds that part on the released, active risk, through the part's link table.
  - `decision-waiting` is read through the participant readable-now predicate.
  - An analyst's risk kinds need the register's risk read (`GET:/api/v1/risks/{riskId}`, through `analystKinds`) and an active risk.
  - A former treatment owner's `treatment-assigned` leaves their list once the treatment is handed back.
- **The emitters,** each inside its act's transaction and in the app only:
  - release and close tells each Treat risk's treatment owner `treatment-assigned`;
  - a treatment owner change tells the new owner;
  - a decision review not confirmed tells the risk's analyst (D-25's assignee, else the eligible releasing analyst) `decision-review-not-confirmed`, with the reviewer's part.
- **The contract:** the `NotificationKind` enum gains the eight kinds. Per F-I6 there is no delta key or before-image: `PHASE19_1_CONTRACT_DELTA` already removes that schema. The web's `NOTIFICATION_KINDS` gains them, along with 20-UI-SPEC §13's icons and the risk page destination shape (`/app/(my-risks|risks)/{id}#(treatment|decision-review)`).

## Commits

- `2c658800` feat(20-13): add the Phase 20 notification kinds, tell the treatment owner and the risk's analyst, and read them by the part held now
- `e6c913d5` fix(20-13): join a notification's risk only while active, and count notify's written notifications in the tests that read a number

## Validation (targeted)

- **Web:** notifications and contract-response-parity 576/576; typecheck clean; style check 0 violations.
- **Strapi, targeted, at `2c658800`:** 256 tests, 248 passed, 8 failed. The selection: phase20-notifications.integration, notification-kinds.unit, notification-facts.unit, notification-projection.unit, notifications.integration, notification-events.integration, notification-readability.integration, assessment-workflow.unit, acceptance-round-close.unit, decision-write-scan.unit, released-read-ownership-scan.unit, active-risk-readers.unit, treatment-acts.integration, decision-review.integration, contract-catalogue.integration and lms-transport-contract.unit.
  - **Corrected 2026-12-03 (Phase 20 security audit, T-20-32):** the selection above names `notification-facts.unit` and `notification-projection.unit`, but neither file exists, nor ever did in git history. The envelope builder and parser, and the projection, are tested in `notification-kinds.unit`. The actor rule's unit cases this plan declared for T-20-32 (a null actor for a system kind only, refused the other way, on the builder, the parser and `notify`) were in no file until `373be94d3` added them to `notification-kinds.unit`.
  - **Guard list at `2c658800`:** 1,941 tests, 1,667 passed, 262 failed. Every matrix row failed, because its notification fixture asserted `notify`'s count.
  - **The causes, all fixed in `e6c913d5`:**
    - the active-risk guard: the risk join now carries `activeRiskSql`;
    - four tests compared `notify`'s result with a number;
    - three pins: `change-assignee`'s list, `decision-waiting` as a decider destination (decision 11), and the second analyst's kinds.
  - **Reruns at `e6c913d5`:** active-risk-readers.unit, notification-kinds.unit, notification-readability.integration, notifications.integration, phase20-notifications.integration and authorization-matrix.integration: 357/357.
- **E-1 at `e6c913d5`:** the performance spec passed 16, and all 13 routes are within their limits:
  - `/app/notifications`: 246,611;
  - the Risks route: 299,401;
  - `/app/risks`: 296,891;
  - the participant detail: 284,430.
- **Form 17:** `FORM17_OK`.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One feature commit for the three tasks, and no RED commits.**
2. **`namesActor` became partial** rather than every existing kind gaining a `treatment-owner: false` entry. The behaviour is unchanged.
3. **The acting and reversal reads' subject** is typed `NotificationReadSubject` (never `risk`), because no read names a risk and the row-id resolver reads no risk table.
4. **`decision-waiting`'s sentence** says "1 day" for a single day, where §13's template says "{d} days". The reminder threshold makes one day unreachable.
5. **The risk join carries the active-risk rule in its `ON` clause,** so a withdrawn risk's notification reads as one without its risk, and every risk branch then matches nothing.

- Note (2026-12-03, Phase 20 verification): the plan's `apps/backend/tests/treatment-notifications.integration.test.ts` was written as `apps/backend/tests/phase20-notifications.integration.test.ts` in 20-13's own commit `2c658800`. This rename was not recorded as a deviation at the time.
