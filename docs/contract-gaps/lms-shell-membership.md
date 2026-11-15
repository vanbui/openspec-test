# LMS shell membership and affected surface proposal

Affected workstreams: **csrm**, **lms**. No identity-contract change is proposed; iam is excluded. Status: **PENDING — pending whole-batch approval**. This is a proposal only; no shared implementation is authorized. Earlier phase decisions and the approved UI specification do not approve this batch.

Baseline: `a3ce8d2581d93d2c993fb9da5183785ea952624f`, tree `16b96afd13be8bd50ae3d2e058fc615ebc91a27e`. The plans are already committed at this HEAD. Initial working tree was clean. No source checkout is read or written. All paths below are repository-relative.

## Exact membership contract

Add one computed self-only read, GET `/v1/lms/me/membership` (wire `/api/v1/lms/me/membership`), operationId `getLmsMeMembership`. Return only `{ data: { hasStudentEnrolment: boolean } }`. No count, IDs, role metadata, user selector, persistent field, content type or new entity. Existing `resolveLmsMembership` in `apps/backend/src/lms/scope/membership.ts` supplies the admitted caller's `studentClassIds`; only `studentClassIds.size > 0` determines the boolean. Tutor class membership, learner profile presence and approved enrolment leads are not substitutes.

The strict response schema is proposed as `LmsMeMembershipResponse`; shared input schema is bodyless with no named params/query properties. Reuse existing `LmsError` and its established error envelopes; 404/409 document envelope compatibility, not invented lookup/conflict workflows. Unexpected query/body/selector is refused. An unavailable read remains unavailable; it never means true or silently becomes false.

Append `function.profile.profile.api.03`, Read Own LMS Membership, to existing `function.profile.profile` and its FunctionAPI list. Student and Tutor already hold this Function: keep both existing role mappings; create no new role and widen no other grant. Authentication binds the bearer first, then the existing application admission, FunctionAPI and record-scope policies run in their established order. Require operation-matching private scope and admitted identity. Add the computed `membership` self descriptor for both branches and a null record-projector mapping. No persistent record projection is needed. The handler performs no write.

Append one operation to the LMS section of served operations; leave the CSRM `served`, `specOnly`, plugin inventory and matrix semantics intact. Regenerate both declarations only after approved specification changes in 05-04; 05-02 generates LMS from the unchanged current specification. No handwritten pending path in a generated declaration.

## Matrix and compatibility

Append membership cases in the two reviewed matrix/test paths below, with real admission and no payload leakage on refusal. Keep every existing CSRM row/assertion unchanged. The historical 47-row LMS ledger/matrix stays unchanged: the new membership matrix is a separate additive set in `lms-membership.integration.test.ts` and an independent test block in `authorization-matrix.integration.test.ts`. Do not add the membership operation to the CSRM inventory/fixture row set. Existing actor fixtures may be reused read-only; any needed change to an unlisted helper requires an amendment before mutation. Amendment 3 adds `apps/backend/tests/helpers/lms-endpoint-runtime.ts`, `apps/backend/tests/lms-endpoints-contract.integration.test.ts` and `apps/backend/tests/lms-domain-seeds.integration.test.ts` to 05-04 Task 2: each recognises only this exact operation as an addition to the Phase 4 ledger and the 43-FunctionAPI seed, without changing the ledger, the 47-row matrix or any existing assertion. Amendment 4 adds `apps/backend/src/bootstrap/seed-lms-data.ts` to 05-04 Task 1: its catalogue validator requires exactly 43 FunctionAPIs, and only that count (now 44) and its doc comment change. Amendment 5 lists `apps/lms/next.config.ts` under 05-04 Task 1 only to record the operator's already-merged Windows path fix (`bc832596`) in serial order; it is unrelated to membership and Task 1 makes no further change to it.

The dual-application matrix example without Student relations returns false under LMS credentials, regardless of Tutor/Analyst labels; a dual caller actually enrolled returns true. Missing credentials are 401; presented invalid/expired/cross-application credentials and admission/grant refusals are 403, following existing admission. The forged-selector case assumes an otherwise admitted caller so input rejection is observable. Inactive/app-disabled/seed-disabled refusal precedes output. Service failure returns safe unavailability, no cached positive result and no another-person disclosure.

