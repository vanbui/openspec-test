# Phase 20 code review (self-review, 2026-11-28)

Scope: commit `45ebba53` and `2dc8627a` (backend family types, contract, scope, services, approval, admin, retention, seeds; web pages and forms). A self-review by the session that wrote the code; an independent review is still worth running (`/gsd-code-review 20 --ws lms`).

| ID | Severity | Finding | Status |
|---|---|---|---|
| WR-01 | Warning | Child results first filtered on `releasedAt` only; the canonical rule is `published === true` and `releasedAt` set (`isReleased`). | Fixed before commit (query and row filter, and the work "Marked" state) |
| WR-02 | Warning | If approval provisions a guardian in Keycloak and the transaction then fails, only the learner's remote subject is logged for reconciliation, not the guardian's. | Open: provisioning is off in every committed configuration; fix with the next approval change |
| WR-03 | Warning | The UI20-15 Strapi admin page is not built; centre staff reach families, paper consents and learner history through the admin API routes only. FAM-05's "centre can see" is met by the API, not a page. | Open (follow-up) |
| WR-04 | Warning | The family form collects no subjects: there is no public subject read. FAM-03 names subjects. | Open (needs an approved public read) |
| IN-01 | Info | Child work lists every homework of the child's classes, including ones whose window has not opened, as the Student filter rule does. | Accepted; same rule as the child's own read |
| IN-02 | Info | Access events are written after the read, outside its transaction; a failed append is logged and never fails the read (record item 11). | By design |
| IN-03 | Info | `/children/{id}` makes two API reads per page (children list for the frame, then the page's read). | Accepted |

Security checks walked: Parent branch only from the Parent Role; Tutor branch only from the Tutor Role (a Parent token is refused on Tutor operations, tested); ACTIVE link re-read per request (revocation tested); no `ai*`, unpublished marks, online link, submission text or Tutor note in any Parent response (tested by the "private" sentinel in every family response); consent enforced in the shared feedback lock for request, generation and completion; trusted-write capability on every link and consent write; retention deletes only one event type.
