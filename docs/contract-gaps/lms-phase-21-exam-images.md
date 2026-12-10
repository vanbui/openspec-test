# lms: Phase 21 token-scoped private exam images (additive carry-in operation)

**Status:** Approved as written by the operator (vanbui) on 2026-12-10. Proposed 2026-12-10 by the lms workstream (v2.0 Phase 21, plan 21-15 Task 2b).
**Affected workstreams:** `lms` owns exam issuance, token admission, private-media delivery and its browser player. `csrm` shares `docs/references/specification.json` and the private-storage infrastructure; its existing operations, grants and generated client behavior must remain compatible and its `api:check` unaffected. `iam`: no change. `demo`: no change.
**Amends:** The approved Phase 8 exam capability contract with one non-Admin read. Completes the proposed D6 carry-in in plan 21-15. `docs/contract-gaps/lms-phase-21-admin-operations.md` §11 requires private-image evidence; that requirement does **not** approve this absent operation. The 49 approved Admin rows and their request/response schemas stay unchanged.

## Gap

`apps/backend/src/lms/exam/token-service.ts` refuses image-bearing tests through `testHasMedia` and `EXAM_HAS_MEDIA_MESSAGE`: a token-only exam cannot currently display their private images. `apps/backend/src/policies/lms-exam-token.ts` admits only four fixed operation paths: GET session, POST attempt, PUT attempt and POST attempt/submit. No token-scoped exam-media route exists. Ordinary bearer `/files/{fileId}` requires authenticated membership and cannot substitute for an independent, expiring, single-test capability.

Task 2 is split at this contract gate. Task 2a serves only the already-declared Admin send operation, with the image-send refusal retained. This record proposes Task 2b; it grants no implementation approval by itself.

## Proposed change

Add exactly GET `/v1/lms/exam/files/{fileId}` (runtime `/api/v1/lms/exam/files/{fileId}`), operationId `lms/get-exam-file`. It is an independent exam capability read, outside the 49 Admin operations. Authentication is **only** the `x-lms-exam-token` header: no query token, body, login, new FunctionAPI, bearer fallback, broad private-file grant or public URL. The path parameter is exactly one lowercase alphanumeric 24-character documentId (`^[a-z0-9]{24}$`), never an upload numeric id or storage key.

Return 200 private image bytes, with a validated image MIME, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Proposed closed MIME allowlist: `image/png`, `image/jpeg`, `image/gif`, `image/webp`; refuse SVG, nonimages, missing/invalid MIME and unsafe headers. Use the existing private-storage reader and byte limits; never redirect to public or signed URLs or return storage keys. Existing uniform 400/404/429/503 `LmsError` envelopes apply, including Retry-After on 429. Missing, foreign, expired, revoked, submitted or otherwise unusable capabilities/files are indistinguishable 404s; malformed transport is 400, limiting is 429, and unavailable private storage/limiting is 503. Suppress provider/storage diagnostics.

Re-resolve the assignment, token and bound test after acquiring the existing assignment lock, including token ownership, assignment/test/student association, expiry, revocation, test delivery/window and attempt availability/submission checks. Confirm persisted ownership: the file is a question image, passage image or option-component image belonging to that **bound test**. A shared upload is admitted only if an eligible stored owner belongs to the bound test. A file's presence elsewhere in the student's class or another assigned test confers no authority. Resolve component ownership through stored question/options relations, not a supplied component id. Reuse the private-storage stream only after admission; never expose relation internals, answer keys or results.

Match the complete runtime path and method, not a prefix. The matcher must enforce the raw fileId separately with `^[a-z0-9]{24}$`, with no slash/percent-encoded separator, suffix or second segment. Preserve the router's established static-path case/trailing-slash behavior and test it explicitly; normalization of static segments must not turn an uppercase fileId into an admitted lowercase id. Header-only admission remains private and operation-bound. Existing exam token/address budgets apply to this new read without widening any other route.

## Exact proposed OpenAPI fragment

Add this path item only after approval. It introduces no component schema or security scheme. The absence of `requestBody` is intentional; runtime validation rejects all query fields and nonempty bodies.

```yaml
/v1/lms/exam/files/{fileId}:
  get:
    operationId: lms/get-exam-file
    tags: [lms]
    servers:
      - url: /api
    security: []
    parameters:
      - name: fileId
        in: path
        required: true
        schema:
          type: string
          pattern: '^[a-z0-9]{24}$'
      - name: x-lms-exam-token
        in: header
        required: true
        schema:
          type: string
    x-lms-row: get-exam-file
    x-lms-scope:
      resource: exam
      kind: action
      binding: token-assignment-student-test
    x-lms-projection: Private image bytes owned by the token-bound test; no storage keys or public URLs
    responses:
      '200':
        description: Private image owned by the bound test
        headers:
          Cache-Control:
            schema: { type: string, const: no-store }
          X-Content-Type-Options:
            schema: { type: string, const: nosniff }
        content:
          image/png:
            schema: { type: string, format: binary }
          image/jpeg:
            schema: { type: string, format: binary }
          image/gif:
            schema: { type: string, format: binary }
          image/webp:
            schema: { type: string, format: binary }
      '400':
        description: Request refused
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LmsError' }
      '404':
        description: Request refused
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LmsError' }
      '429':
        description: Request refused
        headers:
          Retry-After:
            schema: { type: integer, minimum: 0 }
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LmsError' }
      '503':
        description: Request refused
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LmsError' }
```

