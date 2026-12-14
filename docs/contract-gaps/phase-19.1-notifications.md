# Phase 19.1: In-app Notifications

## Gap

Nobody in CSRM is told in the app when work waits for them. A Requestor learns that a questionnaire was released only by opening their requests, and an analyst learns of an assignment or a submitted questionnaire only from the review queue. Decision 18 (`.planning/workstreams/csrm/NEXT-WAVE-DECISIONS.md`) asks for an in-app notification centre with per-user read state. G-18 extends its events to the acceptance flow of Phases 17 to 20, and G-19 gives the centre, its read state and its first kinds to this phase (NOTIFY-01: "Users are told in the app when work waits for them").

The frozen CSRM JDL cannot hold any of it. It has no notification, message or read-state entity. The role-function catalogue's design note 6 (index 5 of `designNotes`) records the gap in general: "The JDL does not contain persisted Alert, ReportDefinition, Attachment, Comment, or Activity/Audit entities", and "persisted workflow collaboration, file uploads, alerts, and audit history require model extensions". The closest existing facts belong elsewhere:

- An **Alert** (Phase 7) is a derived due or overdue signal, computed at read time for every analyst who may see it. It is not addressed to one person and has no read state.
- A **Note** (Phase 13) is a message on a request between its Requestor and the analysts. Its read state (`CsrmRequestNoteReadState`) is per thread, not per event.
- The assignment log, the governance log and the release facts record what happened to a record. None records who was told, or whether they have looked.

`CsrmNotification` is therefore a new recorded concept, the glossary's "Notification", and it competes with no JDL entity (D-01). Decision 18 is the domain decision behind it.

## Approved Compatibility Extension

This is the only content-type change Phase 19.1 makes: one new content type.

```jdl
entity CsrmNotification {
  recipientPart String required maxlength(32),
  kind String required maxlength(64),
  facts AnyBlob,
  notifiedAt Instant required,
  readAt Instant
}

relationship ManyToOne {
  CsrmNotification{recipient} to IdamBoxUser,
  CsrmNotification{assessmentRequest} to CsrmAssessmentRequest,
  CsrmNotification{questionnaire} to CsrmQuestionnaire,
  CsrmNotification{assessment} to CsrmAssessment,
  CsrmNotification{risk} to CsrmRisk
}
```

The content type is `api::csrm-notification.csrm-notification`, collection `csrm_notifications`, singular `csrm-notification`, plural `csrm-notifications`, display name `CSRM Notification`, with `draftAndPublish: false`, in a new API folder, `apps/backend/src/api/csrm-notification/`.

| Attribute | Strapi type | Required | Meaning and bound |
| --- | --- | --- | --- |
| `recipient` | relation manyToOne `api::idambox-user.idambox-user` | set on every row by the service | The one person told. |
| `recipientPart` | string, max 32 | yes | The part the recipient was told in, from a closed vocabulary ("Kinds, Parts and Later Phases"). |
| `kind` | string, max 64 | yes | What happened, from a closed vocabulary ("Kinds, Parts and Later Phases"). |
| `assessmentRequest` | relation manyToOne `api::csrm-assessment-request.csrm-assessment-request` | set on every row by the service | The request the event belongs to. |
| `questionnaire` | relation manyToOne `api::csrm-questionnaire.csrm-questionnaire` | no | Set where the kind has a questionnaire. |
| `assessment` | relation manyToOne `api::csrm-assessment.csrm-assessment` | no | Set where the kind has an assessment. |
| `risk` | relation manyToOne `api::csrm-risk.csrm-risk` | no | Unused by this phase's kinds; there for the risk-scoped kinds of Phases 17.1 and 20, so they need no schema change (D-12). |
| `facts` | json | no | The versioned envelope of identifiers and numbers ("Facts Envelope"). |
| `notifiedAt` | datetime | yes | The server's time of the event the notification reports. |
| `readAt` | datetime | no | Absent means unread ("Read State"). |

Every attribute is server-owned: only the notification service writes a row, and only the paths named in "Write Discipline" change `readAt`.

**No inverse attributes.** No relation has an `inversedBy` attribute, in the same way the Phase 13 note relations have none. `IdamBoxUser`, `CsrmAssessmentRequest`, `CsrmQuestionnaire`, `CsrmAssessment` and `CsrmRisk` therefore gain no attribute: no existing read, `populate` (including `populate=*`) or generated populate enum reaches a notification, and no existing schema file changes.

**Link tables.** Strapi keeps every relation in a link table, `manyToOne` included. The five expected link tables, from `@strapi/database` 5.51's identifier rules (each under the 55-character limit, so none is shortened and raw SQL may name them); 19.1-02 confirms them with a `PRAGMA table_info` check after the first boot:

| Relation | Link table | Owner column | Target column |
| --- | --- | --- | --- |
| `recipient` | `csrm_notifications_recipient_lnk` | `csrm_notification_id` | `idambox_user_id` |
| `assessmentRequest` | `csrm_notifications_assessment_request_lnk` | `csrm_notification_id` | `csrm_assessment_request_id` |
| `questionnaire` | `csrm_notifications_questionnaire_lnk` | `csrm_notification_id` | `csrm_questionnaire_id` |
| `assessment` | `csrm_notifications_assessment_lnk` | `csrm_notification_id` | `csrm_assessment_id` |
| `risk` | `csrm_notifications_risk_lnk` | `csrm_notification_id` | `csrm_risk_id` |

**No core router.** The API folder holds the schema, a standalone router, a controller and services. It has no Strapi core router, core controller or core service factory, so the content type is reachable only through the three operations in "Operations, Function and Grants"; the served-operations inventory and the authorisation matrix prove that no core route exists for it.

**Reversibility: one-way.** It is a new table of who was told what, with personal read state. Undoing it needs a data migration, and Phases 17, 17.1, 17.2 and 20 write through it.

## Kinds, Parts and Later Phases

**The five kinds (D-11).** A closed vocabulary, in one registry module (`apps/backend/src/api/csrm-notification/notification-kinds.ts`) and in the specification's `NotificationKind` enum:

| Kind | Event | Recipient and part | Subject relations | Destination (D-17) | Read by acting (D-20) | Read by reversal (D-21) |
| --- | --- | --- | --- | --- | --- | --- |
| `request-assigned` | Someone else assigns or reassigns a request to an analyst (Phase 13); never picking it up oneself | The new assignee, `security-analyst` | request | The analyst request page | none | A later assignment change that takes the request away from them (reassign, unassign or Undo) |
| `questionnaire-released` | A questionnaire is released or released again (06.8) | The Requestor, `requestor` | request, questionnaire | The Requestor's questionnaire page | The recipient submits that questionnaire | The questionnaire returned to analyst review |
| `questionnaire-submitted` | The Requestor submits the answers | The assigned analyst, `security-analyst` | request, questionnaire | The analyst questionnaire page | The recipient starts the assessment draft from it | The answers returned to draft (06.1, by either party), or the questionnaire returned to analyst review |
| `assessment-released` | v1 release of the assessment | The Requestor, `requestor` (Phase 17 adds every participant once the gate is open) | request, assessment | The Requestor's released assessment page | none | none (a released record is immutable, decision 9) |
| `note-added` | A note is posted (Phase 13) | The other part: the Requestor for an analyst's note (`requestor`), the assigned analyst for a note in the Requestor's part (`security-analyst`) | request; the note's documentId and sequence in `facts` | The request page for that part, at the note | The recipient's note read state passes the note (D-22) | none (notes are append-only) |