The shared spec and catalogue are additive only. Existing access/menuPath contracts stay unchanged. Shared web-auth, identity/realm schemas, CSRM business behavior and grant matrix are outside scope. App-local auth owns full LMS cookie isolation and request-only credential forwarding. Shell pages use the generated typed client and server feature services; no data facade or page fetch. Only sign-in, dashboard, own profile, My Classes and class detail are delivered. No roster, learner editing or later learning journeys are proposed.

## Operation and behavior coverage

The JSON is repeated exactly in the approval manifest. Committed plan bytes and each complete task block are digest-bound, including implementation behavior, tests and paths; path membership alone never approves an observed change.

```json
{
  "operations": [
    {
      "ownerPlan": "05-04",
      "method": "GET",
      "path": "/v1/lms/me/membership",
      "wirePath": "/api/v1/lms/me/membership",
      "operationKey": "GET:/api/v1/lms/me/membership",
      "operationId": "getLmsMeMembership",
      "servers": [
        {
          "url": "/api"
        }
      ],
      "tags": [
        "lms"
      ],
      "security": [
        {
          "idamboxKeycloakBearer": []
        }
      ],
      "parameters": [],
      "query": {
        "type": "object",
        "additionalProperties": false,
        "maxProperties": 0
      },
      "requestBody": null,
      "responseSchemaName": "LmsMeMembershipResponse",
      "response": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "hasStudentEnrolment"
            ],
            "properties": {
              "hasStudentEnrolment": {
                "type": "boolean"
              }
            }
          }
        }
      },
      "errors": {
        "400": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Unexpected query/body/selector or malformed input"
        },
        "401": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "No presented credential"
        },
        "403": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Invalid/expired or cross-application credential, inactive/app-disabled user, missing grant/scope or service identity"
        },
        "404": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Existing generic unavailable error envelope; no target record lookup"
        },
        "409": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Existing conflict envelope; no new membership conflict condition"
        },
        "429": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Existing throttling; Retry-After integer >= 0"
        },
        "503": {
          "schema": "#/components/schemas/LmsError",
          "meaning": "Safe service unavailable; never a positive membership result"
        }
      },
      "functionAPI": {
        "id": "function.profile.profile.api.03",
        "name": "Read Own LMS Membership",
        "functionId": "function.profile.profile",
        "url": "GET:/api/v1/lms/me/membership",
        "roleIds": [
          "role.student",
          "role.tutor"
        ]
      },
      "scope": {
        "resource": "membership",
        "kind": "self",
        "params": [],
        "student": "self",
        "tutor": "self"
      },
      "projector": null,
      "authStrategy": "idambox-keycloak",
      "policies": [
        "global::idambox-app-enabled",
        "global::idambox-function-api",
        "global::lms-record-scope"
      ],
      "handler": "academic.getMembership",
      "computation": "resolveLmsMembership for admitted state.idamboxUser.documentId; studentClassIds.size > 0 only",
      "inventory": "Append to lms.served only; preserve served/specOnly/pluginRoutes CSRM semantics and all existing rows",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts",
        "apps/backend/src/api/lms-class/controllers/academic.ts",
        "apps/backend/src/lms/http/membership.ts"
      ],
      "matrixFiles": [
        "apps/backend/tests/lms-membership.integration.test.ts",
        "apps/backend/tests/authorization-matrix.integration.test.ts"
      ],
      "generatedClients": [
        "apps/csrm/src/lib/api/generated/schema.d.ts",
        "apps/lms/src/lib/api/generated/schema.d.ts"
      ],
      "matrix": [
        {
          "actor": "Student A",
          "status": 200,
          "hasStudentEnrolment": true
        },
        {
          "actor": "Student B in separate class",
          "status": 200,
          "hasStudentEnrolment": true
        },
        {
          "actor": "Tutor with linked classes only",
          "status": 200,
          "hasStudentEnrolment": false
        },
        {
          "actor": "enrolled Tutor",
          "status": 200,
          "hasStudentEnrolment": true
        },
        {
          "actor": "active no enrolment",
          "status": 200,
          "hasStudentEnrolment": false
        },
        {
          "actor": "dual-application caller admitted to lms",
          "status": 200,
          "hasStudentEnrolment": false
        },
        {
          "actor": "anonymous",
          "status": 401
        },
        {
          "actor": "inactive",
          "status": 403
        },
        {
          "actor": "app disabled",
          "status": 403
        },
        {
          "actor": "cross-application bearer",
          "status": 403
        },
        {
          "actor": "invalid signature",
          "status": 403
        },
        {
          "actor": "expired bearer",
          "status": 403
        },
        {
          "actor": "seed disabled / no grant",
          "status": 403
        },
        {
          "actor": "service identity",
          "status": 403
        },
        {
          "actor": "forged selector",
          "status": 400
        },
        {
          "actor": "membership service failure",
          "status": 503
        }
      ]
    }
  ],
  "existingOperationDisposition": "Preserve every existing operation, response, role grant and record-scope rule; one additive computed self read only."
}
```