All responses, including refusals, use no-store at runtime. The four existing exam operation envelopes, their headers and validation remain byte-for-byte contract-compatible. Existing bearer `/files/{fileId}` operations, membership admission, private storage boundaries and grants remain unchanged. This new operation does not authenticate an IdamBox User or a Strapi administrator.

## Checker composition and compatibility

After approval, represent this as one **closed non-Admin delta** in the Phase 4 checker, with its own approved-record check. Compose the existing closed four-row exam addition with this exact path item; do not edit or broaden those four rows, the base ledger or the 49-row Admin register. Check exact method/path/id, header and fileId parameters, no query/body, no FunctionAPI, capability policy ordering, binary MIME allowlist, no-store/nosniff headers, errors and Retry-After. Scope any exception to the exact new row; existing exam rows must still have only their original header parameter.

Snapshot and subtract this one path item before comparing the existing base contract; preserve the canonical catalogue histories and existing four exam addition. Add a mutation test for every part of this row and for an unapproved/missing approval record, wrong/extra path or method, broad path matcher, login or FunctionAPI addition, widened MIME, query/body, altered ownership binding, missing no-store, and changed original envelope. Pending-Admin mutations must use an operation that remains pending, never send-exam-link once served.

Regenerate the LMS declaration and any checker-derived local schemas through their owning scripts only after approval. Regenerate served operations from a real boot, never manually. CSRM never consumes the new image read; its generated declarations and `pnpm --dir apps/csrm api:check` must remain clean through its owning generation/check workflow, with no CSRM route, permission or behavioral changes. Check the exact specification diff: this path item only, no edits to Admin rows, original exam schemas or bearer files. Neither regeneration nor a gate skip constitutes runtime proof.

## Required tests and approval follow-through

- `lms-exam-media.integration.test.ts` on SQLite and the required disposable PostgreSQL gate: real Admin-issued tokens return exact private bytes for question, passage and option images. Cover shared upload ownership, cross-test/question/passage/component and unrelated upload ids; reject nonimage/SVG, invalid MIME/headers, storage failures and unsafe storage keys with no diagnostic leakage. Use a deterministic private-storage adapter; never a public URL.
- Exam policy/admission tests: exact 24-character id, too short/long, uppercase id, static path case/trailing slash, encoded separators, extra segments, wrong methods, anonymous/bearer-only access, query/body tokens, repeated/malformed header, revoked/expired/submitted/foreign capability and token/test binding. Apply existing token/address throttles and uniform errors; check no-store/nosniff, Retry-After and absence of token/hash/storage-key/public-URL disclosure in responses, events and logs.
- Retain and rerun `lms-exam-links.integration`, `lms-exam-redemption.integration`, `lms-exam-link-mail.integration`, `lms-exam-token.unit`, `lms-admin-placement.integration`, `lms-authorization-matrix.integration`, record-scope, private-media/bearer-file and served-operations tests reached by the change. Exercise replacement, expiry, revocation, unknown delivery replay, both Admin self-target comparisons, and unchanged MODULE issuance and all four original exam envelopes.
- Checker mutations/composition, backend source/tests TypeScript, contract checker (staged), exact generated diff, LMS and CSRM API checks. Require actual PostgreSQL evidence, including an ownership/admission change while waiting for the assignment lock; held-transaction probes are PostgreSQL-only because SQLite has one connection.
- Only after operator approval **and passing token-scoped media tests**, remove the image-bearing send refusal in `token-service.ts`. Keep every other issuance/purpose/window/submission/throttle/self guard. Until then, including Task 2a host verification, the refusal stays in force. Browser/player media consumption and its proof remain owned by plan 21-16. Task 3 begins only after the approved Task 2b work is verified.

## Reversibility

The proposed addition can be withdrawn before approval without a runtime change. If removed after implementation, first reinstate the image-send refusal so no issued exam promises inaccessible images, then retire only this capability operation. Leave existing exam tokens/envelopes and bearer files intact.

## Operator decision

2026-12-10 (operator vanbui): approved as written. Implement exactly the proposed change, fragment, checker composition and tests above in plan 21-15 Task 2b.