A note posted by an analyst who is not the assignee still tells the Requestor; a colleague's analyst note does not tell the assignee, matching Phase 13's unread rule (notes in one's own part are never new to one). Files posted with a note ride on its `note-added` (Phase 14); there is no file kind.

**The analyst read operation per kind (D-13).** The registry names, for each kind told in the `security-analyst` part, the operation whose grant through the human Security Analyst role makes the notification readable: `request-assigned` → `CSRM_ASSESSMENT_REQUEST_OPERATIONS.findOne` (`GET:/api/csrm-assessment-requests/{id}`); `questionnaire-submitted` → `CSRM_QUESTIONNAIRE_OPERATIONS.findOne` (`GET:/api/v1/questionnaires/{questionnaireId}`); `note-added` → `CSRM_REQUEST_NOTE_OPERATIONS.list` (`GET:/api/v1/assessment_requests/{requestId}/notes`). 19.1-02 confirms each against its destination page's first call.

**The two parts (D-08).** `requestor` and `security-analyst`, the values of Phase 13's `authorPart`. The part is the one the recipient was told in, never their actor class: the request's requestor is told in the `requestor` part even when that person is a Security Analyst, so an analyst who raised a request is told as its Requestor and sent to the Requestor's pages, where that work waits (Phase 11 D-03, Phase 13 D-07 and D-23). The part chooses the readability rule ("Readability") and the destination ("Wording and Destinations").

**One registry (D-12).** Each kind's parts, subject relations, analyst read operation, wording, destination, and acting and reversal reads live in one registry row. Both `kind` and `recipientPart` are strings in the schema and closed vocabularies in the registry, the specification enums and the web's closed parser. A later phase adds a kind or a part by adding a registry row, an enum value and a web parser value in one plan, never by a schema change:

- **Phase 17** adds `response-requested` (to each participant asked) and `response-submitted` (to the assigned analyst), its participant parts (for example `risk-owner`), and every participant as a recipient of `assessment-released` once the gate is open.
- **Phase 17.1** adds acceptance requested, executive approval requested (with an `executive-approver` part), decision recorded and voided, and round recalled, and reuses `assessment-released` for release and close.
- **Phase 17.2** adds contest point raised and answered, and assessment returned (NOTIFY-04).
- **Phase 20** adds its reminders and escalations (NOTIFY-02, G-16, G-18), including risk-scoped kinds through the optional `risk` relation.

Sub-records (a round, a decision, a contest point) travel as ids in `facts`.

**A kind is never removed** once a notification of it exists. `assessment-released` stays one kind: Phase 17.1 reuses it for release and close, and its lead clause is chosen from the request's status at read time (`closed` or not), so earlier `assessment-released` notifications stay readable and worded (Orchestrator Confirmation).

**Reversibility: costly.** Published kind and part values, which readability and destinations read.

## Recipients and Exclusions

**One fact per recipient per event (D-05).** One notification service writes every notification, called explicitly by the workflow that performs the event, inside that event's own transaction. No Strapi lifecycle hook writes a notification, because recipients depend on the workflow's actor and state, and hooks would fire for seeds and imports too. If writing the notification fails, the event's transaction fails with it, so no event lacks its notification and no notification describes an event that did not happen.

**Who is never told (D-06, D-07).**

- **The person who acted.**
- **An inactive user, the Security Analyst Agent, or any registered source service identity.** The service keeps a candidate only when the existing eligible-person predicate `isEligiblePerson` (`apps/backend/src/csrm/people/eligible-person.ts`) accepts them at the moment of the event: an active IdamBox User who holds no Security Analyst Agent role and is not a registered source service. The predicate is unchanged by this phase. Phase 13's `isEligibleAssignee` already composes it, and Phase 17 reuses it for risk owners, control owners and the people search. The writer loads each candidate's `registeredSourceService` with `isRegisteredSourceServiceUser` (`apps/backend/src/iam/identity/source-principal.ts`) so the predicate's source-service refusal (iam `7fe10387`) applies.
- **No notification is ever written for the Security Analyst Agent or any service identity** (G-1; the pilot's ruling of 2026-10-18). The writer skips such a candidate at fan-out, and a test pins it (19.1-03), so the store never holds a row nobody can read.
- **Nobody, for "the assigned analyst" while the request is unassigned.** The review queue's unassigned pool is the team's channel, and nothing fans out to every analyst.
- **Nobody for AI or job events.** AI runs, job completions and the service identity's own acts notify nobody in this phase.

**The assigned analyst is read under the request lock** (19.1-RESEARCH Pattern 2). Before reading the assignee, the "assigned analyst" recipient takes the request row lock in the event's transaction, so on PostgreSQL a submit cannot notify an assignee that a concurrent reassignment has just replaced. The lock order is the one the code already takes: the request first, then the questionnaire.

**No backfill and no seed (D-10).** Notifications start when this phase is deployed: assignments, notes, releases and submissions made earlier notify nobody. The development seed creates none, because they would be fabricated events, so a fresh development database shows the centre's first-use empty state until someone acts.

## Facts Envelope

`facts` holds a versioned envelope of identifiers and numbers only (D-09):

```text
{ "schemaVersion": 1, "actorDocumentId": "<IdamBox User documentId>" }                                         every kind
{ "schemaVersion": 1, "actorDocumentId": "<…>", "noteDocumentId": "<…>", "noteSequence": <positive safe integer> }   note-added
```

Each id is a string of 1 to 255 characters. Nothing else is stored: no title, no name, no Requestor text and no copy of access. Later phases add ids for their sub-records (a round, a decision, a contest point) in their own registry rows.

A closed parser per kind reads the envelope and returns null on any deviation: an unknown key or version, a missing or malformed id, or a sequence that is not a positive safe integer. Readability never reads the envelope. A notification whose envelope cannot be parsed is still listed and counted, worded at the record level (naming the part, never a person) and sent to the record's page without an anchor: it fails safe, in the 06.8 posture.

## Readability

**Nobody is told about a record they may not read (D-13).** A notification is listed and counted only while its recipient may read its subject. That is decided when the list, the count or a mark is read, never from a stored copy of access, by the record reads' own rules, per the part the recipient was told in:

| Part | Kind | Readable when |
| --- | --- | --- |
| `requestor` | every kind | the request's requestor link names the recipient |
| `requestor` | `questionnaire-released` | and the questionnaire exists and carries its release fact (`releasedAt`, 06.8), as `requireQuestionnaireReleasedForRequestor` gates the read today |
| `requestor` | `assessment-released` | and Phase 19's one released-assessment rule admits the recipient (19 D-14, `released-assessment-read.ts`) |
| `requestor` | `note-added` | the requestor branch above: the requestor always passes the notes predicate `canUseRequestNotes` |
| `security-analyst` | a kind in the caller's analyst kinds | the caller holds that kind's analyst read operation through the human Security Analyst role, as the policy decides it for the record read, and the subject row exists (the questionnaire for `questionnaire-submitted`, the request otherwise) |

Any other combination of part and kind matches no rule and is hidden, so an unknown kind or part fails closed.

**Phase 19's rule, in its one place.** The released-assessment rule gains an additive SQL form, `whereReleasedAssessmentReadable`, beside `RELEASED_ASSESSMENT_FILTERS` and `readableAssessmentFilters` in `apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts`, with a parity test over every release fact. Phase 17 widens "readable" to participants and Phase 17.1 widens "released" to `closed` in that one module, so this phase's readability follows with no change of its own.

**The subject gone.** A notification whose request, questionnaire or assessment no longer exists is not shown or counted: the request link is an inner join, and deleting a row removes its link.

**Exact counts (D-14).** One SQL readability predicate, built by one function in the notification repository, feeds the list page, its total, the unread count and "Mark all as read": the caller as recipient, the request present, `notifiedAt` no later than the read's `asOf`, then the per-part rules above. The total and the unread figure come from one statement, so they share a snapshot, and the order is `notifiedAt` descending, then the row id descending. An integration test seeds a matrix of states and checks, for each caller, that the repository's ids, order, total and unread count equal those of a semantic oracle that loads every notification of the caller and filters it with the record predicates themselves (the Phase 7 D-21 and D-30 pattern).

**Hidden means missing (D-15).** A notification its recipient cannot read now is, for them, missing. Marking it by id is 404 for the whole call, exactly as another person's notification is, and nothing changes.

In this phase that hides, for example, the Requestor's `questionnaire-released` while the questionnaire is back in analyst review (06.8 clears its release fact), and every `security-analyst`-part notification of someone who no longer holds the Security Analyst role.

**Reversibility: costly.** Every list, count and mark reads it.

## Wording and Destinations

**Worded at read time (D-16).** The server words each notification for its recipient when it is read: one plain-text sentence, from the 19.1-UI-SPEC §3.2 sentences, that names the record by its number and title, plus the record's number and title as separate fields the web lays out. An assessment, which has no title, is named by its number and its request's title. Titles are never stored, so a renamed request reads correctly and nothing is copied out of the record's own access rules. A sentence names a person (resolved from `facts` at read time) only where the recipient's own read of the record already shows that person, such as a note's author or, for an analyst, who assigned them; otherwise it names the part ("A Security Analyst …"). `assessment-released` chooses its lead clause from the request's status at read time. The web shows the sentence as given and never composes wording.

**Linked at read time (D-17).** The destination is the page the recipient's part opens, built by the server at read time with URI-encoded ids:

| Part | Kind | Destination |
| --- | --- | --- |
| `requestor` | `questionnaire-released` | `/app/questionnaires/{questionnaireId}` |
| `requestor` | `assessment-released` | `/app/assessments/{assessmentId}` |
| `requestor` | `note-added` | `/app/requests/{requestId}#note-{noteDocumentId}` |
| `security-analyst` | `request-assigned` | `/app/review/requests/{requestId}` |
| `security-analyst` | `questionnaire-submitted` | `/app/review/questionnaires/{questionnaireId}` |
| `security-analyst` | `note-added` | `/app/review/requests/{requestId}#note-{noteDocumentId}` |

A `note-added` notification whose envelope cannot be parsed goes to the request page without the anchor. The web's closed parser accepts a destination only as an in-app path of one of these shapes, so a server fault can never produce an outside link.

## Read State

**One reader per row (D-18).** Read state is `readAt` on the recipient's own row, so there is no separate read-state table, unlike notes. Marking is idempotent: marking read again keeps the first read time, and marking unread clears it.

**How a notification is read (D-19).**

- **Opening it** from the panel or the page. Opening goes through Phase 10's navigation guard and its programmatic entry point, and marks the notification read only when the navigation goes ahead, so a Requestor with unsaved answers who chooses to keep answering keeps it unread.
- **Marking it read** one at a time, and **marking it unread** again.
- **"Mark all as read"**, which reads exactly the notifications the unread count counts, notified up to the `asOf` of the view the person saw, so one that arrives later stays unread. It writes one `readAt` value for every row it changes and returns that value as `markedAt`.
- **Undo of "Mark all as read"** (Orchestrator Confirmation; 19.1-RESEARCH Open Question 2, option a). Undo sends `{ undo: true, markedAt }` and clears `readAt` on exactly the caller's readable notifications whose `readAt` equals that single read time. A notification read since by another path keeps its own time and stays read. This replaces D-03's "returns the ids" for Undo, because one mark call accepts at most 50 ids while "Mark all as read" can change more.

**Acting reads (D-20).** Acting on the work reads the actor's own unread notifications of that kind about that record, in the act's transaction: submitting a questionnaire reads the submitter's `questionnaire-released` for it; starting the assessment draft from a questionnaire reads the actor's `questionnaire-submitted` for it. A colleague's act never reads someone else's notification; only a reversal does.

**Reversal reads (D-21).** Reversing the event reads the recipient's unread notification about it, in the reversing transaction, because the work no longer waits for them:

- **an assignment change that takes the request away from an analyst** (reassign, unassign or the Undo of an assignment) reads all of that analyst's unread `security-analyst`-part notifications on that request, not only `request-assigned` (Orchestrator Confirmation; 19.1-RESEARCH Open Question 3);
- answers returned to draft read the assigned analyst's `questionnaire-submitted`;
- a questionnaire returned to analyst review reads the Requestor's `questionnaire-released`, and the analyst's `questionnaire-submitted` when the answers had been submitted.

The notification stays in the person's history as read, so a later event, with its own new notification, never brings the old one back unread.

**Note reads (D-22).** A `note-added` notification is read when the person's note read state passes its note. Phase 13's "mark read through note N" operation reads, in its own transaction, the reader's unread `note-added` notifications for that request whose note sequence is at most N. Reading a notification never moves the note read state, so the thread's "New" markers keep Phase 13's rule.

**No GET writes (D-23).** The list and the summary never mark anything; every change of `readAt` is an explicit write (a mark, an act, a reversal or a note read). A test proves that both GETs leave `readAt` unchanged.

## Operations, Function and Grants

**Three operations (D-02, D-03).** Paths, payloads and bounds are fixed here. Every payload is closed (`assertPayload`): an unknown key, a key that names a recipient, or a value outside a closed set is 400. The recipient is always the resolved IdamBox User, never a query or body value.

| Operation | Request | Response `200` |
| --- | --- | --- |
| `GET /api/v1/notifications` | query `view` (`all` or `unread`, default `all`), `page` (a whole number from 1, default 1), `pageSize` (10, 25 or 50, default 25); no other key | `{ data: Notification[], meta: { pagination: { page, pageSize, pageCount, total }, unread, asOf } }`, newest first |
| `GET /api/v1/notifications/summary` | no query key | `{ data: { unread, asOf } }` |
| `POST /api/v1/notifications/read` | exactly one body form: `{ data: { ids, read } }` with 1 to 50 unique notification documentIds and `read` a boolean; `{ data: { all: true, asOf } }`; or `{ data: { undo: true, markedAt } }` | `{ data: { changed, markedAt, unread, asOf } }`, where `markedAt` is the single read time a "Mark all as read" wrote and null for the other forms |

`Notification` is `{ documentId, kind, notifiedAt, readAt, sentence, recordNumber, recordTitle, destination }`. `unread` is the exact unread count under "Readability", and `asOf` is the server's time of the read.

**Statuses.**

- **400**, nothing written: an unknown query key or body key, a recipient-naming key, a value outside a closed set, malformed or duplicate ids, more than 50 ids, two body forms at once, or an `asOf` or `markedAt` later than the server's time.
- **403**: no grant, or the service identity ("The refusal by identity" below).
- **404** for the whole call, nothing changed: any id that is not the caller's or that the caller cannot read now (D-15).

**Contract.** Specification tag `notifications`; operationIds `notifications/list-notifications`, `notifications/get-notification-summary` and `notifications/mark-notifications`; components `NotificationKind`, `Notification`, `NotificationListMeta`, `NotificationListResponse`, `NotificationSummary`, `NotificationSummaryResponse`, `NotificationMarkRequest`, `NotificationMarkResult` and `NotificationMarkResponse`. No new conflict reason is needed. The specification, the generated web client, both catalogue copies and `served-operations.json` change through the D-02 chain.

**Reversibility: costly.** Published operations and payloads.

**The Function (D-35).** One new API-only Function, without a `menuPath`, in both catalogue copies, byte-identical:

| Function | Name | Roles | FunctionApis |
| --- | --- | --- | --- |
| `function.notifications.notifications_api` | Notifications API | `role.security_analyst`, `role.requestor` | `.api.01` `GET:/api/v1/notifications`, `.api.02` `GET:/api/v1/notifications/summary`, `.api.03` `POST:/api/v1/notifications/read` |

The grant is written on both sides of the relation in both copies: the Function's `roleIds` above, and `function.notifications.notifications_api` added to the `functionIds` of `role.security_analyst` and `role.requestor`, because the bootstrap grants a Role only what its own `functionIds` list (`seedCapabilityCatalogue`, `apps/backend/src/bootstrap/seed-csrm-data.ts`). It is never granted to `role.security_analyst_agent`, and `role.identity_provisioning` is untouched. It is not in `HUMAN_ANALYST_ONLY_OPERATIONS`, because Requestors use it. No new IdamBox Role is added.

**The catalogue design note.** One new Phase 19.1 note is appended last to `designNotes` in both copies, recording `CsrmNotification` as the model extension that note 6 anticipates for notifications, so note 6 is not edited. Today the catalogue has 14 notes and the last (index 13) is Phase 19's. Phase 19's guard (`PHASE19_DESIGN_NOTE_NOT_LAST`, `apps/backend/tests/contract-catalogue.integration.test.ts`) changes to pin the Phase 19 note by its own index and text instead of "is last", and Phase 19.1's own test pins its note by index and text the same way, so later phases can keep appending.

**The policy (D-36).** The three routes set `requireNotificationScope: true`. For each, `global::csrm-authorization`:

1. checks the FunctionAPI grant, as for every route;
2. refuses the service identity: the three operations join `SERVICE_IDENTITY_REFUSED_OPERATIONS`, so a caller who is not an eligible person under `isEligiblePerson` is refused 403 whatever else it holds, its Requestor birthright included;
3. sets the caller scope on `ctx.state.csrmAuthorization`: `notificationRecipientId`, the resolved IdamBox User's documentId (the notification service and repository take documentIds and resolve numeric row ids in one private helper), and `notificationAnalystKinds`, the kinds whose analyst read operation the caller holds through the human Security Analyst role, computed once from the grants the policy already loaded.

The controllers have no parameter that names a recipient; the scope comes only from `ctx.state`.

**The refusal by identity** (G-1; the pilot's rulings of 2026-10-18; lms record 10, `docs/contract-gaps/lms-route-policy-inventory.md`):

- **The Security Analyst Agent** holds the three operations through the csrm birthright Requestor role, so it passes the generic FunctionAPI gate, and is then refused 403 by record scope through `SERVICE_IDENTITY_REFUSED_OPERATIONS`. Its exact message is `CSRM notifications are refused to automation identities.`, pilot-approved copy (2026-10-18). `serviceIdentityDenialMessage` gains a notification branch ahead of its export sentence, so a notification refusal never reads as export wording and every export member keeps `CSRM exports are refused to automation identities.`.
- **A registered source service identity** gets no birthright and is refused 403 earlier, by the generic FunctionAPI gate, with the existing `CSRM FunctionAPI access is denied.`. That restates an existing message; it is not new copy.
- **Effective access** (`GET /api/v1/me/access`) withholds the three operations from both, so the header control never renders for either.

**The capability (D-37).** The web gains `notification:read`, anchored to `GET:/api/v1/notifications` and `GET:/api/v1/notifications/summary` (ADR 0004: a capability is held only when every anchor is granted). The development capability map grants it to every development role. It gates the header control and the page; navigation visibility is not authorisation, and Strapi authorises every call.

## Write Discipline

- **One writer of rows.** Only the notification service creates notifications, and only inside the transaction of the event it reports ("Recipients and Exclusions").
- **The named paths of `readAt`.** Only the mark operation and the named acting, reversal and note-read paths ("Read State") change `readAt`. Each runs in a transaction, and every raw query in it is bound to that transaction (`.transacting(trx)`).
- **Nothing else changes.** No attribute other than `readAt` is ever updated after a row is written.
- **Nothing is deleted.** No CSRM workflow deletes a notification ("Channels and Retention").
- **Bulk marks are one raw SQL statement in a transaction.** Strapi 5.51.0's bulk update with a relation in its filter builds an `UPDATE` without its data and throws, a defect fixed upstream after 5.51.0 (strapi/strapi#26909). "Mark all as read", its Undo, and the acting, reversal and note reads therefore use one `UPDATE … WHERE id IN (…)` statement each, built from the readability predicate where they read the caller's own rows, with dates bound as `Date` objects, never ISO strings.

## Channels and Retention

**Channel-neutral (D-33).** A notification records that something waits for a person. It holds no channel or delivery field, and no email is sent in this phase. Phase 20 adds its reminder kinds through the same service, and its email delivery facts in an entity of its own or a dated amendment to this record, without changing `CsrmNotification`.

**Retention (D-34).** Notifications are never deleted and never edited except for `readAt`, and they follow the request's retention. A request deleted through the analyst-only core delete (possible only before it holds a note or an assessment) takes its notifications out of every list through "Readability", and nothing purges them. A shorter retention for read notifications is a candidate Admin setting for Phase 22.

## What This Extension Does Not Add

- **No email, push or polling.** The count is read with server renders, after the person's own actions, when the panel opens and once after each navigation the person makes, never on a timer.
- **No preferences** (NOTIFY-03), and **no channel or delivery field**.
- **No stored titles, names or Requestor text**: wording is built at read time.
- **No separate read-state table**: `readAt` lives on the recipient's own row.
- **No team fan-out**: one notification per recipient per event, and nobody for an unassigned request's analyst.
- **No deletion** of a notification, by any route.
- **No attribute on an existing content type**: every relation is unidirectional.
- **No core route**: the three operations are the only way in.
- **No new conflict reason.**

## Audit Semantics and Limitation

A notification records who was told what and whether they have looked. It is a personal convenience record, not the audit record of the event. The record's own facts and logs stay authoritative: the assignment log, the governance log, the release facts and the note itself. Nobody but the recipient ever reads a notification, and no projection says whether someone else has read theirs.

No `csrm.security_event` line is written for a notification operation. A policy denial (403 or 404) stays in Strapi's request log line, as for every other operation.

## Migration

The extension is additive. Strapi's schema sync creates `csrm_notifications` and its five link tables; no migration file accompanies it, following the Phase 06.1, 06.8, 12, 13 and 16 precedent, and `apps/backend/database/migrations/` stays empty. Proof requires:

- a fresh test database that boots with the new table and link tables, where existing records have no notifications;
- `PRAGMA table_info` on `csrm_notifications` and on the five link tables, confirming the names above (19.1-02);
- the operator's development database showing the table and link tables after the orchestrator's next Strapi start;
- the content-type freeze since `PHASE_19_1_BASE`: `git diff --name-only "$BASE"..HEAD -- 'apps/backend/src/api/*/content-types/*' ':!apps/backend/src/api/idambox-user' ':!apps/backend/src/api/identity-source' ':!apps/backend/src/api/keycloak-sync-outbox'` (iam's three content types excluded) lists exactly `apps/backend/src/api/csrm-notification/content-types/csrm-notification/schema.json` from 19.1-02 on.

The repository's PostgreSQL constructs (the request row lock before the assignee read, `UPDATE` with a self-subquery and `RETURNING`, `SUM(CASE …)` totals, and every raw query bound to its transaction) are recorded in R-08-37. They run on SQLite today, where knex's single connection serialises transactions; PostgreSQL stays unproven until R-08-37 runs the Strapi suites there.

## Adopted from Phase 17

Phase 17's discussion decided the centre as its D-56 to D-63 (with the notification parts of D-64, D-72, D-73 and D-76), and G-19 moved them here, where they are adopted as D-01 to D-34 (D-04). 17 D-56 (one notification per recipient per event, one service, the event's transaction, the exclusions, no fan-out) becomes D-01, D-05, D-06 and D-09, refined by the `recipientPart` attribute (D-08) and the optional `risk` relation (D-01), by D-07's eligible-person predicate, brought forward from Phase 17 because 19.1 runs first, which this phase meets by reusing Phase 13's `isEligiblePerson` unchanged rather than building a second one (the pilot's ruling of 2026-10-18), and by the explicit rules of no AI or job events (D-06) and no backfill or seed (D-10). 17 D-57 (the kind vocabulary) becomes D-11 and D-12 for the five kinds that exist before Phase 17, refined so that `request-assigned` is written in the assignment's own transaction rather than read from its history, and a kind is never removed once used. 17 D-58 (readable at read time, exact counts) becomes D-13 to D-15, refined by naming the predicates per part and by "hidden means missing" (404). 17 D-59 (worded and linked at read time, no stored titles) becomes D-16 and D-17, refined so that the destination follows the recipient's part rather than their actor class, a sentence names a person only where the recipient's read shows them, and the web validates destinations. 17 D-60 (read state, acting reads, notes by the note read state, no GET side effect) becomes D-18 to D-23, refined so that `note-added` is read by a write in Phase 13's mark-read transaction rather than derived at read time, reversals read what they reverse, Mark as unread and Undo are added for G-4 (Undo by the single read time, an Orchestrator Confirmation), and opening reads only when Phase 10's guard lets the navigation go ahead. 17 D-61 (the header control, the panel and the page) becomes D-24 to D-29, refined by the header place after Search, a count re-read when the panel opens and once after each navigation, the `notification:read` capability and no Home widget. 17 D-62 (channel-neutral, Phase 20's delivery facts) becomes D-33 unchanged. 17 D-63 (never deleted, the request's retention, a Phase 22 setting) becomes D-34, refined so that a deleted request's notifications leave every list. 17 D-64 becomes D-35 to D-37, refined by explicit grants to `role.requestor` and `role.security_analyst`, never the agent's role, and by the service-identity refusal through `SERVICE_IDENTITY_REFUSED_OPERATIONS`, because the birthright alone would admit the agent.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"). On 2026-10-24 that section's workstream table lists three workstreams: `csrm` (`apps/csrm`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `lms` (`apps/lms`, which does not exist yet).

- **`csrm`** is the only workstream whose application calls the three notification operations or reads `CsrmNotification` (`csrm_notifications`).
- **`iam`**'s plans and records read files Phase 19.1 changes (`apps/backend/src/policies/csrm-authorization.ts`, the role-function catalogue, `docs/references/served-operations.json` and `docs/references/specification.json`) and the shared `isEligiblePerson` (IAM phase 02), and none of Phase 19.1's names.
- **`lms`**'s plans and records read and changed the shared files Phase 19.1 changes (the `csrm-authorization.ts` composite, both catalogue copies, `served-operations.json` and `specification.json`), and none of Phase 19.1's names. `apps/lms` does not exist yet, so `lms` reads the shared files but calls nothing of this phase.

The two greps, each run on 2026-10-24 from the repository root over both workstream directories, at `333e7f86` (`PHASE_19_1_BASE=7a00f8c2` plus planning-only commits):

- **Grep A**, the shared files `iam` and `lms` read:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson" .planning/workstreams/iam/` printed 32 files (exit status 0): 14 in IAM phase 02 (`02-identity-model-and-leaver-safe-keycloak-sync`), 15 in IAM phase 03 (`03-strapi-scim-2-0-service`), one each in phases 04 (`04-midpoint-configuration`) and 05 (`05-sign-in-and-end-to-end-journey`), and `milestones/v1.0-MILESTONE-AUDIT.md`.
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson" .planning/workstreams/lms/` printed 21 files (exit status 0): 18 in LMS phase 01 (`01-platform-authorization-and-the-go-no-go-gate`), and `PROJECT.md`, `REQUIREMENTS.md` and `ROADMAP.md`.
- **Grep B**, Phase 19.1's names:
  - `grep -rlE "csrm-notification|CsrmNotification|notifications_api|/v1/notifications|notification:read|requireNotificationScope|notificationRecipientId|notificationAnalystKinds|whereReleasedAssessmentReadable" .planning/workstreams/iam/` printed nothing (exit status 1).
  - `grep -rlE "csrm-notification|CsrmNotification|notifications_api|/v1/notifications|notification:read|requireNotificationScope|notificationRecipientId|notificationAnalystKinds|whereReleasedAssessmentReadable" .planning/workstreams/lms/` printed nothing (exit status 1).

The results match the planning-time results of 2026-10-24 at `4ab93002` (32 and 21 files; nothing for grep B).

Each change, with its backward-compatibility position:

1. **The three operations** (`GET /api/v1/notifications`, `GET /api/v1/notifications/summary`, `POST /api/v1/notifications/read`) and their components in `specification.json`: additive; no existing request or response changes. The iam- and lms-owned contract-preservation test in `apps/backend/tests/contract-catalogue.integration.test.ts` ("IAM root SCIM contract is additive and preserves all existing operations and grants") is extended to remove exactly Phase 19.1's named delta before hashing: the three paths, their components and responses, and in the catalogue the Function, its three FunctionApis, its id in the two granted roles' `functionIds` and the new design note, as lms record 6 (`docs/contract-gaps/lms-effective-access.md`) did for `GET /me/access` (`98dc3bbc`). Its two digests are unchanged, never re-pinned.
2. **The new content type `CsrmNotification`** (`csrm_notifications`) and its five link tables: unidirectional relations, so no existing type gains an attribute, and only `csrm` reads it.
3. **Three new `SERVICE_IDENTITY_REFUSED_OPERATIONS` members** (the three notification operations): no existing operation's decision changes.
4. **The new refusal branch in `serviceIdentityDenialMessage`**, answering `CSRM notifications are refused to automation identities.` on the three notification members only: the export members keep `CSRM exports are refused to automation identities.`, and no existing message changes.
5. **The Function `function.notifications.notifications_api`, its role grants and the `notification:read` capability:** additive, owned by and seeded into the `csrm` application (its canonical slug since lms record 8, `docs/contract-gaps/lms-application-slugs.md`). Both granted roles are csrm-owned, so the lms role-application invariant holds. `role.security_analyst_agent` and `role.identity_provisioning` are untouched.
6. **The catalogue's new last design note:** the Phase 19 note's text is unchanged, and its guard pins it by index and text instead of "is last".
7. **The additive SQL form of the released rule**, `whereReleasedAssessmentReadable`, in `released-assessment-read.ts`, and the additive members of the Strapi test harness, which iam's phase 02 plans also extended: no existing export or helper signature changes.
8. **Unchanged by this phase:** `isEligiblePerson` (its `registeredSourceService` refusal included), `loadEffectiveGrants(strapi, identity, "csrm")` (app-scoped since ADR 0007), the registered-source-service denial, and `request-assignment-policy.ts`.

The three routes follow lms record 10 (`docs/contract-gaps/lms-route-policy-inventory.md`) option A: each registers `global::csrm-app-enabled` and `global::csrm-authorization` with its `operation` and `requireNotificationScope: true`, and the refusal-set literals stay in `csrm-authorization.ts`.

### Execution amendment 1 (2026-10-25): what the lms merge changed in Phase 19.1's files

Phase 19.1 paused after 19.1-06 (`e878701a`) for the operator's merge of the lms workstream's Phase 2 (`49be21be`, pull request #23). This amendment discloses the pilot's ruling 1 of 2026-10-24 (`.planning/workstreams/csrm/phases/19.1-in-app-notification-centre/19.1-PILOT-RULINGS.md`) and records what the merge changed in this phase's files.

- **19.1-04 edited an lms-owned test.** Commit `0f58c3c7` changed `apps/backend/tests/lms-role-migration.integration.test.ts`, lms 02-13's normal-boot upgrade test. The test required the boot to add exactly the seeded `function.notifications.notifications_api` grant, on exactly `role.security_analyst` and `role.requestor`, and removed that one grant before its unchanged comparison with the previous release (the exact-delta pattern of lms `98dc3bbc`). The pilot accepted the edit on 2026-10-24.
- **lms has since replaced that edit.** lms `815f8852`, recorded in lms amendment 7 (`docs/contract-gaps/lms-platform-packages-amendment-7.md`, approved by the operator vanbui on 2026-10-24), replaced the exact-delta admission with lms's generic `withoutNewFunctions`. The test now admits any Function created after the previous release was read, and still requires every previous grant, member and id and an unchanged restart. The merged file holds no Phase 19.1 code. The grant stays proven by Phase 19.1's own checks in `apps/backend/tests/contract-catalogue.integration.test.ts` (`PHASE19_1_ROLE_IDS` and the grant checks after it): the Function is granted to exactly `role.security_analyst` and `role.requestor`, on both sides of the relation, and never to `role.security_analyst_agent`. Only the upgrade boot's exact-delta assertion is gone.
- **lms's other changes to this phase's files,** recorded in the same amendment: the three notification routes authenticate with the shared `idambox-keycloak` bearer strategy, with their policies unchanged; the three operations carry that bearer's security in `docs/references/specification.json`; `docs/references/served-operations.json` is regenerated; Strapi's generated types (`apps/backend/types/generated/contentTypes.d.ts`) gain `CsrmNotification`; and the csrm-owned `apps/backend/tests/contract-catalogue.integration.test.ts` asserts the bearer on the three operations before it removes Phase 19.1's delta (`be6351d1`). None of these changes a request or response body, a grant or a record-level rule.
- **The content-type freeze now holds per segment.** The merge adds lms's `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json` and deletes the `keycloak-sync-outbox` schema. The freeze in "Migration" therefore holds per segment: from the base `7a00f8c2` to the pause `e878701a`, with iam's three content types excluded as before, it lists exactly `apps/backend/src/api/csrm-notification/content-types/csrm-notification/schema.json`; from the merged `49be21be` to the gate, it lists no schema at all, with no exclusion. 19.1-10's gate checks both segments.

Execution amendment 1 status: **approved by the pilot on 2026-10-25** (G-6). What the pilot checked: the section is byte-identical to 19.1-07-PLAN.md's verbatim block with its date set, and disclosure commit `66f3e818` touches only this record; `0f58c3c7` is 19.1-04's exact-delta edit of `apps/backend/tests/lms-role-migration.integration.test.ts`; lms `815f8852` replaced it with `withoutNewFunctions` under `docs/contract-gaps/lms-platform-packages-amendment-7.md`, approved by the operator vanbui on 2026-10-24 with csrm named as affected; `be6351d1` asserts the shared bearer on the three operations; `contract-catalogue.integration.test.ts` still proves the Function granted to exactly `role.security_analyst` and `role.requestor` on both sides and never to `role.security_analyst_agent`; at `49be21be` the merge adds lms's `idambox-job` schema and deletes `keycloak-sync-outbox`, so the per-segment freeze stated above is the one 19.1-10's gate checks (`19.1-PLAN-CHECK.md`, iteration 6, ruling 1). No request or response body, grant or record-level rule changes.

## Approval

Status: **approved by the pilot on 2026-10-24** (G-6). What the pilot checked: the JDL, where `CsrmNotification` competes with no entity and, like the Phase 13 notes, the Phase 14 attachments and the Phase 19 export log, lives in this record rather than the frozen JDL; `specification.json`'s conventions for the three `/api/v1` operations, their tag and operationIds; both catalogue copies, where the Function is granted on both sides to `role.security_analyst` and `role.requestor` only and `seedCapabilityCatalogue` places every Function but Identity Provisioning in the `csrm` application; AGENTS.md's non-negotiables (record scope from `ctx.state` in Strapi, no recipient parameter, Requestor isolation through the requestor link, the birthright Requestor, no AI events, navigation visibility not used as authorisation); 19.1-CONTEXT D-01 to D-37; and today's code at `7a00f8c2`: the policy and `isOperationGranted` both refuse a refused-set member to anyone `isEligiblePerson` rejects, `platform/effective-grants.ts` gives a registered source service no birthright, and the development capability map holds only the four human personas. The "Adopted from Phase 17" sentence on D-07 was reworded by the pilot before approval.

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 19.1 lands before the pilot's dated approval line is written here and in the Phase 19.1 amendments to `phase-13-request-assignment.md`, `phase-13-request-notes.md` and `phase-19-exports-and-export-log.md` (D-01, G-6).

## Execution amendment 2 (2026-10-25): behaviour the phase code review clarified

The phase code review (`.planning/workstreams/csrm/phases/19.1-in-app-notification-centre/19.1-REVIEW.md`, `9c1e471e`) found three behaviours this record did not state. None changes a request or response body, a grant or a record-level rule.

- **The note read and an unparseable envelope (BE-05).** When a person reads a request's notes through sequence N, the note read also reads that person's unread `note-added` notifications on the request whose facts envelope cannot be parsed, as well as those whose note sequence is at most N. Otherwise such a notification could never be read by acting on the work, and it would stay unread for ever (19.1-RESEARCH, Open Question 5). This is one more of the `read_at` paths under "Write Discipline".
- **Undo after a reversal (BE-04).** "Undo" of "Mark all as read" clears `read_at` on exactly the caller's rows whose read time is that mark's, within what the caller may read now. If a reversal ran in between (the request reassigned away from the caller, or the answers returned to draft), the reversal found those rows already read, so Undo makes them unread again. They stay readable by grant, and opening one shows the record as it now is. This is an accepted edge case of Undo's five-second window: nothing is lost or disclosed by it, and D-21's rule holds for every reversal outside that window.
- **PostgreSQL ordering of `asOf` (BE-02, BE-08).** A notification's `notifiedAt` is its event's own instant, taken before the event's transaction commits, and a view's `asOf` is the server's time when the view was read. On SQLite a view's statements wait for the event's transaction, so a view always holds every notification notified up to its `asOf`. On PostgreSQL under READ COMMITTED, a view can be read before an event commits whose `notifiedAt` is at or before the view's `asOf`. "Mark all as read" with that `asOf` would then mark read a notification the person never saw, and the list's rows and its counts, read in separate statements, could disagree by that notification. Development and every gate run on SQLite. Before CSRM runs on PostgreSQL, the PostgreSQL acceptance in `docs/security/phase-08-residual-risks.md` (R-08-37, its Phase 19.1 checklist) proves or closes this with a commit-ordered bound: for example, notification writes serialised per recipient, together with the highest notification id the view read; or a database-assigned commit sequence. Any contract field that bound needs comes to this record as a further amendment, with its own approval.

Execution amendment 2 status: **approved by the pilot on 2026-10-25** (G-6). What the pilot checked: the review lanes' evidence for BE-02, BE-04, BE-05 and BE-08 against `notification-repository.ts` (`markAllNotificationsRead`, `undoMarkAllNotifications` and the note read's `facts === null` branch), `notification-service.ts` (`notifiedAt: event.at`) and the controller (`readScope(ctx, new Date())`) at `b7654c93`; this record's "Read State" and "Write Discipline"; and that the amendment adds no field, operation, grant or rule.

## Phase 17 amendment (2026-11-06): response notification kinds

Decided in Phase 17 (17-CONTEXT D-57 and its Orchestrator Confirmation that the centre is Phase 19.1's; 17-PLAN-CHECK decision 10, approved by the pilot on 2026-11-06) and written on 2026-11-06 by plan 17-01, before any code writes these kinds. It is what "Kinds, Parts and Later Phases" foresaw: a registry row, an enum value and a web parser value per kind, in one plan (17-12), and no content-type change. `CsrmNotification`, its read state, its operations, its Function and the centre are unchanged. The response rounds are in `docs/contract-gaps/phase-17-response-rounds.md` and the participant read in `docs/contract-gaps/phase-17-participant-read.md`.

- **Two kinds.**
  - **`response-requested`:** a response round opens; to each participant asked, one per person, in the part `requestor` (the request's Requestor; a person who is both Requestor and owner is told once, in this part) or `risk-owner` (a current owner of a non-withdrawn Risk); subject relations request and assessment.
  - **`response-submitted`:** a participant submits a response; to the assigned analyst, in the `security-analyst` part; subject relations request and assessment. Its analyst read operation is `CSRM_ASSESSMENT_OPERATIONS.findOne` (`GET:/api/v1/risk_assessments/{assessmentId}`).
- **The `risk-owner` part.** A new value of the stored `recipientPart` string beside `requestor` and `security-analyst`, closed in the registry (the specification's `Notification` carries no part, so its contract does not change for it).
- **The `actor-round` facts shape.** `{ schemaVersion: 1, actorDocumentId, roundNumber }`, adding `roundNumber` (a positive safe integer) to the envelope; for `response-submitted` the envelope's actor is the responder, for `response-requested` the analyst who opened the round. A sentence names the responder only where the analyst's read shows them, which it does (D-16 here).
- **`assessment-released` reaches every participant** once the gate is open: the Requestor in the `requestor` part, as today, and each current risk owner in the `risk-owner` part.
- **Readability through "readable now"** (research Pitfall 2). The response kinds and the `risk-owner` part are readable through the "readable now" half of the record-read check (`phase-17-participant-read.md`, "Exports and Print"), never through "released", so a participant reads `response-requested` before release:
  - the `risk-owner` part is readable through a third top-level branch of the repository's `readableQuery` (`whereRiskOwnerPartReadable`), beside the requestor and analyst branches, because it cannot sit inside the requestor branch, which first requires the requestor link;
  - `response-requested`, in the `requestor` part (a new condition of the requestor branch) or the `risk-owner` part, reads through "readable now";
  - `assessment-released` in the `risk-owner` part reads through "readable now and released", as the participant export does;
  - `response-submitted` reads through the analyst branch: the caller holds `CSRM_ASSESSMENT_OPERATIONS.findOne` through the human Security Analyst role, and the assessment exists;
  - each new requestor-part and risk-owner-part condition applies TE-03 (the subject is the request's own assessment) through `assessmentOfRequest`, with its readability rows in the oracle test.

  A former owner's notifications disappear with their read, and the counts stay exact through the one SQL readability predicate and its oracle.
- **Destinations.** `response-requested` in the `requestor` or `risk-owner` part opens `/app/assessments/{assessmentId}#your-response`; `response-submitted` opens the analyst page's anchor `/app/review/assessments/{assessmentId}#participants` (`#participants` is that kind's analyst-page anchor, not a risk-owner destination); `assessment-released` in the `risk-owner` part opens the same participant page as in the `requestor` part, `/app/assessments/{assessmentId}`.
- **The analyst-participant destination** (decision 10; an exception to D-08 and D-17's "never the recipient's actor class"): a `response-requested` in the `requestor` or `risk-owner` part, for a recipient who is a human Security Analyst, opens `/app/review/assessments/{assessmentId}#your-response`, because an analyst who takes part responds from the analyst page (Phase 17 D-27, D-37). The assumption-delta test (`apps/backend/tests/notification-kinds.unit.test.ts:449-470`) is extended to state it.
- **Acting and reversal reads, and their order** (17-12's W17).
  - `response-submitted` joins `NOTIFICATION_REVERSAL_READS["change-assignee"]` (`apps/backend/src/api/csrm-notification/notification-kinds.ts:174-179`; D-21 here), so a reassignment reads the former assignee's unread `response-submitted` with the other analyst-part kinds.
  - Opening round n (`openResponseRound`) runs the `open-response-round` reversal read before its `notify`, so the read reaches only earlier rounds' unread `response-requested` and never round n's own.
  - Submitting reads the submitter's own `response-requested` (acting on the work). Closing a round reads the outstanding participants' unread `response-requested` and the assignee's unread `response-submitted`.
  - After the opening read, every unread notification of those kinds on the assessment is the open round's, so no round filter is added to the read shapes.
- **The web and the specification.** The web's closed destination parser (`apps/csrm/src/features/notifications/notifications-domain.ts`) widens to these destination shapes, and the specification's `Notification.destination` `pattern` widens the same way, its assessment alternative becoming `(?:review/)?assessments/[A-Za-z0-9]{1,255}(?:#(?:your-response|participants))?`; `NotificationKind` gains the two values (17-12).
- **Inside Phase 19.1's stripped delta keys.** Both specification changes, the two `NotificationKind` values and the widened `Notification.destination` pattern, sit inside `PHASE19_1_CONTRACT_DELTA`'s keys (`NotificationKind` and `Notification`, removed by key before hashing in `apps/backend/tests/contract-catalogue.integration.test.ts`), so they need no `PHASE17_CONTRACT_DELTA` entry and no before-image, and the iam- and lms-owned digests are unchanged.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the notification operations or reads the notifications these kinds write.
- **`iam`** and **`lms`**: on 2026-11-06, the response-rounds record's grep A, run from the repository root, printed 42 files over `.planning/workstreams/iam/` and 51 over `.planning/workstreams/lms/` (exit status 0 each); its grep B, Phase 17's names, printed nothing over either directory (exit status 1 each); and its direct-callers grep printed 4 files (exit status 0), none of which reads a notification (`docs/contract-gaps/phase-17-response-rounds.md`, "Affected Workstreams"). On the same day, `grep -rlE "NOTIFICATION_REVERSAL_READS|NotificationKind|notifications-domain|PHASE19_1_CONTRACT_DELTA|Notification\.destination|recipientPart"` printed nothing over either directory (exit status 1 each); lms's phase 02 evidence names `notification-kinds.unit` (2 files) only as a csrm test it ran.
- **Backward compatibility:** additive. Two kind values, one part value and one facts shape beside the existing ones; every existing notification reads, is worded and links as today; the widened destination pattern still matches every existing destination. No content type, operation, grant or refusal changes.

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the two response kinds and the `risk-owner` part are readable only through the participant predicate, and the analyst-participant destination is the exception approved by ruling 10.

## Phase 17.1 amendment (2026-10-01): acceptance kinds

Decided in Phase 17.1 (17.1-CONTEXT D-54 and D-55 with its Orchestrator Confirmations; 17.1-PLAN-CHECK iteration 2, decision 11, approved) and written on 2026-11-08 by plan 17.1-01, before any code writes these kinds. It is what "Kinds, Parts and Later Phases" foresaw for Phase 17.1: a registry row, an enum value and a web parser value per kind, in one plan (17.1-03), and no content-type change. `CsrmNotification`, its read state, its operations, its Function and the centre are unchanged. The acceptance flow is in `docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md` and the review in `docs/contract-gaps/phase-17.1-review-and-peer-approval.md`.

- **Seven new kinds**, each written in the same transaction as its event, facts carrying identifiers and numbers only:

  | Kind | Event | Recipient and part | Subject | Facts | Destination | Read by acting | Read by reversal |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | `acceptance-requested` | An acceptance round opens | Each participant with an act to make, `requestor` or `risk-owner` (or `executive-approver` when only an approval waits) | request, assessment | `{ roundNumber, riskCount }` | `/app/assessments/{assessmentId}#your-decisions` | Recording one's acts in the round | Recall |
  | `decision-voided` | A round opens and voids acts | Each decider whose acts were voided, in their part; replaces `acceptance-requested` for that recipient in that event | request, assessment | `{ roundNumber, voidedCount, newCount }` | `#your-decisions` | As above | Recall |
  | `executive-approval-requested` | An owner's High decision or Critical proposal is recorded or revised, or a round opens with an approver's act pending | The named executive approver, `executive-approver` | request, assessment, risk (the optional relation) | `{ roundNumber, decisionId }` | `#your-decisions` | Approving or deciding | An owner revision (a new one is sent); recall |
  | `decision-recorded` | A decider records one or more acts | The assigned analyst, `security-analyst` (none while unassigned), one per batch | request, assessment | `{ roundNumber, actCount, allDecided }` | `/app/review/assessments/{assessmentId}#acceptance-round` | Release and close | Recall |
  | `acceptance-round-recalled` | The assigned analyst recalls a round | Every participant, in their part | request, assessment | `{ roundNumber }` | The participant page | none | none |
  | `peer-approval-requested` | The assigned analyst asks a colleague | The named colleague, `security-analyst` | request, assessment | `{ }` | `/app/review/assessments/{assessmentId}#peer-approval` | Approving | Another colleague asked; the review withdrawn |
  | `peer-approval-given` | The colleague approves | The assigned analyst, `security-analyst` | request, assessment | `{ }` | `/app/review/assessments/{assessmentId}#review-and-submit` | none | none |

  The two peer kinds extend G-18's list under decision 18's rule that people are told when work waits for them (Orchestrator Confirmation; NOTIFY-01 records them); the peer approver is not a participant. The registry's acting reads are `record-risk-decisions`, `approve-as-peer` and `release-and-close`, and its reversal reads `recall-acceptance-round`, `replace-peer-approver`, `review-withdrawn` and `revise-high-decision`. The sentences are 17.1-UI-SPEC §10's; release kinds never name the analyst (UI-D6).
- **The part `executive-approver`** joins `NOTIFICATION_PARTS` beside `requestor`, `security-analyst` and Phase 17's `risk-owner`. Its kinds are readable through the participant predicate's "readable now" half, as `risk-owner`'s are, so a former or cleared executive approver's notifications leave the list and the counts at once.
- **`assessment-released` is reused for release and close**, with no replacement kind: to every participant, worded at read time with a closed lead chosen from the request's status (`closed`: "A Security Analyst released a risk assessment and closed its request: …"), so earlier `assessment-released` notifications stay readable and worded as before (Orchestrator Confirmation; D-12 here).
- **The analyst-participant destination** (decision 11, approved, extending Phase 17's ruling 10). For a recipient who is a human Security Analyst, an `acceptance-requested`, `decision-voided` or `executive-approval-requested` opens `/app/review/assessments/{assessmentId}#your-decisions`, the analyst-participant decision panel 17.1-15 builds, because an analyst who takes part decides from the analyst page. It is a second exception to D-08 and D-17's "never the recipient's actor class", beside Phase 17's `response-requested`. 17.1-03 extends the assumption-delta test (`apps/backend/tests/notification-kinds.unit.test.ts` :633) to state it.
- **The web and the specification.** The web's closed destination parser (`apps/csrm/src/features/notifications/notifications-domain.ts`, `ASSESSMENT_PAGE`) and the specification's `Notification.destination` `pattern` widen to the four anchors `#your-decisions`, `#acceptance-round`, `#peer-approval` and `#review-and-submit` on both page prefixes (`/app/assessments/` and `/app/review/assessments/`), keeping `#your-response` and `#participants` and refusing any other anchor; `NotificationKind` gains the seven values.
- **Inside Phase 19.1's stripped delta keys.** Both specification changes sit inside `PHASE19_1_CONTRACT_DELTA`'s keys (`NotificationKind` and `Notification`, removed by key before hashing in `apps/backend/tests/contract-catalogue.integration.test.ts`), so they need no `PHASE17_1_CONTRACT_DELTA` entry and no before-image.
- **D-55 here holds**: never to the actor, a service identity or an inactive user; nothing about a record the recipient may no longer read; worded and linked at read time for the recipient's part.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the notification operations or reads the notifications these kinds write.
- **`iam`, `lms` and `demo`**: on 2026-11-08, the acceptance record's grep A printed 46 files over `.planning/workstreams/iam/`, 58 over `.planning/workstreams/lms/` and 4 over `.planning/workstreams/demo/` (exit status 0 each); its grep B printed nothing over any of them (exit status 1 each); and its direct-callers grep printed 14 files (exit status 0), none of which reads a notification (`docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md`, "Affected Workstreams"). On the same day, `grep -rlE "NOTIFICATION_REVERSAL_READS|NotificationKind|notifications-domain|PHASE19_1_CONTRACT_DELTA|Notification\.destination|recipientPart|NOTIFICATION_PARTS"` printed nothing over each of the three directories (exit status 1 each), and `git grep -lE` of the same pattern over `apps/csrm/e2e/showcase` printed nothing (exit status 1).
- **Backward compatibility:** additive. Seven kind values, one part value and their facts shapes beside the existing ones; every existing notification reads, is worded and links as today, `assessment-released` included; the widened destination pattern still matches every existing destination. No content type, operation, grant or refusal changes.

Phase 17.1 amendment status: **approved by the pilot on 2026-11-08** (G-6). The pilot checked the seven kinds against G-18 and decision 18, the reused `assessment-released` with its closed lead, decision 11's analyst-participant destination, and that both specification changes sit inside Phase 19.1's stripped keys.

## Phase 17.2 amendment (2026-10-01): contest kinds

Decided in Phase 17.2 (17.2-CONTEXT D-17 and D-18 with its Orchestrator Confirmation; NOTIFY-04; G-18) and written on 2026-11-16 by plan 17.2-01, before any code writes these kinds. It is what "Kinds, Parts and Later Phases" foresaw for a later phase: a registry row, an enum value and a web parser value per kind, in one plan (17.2-09), and no content-type change. `CsrmNotification`, its read state, its operations, its Function and the centre are unchanged. The contest points and the send back are in `docs/contract-gaps/phase-17.2-contest-points.md`.

- **Four new kinds**, each written in the same transaction as its event, facts carrying identifiers and numbers only:

  | Kind | Event | Recipient and part | Subject | Facts | Destination | Read by acting | Read by reversal |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | `contest-point-raised` | A participant raises a contest point | The assigned analyst, `security-analyst` (none while unassigned) | request, assessment | `{ pointNumber, roundNumber }` | `/app/review/assessments/{assessmentId}#point-{k}` | An answer to the point, by the answerer | The point's withdrawal, the raise's Undo included, for every `security-analyst` recipient of the point |
  | `contest-point-answered` | An analyst answers a point, every time | The raiser, in the first of their current parts in the order `risk-owner`, `executive-approver`, `requestor` | request, assessment | `{ pointNumber, entrySequence, answerOutcome }` | The raiser's page, `#point-{k}` | The raiser's reply, resolution or withdrawal of the point | none |
  | `contest-point-replied` | A reply is posted | The raiser (their part), the assigned analyst and every other analyst who answered the point (`security-analyst`), never the author | request, assessment | `{ pointNumber, entrySequence }` | `#point-{k}` on the part's page | An answer by the answerer; an analyst's own reply; the raiser's reply, resolution or withdrawal | none |
  | `assessment-returned` | A risk owner or executive approver sends the assessment back | The assigned analyst (`security-analyst`) and every participant other than the sender, in their part | request, assessment | `{ roundNumber }` | `/app/review/assessments/{assessmentId}#review-and-submit` for the analyst; `/app/assessments/{assessmentId}#acceptance-round` for a participant | The next submission (the assigned analyst) | The next submission and round n+1's opening (the participants) |

  `contest-point-replied` extends G-18's list under decision 18's rule that people are told when work waits for them (Orchestrator Confirmation; NOTIFY-04 records it). A participant's notification never names the analyst (UI-D6); the sentences are 17.2-UI-SPEC §10's, with 19.1's part-named and record-level forms where the actor has no name to show.
- **No new part.** The four kinds use `requestor`, `risk-owner`, `executive-approver` and `security-analyst`. Readability is the assessment's read when the list and the count are read: Phase 17 D-22 for the participant parts and the analyst read for `security-analyst`, so a former participant's notifications leave the list and the counts at once.
- **The send back's reversal read.** A send back reads every participant's unread `acceptance-requested`, `decision-voided` and `executive-approval-requested` on the assessment, on the closing path recall shares, so recall's reversal read and the send back's are one read (17.2 D-18; 17.1's Orchestrator Confirmation).
- **Point-scoped reads** follow 19.1-03's `readNoteNotificationsThrough` pattern: select the reader's unread rows of the three contest-point kinds whose subject is the assessment, parse `facts` in code, and read the ids whose `pointNumber` matches. Unlike the note read ("through sequence N"), a row whose facts fail to parse stays unread, because it cannot be matched to a point and reading it could read another point's notifications.
- **The web and the specification.** The web's closed kind list and destination parser (`apps/csrm/src/features/notifications/`) gain the four kinds and the anchor `#point-{k}` (a positive integer) on both page prefixes, keeping every existing anchor and refusing any other; the specification's `NotificationKind` gains the four values and `Notification.destination`'s `pattern` the anchor. Both sit inside `PHASE19_1_CONTRACT_DELTA`'s keys (`NotificationKind` and `Notification`, removed by key before hashing), so they need no `PHASE17_2_CONTRACT_DELTA` entry and no before-image.
- **D-55 of Phase 17.1 holds**: never to the actor, a service identity or an inactive user; nothing about a record the recipient may no longer read; worded and linked at read time for the recipient's part.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the notification operations or reads the notifications these kinds write.
- **`iam`, `lms` and `demo`**: on 2026-11-16, the contest-point record's grep A, which names `notification-kinds` and `notification-service`, printed 33 files over `.planning/workstreams/iam/`, 125 over `.planning/workstreams/lms/` (exit status 0 each) and nothing over `.planning/workstreams/demo/` (exit status 1); its grep B, which names `contest-point`, printed nothing over any of them (exit status 1 each); and its direct-callers grep printed nothing (exit status 1) (`docs/contract-gaps/phase-17.2-contest-points.md`, "Affected Workstreams").
- **Backward compatibility:** additive. Four kind values and their facts shapes beside the existing ones, and one more anchor; every existing notification reads, is worded and links as today, and the widened destination pattern still matches every existing destination. No content type, operation, grant or refusal changes, and the iam- and lms-owned digests and `USER_BEARER_OPERATION_COUNT` 129 are unchanged.

Phase 17.2 amendment status: **approved by the pilot on 2026-11-16** (G-6). What the pilot checked: the new kinds, each worded at read time with no stored title, never sent to the actor, a service identity or an inactive user, and never about a record the recipient may not read. The reversal read on send back mirrors recall's. No content type, operation, grant or refusal changes.

## Phase 20 amendment (2026-10-01): reminders and post-release kinds

Decided in Phase 20 (20-CONTEXT D-25 and its Orchestrator Confirmation on the notification service) and written on 2026-11-23 by plan 20-01 through `docs/contract-gaps/phase-20-reminders-and-email.md` (record 2), before any code writes these kinds. It is what "Kinds, Parts and Later Phases" foresaw for a later phase, plus four service changes reminders need. `CsrmNotification`'s schema, read state, operations, Function and the centre are unchanged (D-33).

- **Eight new kinds:**

  | Kind | Actor | Recipient and part | Subject | Email |
  | --- | --- | --- | --- | --- |
  | `treatment-due-soon` | system | the treatment owner, `treatment-owner` | risk | yes |
  | `treatment-overdue` | system | the treatment owner, `treatment-owner` | risk | yes |
  | `treatment-overdue-escalated` | system | the assigned analyst (`security-analyst`) and the risk owner (`risk-owner`) | risk | yes |
  | `decision-waiting` | system | the decider, `risk-owner` or `executive-approver` | assessment | yes |
  | `decision-review-due` | system | the reviewer, `risk-owner` or `executive-approver` | risk | yes |
  | `assessment-review-due` | system | the assigned analyst, `security-analyst` | assessment | yes |
  | `treatment-assigned` | person | the new treatment owner, `treatment-owner` | risk | no: in the app only |
  | `decision-review-not-confirmed` | person | the assigned analyst, `security-analyst` | risk | no: in the app only |

  The when, repeats and keys of each are record 2's; facts carry identifiers, dates and numbers only, and the sentences are 20-UI-SPEC §13's, worded at read time.
- **The part `treatment-owner`** joins `NOTIFICATION_PARTS`. Its kinds, and the owner parts' Phase 20 kinds, are readable through the risk's-people predicate (record 1): someone who stops holding a part on the risk stops reading its notifications at once, in the list and the counts.
- **A system actor.** A kind spec gains `actor: "person" | "system"`. For system kinds `actorDocumentId` is null in the event and the facts, the facts parser accepts null for those kinds only, and the sentence names no actor. Without it every reminder write throws (research §R11).
- **An explicit recipient rule.** `recipients: "explicit"`, where the event carries `[{ userDocumentId, part }]`, because record 2's one-per-person collapse and part choice happen in the reminder rules. D-06 still holds inside the service: never the actor, a service identity or an inactive user.
- **Returned ids.** `notify` returns `{ recipientDocumentId, notificationId }[]` (today a count), so a delivery row can link its notification.
- **The `risk` subject.** Risk-scoped kinds set the optional `risk` relation this record provides; `decision-waiting` and `assessment-review-due` use the assessment subject.
- **Readability at write and at send** (D-13): through the risk's-people predicate for owner parts, the participant predicate for `decision-waiting`, and the analyst read for `security-analyst`.
- **The specification and the web.** `NotificationKind` gains the eight values and the notification's part vocabulary gains `treatment-owner`, inside `PHASE19_1_CONTRACT_DELTA`'s keys, removed by key before hashing, so they need no `PHASE20_CONTRACT_DELTA` entry and no before-image; the web's closed kind list and destination parser gain them, with the owner risk page's destination.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the notification operations or reads the notifications these kinds write.
- **`iam`, `lms` and `demo`:** record 1's five greps of 2026-11-23, at `13f5f02f` (`docs/contract-gaps/phase-20-treatment-tracking.md`, "Affected Workstreams"): grep B, which names `csrm-reminder-delivery`, printed nothing over any of the three (exit status 1 each), the direct callers printed only 3 csrm-owned files (exit status 0), and the showcase grep printed nothing (exit status 1).
- **Backward compatibility:** additive. Eight kind values, one part and their facts beside the existing ones; every existing kind keeps `actor: "person"` and its recipient rule, and every existing caller of `notify` that ignores its return value is unaffected. No content type, operation, grant or refusal of this record changes, and `USER_BEARER_OPERATION_COUNT` 129 and both digests are unchanged.

Phase 20 amendment status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Amendment (2026-12-14): analyst-participant destinations before release

The v2.0 milestone audit (finding W2) found four kinds that open the participant assessment page for a recipient who is a human Security Analyst. That page reads as missing to an analyst before release, when these kinds are told.

- **The third analyst-participant exception**, extending decisions 10 and 11. Told in a `requestor`, `risk-owner` or `executive-approver` part to a human Security Analyst:
  - `acceptance-round-recalled` opens `/app/review/assessments/{assessmentId}`;
  - `contest-point-answered` and `contest-point-replied` open `/app/review/assessments/{assessmentId}#point-{k}`;
  - `assessment-returned` opens `/app/review/assessments/{assessmentId}#acceptance-round`.
- A row without its assessment opens `/app/review/requests/{requestId}`, as decisions 10 and 11 do.
- **It replaces 17.2-09's executor decision 6** ("no third exception"). 17.2-PLAN-CHECK ruling 16 already gives an analyst who takes part their contest acts on the analyst page.
- `assessment-released` is unchanged: the participant page opens for an analyst once the assessment is released.
- No kind, wording, recipient, read rule, operation, grant or specification change: the destination pattern already admits these paths.
- **The same rule outside the app's notification list** (the audit's second run, W5 and W6): the reminder email's link, and the `nextAction.href` of `GET /v1/my_requests` for an awaited response or decision, open the analyst page for a human Security Analyst. Both read the person's current grant for `GET /v1/risk_assessments/{assessmentId}`.

Amendment status: **requested by the operator on 2026-12-14**.

## Phase 22 pointer (2026-12-06): the Security Analyst Agent's grants

The Security Analyst Agent's explicit grants this record names are withdrawn by Phase 22 (docs/contract-gaps/phase-22-admin-role-and-access-review.md, "The Service Agent's Role Review"); the Requestor birthright and every refusal of the service identity stand.