## Exact per-plan and per-task surface

### 05-02

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-02-PLAN.md`, SHA-256 `7a7fcd8ef3d860132c100a4da5da963e38ed37e787965e8305c3f05e59321846`.

**Task 1: Boot the strict app through one local build and smoke route**. Task-block SHA-256 `11a40f9e1162b288192cebb9d0d10c4e5f65683886203856210876c8cf05d405`.

- `apps/lms/package.json`
- `apps/lms/tsconfig.json`
- `apps/lms/tsconfig.e2e.json`
- `apps/lms/next.config.ts`
- `apps/lms/next-env.d.ts`
- `apps/lms/eslint.config.mjs`
- `apps/lms/postcss.config.mjs`
- `apps/lms/components.json`
- `apps/lms/.gitignore`
- `apps/lms/.env.example`
- `apps/lms/vitest.config.ts`
- `apps/lms/playwright.config.ts`
- `apps/lms/src/lib/testing/setup.ts`
- `apps/lms/src/lib/testing/scaffold.test.ts`
- `apps/lms/e2e/scaffold.spec.ts`
- `pnpm-lock.yaml`

**Task 2: Wire current theme and local typography without changing package inputs**. Task-block SHA-256 `5beddcfcbae3b7d0bdb963a0bc3eb33368ea9a3206103cf4d972384d1abdc4f0`.

- `apps/lms/src/app/layout.tsx`
- `apps/lms/src/app/globals.css`
- `apps/lms/src/lib/theme/build-theme.ts`
- `apps/lms/src/lib/theme/build-theme.test.ts`
- `apps/lms/src/lib/theme/fonts.ts`
- `apps/lms/src/app/page.tsx`
- `apps/lms/src/components/ui/button.tsx`
- `apps/lms/src/lib/utils.ts`

**Task 3: Generate from current local spec and prove request-local typed transport**. Task-block SHA-256 `7d7e34f7f96b1cc57da6b58d985925cef99977b056ead4a351dd9690c0bd85ad`.

- `apps/lms/scripts/check-api-schema.mjs`
- `apps/lms/scripts/check-api-schema.test.mjs`
- `apps/lms/src/lib/api/generated/schema.d.ts`
- `apps/lms/src/lib/api/server-client.ts`
- `apps/lms/src/lib/api/server-client.test.ts`

### 05-03

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-03-PLAN.md`, SHA-256 `82618246de320c5a81875f78a47f024c9934e72373b6a8edec3c78dee1c40da1`.

**Task 1: Complete one shared sign-in/session/safe-return path**. Task-block SHA-256 `0b87934b301ee175c9176e2d519ad879de6429736397983038876bb3c1e7bc26` (amendment 1; originally `6266c207d2754bb71ab53eeee9f2535c6c9ad2eba1f41696bf9f39927ef76ac1`).

