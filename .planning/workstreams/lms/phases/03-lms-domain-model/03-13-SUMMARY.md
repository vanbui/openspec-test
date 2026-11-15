---
phase: 03-lms-domain-model
plan: "13"
status: complete
completed: 2026-11-05
requirements: [DOM-09]
progress_observations: [32, 33]
---

# 03-13 Summary: the lms-record-scope policy

| Task | Progress | Result |
|---|---|---|
| 1 Policy and the class read | 32 | `src/policies/lms-record-scope.ts` (`global::lms-record-scope`) is a thin adapter. It reuses only `admittedFunctionApiGrants(state, "lms", operation)`, looks the operation up in the registry, validates route parameters as documentIds (`^[a-z0-9]{24}$`), takes the Student branch from the birthright and the Tutor branch from an explicit LMS Role, resolves membership from the `lms-class` link tables (metadata-resolved), calls `decideLmsScope`, and stores the decision on a module-private symbol slot (`lmsScopeDecision(state)`). Denials say only `LMS record access is denied.`. Through the real gate: Student one and the Tutor reach class A only, the dual person class B; CSRM-bound and unbound clients, a missing admission, malformed or numeric ids and an unknown operation deny. 16 pass on both engines. |
| 2 Registry, filters, predicates | 33 | The registry holds exactly the 38 catalogue operations, with write allowlists for profile, draft and marking writes. `filters.ts` builds server filters from membership and ownership only, composed as `{ $and: [server, caller] }`; the dual person gets the `$or` of both branch filters. `predicates.ts` walks complete parent chains through an injected reader (`strapiScopeReader` in production) for every resource in the record, refuses client-supplied `student` on creates, keeps entrance tests from Tutors (F-05), and reads private files only through a readable owning record. Membership adds the caller's unrevoked ENTRANCE assignments. Unit suite 15 pass without a boot; integration re-run 16 pass on both engines. |

## Decisions

- The policy builds its input once (membership, documentId params, the `{ data }` body, the clock, a reader) and dispatches by rule name. A filter rule admits its branch with a filter, an entity rule admits when it holds, and anything else denies. This keeps the policy file unchanged when rules are added.
- The body is read only to find parents named by the request (homework, test, set, item, question) and to refuse a client `student`. Owners always come from the admitted identity.
- Private-file ownership is read from the upload file's `related` population (`__type`). Owners outside the record's list deny. Phase 4 must prove this against real uploads, including option images held by the `lms.test-option` component, which currently deny (fail closed).

CSRM policies and the gate are unchanged (`git diff --quiet` on the three files). Owed to 03-16: the full backend suite, the CSRM gate and the Phase 8 performance spec.
