---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "08"
subsystem: authorization
status: complete
requirements-completed:
  - PLAT-07
remaining: []
---

# Plan 01-08: the generic grant gate and CSRM record scope (record 10, option A)

Commit `96864f0d`.

- `src/platform/function-api-gate.ts` (`evaluateFunctionApiGate`) backs `global::idambox-function-api` (`{ application, operation }`; an unknown application or a missing operation stops the boot).
- `global::csrm-authorization` is the composite: the gate for `csrm`, then `applyCsrmRecordScope`, which is the unchanged CSRM body. `global::csrm-record-scope` runs the second layer alone.
- The development identity binds `state.idamboxClient = { clientId: null, application: "csrm" }`. Until 01-09 binds verified Keycloak tokens, an unbound caller is accepted for `csrm` only (every existing identity path lands there); any other application requires the binding.
- Admission now checks application enablement on every call, cache hit included (found by the isolation test).

Byte-identical since the phase started (`git diff --stat 0cf27f95`): every `apps/backend/src/api/csrm-*/routes/*` file, `tests/authorization-matrix.integration.test.ts`, `tests/fixtures/authorization-matrix.ts` and `docs/references/served-operations.json`.

Evidence: `lms-policy-isolation.integration` 2/2 (bound, unbound and mismatched clients, an ungranted caller, another application's grant, unknown and disabled applications, an LMS-bound client on a CSRM route, and the `GET /api/v1/my_requests` tracer through csrm-app-enabled and the composite with the record-scope facts set); unit suite 1,542/1,542.