- `apps/lms/src/lib/auth/configuration.ts`
- `apps/lms/src/lib/auth/cookies.ts`
- `apps/lms/src/lib/auth/oidc.ts`
- `apps/lms/src/lib/auth/session-adapter.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/app/api/auth/[...nextauth]/route.ts`
- `apps/lms/src/app/sign-in/page.tsx`
- `apps/lms/src/app/sign-in/actions.ts`
- `apps/lms/src/app/page.tsx`
- `apps/lms/package.json` (amendment 1: shell dependencies)
- `pnpm-lock.yaml` (amendment 1: `apps/lms` importer only)

**Task 2: Add explicit development actors and server-only sign-out**. Task-block SHA-256 `4f47202f1c97c41cd5024061d8a2722f437e7247057fdaf29940e657e5da0042`.

- `apps/lms/src/lib/auth/development-adapter.ts`
- `apps/lms/src/lib/auth/runtime.ts`
- `apps/lms/src/lib/auth/development-adapter.test.ts`
- `apps/lms/src/lib/testing/runtime-attestation.ts`
- `apps/lms/src/lib/testing/actors.ts`
- `apps/lms/src/lib/auth/actions.ts`
- `apps/lms/src/lib/api/server-client.ts`
- `apps/lms/src/app/sign-in/development-chooser.tsx`

**Task 3: Refresh cookies before RSC with security headers and isolated auth journeys**. Task-block SHA-256 `9ddb989b3f126a1c3e4dedf6941ba7ef42bf406d39bcc411ab7da82362f96711` (amendment 2; originally `b271e3005e37d3e6e0f70010f96d977472005b443d03006cb3776da7b1799942`).

- `apps/lms/proxy.ts` (deleted by amendment 2)
- `apps/lms/src/proxy.ts` (amendment 2: the location Next loads under a `src/app` layout)
- `apps/lms/e2e/scaffold.spec.ts` (amendment 2: deleted; superseded by the public sign-in test)
- `apps/lms/src/lib/auth/proxy-refresh.ts`
- `apps/lms/src/lib/auth/proxy-refresh.test.ts`
- `apps/lms/src/lib/security/csp.ts`
- `apps/lms/e2e/auth.spec.ts`
- `apps/lms/e2e/harness.ts`
- `apps/lms/playwright.config.ts`
- `apps/lms/.env.example`

### 05-04

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-04-PLAN.md`, SHA-256 `a3afffc8a45446f56dab9ac96999f0707029ec8ddd1e7c1d6060d6931363aa81`.

**Task 1: Activate the exact reviewed membership contract and descriptor**. Task-block SHA-256 `f028b187a67fefaefd35758c2af88bbc2ccc7434809d6b27c173de0fa0cd5953`.

- `docs/references/specification.json`
- `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`
- `apps/backend/src/bootstrap/seed-lms-data.ts`
- `docs/references/served-operations.json`
- `apps/backend/src/lms/scope/operations.ts`
- `apps/backend/src/policies/lms-record-scope.ts`
- `apps/backend/src/lms/http/schemas.ts`
- `scripts/lms/check-phase4-contract.mjs`
- `scripts/lms/check-phase4-contract.test.mjs`
- `apps/lms/next.config.ts`

**Task 2: Serve the self-only boolean through unchanged admission order**. Task-block SHA-256 `6a6c3b018b3da450a40a61c3d7c5ea515c6e01f19159c12743ae779f31061c8a`.

- `apps/backend/src/api/lms-class/routes/academic.ts`
- `apps/backend/src/api/lms-class/controllers/academic.ts`
- `apps/backend/src/lms/http/membership.ts`
- `apps/backend/tests/lms-membership.integration.test.ts`
- `apps/backend/tests/lms-record-scope.unit.test.ts`
- `apps/backend/tests/lms-domain-boot.integration.test.ts`
- `apps/backend/tests/served-operations.integration.test.ts`
- `apps/backend/tests/contract-catalogue.integration.test.ts`
- `apps/backend/tests/authorization-matrix.integration.test.ts`
- `apps/backend/tests/lms-transport-contract.unit.test.ts`
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts`
- `apps/backend/tests/lms-domain-seeds.integration.test.ts`

**Task 3: Regenerate both clients and validate unavailable membership behavior**. Task-block SHA-256 `9989779bbd3991a0adf8e3cd04b3a1962441845c69cfa330e5b57ec39025aa4f`.

- `apps/csrm/src/lib/api/generated/schema.d.ts`
- `apps/lms/src/lib/api/generated/schema.d.ts`
- `apps/lms/src/features/access/membership-schema.ts`
- `apps/lms/src/features/access/membership-service.ts`
- `apps/lms/src/features/access/membership-service.test.ts`

### 05-05

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-05-PLAN.md`, SHA-256 `31124469a851c54074c20ed7ffc9c2e5b2ce42fbeda6908b6eec0e2def64bdb5`.

**Task 1: Freeze one deterministic CSRM matrix before token inputs change**. Task-block SHA-256 `99ed47c055863c2175c8e7d7e273b7b3d015d7648097655c9ccc3bd081cddb99`.

- `scripts/lms/capture-phase5-csrm-visual.mjs`
- `scripts/lms/capture-phase5-csrm-visual.test.mjs`
- `apps/lms/e2e/csrm-token-regression.spec.ts`

**Task 2: Apply four exact definitions and remove all contrast exception allowances**. Task-block SHA-256 `59cc5f142e49051a3a24855c40f6a95c5b0f61a20de0ef46c352dab971e0bd91`.

- `packages/design-tokens/edbright.css`
- `packages/design-tokens/fixtures/theme.spec.ts`
- `packages/design-tokens/theme.test.mjs`
- `packages/design-tokens/README.md`

**Task 3: Prove both actual LMS builds and immutable selected theme**. Task-block SHA-256 `18169dc4268bf61d41e15b466c5f276ba55399733d4b800adc7c0617fdcc7213`.

- `apps/lms/e2e/themes.spec.ts`
- `apps/lms/scripts/verify-theme-builds.mjs`
- `apps/lms/scripts/verify-theme-builds.test.mjs`
- `apps/lms/src/app/globals.css`
- `apps/lms/src/components/ui/button.tsx`
- `apps/lms/src/app/sign-in/page.tsx`

Amendment 6 adds the last three paths to 05-05 Task 3: the actual-build proof found that the sign-in surface sets no page-title or action letter-spacing, uses the undefined `rounded-card` radius, and suppresses the focus-visible outline. Task 3 applies only the UI-SPEC values through existing tokens (`--text-heading-lg-tracking`, `--text-button-tracking`, `rounded-lg`) and removes the button's outline override.

### 05-06

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-06-PLAN.md`, SHA-256 `6d0f02ce592a94d1d7093ad6285375d4cc33bb804146ee015a90d1e39f49fcb4`.

**Task 1: Open one protected route through effective access into responsive navigation**. Task-block SHA-256 `13dca3c16725a6d489d7bced08c47ecd61d566703c4a89a6860f7bf97ba39047`.

- `apps/lms/src/features/access/access-schema.ts`
- `apps/lms/src/features/access/access-service.ts`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/components/shell/app-shell.tsx`
- `apps/lms/src/components/shell/mobile-navigation.tsx`
- `apps/lms/src/components/shell/account-menu.tsx`
- `apps/lms/scripts/verify-theme-builds.mjs`
- `apps/lms/src/components/ui/sheet.tsx`
- `apps/lms/src/components/ui/dropdown-menu.tsx`
- `apps/lms/src/components/ui/separator.tsx`
- `apps/lms/src/app/(protected)/layout.tsx`
- `apps/lms/src/app/(protected)/loading.tsx`
- `apps/lms/src/app/(protected)/error.tsx`
- `apps/lms/src/app/globals.css`
- `apps/lms/src/app/(protected)/profile/page.tsx`
- `apps/lms/e2e/shell.spec.ts`

**Task 2: Expand dashboard/profile through typed services and explicit states**. Task-block SHA-256 `ffe66546cac7d671e726bc0a5966aebd692bf24f8f2d74ae5d930e1a41a346ed`.

- `apps/lms/src/features/classes/classes-schema.ts`
- `apps/lms/src/features/classes/classes-service.ts`
- `apps/lms/src/features/classes/classes-service.test.ts`
- `apps/lms/src/features/dashboard/dashboard-service.ts`
- `apps/lms/src/features/dashboard/dashboard-view.tsx`
- `apps/lms/src/features/profile/profile-schema.ts`
- `apps/lms/src/features/profile/profile-service.ts`
- `apps/lms/src/features/profile/profile-view.tsx`
- `apps/lms/src/features/profile/profile-service.test.ts`
- `apps/lms/src/features/shell/result.ts`
- `apps/lms/src/features/shell/result.test.ts`
- `apps/lms/src/features/shell/state-panel.tsx`
- `apps/lms/src/components/ui/alert.tsx`
- `apps/lms/src/components/ui/skeleton.tsx`
- `apps/lms/src/components/ui/card.tsx`
- `apps/lms/src/app/(protected)/dashboard/page.tsx`
- `apps/lms/src/app/(protected)/profile/page.tsx`

**Task 3: Browse scoped classes and class detail with safe modules and meeting links**. Task-block SHA-256 `645e91ea26c1f035bd69e3075f99d658530fb762bfbdfe28519c9c94f9626c00`.

- `apps/lms/src/features/classes/classes-schema.ts`
- `apps/lms/src/features/classes/classes-service.ts`
- `apps/lms/src/features/classes/classes-service.test.ts`
- `apps/lms/src/features/classes/classes-view.tsx`
- `apps/lms/src/features/classes/class-detail-view.tsx`
- `apps/lms/src/features/classes/class-card.tsx`
- `apps/lms/src/components/ui/breadcrumb.tsx`
- `apps/lms/src/components/ui/pagination.tsx`
- `apps/lms/src/app/(protected)/classes/page.tsx`
- `apps/lms/src/app/(protected)/classes/[classId]/page.tsx`
- `apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx`
- `apps/lms/e2e/shell.spec.ts`

### 05-07

Contract: `.planning/workstreams/lms/phases/05-apps-lms-shell/05-07-PLAN.md`, SHA-256 `0f404df0690a3388621633a082d6de98d4fb10e948cdfa78447ae009da425fe0`.

**Task 1: Prove a complete Student/Tutor shell journey and record isolation**. Task-block SHA-256 `ccf2af21c7bba8df9abec0048668778c92f6080a8a297ec2b4d7d704bc87f154`.

- `apps/lms/e2e/shell-journey.spec.ts`
- `apps/lms/e2e/scope-isolation.spec.ts`
- `apps/lms/e2e/fixtures.ts`
- `apps/lms/src/lib/testing/actors.ts`
- `apps/lms/e2e/harness.ts`
- `apps/backend/scripts/idambox-user-write-guard.ts`

Amendment 7 adds the last path to 05-07 Task 1. The 05-06 standing gate failed only because the IdamBox user write inventory ran past its 60-second budget, with no violation found. Task 1 makes the guard faster without changing what it reports. The test, its budget and its coverage floor stay unchanged.

**Task 2: Complete exact both-theme state, accessibility and responsive matrix**. Task-block SHA-256 `be5a5ffa16d96b3ea3175dd91f467d6ef23a1916092bbf7cd4974a3cab216c3b`.

- `apps/lms/e2e/accessibility.spec.ts`
- `apps/lms/e2e/responsive.spec.ts`
- `apps/lms/e2e/states.spec.ts`
- `apps/lms/e2e/themes.spec.ts`
- `apps/lms/playwright.config.ts`
- `apps/lms/src/components/shell/mobile-navigation.tsx`
- `apps/lms/src/components/shell/account-menu.tsx`

Amendment 8 adds the last two paths to 05-07 Task 2. The both-theme matrix found the mobile Menu trigger visible at 768px and wider, and an account menu that hides the focusable shell with aria-hidden. Task 2 hides the trigger from 768px with the md:hidden utility and makes the account dropdown non-modal. No other production file changes.

Amendment 9 adds the theme-build runner to 05-07 Task 2. On Windows its pnpm version query cannot start the pnpm.cmd shim without a shell. The runner sends that one constant query through the shell on win32 only.

**Task 3: Collect and validate every plan's full standing gate**. Task-block SHA-256 `63d622d6aae74e9d3955cc2e0b70155e649eecf57097e701096f2e95f5bf523a`.

- `scripts/lms/verify-phase5-evidence.mjs`
- `scripts/lms/verify-phase5-evidence.test.mjs`
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md`

**Task 4: Record operator rulings on Phase 5 acceptance blockers**. Task-block SHA-256 `db1dcb83e3362da4c4cb549ed8e8349019c79cca6ecea68012d57e317061547e`.

- `scripts/lms/verify-phase5-evidence.mjs`
- `scripts/lms/verify-phase5-evidence.test.mjs`
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md`

Amendment 11 adds Task 4 on Task 3's own paths. It records the operator's rulings of 2026-11-11 on the three acceptance blockers Task 3 reported: two closures and one host-limitation acceptance. Recorded commands, outcomes, logs and summaries are unchanged.

**Task 5: Fix the Phase 5 code review findings**. Task-block SHA-256 `b0b8aa67b98bffe37b574521419a32041d3672641ddbf6d78bcd120a41d2f1bc`.

- `apps/lms/e2e/shell.spec.ts`
- `apps/lms/e2e/states.spec.ts`
- `apps/lms/src/app/(protected)/layout.tsx`
- `apps/lms/src/features/access/access-service.ts`
- `apps/lms/src/features/access/membership-schema.ts`
- `apps/lms/src/features/access/membership-service.test.ts`
- `apps/lms/src/features/access/membership-service.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/lib/auth/proxy-refresh.test.ts`
- `apps/lms/src/lib/auth/proxy-refresh.ts`
- `apps/lms/src/lib/auth/session-adapter.ts`
- `scripts/lms/verify-phase5-evidence.mjs`
- `scripts/lms/verify-phase5-evidence.test.mjs`
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md`

Amendment 12 adds Task 5 to fix the eight findings of `05-REVIEW.md` (CR-01, WR-01..WR-07), as the operator ruled. Every path is already on the Phase 5 baseline surface; WR-07 and the verification-report exemption are in the batch verifier, a control.

## Verification and rollback

Targeted preparation checks: `node --test scripts/lms/verify-phase5-contract-batch.test.mjs` and `node scripts/lms/verify-phase5-contract-batch.mjs --pending`. They prove control integrity only. The test suite asserts that the real pending manifest causes `--approved` to exit nonzero; every prospective approved success is injected in memory.

The orchestrator owns the full standing gate separately for every plan: `pnpm --dir apps/backend test`, `pnpm --dir apps/csrm typecheck`, `pnpm --dir apps/csrm test --maxWorkers=6`, `pnpm --dir apps/csrm test:e2e`, `pnpm --dir apps/csrm api:check`; shared-backend/specification changes additionally require `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` with unchanged budgets. Package checks, LMS api/typecheck/lint/unit/build/E2E and negative stale-schema proof are the exact commands in each committed plan and `05-VALIDATION.md`. All live stack/browser/Docker execution belongs to the orchestrator. No historical Phase 4 pass supplies current evidence.

Rollback after a future approved implementation: stop serial writers; preserve observed before/after hashes and evidence; revert only this batch's additive route/controller/handler/scope/schema/catalogue/inventory declarations and regenerate both clients from the restored spec. Restore old token/fixture bytes together, as the contrast record specifies. Verify restored bytes against the baseline and rerun affected gates. Do not reset unrelated work, overwrite a later authorized change, delete user data or alter shared identities. No data migration or persistent membership storage exists to undo. If cumulative work prevents an exact restoration, request a whole-batch amendment rather than blindly rebase hashes. This preparation executes no rollback or implementation.

## Amendment boundary

Every uncovered path, generated output, operation/behavior, schema, token, helper/configuration or record/control/plan amendment returns to 05-01 for a new exact whole-batch review. The orchestrator alone records ordered task observations with exact before/after hashes and an attributed compatible behavior review. Records, controls, committed plans and baseline provenance are frozen; only approval fields and append-only progress are mutable after actual operator review. No execution default or elapsed time supplies approval.
