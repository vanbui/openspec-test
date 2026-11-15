# Phase 4 lms-endpoint-contract: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-02: exact path and task ownership

### Task 1: Prove every new branch rule and projector before descriptor activation

- `apps/backend/src/lms/scope/filters.ts`
- `apps/backend/src/lms/scope/predicates.ts`
- `apps/backend/src/lms/scope/projection.ts`
- `apps/backend/src/policies/lms-record-scope.ts`
- `apps/backend/tests/lms-record-scope.unit.test.ts`

Proposed delta: Implement P4-05/P4-07/P4-08. Add complete executable scope support before any descriptor references it. Filters student-modules/tutor-modules constrain the module row's lmsClass to the admitted Student/Tutor class set; do not use module-content's extra module hop. Entity rules student-module/tutor-module load moduleId and its lmsClass. Rules student-class-recording/tutor-class-recording load recordingId from only the class-recording UID, then its module/lmsClass; student-homework-video/tutor-homework-video load videoId from only the homework-video UID, then module/lmsClass. Unknown/missing/broken/mismatched parents deny; never reuse a rule reading materialId for a recordingId/videoId route. Materialise uses resource question-set, kind create and Student-only rule materialize-owned-attempt: body.attemptId is one validated target documentId; load its admitted owner's SUBMITTED attempt, online test and complete subject-level/class-or-entrance-assignment chain, reject foreign/unsubmitted/forged owner/parent and derive target owner/subject server-side. No route or materialisation write is added here.
  
  Add retry rules own-submittable-submission and own-submittable-attempt for dedicated submit only: allow owned valid-parent DRAFT/SUBMITTED writing or IN_PROGRESS/SUBMITTED online attempt with same-test/current eligibility, leaving update/save predicates strict and fields server-owned. These are scope predicates only; later domain services own serialized state changes/idempotence.
  
  Extend the exhaustive PROJECTION_RESOURCES mapping in policies/lms-record-scope.ts with module→module, class-recording→class-recording and homework-video→homework-video, retaining question-set→question-set for materialise. Prepare these extra keys before the resource union activates in Task3; retain strict Record coverage and no null/global-access fallback. Reuse existing explicit module/class-recording/homework-video constructors in scope/projection.ts, adjusting only safe summaries/namespaced links as approved; no storage/provider secrets. Unit tests directly exercise all new named rules, reader UIDs/parameter keys, nested constructors, denial side effects and existing production policy admission. Keep exact catalogue/registry count38 assertion until Task3; extra supported rules are not routes/grants and do not open an endpoint. Batch record lms-endpoint-scope-media.md names every exact rule/resource/projector and these affected paths.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js
```

### Task 2: Add named operation schemas and prove additive contract compatibility

- `docs/references/specification.json`
- `apps/csrm/src/lib/api/generated/schema.d.ts`
- `scripts/lms/check-phase4-contract.mjs`
- `scripts/lms/check-phase4-contract.test.mjs`
- `apps/backend/src/lms/http/schemas.ts`

Proposed delta: Implement P4-02, P4-03, P4-04, P4-05, P4-06. Add all reviewed content operations with unique operationIds, named strict request/response/error schemas, documentId parameters, user-bearer security and explicit public security exceptions. Preserve existing root/server convention; normalize /api once. Document separate admin-session contract in approval record instead of presenting it as Student/Tutor bearer. Use existing JSON/error conventions, { data } writes, explicit byte/public exceptions. Central shared validators reject unknown fields, arbitrary filters/populate, malformed IDs and forged server fields; bounded page=1,pageSize=25,max100 and deterministic tie ordering. Implement contract-stage drift against approved ledger and installed route metadata; scheduled endpoints are explicit pending implementation, not falsely served. --complete must refuse any pending endpoint. Mutation fixtures remove route/grant/security/parameter/projection rows and must fail. Generate CSRM types via pnpm --dir apps/csrm api:generate; unrelated schema semantics stay identical.

Required test command:

```sh
node --test scripts/lms/check-phase4-contract.test.mjs && node scripts/lms/check-phase4-contract.mjs --contract
```

### Task 3: Upgrade LMS catalogue and scope registry without changing platform access

- `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`
- `apps/backend/src/bootstrap/seed-lms-data.ts`
- `apps/backend/src/lms/scope/operations.ts`
- `apps/backend/tests/lms-domain-seeds.integration.test.ts`
- `apps/backend/tests/lms-record-scope.unit.test.ts`
- `apps/backend/tests/lms-domain-boot.integration.test.ts`

Proposed delta: Implement P4-02, P4-03, P4-04, P4-05, P4-06. Correct only the LMS stale access key to GET:/api/v1/me/access and retain the platform router, requested-application policy/client binding and existing operationId. Add modules list/detail, class recording/homework video detail and question_sets/materialize to existing Functions using deterministic API ids. Expected total 43 FunctionAPIs, 42 protected LMS paths plus existing platform access; public and admin operations have no Student/Tutor grant. Preserve exactly Student/Tutor Roles and CSRM catalogue bytes. Atomically extend resource union with module/class-recording/homework-video and descriptors that reference only the fully implemented Task1 rules. Module list/detail use student-modules/tutor-modules and student-module/tutor-module with moduleId; recording detail uses student-class-recording/tutor-class-recording with recordingId; video detail uses student-homework-video/tutor-homework-video with videoId. Materialise uses Student-only materialize-owned-attempt with body.attemptId and question-set projection. Dedicated writing/online submit use own-submittable-submission/own-submittable-attempt; draft updates/in-progress saves retain strict rules. Audit every descriptor branch against LMS_FILTER_RULES/LMS_ENTITY_RULES and every resource against policy projector mapping; no missing rule/null/global fallback. Deny unknown operations and generic CRUD. Upgrade seeded catalogue idempotently on an existing Phase3 database, preserving user Role links and unrelated grants. Update all exact38 count/title/repeated-seed assertions in lms-domain-seeds.integration.test.ts and lms-record-scope.unit.test.ts to43 while preserving exact catalogue/registry equality, uniqueness and2/15 Role/Function counts. Also perform the exact real-boot amendment from the former standalone count task: seeded FunctionAPI expectation43 and matching description, preserving all other2 Roles/15 Functions/reference counts, seeded-off zeros, app-flag registration equality and users-permissions denial. Keep empty-route assertions until04-03 changes them before route introduction. Catalogue, descriptors, seed and three existing test files activate together as one six-file transaction-sized task; splitting their assertions would leave an invalid intermediate check. No new route is created. 

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js
```

## Exact operation and physical-source coverage

The JSON ledger below is normative proposal data. It contains 47 rows: the existing platform access operation, 42 protected LMS operations, three public operations and one separate admin operation. There are 43 FunctionAPIs, including the existing platform access grant. The five additions are classes.api.03/.04, materials.api.04/.05 and practice.api.04 under their full Function prefixes below. Existing API ids are retained; the access URL alone changes from GET:/api/v1/current_user/effective_access to GET:/api/v1/me/access. No platform handler changes.

Content operations use spec paths without /api and per-operation servers [{url: /api}], matching the existing platform convention. Content router paths omit /api; admin has no /api server. Do not add a second prefix. Shared schemas live in components.schemas and src/lms/http/schemas.ts under the request/response names below. Error shape retains the existing Strapi error envelope; forbidden and missing private records share the existing denial vocabulary.

All path identifiers are documentIds, never numeric source ids. Objects reject additional properties. No arbitrary populate/fields/raw filters/sort/owner keys are accepted. Collections use deterministic documentId tie ordering and scoped pagination metadata. Parameter properties are required; body required keys are exact. Empty action bodies use {data:{}}. JSON read/write responses use {data: projected record/array, meta?: pagination}; byte delivery and public acknowledgment are the only exceptions. ExpectedUpdatedAt is a bounded ISO timestamp and checked in the transition transaction. Request body limits also bound large strings/arrays. Selection queries never accept raw filters. Other operation errors use the existing shared error conventions; 429 includes integer Retry-After and 503 is closed unavailable.

Projection response fields are explicit root allowlists, not permission to expose unfiltered relations. Recursive field sets and release/answer conditions are specified in the scope, writing and attempt records. No new business storage is implied by a response schema.

```json
{
  "operations": [
    {
      "row": "01",
      "sourceDisposition": "`me`, `strapi/lmsuser/me`",
      "method": "GET",
      "path": "/api/v1/me/access",
      "specPath": "/v1/me/access",
      "operationId": "current-user/get-access",
      "functionId": "function.dashboard.dashboard",
      "functionAPI": "function.dashboard.dashboard.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "access",
        "kind": "self",
        "student": "self",
        "tutor": "self"
      },
      "scopeRequirement": "Existing requested-application admission and access response",
      "projection": "existing platform access",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "application": {
            "const": "lms"
          }
        }
      },
      "response": {
        "existingRef": "#/paths/~1v1~1me~1access/get/responses",
        "projection": "existing platform access"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-02",
      "routeFiles": [
        "apps/backend/src/api/csrm-current-user/routes/access.ts"
      ],
      "httpTests": [
        "scripts/lms/check-phase4-contract.test.mjs",
        "apps/backend/tests/lms-domain-seeds.integration.test.ts",
        "apps/backend/tests/lms-record-scope.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Correct stale catalogue/registry key; prove no legacy alias and no platform route change",
      "servedStatus": "existing",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/csrm-current-user/controllers/access.ts",
      "handler": "api::csrm-current-user.access.get"
    },
    {
      "row": "02",
      "sourceDisposition": "`strapi/lmsuser/me`",
      "method": "GET",
      "path": "/api/v1/lms/me/profile",
      "specPath": "/v1/lms/me/profile",
      "operationId": "lms/get-profile",
      "functionId": "function.profile.profile",
      "functionAPI": "function.profile.profile.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "learner-profile",
        "kind": "self",
        "student": "self",
        "tutor": "self"
      },
      "scopeRequirement": "Own profile; no writable identity fields",
      "projection": "learner-profile",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetProfileResponse",
        "projection": "learner-profile",
        "fields": [
          "documentId",
          "contactPhone",
          "guardianName",
          "guardianEmail",
          "guardianPhone",
          "gender",
          "dateOfBirth",
          "homeAddress",
          "daySchool",
          "daySchoolLevel",
          "points",
          "enrolmentSource",
          "campus"
        ],
        "branchRules": "Own profile; no writable identity fields"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Own/missing/foreign profile",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.getProfile"
    },
    {
      "row": "03",
      "sourceDisposition": "Profile update service",
      "method": "PUT",
      "path": "/api/v1/lms/me/profile",
      "specPath": "/v1/lms/me/profile",
      "operationId": "lms/update-profile",
      "functionId": "function.profile.profile",
      "functionAPI": "function.profile.profile.api.02",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "learner-profile",
        "kind": "write",
        "student": "self",
        "tutor": "self"
      },
      "scopeRequirement": "Own learner fields only",
      "projection": "learner-profile",
      "request": {
        "name": "LmsUpdateProfileRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "contactPhone": {
                  "type": "string",
                  "maxLength": 120
                },
                "guardianName": {
                  "type": "string",
                  "maxLength": 120
                },
                "guardianEmail": {
                  "type": "string",
                  "maxLength": 254
                },
                "guardianPhone": {
                  "type": "string",
                  "maxLength": 120
                },
                "gender": {
                  "enum": [
                    "MALE",
                    "FEMALE",
                    "NON_BINARY",
                    "PREFER_NOT_TO_SAY"
                  ]
                },
                "dateOfBirth": {
                  "type": "string",
                  "format": "date"
                },
                "homeAddress": {
                  "type": "string",
                  "maxLength": 1000
                },
                "daySchool": {
                  "type": "string",
                  "maxLength": 120
                },
                "daySchoolLevel": {
                  "enum": [
                    "Y1",
                    "Y2",
                    "Y3",
                    "Y4",
                    "Y5",
                    "Y6",
                    "Y7",
                    "Y8",
                    "Y9",
                    "Y10",
                    "Y11",
                    "Y12"
                  ]
                }
              },
              "required": []
            }
          }
        }
      },
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsUpdateProfileResponse",
        "projection": "learner-profile",
        "fields": [
          "documentId",
          "contactPhone",
          "guardianName",
          "guardianEmail",
          "guardianPhone",
          "gender",
          "dateOfBirth",
          "homeAddress",
          "daySchool",
          "daySchoolLevel",
          "points",
          "enrolmentSource",
          "campus"
        ],
        "branchRules": "Own learner fields only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Reject identity/points/campus/owner forgery",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.updateProfile"
    },
    {
      "row": "04",
      "sourceDisposition": "`strapi/classes`",
      "method": "GET",
      "path": "/api/v1/lms/classes",
      "specPath": "/v1/lms/classes",
      "operationId": "lms/list-classes",
      "functionId": "function.classes.classes",
      "functionAPI": "function.classes.classes.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "class",
        "kind": "collection",
        "student": "member-classes",
        "tutor": "tutored-classes"
      },
      "scopeRequirement": "Enrolled/tutored classes; nested safe summaries",
      "projection": "class",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          }
        }
      },
      "response": {
        "name": "LmsListClassesResponse",
        "projection": "class",
        "fields": [
          "documentId",
          "className",
          "description",
          "startDate",
          "endDate",
          "classDayTime",
          "zoomLink",
          "coverImage",
          "subjectLevel",
          "academicPeriod",
          "modules"
        ],
        "branchRules": "Enrolled/tutored classes; nested safe summaries"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Scope before count/page, no-enrolment",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.listClasses"
    },
    {
      "row": "05",
      "sourceDisposition": "`strapi/classes/[documentId]`",
      "method": "GET",
      "path": "/api/v1/lms/classes/{classId}",
      "specPath": "/v1/lms/classes/{classId}",
      "operationId": "lms/get-class",
      "functionId": "function.classes.classes",
      "functionAPI": "function.classes.classes.api.02",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "class",
        "kind": "entity",
        "student": "member-class",
        "tutor": "tutored-class"
      },
      "scopeRequirement": "Complete class membership; private links only members",
      "projection": "class",
      "request": null,
      "parameters": {
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetClassResponse",
        "projection": "class",
        "fields": [
          "documentId",
          "className",
          "description",
          "startDate",
          "endDate",
          "classDayTime",
          "zoomLink",
          "coverImage",
          "subjectLevel",
          "academicPeriod",
          "modules"
        ],
        "branchRules": "Complete class membership; private links only members"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Foreign class, nested disclosure",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.getClass"
    },
    {
      "row": "06",
      "sourceDisposition": "`strapi/announcements`",
      "method": "GET",
      "path": "/api/v1/lms/announcements",
      "specPath": "/v1/lms/announcements",
      "operationId": "lms/list-announcements",
      "functionId": "function.classes.announcements",
      "functionAPI": "function.classes.announcements.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "announcement",
        "kind": "collection",
        "student": "student-announcements",
        "tutor": "tutor-announcements"
      },
      "scopeRequirement": "Target class and audience, scoped list",
      "projection": "announcement",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListAnnouncementsResponse",
        "projection": "announcement",
        "fields": [
          "documentId",
          "title",
          "body",
          "startDate",
          "endDate",
          "targetAudience",
          "image"
        ],
        "branchRules": "Target class and audience, scoped list"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-04",
      "routeFiles": [
        "apps/backend/src/api/lms-announcement/routes/announcements.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-content.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Tutor-only visibility, pagination",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-announcement/controllers/announcements.ts",
      "handler": "announcements.listAnnouncements"
    },
    {
      "row": "07",
      "sourceDisposition": "`strapi/announcements/[documentId]`",
      "method": "GET",
      "path": "/api/v1/lms/announcements/{announcementId}",
      "specPath": "/v1/lms/announcements/{announcementId}",
      "operationId": "lms/get-announcement",
      "functionId": "function.classes.announcements",
      "functionAPI": "function.classes.announcements.api.02",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "announcement",
        "kind": "entity",
        "student": "student-announcement",
        "tutor": "tutor-announcement"
      },
      "scopeRequirement": "Target class and audience; projected media references",
      "projection": "announcement",
      "request": null,
      "parameters": {
        "announcementId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsGetAnnouncementResponse",
        "projection": "announcement",
        "fields": [
          "documentId",
          "title",
          "body",
          "startDate",
          "endDate",
          "targetAudience",
          "image"
        ],
        "branchRules": "Target class and audience; projected media references"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-04",
      "routeFiles": [
        "apps/backend/src/api/lms-announcement/routes/announcements.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-content.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Foreign/audience mismatch",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-announcement/controllers/announcements.ts",
      "handler": "announcements.getAnnouncement"
    },
    {
      "row": "08",
      "sourceDisposition": "`strapi/materials`",
      "method": "GET",
      "path": "/api/v1/lms/materials",
      "specPath": "/v1/lms/materials",
      "operationId": "lms/list-materials",
      "functionId": "function.classes.materials",
      "functionAPI": "function.classes.materials.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "material",
        "kind": "collection",
        "student": "student-module-content",
        "tutor": "tutor-module-content"
      },
      "scopeRequirement": "Module \u2192 class scope; safe file links",
      "projection": "material",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListMaterialsResponse",
        "projection": "material",
        "fields": [
          "documentId",
          "title",
          "description",
          "pdf"
        ],
        "branchRules": "Module \u2192 class scope; safe file links"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-04",
      "routeFiles": [
        "apps/backend/src/api/lms-material/routes/materials.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-content.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Forged query/populate/filters",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-material/controllers/materials.ts",
      "handler": "materials.listMaterials"
    },
    {
      "row": "09",
      "sourceDisposition": "`strapi/materials/[documentId]`",
      "method": "GET",
      "path": "/api/v1/lms/materials/{materialId}",
      "specPath": "/v1/lms/materials/{materialId}",
      "operationId": "lms/get-material",
      "functionId": "function.classes.materials",
      "functionAPI": "function.classes.materials.api.02",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "material",
        "kind": "entity",
        "student": "student-material",
        "tutor": "tutor-material"
      },
      "scopeRequirement": "Material \u2192 module \u2192 class",
      "projection": "material",
      "request": null,
      "parameters": {
        "materialId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetMaterialResponse",
        "projection": "material",
        "fields": [
          "documentId",
          "title",
          "description",
          "pdf"
        ],
        "branchRules": "Material \u2192 module \u2192 class"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-04",
      "routeFiles": [
        "apps/backend/src/api/lms-material/routes/materials.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-content.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Broken/foreign parent",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-material/controllers/materials.ts",
      "handler": "materials.getMaterial"
    },
    {
      "row": "10",
      "sourceDisposition": "`image-proxy`, `pdf-proxy`, `image-grant/refresh`, `video-proxy` byte branch",
      "method": "GET",
      "path": "/api/v1/lms/files/{fileId}",
      "specPath": "/v1/lms/files/{fileId}",
      "operationId": "lms/get-file",
      "functionId": "function.classes.materials",
      "functionAPI": "function.classes.materials.api.03",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "file",
        "kind": "entity",
        "student": "student-file",
        "tutor": "tutor-file"
      },
      "scopeRequirement": "Upload owner chain and resource scope before bytes",
      "projection": "authorized bounded private bytes",
      "request": null,
      "parameters": {
        "fileId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsPrivateFileResponse",
        "content": "application/octet-stream (stored safe mime)",
        "headers": [
          "Content-Type",
          "Content-Disposition",
          "Cache-Control: private, no-store"
        ],
        "projection": "authorized bounded private bytes"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-05",
      "routeFiles": [
        "apps/backend/src/api/lms-material/routes/private-files.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-media.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Real PDF/cover/announcement/homework/question/passage/option upload links, orphan/foreign denial",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-material/controllers/private-files.ts",
      "handler": "private-files.getFile"
    },
    {
      "row": "11",
      "sourceDisposition": "`strapi/writing-homework`",
      "method": "GET",
      "path": "/api/v1/lms/writing_homeworks",
      "specPath": "/v1/lms/writing_homeworks",
      "operationId": "lms/list-writing-homeworks",
      "functionId": "function.homework.homework",
      "functionAPI": "function.homework.homework.api.01",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-homework",
        "kind": "collection",
        "student": "student-homeworks"
      },
      "scopeRequirement": "Enrolled classes; own nested submissions only",
      "projection": "writing-homework",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListWritingHomeworksResponse",
        "projection": "writing-homework",
        "fields": [
          "documentId",
          "title",
          "writingType",
          "promptText",
          "startDate",
          "endDate",
          "dueDate",
          "promptImage",
          "criteria",
          "submissions"
        ],
        "branchRules": "Enrolled classes; own nested submissions only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No Tutor-global Student view",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
      "handler": "homework.listWritingHomeworks"
    },
    {
      "row": "12",
      "sourceDisposition": "`strapi/writing-homework/[documentId]`",
      "method": "GET",
      "path": "/api/v1/lms/writing_homeworks/{homeworkId}",
      "specPath": "/v1/lms/writing_homeworks/{homeworkId}",
      "operationId": "lms/get-writing-homework",
      "functionId": "function.homework.homework",
      "functionAPI": "function.homework.homework.api.02",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-homework",
        "kind": "entity",
        "student": "student-homework"
      },
      "scopeRequirement": "Homework \u2192 module \u2192 class; release projection",
      "projection": "writing-homework",
      "request": null,
      "parameters": {
        "homeworkId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetWritingHomeworkResponse",
        "projection": "writing-homework",
        "fields": [
          "documentId",
          "title",
          "writingType",
          "promptText",
          "startDate",
          "endDate",
          "dueDate",
          "promptImage",
          "criteria",
          "submissions"
        ],
        "branchRules": "Homework \u2192 module \u2192 class; release projection"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Own/other submission nesting",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
      "handler": "homework.getWritingHomework"
    },
    {
      "row": "13",
      "sourceDisposition": "`strapi/writing-homework-feed`",
      "method": "GET",
      "path": "/api/v1/lms/writing_homeworks/feed",
      "specPath": "/v1/lms/writing_homeworks/feed",
      "operationId": "lms/get-writing-homework-feed",
      "functionId": "function.homework.homework",
      "functionAPI": "function.homework.homework.api.03",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-homework",
        "kind": "collection",
        "student": "student-open-homeworks"
      },
      "scopeRequirement": "Own eligible open homework",
      "projection": "writing-homework",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsGetWritingHomeworkFeedResponse",
        "projection": "writing-homework",
        "fields": [
          "documentId",
          "title",
          "writingType",
          "promptText",
          "startDate",
          "endDate",
          "dueDate",
          "promptImage",
          "criteria",
          "submissions"
        ],
        "branchRules": "Own eligible open homework"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-homework/routes/homework.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Static path precedes parameter matcher",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-homework/controllers/homework.ts",
      "handler": "homework.getWritingHomeworkFeed"
    },
    {
      "row": "14",
      "sourceDisposition": "`strapi/writing-homework-submissions`",
      "method": "POST",
      "path": "/api/v1/lms/writing_submissions",
      "specPath": "/v1/lms/writing_submissions",
      "operationId": "lms/create-writing-submission",
      "functionId": "function.homework.submission",
      "functionAPI": "function.homework.submission.api.01",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "create",
        "student": "submission-create"
      },
      "scopeRequirement": "Derive Student and admitted homework; draft projection",
      "projection": "writing-submission",
      "request": {
        "name": "LmsCreateWritingSubmissionRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "homeworkId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "submissionText": {
                  "type": "string",
                  "maxLength": 100000
                }
              },
              "required": [
                "homeworkId"
              ]
            }
          }
        }
      },
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsCreateWritingSubmissionResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Derive Student and admitted homework; draft projection"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Forged owner/status/release; create races",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
      "handler": "student-writing.createWritingSubmission"
    },
    {
      "row": "15",
      "sourceDisposition": "`strapi/writing-homework-submissions/[submissionId]`",
      "method": "PUT",
      "path": "/api/v1/lms/writing_submissions/{submissionId}",
      "specPath": "/v1/lms/writing_submissions/{submissionId}",
      "operationId": "lms/update-writing-submission",
      "functionId": "function.homework.submission",
      "functionAPI": "function.homework.submission.api.02",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "write",
        "student": "own-draft-submission"
      },
      "scopeRequirement": "Own draft; text only",
      "projection": "writing-submission",
      "request": {
        "name": "LmsUpdateWritingSubmissionRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "submissionText": {
                  "type": "string",
                  "maxLength": 100000
                }
              },
              "required": [
                "submissionText"
              ]
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsUpdateWritingSubmissionResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Own draft; text only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Submitted/released edit denied",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
      "handler": "student-writing.updateWritingSubmission"
    },
    {
      "row": "16",
      "sourceDisposition": "Submission lifecycle service",
      "method": "POST",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/submit",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/submit",
      "operationId": "lms/submit-writing-submission",
      "functionId": "function.homework.submission",
      "functionAPI": "function.homework.submission.api.03",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "action",
        "student": "own-submittable-submission"
      },
      "scopeRequirement": "Own valid parent; service handles draft or completed retry",
      "projection": "writing-submission",
      "request": {
        "name": "LmsSubmitWritingSubmissionRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {},
              "required": []
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsSubmitWritingSubmissionResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Own valid parent; service handles draft or completed retry"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Submit idempotence/audit and membership race",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
      "handler": "student-writing.submitWritingSubmission"
    },
    {
      "row": "17",
      "sourceDisposition": "`strapi/writing-homework-submissions`",
      "method": "GET",
      "path": "/api/v1/lms/writing_submissions",
      "specPath": "/v1/lms/writing_submissions",
      "operationId": "lms/list-writing-submissions",
      "functionId": "function.submissions.read",
      "functionAPI": "function.submissions.read.api.01",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "collection",
        "student": "own-submissions",
        "tutor": "tutored-submissions"
      },
      "scopeRequirement": "Own or linked-class records; owner-first projection",
      "projection": "writing-submission",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListWritingSubmissionsResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Own or linked-class records; owner-first projection"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Dual branches, counts and nested secrecy",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
      "handler": "student-writing.listWritingSubmissions"
    },
    {
      "row": "18",
      "sourceDisposition": "`strapi/writing-homework-submissions/[submissionId]`",
      "method": "GET",
      "path": "/api/v1/lms/writing_submissions/{submissionId}",
      "specPath": "/v1/lms/writing_submissions/{submissionId}",
      "operationId": "lms/get-writing-submission",
      "functionId": "function.submissions.read",
      "functionAPI": "function.submissions.read.api.02",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "entity",
        "student": "student-submission",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Own Student view even if Tutor; reviewed released fields only",
      "projection": "writing-submission",
      "request": null,
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetWritingSubmissionResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Own Student view even if Tutor; reviewed released fields only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-06",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/student-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-student.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Advisory drafts never in Student view",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/student-writing.ts",
      "handler": "student-writing.getWritingSubmission"
    },
    {
      "row": "19",
      "sourceDisposition": "`strapi/online-tests`",
      "method": "GET",
      "path": "/api/v1/lms/online_tests",
      "specPath": "/v1/lms/online_tests",
      "operationId": "lms/list-online-tests",
      "functionId": "function.tests.tests",
      "functionAPI": "function.tests.tests.api.01",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "online-test",
        "kind": "collection",
        "student": "student-tests"
      },
      "scopeRequirement": "Own class/valid entrance assignment; no answer hints",
      "projection": "online-test",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          }
        }
      },
      "response": {
        "name": "LmsListOnlineTestsResponse",
        "projection": "online-test",
        "fields": [
          "documentId",
          "title",
          "testType",
          "deliveryMode",
          "durationSeconds",
          "startDate",
          "endDate",
          "dueDate",
          "passages",
          "questions"
        ],
        "branchRules": "Own class/valid entrance assignment; no answer hints"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-09",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Other Student submitted does not disclose answers",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.listOnlineTests"
    },
    {
      "row": "20",
      "sourceDisposition": "`strapi/online-tests/[id]/start`",
      "method": "POST",
      "path": "/api/v1/lms/online_tests/{testId}/attempts",
      "specPath": "/v1/lms/online_tests/{testId}/attempts",
      "operationId": "lms/start-online-test-attempt",
      "functionId": "function.tests.tests",
      "functionAPI": "function.tests.tests.api.02",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "attempt",
        "kind": "create",
        "student": "attempt-create"
      },
      "scopeRequirement": "Derive owner; resume unique attempt; safe player response",
      "projection": "online-test-attempt",
      "request": {
        "name": "LmsStartOnlineTestAttemptRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {},
              "required": []
            }
          }
        }
      },
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsStartOnlineTestAttemptResponse",
        "projection": "online-test-attempt",
        "fields": [
          "documentId",
          "attemptStatus",
          "startedAt",
          "elapsedSeconds",
          "answers"
        ],
        "branchRules": "Derive owner; resume unique attempt; safe player response"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-09",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Concurrent starts, freeze/definition race, server timer",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.startOnlineTestAttempt"
    },
    {
      "row": "21",
      "sourceDisposition": "`strapi/online-tests/[id]/attempt`",
      "method": "PUT",
      "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}",
      "specPath": "/v1/lms/online_tests/{testId}/attempts/{attemptId}",
      "operationId": "lms/save-online-test-attempt",
      "functionId": "function.tests.tests",
      "functionAPI": "function.tests.tests.api.03",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "attempt",
        "kind": "write",
        "student": "own-in-progress-attempt"
      },
      "scopeRequirement": "Owned same-test in-progress; answers only",
      "projection": "online-test-attempt",
      "request": {
        "name": "LmsSaveOnlineTestAttemptRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "answers": {
                  "type": "array",
                  "maxItems": 1000,
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "questionId",
                      "selectedOptionIndices"
                    ],
                    "properties": {
                      "questionId": {
                        "type": "string",
                        "pattern": "^[a-z0-9]{24}$"
                      },
                      "selectedOptionIndices": {
                        "type": "array",
                        "uniqueItems": true,
                        "items": {
                          "type": "integer",
                          "minimum": 0
                        }
                      }
                    }
                  }
                }
              },
              "required": [
                "answers"
              ]
            }
          }
        }
      },
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "attemptId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsSaveOnlineTestAttemptResponse",
        "projection": "online-test-attempt",
        "fields": [
          "documentId",
          "attemptStatus",
          "startedAt",
          "elapsedSeconds",
          "answers"
        ],
        "branchRules": "Owned same-test in-progress; answers only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-09",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-start.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Forged score/parent, deadline, option range",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.saveOnlineTestAttempt"
    },
    {
      "row": "22",
      "sourceDisposition": "`strapi/online-tests/[id]/submit`",
      "method": "POST",
      "path": "/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit",
      "specPath": "/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit",
      "operationId": "lms/submit-online-test-attempt",
      "functionId": "function.tests.tests",
      "functionAPI": "function.tests.tests.api.04",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "attempt",
        "kind": "action",
        "student": "own-submittable-attempt"
      },
      "scopeRequirement": "Owned same-test; grading transaction or completed retry",
      "projection": "online-test-attempt",
      "request": {
        "name": "LmsSubmitOnlineTestAttemptRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "answers": {
                  "type": "array",
                  "maxItems": 1000,
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "questionId",
                      "selectedOptionIndices"
                    ],
                    "properties": {
                      "questionId": {
                        "type": "string",
                        "pattern": "^[a-z0-9]{24}$"
                      },
                      "selectedOptionIndices": {
                        "type": "array",
                        "uniqueItems": true,
                        "items": {
                          "type": "integer",
                          "minimum": 0
                        }
                      }
                    }
                  }
                }
              },
              "required": []
            }
          }
        }
      },
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "attemptId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsSubmitOnlineTestAttemptResponse",
        "projection": "online-test-attempt",
        "fields": [
          "documentId",
          "attemptStatus",
          "startedAt",
          "elapsedSeconds",
          "answers"
        ],
        "branchRules": "Owned same-test; grading transaction or completed retry"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-10",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Rollback, save/submit race, duplicate audit",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.submitOnlineTestAttempt"
    },
    {
      "row": "23",
      "sourceDisposition": "`strapi/online-tests/[id]/result`, analysis service",
      "method": "GET",
      "path": "/api/v1/lms/online_tests/{testId}/result",
      "specPath": "/v1/lms/online_tests/{testId}/result",
      "operationId": "lms/get-online-test-result",
      "functionId": "function.tests.tests",
      "functionAPI": "function.tests.tests.api.05",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "attempt",
        "kind": "entity",
        "student": "own-submitted-attempt"
      },
      "scopeRequirement": "Own submitted attempt; result includes authorized analysis",
      "projection": "online-test-attempt",
      "request": null,
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetOnlineTestResultResponse",
        "projection": "online-test-attempt",
        "fields": [
          "documentId",
          "attemptStatus",
          "startedAt",
          "elapsedSeconds",
          "answers"
        ],
        "branchRules": "Own submitted attempt; result includes authorized analysis"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-10",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No separate analysis endpoint needed; deny other/presubmit",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.getOnlineTestResult"
    },
    {
      "row": "24",
      "sourceDisposition": "`strapi/question-sets`",
      "method": "GET",
      "path": "/api/v1/lms/question_sets",
      "specPath": "/v1/lms/question_sets",
      "operationId": "lms/list-question-sets",
      "functionId": "function.practice.practice",
      "functionAPI": "function.practice.practice.api.01",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "question-set",
        "kind": "collection",
        "student": "own-question-sets"
      },
      "scopeRequirement": "Own sets/subject chain",
      "projection": "question-set",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          }
        }
      },
      "response": {
        "name": "LmsListQuestionSetsResponse",
        "projection": "question-set",
        "fields": [
          "documentId",
          "name",
          "subjectLevel",
          "items"
        ],
        "branchRules": "Own sets/subject chain"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-11",
      "routeFiles": [
        "apps/backend/src/api/lms-question-set/routes/practice.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No foreign items through nesting/counts",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
      "handler": "practice.listQuestionSets"
    },
    {
      "row": "25",
      "sourceDisposition": "`strapi/question-sets/by-subject/[subjectId]/practice`",
      "method": "GET",
      "path": "/api/v1/lms/practice/{subjectId}",
      "specPath": "/v1/lms/practice/{subjectId}",
      "operationId": "lms/get-practice",
      "functionId": "function.practice.practice",
      "functionAPI": "function.practice.practice.api.02",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "question-set",
        "kind": "collection",
        "student": "own-practice-sets"
      },
      "scopeRequirement": "Own due items, deterministic order",
      "projection": "question-set",
      "request": null,
      "parameters": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          }
        }
      },
      "response": {
        "name": "LmsGetPracticeResponse",
        "projection": "question-set",
        "fields": [
          "documentId",
          "name",
          "subjectLevel",
          "items"
        ],
        "branchRules": "Own due items, deterministic order"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-11",
      "routeFiles": [
        "apps/backend/src/api/lms-question-set/routes/practice.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No write-on-read materialisation; subject mismatch",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
      "handler": "practice.getPractice"
    },
    {
      "row": "26",
      "sourceDisposition": "`strapi/question-sets/by-subject/[subjectId]/practice-submit`",
      "method": "POST",
      "path": "/api/v1/lms/practice/{subjectId}/attempts",
      "specPath": "/v1/lms/practice/{subjectId}/attempts",
      "operationId": "lms/create-practice-attempt",
      "functionId": "function.practice.practice",
      "functionAPI": "function.practice.practice.api.03",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "practice-attempt",
        "kind": "create",
        "student": "practice-attempt-create"
      },
      "scopeRequirement": "Owned set/item/question; server correctness",
      "projection": "question-attempt",
      "request": {
        "name": "LmsCreatePracticeAttemptRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "requestId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "pattern": "^[A-Za-z0-9_-]+$"
                },
                "questionSetId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "itemId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "questionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "selectedOptionIndices": {
                  "type": "array",
                  "uniqueItems": true,
                  "items": {
                    "type": "integer",
                    "minimum": 0
                  }
                }
              },
              "required": [
                "requestId",
                "questionSetId",
                "itemId",
                "questionId",
                "selectedOptionIndices"
              ]
            }
          }
        }
      },
      "parameters": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsCreatePracticeAttemptResponse",
        "projection": "question-attempt",
        "fields": [
          "documentId",
          "isCorrect",
          "attemptedAt",
          "selectedOptionIndices",
          "selectedOptionTexts"
        ],
        "branchRules": "Owned set/item/question; server correctness"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-11",
      "routeFiles": [
        "apps/backend/src/api/lms-question-set/routes/practice.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Retry key, conflict payload, single mastery application",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
      "handler": "practice.createPracticeAttempt"
    },
    {
      "row": "27",
      "sourceDisposition": "`strapi/kp-mastery`, backend mastery/combined helpers",
      "method": "GET",
      "path": "/api/v1/lms/progress/mastery",
      "specPath": "/v1/lms/progress/mastery",
      "operationId": "lms/get-mastery",
      "functionId": "function.progress.progress",
      "functionAPI": "function.progress.progress.api.01",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "progress",
        "kind": "aggregate",
        "student": "own-progress"
      },
      "scopeRequirement": "Own eligible submitted work; aggregate only",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "from": {
            "type": "string",
            "format": "date-time"
          },
          "to": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "response": {
        "name": "LmsGetMasteryResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "mastery",
          "knowledgePointId",
          "correct",
          "total"
        ],
        "branchRules": "Own eligible submitted work; aggregate only"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-12",
      "routeFiles": [
        "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Port meaningful mastery fixtures and empty semantics",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
      "handler": "progress.getMastery"
    },
    {
      "row": "28",
      "sourceDisposition": "`strapi/score-trend`",
      "method": "GET",
      "path": "/api/v1/lms/progress/score_trend",
      "specPath": "/v1/lms/progress/score_trend",
      "operationId": "lms/get-score-trend",
      "functionId": "function.progress.progress",
      "functionAPI": "function.progress.progress.api.02",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "progress",
        "kind": "aggregate",
        "student": "own-progress"
      },
      "scopeRequirement": "Own eligible scores; only approved cohort aggregate summaries",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "from": {
            "type": "string",
            "format": "date-time"
          },
          "to": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "response": {
        "name": "LmsGetScoreTrendResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "date",
          "score",
          "totalPoints"
        ],
        "branchRules": "Own eligible scores; only approved cohort aggregate summaries"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-12",
      "routeFiles": [
        "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Foreign-class changes cannot alter unauthorized cohort",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
      "handler": "progress.getScoreTrend"
    },
    {
      "row": "29",
      "sourceDisposition": "`strapi/subject-level-score-stats`",
      "method": "GET",
      "path": "/api/v1/lms/progress/subject_level_stats",
      "specPath": "/v1/lms/progress/subject_level_stats",
      "operationId": "lms/get-subject-level-stats",
      "functionId": "function.progress.progress",
      "functionAPI": "function.progress.progress.api.03",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "progress",
        "kind": "aggregate",
        "student": "own-progress"
      },
      "scopeRequirement": "Own eligible submitted work",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "from": {
            "type": "string",
            "format": "date-time"
          },
          "to": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "response": {
        "name": "LmsGetSubjectLevelStatsResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "subjectId",
          "levelId",
          "count",
          "meanScore"
        ],
        "branchRules": "Own eligible submitted work"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-12",
      "routeFiles": [
        "apps/backend/src/api/lms-learner-profile/routes/progress.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Invalid date/subject/level filters, null/empty",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-learner-profile/controllers/progress.ts",
      "handler": "progress.getSubjectLevelStats"
    },
    {
      "row": "30",
      "sourceDisposition": "`strapi/writing-homework-submissions/counts`",
      "method": "GET",
      "path": "/api/v1/lms/writing_submissions/counts",
      "specPath": "/v1/lms/writing_submissions/counts",
      "operationId": "lms/get-writing-submission-counts",
      "functionId": "function.marking.queue",
      "functionAPI": "function.marking.queue.api.01",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "aggregate",
        "tutor": "tutored-submissions"
      },
      "scopeRequirement": "Linked-class submitted work",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsGetWritingSubmissionCountsResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "submitted",
          "unreleased",
          "released"
        ],
        "branchRules": "Linked-class submitted work"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Empty and foreign-class invariance",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.getWritingSubmissionCounts"
    },
    {
      "row": "31",
      "sourceDisposition": "Tutor marking service",
      "method": "PUT",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/marking",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/marking",
      "operationId": "lms/update-writing-marking",
      "functionId": "function.marking.workspace",
      "functionAPI": "function.marking.workspace.api.01",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "write",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Linked class, submitted and unreleased; reviewed field allowlist",
      "projection": "writing-submission",
      "request": {
        "name": "LmsUpdateWritingMarkingRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "expectedUpdatedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "tutorFeedback": {
                  "type": "string",
                  "maxLength": 100000
                },
                "tutorCorrection": {
                  "type": "string",
                  "maxLength": 100000
                },
                "tutorRubric": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "criterionId",
                      "points"
                    ],
                    "properties": {
                      "criterionId": {
                        "type": "string",
                        "pattern": "^[a-z0-9]{24}$"
                      },
                      "points": {
                        "type": "number",
                        "minimum": 0
                      }
                    }
                  }
                },
                "finalScore": {
                  "type": "number",
                  "minimum": 0
                }
              },
              "required": [
                "expectedUpdatedAt"
              ]
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsUpdateWritingMarkingResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Linked class, submitted and unreleased; reviewed field allowlist"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Stale revision, released edit, forbidden field",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.updateWritingMarking"
    },
    {
      "row": "32",
      "sourceDisposition": "Source feedback request handler",
      "method": "POST",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs",
      "operationId": "lms/request-writing-feedback",
      "functionId": "function.marking.workspace",
      "functionAPI": "function.marking.workspace.api.02",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "action",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Admission/scope first; documented unavailable until eligible handler",
      "projection": "closed unavailable error after admission/scope; no success/job payload",
      "request": {
        "name": "LmsRequestWritingFeedbackRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {},
              "required": []
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsRequestWritingFeedbackResponse",
        "projection": "closed unavailable error after admission/scope; no success/job payload",
        "fields": [],
        "branchRules": "Admission/scope first; documented unavailable until eligible handler"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No job creation; no provider execution; unauthorized caller refused before unavailable",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.requestWritingFeedback"
    },
    {
      "row": "33",
      "sourceDisposition": "Source feedback status service",
      "method": "GET",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest",
      "operationId": "lms/get-latest-writing-feedback",
      "functionId": "function.marking.workspace",
      "functionAPI": "function.marking.workspace.api.03",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "job",
        "kind": "entity",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Linked class; safe existing status or explicit no-job",
      "projection": "job",
      "request": null,
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetLatestWritingFeedbackResponse",
        "projection": "job",
        "fields": [
          "documentId",
          "status",
          "createdAt",
          "completedAt"
        ],
        "branchRules": "Linked class; safe existing status or explicit no-job"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "No payload/lease/credential leak",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.getLatestWritingFeedback"
    },
    {
      "row": "34",
      "sourceDisposition": "`strapi/writing-homework-submissions/[id]/reset`",
      "method": "POST",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/reset",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/reset",
      "operationId": "lms/reset-writing-submission",
      "functionId": "function.marking.workspace",
      "functionAPI": "function.marking.workspace.api.04",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "action",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Linked class; clear marking/release/draft; keep submitted text",
      "projection": "writing-submission",
      "request": {
        "name": "LmsResetWritingSubmissionRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "expectedUpdatedAt": {
                  "type": "string",
                  "format": "date-time"
                }
              },
              "required": [
                "expectedUpdatedAt"
              ]
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsResetWritingSubmissionResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Linked class; clear marking/release/draft; keep submitted text"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Concurrent publish/reset and stale-job fencing",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.resetWritingSubmission"
    },
    {
      "row": "35",
      "sourceDisposition": "\u2014",
      "method": "POST",
      "path": "/api/v1/lms/writing_submissions/{submissionId}/publish",
      "specPath": "/v1/lms/writing_submissions/{submissionId}/publish",
      "operationId": "lms/publish-writing-mark",
      "functionId": "function.marking.publish_api",
      "functionAPI": "function.marking.publish_api.api.01",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "writing-submission",
        "kind": "action",
        "tutor": "tutor-submission"
      },
      "scopeRequirement": "Human Tutor, submitted, valid reviewed rubric/score; sole release",
      "projection": "writing-submission",
      "request": {
        "name": "LmsPublishWritingMarkRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "expectedUpdatedAt": {
                  "type": "string",
                  "format": "date-time"
                }
              },
              "required": [
                "expectedUpdatedAt"
              ]
            }
          }
        }
      },
      "parameters": {
        "submissionId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsPublishWritingMarkResponse",
        "projection": "writing-submission",
        "fields": [
          "documentId",
          "submissionText",
          "submissionStatus",
          "submittedAt",
          "createdAt",
          "updatedAt",
          "writingHomework"
        ],
        "branchRules": "Human Tutor, submitted, valid reviewed rubric/score; sole release"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-07",
      "routeFiles": [
        "apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Idempotent publish, races, direct/bulk/admin denial",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts",
      "handler": "tutor-writing.publishWritingMark"
    },
    {
      "row": "36",
      "sourceDisposition": "`strapi/online-tests/[id]/preview`",
      "method": "GET",
      "path": "/api/v1/lms/online_tests/{testId}/preview",
      "specPath": "/v1/lms/online_tests/{testId}/preview",
      "operationId": "lms/preview-online-test",
      "functionId": "function.tests.tutor_insights",
      "functionAPI": "function.tests.tutor_insights.api.01",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "online-test",
        "kind": "entity",
        "tutor": "tutored-module-test"
      },
      "scopeRequirement": "Linked module-test class",
      "projection": "online-test",
      "request": null,
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsPreviewOnlineTestResponse",
        "projection": "online-test",
        "fields": [
          "documentId",
          "title",
          "testType",
          "deliveryMode",
          "durationSeconds",
          "startDate",
          "endDate",
          "dueDate",
          "passages",
          "questions"
        ],
        "branchRules": "Linked module-test class"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-10",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-attempt-submit.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Unlinked/entrance denied; Tutor owner remains safe on own player routes",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.previewOnlineTest"
    },
    {
      "row": "37",
      "sourceDisposition": "`strapi/online-tests/[id]/score-stats`",
      "method": "GET",
      "path": "/api/v1/lms/online_tests/{testId}/score_stats",
      "specPath": "/v1/lms/online_tests/{testId}/score_stats",
      "operationId": "lms/get-test-score-stats",
      "functionId": "function.tests.tutor_insights",
      "functionAPI": "function.tests.tutor_insights.api.02",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "online-test",
        "kind": "aggregate",
        "tutor": "tutored-module-test"
      },
      "scopeRequirement": "Eligible records only in linked class",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "from": {
            "type": "string",
            "format": "date-time"
          },
          "to": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "response": {
        "name": "LmsGetTestScoreStatsResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "count",
          "meanScore",
          "minScore",
          "maxScore"
        ],
        "branchRules": "Eligible records only in linked class"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-12",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Foreign cohort exclusion, denominator fixture",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.getTestScoreStats"
    },
    {
      "row": "38",
      "sourceDisposition": "`strapi/online-tests/[id]/kp-cohort`",
      "method": "GET",
      "path": "/api/v1/lms/online_tests/{testId}/kp_cohort",
      "specPath": "/v1/lms/online_tests/{testId}/kp_cohort",
      "operationId": "lms/get-test-kp-cohort",
      "functionId": "function.tests.tutor_insights",
      "functionAPI": "function.tests.tutor_insights.api.03",
      "role": [
        "Tutor"
      ],
      "scope": {
        "resource": "online-test",
        "kind": "aggregate",
        "tutor": "tutored-module-test"
      },
      "scopeRequirement": "Eligible records only in linked class",
      "projection": "scoped aggregate only",
      "request": null,
      "parameters": {
        "testId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "from": {
            "type": "string",
            "format": "date-time"
          },
          "to": {
            "type": "string",
            "format": "date-time"
          }
        }
      },
      "response": {
        "name": "LmsGetTestKpCohortResponse",
        "projection": "scoped aggregate only",
        "fields": [
          "knowledgePointId",
          "correct",
          "total",
          "mastery"
        ],
        "branchRules": "Eligible records only in linked class"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-12",
      "routeFiles": [
        "apps/backend/src/api/lms-online-test/routes/attempts.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-progress.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Foreign cohort exclusion, aggregate-only response",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-online-test/controllers/attempts.ts",
      "handler": "attempts.getTestKpCohort"
    },
    {
      "row": "39",
      "sourceDisposition": "Class/module service",
      "method": "GET",
      "path": "/api/v1/lms/modules",
      "specPath": "/v1/lms/modules",
      "operationId": "lms/list-modules",
      "functionId": "function.classes.classes",
      "functionAPI": "function.classes.classes.api.03",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "module",
        "kind": "collection",
        "student": "student-modules",
        "tutor": "tutor-modules"
      },
      "scopeRequirement": "Module \u2192 enrolled/tutored class",
      "projection": "module",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          },
          "classId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListModulesResponse",
        "projection": "module",
        "fields": [
          "documentId",
          "title",
          "description",
          "moduleType",
          "assessmentType",
          "orderIndex",
          "startDate",
          "endDate",
          "materials",
          "classRecordings",
          "homeworkVideos",
          "writingHomeworks",
          "onlineTests"
        ],
        "branchRules": "Module \u2192 enrolled/tutored class"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "New registry/filter/projection coverage",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.listModules"
    },
    {
      "row": "40",
      "sourceDisposition": "Class/module service",
      "method": "GET",
      "path": "/api/v1/lms/modules/{moduleId}",
      "specPath": "/v1/lms/modules/{moduleId}",
      "operationId": "lms/get-module",
      "functionId": "function.classes.classes",
      "functionAPI": "function.classes.classes.api.04",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "module",
        "kind": "entity",
        "student": "student-module",
        "tutor": "tutor-module"
      },
      "scopeRequirement": "Complete module/class chain",
      "projection": "module",
      "request": null,
      "parameters": {
        "moduleId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetModuleResponse",
        "projection": "module",
        "fields": [
          "documentId",
          "title",
          "description",
          "moduleType",
          "assessmentType",
          "orderIndex",
          "startDate",
          "endDate",
          "materials",
          "classRecordings",
          "homeworkVideos",
          "writingHomeworks",
          "onlineTests"
        ],
        "branchRules": "Complete module/class chain"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-03",
      "routeFiles": [
        "apps/backend/src/api/lms-class/routes/academic.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-academic.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-domain-boot.integration.test.ts",
        "apps/backend/tests/lms-domain-reference.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Nested media/marks/answers safe",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class/controllers/academic.ts",
      "handler": "academic.getModule"
    },
    {
      "row": "41",
      "sourceDisposition": "`video-proxy`, class recording service",
      "method": "GET",
      "path": "/api/v1/lms/class_recordings/{recordingId}",
      "specPath": "/v1/lms/class_recordings/{recordingId}",
      "operationId": "lms/get-class-recording",
      "functionId": "function.classes.materials",
      "functionAPI": "function.classes.materials.api.04",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "class-recording",
        "kind": "entity",
        "student": "student-class-recording",
        "tutor": "tutor-class-recording"
      },
      "scopeRequirement": "Class membership before provider",
      "projection": "class-recording",
      "request": null,
      "parameters": {
        "recordingId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetClassRecordingResponse",
        "projection": "class-recording",
        "fields": [
          "documentId",
          "title",
          "description",
          "videoDuration",
          "uploadDate",
          "uploadStatus",
          "playbackUrl",
          "videoThumbnailUrl"
        ],
        "branchRules": "Class membership before provider"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-05",
      "routeFiles": [
        "apps/backend/src/api/lms-class-recording/routes/playback.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-media.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Deterministic provider spy, failures redact remote bodies",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class-recording/controllers/playback.ts",
      "handler": "playback.getClassRecording"
    },
    {
      "row": "42",
      "sourceDisposition": "Homework video service",
      "method": "GET",
      "path": "/api/v1/lms/homework_videos/{videoId}",
      "specPath": "/v1/lms/homework_videos/{videoId}",
      "operationId": "lms/get-homework-video",
      "functionId": "function.classes.materials",
      "functionAPI": "function.classes.materials.api.05",
      "role": [
        "Student",
        "Tutor"
      ],
      "scope": {
        "resource": "homework-video",
        "kind": "entity",
        "student": "student-homework-video",
        "tutor": "tutor-homework-video"
      },
      "scopeRequirement": "Class membership before provider",
      "projection": "homework-video",
      "request": null,
      "parameters": {
        "videoId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsGetHomeworkVideoResponse",
        "projection": "homework-video",
        "fields": [
          "documentId",
          "title",
          "description",
          "videoDuration",
          "uploadDate",
          "uploadStatus",
          "playbackUrl",
          "videoThumbnailUrl"
        ],
        "branchRules": "Class membership before provider"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-05",
      "routeFiles": [
        "apps/backend/src/api/lms-class-recording/routes/playback.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-media.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Same provider failure/denial requirements",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-class-recording/controllers/playback.ts",
      "handler": "playback.getHomeworkVideo"
    },
    {
      "row": "43",
      "sourceDisposition": "backend: `api/questionset/routes/materialize.ts`",
      "method": "POST",
      "path": "/api/v1/lms/question_sets/materialize",
      "specPath": "/v1/lms/question_sets/materialize",
      "operationId": "lms/materialize-question-set",
      "functionId": "function.practice.practice",
      "functionAPI": "function.practice.practice.api.04",
      "role": [
        "Student"
      ],
      "scope": {
        "resource": "question-set",
        "kind": "create",
        "student": "materialize-owned-attempt",
        "tutor": null
      },
      "scopeRequirement": "Owned submitted attempt; derive subject-level; server wrong answers",
      "projection": "question-set",
      "request": {
        "name": "LmsMaterializeQuestionSetRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "attemptId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                }
              },
              "required": [
                "attemptId"
              ]
            }
          }
        }
      },
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsMaterializeQuestionSetResponse",
        "projection": "question-set",
        "fields": [
          "documentId",
          "name",
          "subjectLevel",
          "items"
        ],
        "branchRules": "Owned submitted attempt; derive subject-level; server wrong answers"
      },
      "security": "idamboxKeycloakBearer",
      "ownerPlan": "04-11",
      "routeFiles": [
        "apps/backend/src/api/lms-question-set/routes/practice.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-practice.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Retry/concurrent set/item uniqueness and no foreign owner",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-question-set/controllers/practice.ts",
      "handler": "practice.materializeQuestionSet"
    },
    {
      "row": "44",
      "sourceDisposition": "`strapi/available-campuses`",
      "method": "GET",
      "path": "/api/v1/lms/public/campuses",
      "specPath": "/v1/lms/public/campuses",
      "operationId": "lms/list-public-campuses",
      "functionId": null,
      "functionAPI": null,
      "role": [
        "public"
      ],
      "scope": {
        "resource": "public-selection",
        "kind": "collection"
      },
      "scopeRequirement": "Enabled app; selection labels/ids only; rate limited",
      "projection": "selection labels and documentIds only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "page": {
            "type": "integer",
            "minimum": 1,
            "default": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 25
          }
        }
      },
      "response": {
        "name": "LmsListPublicCampusesResponse",
        "projection": "selection labels and documentIds only",
        "fields": [
          "documentId",
          "name"
        ],
        "branchRules": "Enabled app; selection labels/ids only; rate limited"
      },
      "security": "public security: []",
      "ownerPlan": "04-13",
      "routeFiles": [
        "apps/backend/src/api/lms-campus/routes/public-selection.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-public.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Anonymous allowed, disabled refused, no private data",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-campus/controllers/public-selection.ts",
      "handler": "public-selection.listPublicCampuses"
    },
    {
      "row": "45",
      "sourceDisposition": "`strapi/available-classes`",
      "method": "GET",
      "path": "/api/v1/lms/public/classes",
      "specPath": "/v1/lms/public/classes",
      "operationId": "lms/list-public-classes",
      "functionId": null,
      "functionAPI": null,
      "role": [
        "public"
      ],
      "scope": {
        "resource": "public-selection",
        "kind": "collection"
      },
      "scopeRequirement": "Enabled app; selectable class/campus summaries only; rate limited",
      "projection": "selection labels and documentIds only",
      "request": null,
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "campus": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "response": {
        "name": "LmsListPublicClassesResponse",
        "projection": "selection labels and documentIds only",
        "fields": [
          "documentId",
          "className",
          "campus"
        ],
        "branchRules": "Enabled app; selectable class/campus summaries only; rate limited"
      },
      "security": "public security: []",
      "ownerPlan": "04-13",
      "routeFiles": [
        "apps/backend/src/api/lms-campus/routes/public-selection.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-public.integration.test.ts",
        "apps/backend/tests/lms-domain-model.unit.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Reject raw filters; no roster/link/contact/assessment",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-campus/controllers/public-selection.ts",
      "handler": "public-selection.listPublicClasses"
    },
    {
      "row": "46",
      "sourceDisposition": "`strapi/enrolment`, register/enrol forms",
      "method": "POST",
      "path": "/api/v1/lms/enrolments",
      "specPath": "/v1/lms/enrolments",
      "operationId": "lms/create-enrolment",
      "functionId": null,
      "functionAPI": null,
      "role": [
        "public"
      ],
      "scope": {
        "resource": "enrolment",
        "kind": "create"
      },
      "scopeRequirement": "Bounded pending lead; supported stored fields; shared limiter",
      "projection": "generic identical accepted/duplicate acknowledgment",
      "request": {
        "name": "LmsCreateEnrolmentRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "firstName": {
                  "type": "string",
                  "maxLength": 120
                },
                "lastName": {
                  "type": "string",
                  "maxLength": 120
                },
                "contactEmail": {
                  "type": "string",
                  "format": "email",
                  "maxLength": 254
                },
                "contactPhone": {
                  "type": "string",
                  "maxLength": 40
                },
                "guardianName": {
                  "type": "string",
                  "maxLength": 120
                },
                "guardianEmail": {
                  "type": "string",
                  "format": "email",
                  "maxLength": 254
                },
                "guardianPhone": {
                  "type": "string",
                  "maxLength": 40
                },
                "campus": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                }
              },
              "required": [
                "firstName",
                "lastName",
                "contactEmail",
                "campus"
              ]
            }
          }
        }
      },
      "parameters": {},
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsCreateEnrolmentResponse",
        "projection": "generic identical accepted/duplicate acknowledgment",
        "fields": {
          "accepted": true
        },
        "branchRules": "Bounded pending lead; supported stored fields; shared limiter"
      },
      "security": "public security: []",
      "ownerPlan": "04-14",
      "routeFiles": [
        "apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-enrolment.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Generic accepted/duplicate result, no identity/provider write",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts",
      "handler": "public-enrolment.createEnrolment"
    },
    {
      "row": "47",
      "sourceDisposition": "New admin action using approval service",
      "method": "POST",
      "path": "/lms/enrolments/{enrolmentId}/approve",
      "specPath": null,
      "operationId": "lms/admin-approve-enrolment",
      "functionId": null,
      "functionAPI": null,
      "role": [
        "admin"
      ],
      "scope": {
        "resource": "enrolment",
        "kind": "action"
      },
      "scopeRequirement": "Separate RBAC; serialized existing pending lead",
      "projection": "authorized admin approval result; no raw contact/token/credential",
      "request": {
        "name": "LmsAdminApproveEnrolmentRequest",
        "schema": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "properties": {},
              "required": []
            }
          }
        }
      },
      "parameters": {
        "enrolmentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      "query": {
        "type": "object",
        "additionalProperties": false,
        "properties": {}
      },
      "response": {
        "name": "LmsAdminApproveEnrolmentResponse",
        "projection": "authorized admin approval result; no raw contact/token/credential",
        "fields": [
          "documentId",
          "enrolmentStatus",
          "provisionedUser.documentId"
        ],
        "branchRules": "Separate RBAC; serialized existing pending lead"
      },
      "security": "admin session + admin::lms.enrolment.approve",
      "ownerPlan": "04-15",
      "routeFiles": [
        "apps/backend/src/lms/enrolment/admin-routes.ts"
      ],
      "httpTests": [
        "apps/backend/tests/lms-endpoints-approval.integration.test.ts",
        "apps/backend/tests/lms-authorization-matrix.integration.test.ts"
      ],
      "testDisposition": "Deny Student/Tutor bearer, unauthorized admin; idempotence, rollback and remote-email conflict",
      "servedStatus": "proposed; not served by preparation",
      "errors": [
        400,
        401,
        403,
        404,
        409,
        429,
        503
      ],
      "controllerFile": "apps/backend/src/lms/enrolment/approve.ts",
      "handler": "directApprovalHandler"
    }
  ],
  "sourceHandlers": [
    {
      "path": "apps/web/src/app/api/auth/[...all]/route.ts",
      "rows": [],
      "disposition": "removed; existing identity sign-in boundary, no LMS auth route",
      "sha256": "362aab28efac00915d7556c52ca536bf9ff2e0f39f830e7bd7823d883cb4c32f"
    },
    {
      "path": "apps/web/src/app/api/image-grant/refresh/route.ts",
      "rows": [
        "10"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "5ae6301261e378e2c59b233c404c6d82915e92529c70b09ebef65a3d79738368"
    },
    {
      "path": "apps/web/src/app/api/image-proxy/route.ts",
      "rows": [
        "10"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "008ca3b980cbba85a2cd4553cce2a7528dee6fb2f8788d5f2384a10e8ebf6db3"
    },
    {
      "path": "apps/web/src/app/api/me/route.ts",
      "rows": [
        "01"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "33e56f6bfbe64e6a8d5ecc47e8c3c86c50f30d9e061e51b03bc1516d596ee821"
    },
    {
      "path": "apps/web/src/app/api/pdf-proxy/route.ts",
      "rows": [
        "10"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "acb6d7b41bdf3918c4fd0987673a328bca07587bb976b53255322e47a17423b3"
    },
    {
      "path": "apps/web/src/app/api/strapi/announcements/[documentId]/route.ts",
      "rows": [
        "07"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "4569b29fa18169f25fe498c0b0949f5617105b379700d03cee59f4f9881d60c7"
    },
    {
      "path": "apps/web/src/app/api/strapi/announcements/route.ts",
      "rows": [
        "06"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "6142bb04c6b7d13d3dbdb8a5e8d7094111d5171a8fe190005245f1c03d38095e"
    },
    {
      "path": "apps/web/src/app/api/strapi/available-campuses/route.ts",
      "rows": [
        "44"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "a8b20f3897ed9c6bbb8dca40eb4319ba0160834c639590e94d58ef88bf2e36d9"
    },
    {
      "path": "apps/web/src/app/api/strapi/available-classes/route.ts",
      "rows": [
        "45"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "f016f70bd854be6ceda075b79f4d552a172bb581705b4772e84faca4036222d1"
    },
    {
      "path": "apps/web/src/app/api/strapi/classes/[documentId]/route.ts",
      "rows": [
        "05"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "cdb4db170ea042a8318697bdcfc807199ea642b0b87a6e6cbf5f23ef55b35af4"
    },
    {
      "path": "apps/web/src/app/api/strapi/classes/route.ts",
      "rows": [
        "04"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "2faed8fcffa645887e9eb164ec40d23c4a12017e96872dfe6d2445fc9d793ed7"
    },
    {
      "path": "apps/web/src/app/api/strapi/enrolment/route.ts",
      "rows": [
        "46"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "2b42040303b3b9cda5f05a6d8e2d4b601b597dd5b90fcedef74d1fa6fafe502d"
    },
    {
      "path": "apps/web/src/app/api/strapi/kp-mastery/route.ts",
      "rows": [
        "27"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "1fe1fd2bd529253ec449a8bfdfc9381e23ab6a3e0b862afb6677a49cff5f1104"
    },
    {
      "path": "apps/web/src/app/api/strapi/lmsuser/me/route.ts",
      "rows": [
        "01",
        "02",
        "03"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "e6e823d4e086f8ccee443ddbd286f9fadc2db607a8e11f429d555b92394e2f00"
    },
    {
      "path": "apps/web/src/app/api/strapi/materials/[documentId]/route.ts",
      "rows": [
        "09"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "415c334f7842727b14cc56cd26dbf1e49c7fdb99f7157bd53ca05151863b883e"
    },
    {
      "path": "apps/web/src/app/api/strapi/materials/route.ts",
      "rows": [
        "08"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "e4f8e0a6ad7792661306cc3c6be62e86f7a3196a9e901318784c1c2bfdc4eae5"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/attempt/route.ts",
      "rows": [
        "21"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "915571b638425a40224bc740935c3c561f73d7f4989ef3085dd1e3973568f307"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/kp-cohort/route.ts",
      "rows": [
        "38"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "d536bc3aab00de9afb167de6005d83063d4c52d50ce8c84ce0b9267cfaf05b9e"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/preview/route.ts",
      "rows": [
        "36"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "018fcd5f5bc0d42c675561644cd962f444436a7ad4650d1b4738f0a1e5329086"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/result/route.ts",
      "rows": [
        "23"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "9afd70457b7c7c349d10df761cfee1cd92ce94c74ad5c3262964721c3fb6db90"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/score-stats/route.ts",
      "rows": [
        "37"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "dc0170961abdb179f5da807be7dde8a5f58b7123aa211b7170efc9dbfd64e83f"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/start/route.ts",
      "rows": [
        "20"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "d7b40a55cdf13650aed3132ae3c195afba844d1f94da74b964658248fd3c1df8"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/[documentId]/submit/route.ts",
      "rows": [
        "22"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "60612d662cc5f050a26280d924efe43fad4411167454e0cfb50bfa6183595757"
    },
    {
      "path": "apps/web/src/app/api/strapi/online-tests/route.ts",
      "rows": [
        "19"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "19577c6d4b54dfacf4967a1eb4bc2fea88dd2a8286bfc5825bd428452b67d407"
    },
    {
      "path": "apps/web/src/app/api/strapi/question-sets/by-subject/[subjectId]/practice/route.ts",
      "rows": [
        "25"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "5de52a41eaf2a75b80e85337abaf178c3bd6f7821488f16dcdb5bd95bfadb023"
    },
    {
      "path": "apps/web/src/app/api/strapi/question-sets/by-subject/[subjectId]/practice-submit/route.ts",
      "rows": [
        "26"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "c302692208d517b643283a025a5712de7e1606d95ff7dfc918e0cad3a1f06d97"
    },
    {
      "path": "apps/web/src/app/api/strapi/question-sets/route.ts",
      "rows": [
        "24"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "b96c7e073e0d944f21bcb03140128fa61b127a68be0c9f9d103437b815423ea6"
    },
    {
      "path": "apps/web/src/app/api/strapi/score-trend/route.ts",
      "rows": [
        "28"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "4f3390429f5d7117ea3e8f7d002965d5c8c96a61501617b3edc9f98dc62e002e"
    },
    {
      "path": "apps/web/src/app/api/strapi/subject-level-score-stats/route.ts",
      "rows": [
        "29"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "afdd6c1e38cec0657aafc40758cf94ce5eb8375f442bce7d1f1c29d3e08dbdbe"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework/[documentId]/route.ts",
      "rows": [
        "12"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "b8219323fe2bff5e2857740a41d62f401dce7d346bd6d98479849374b9a5c8d7"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework/route.ts",
      "rows": [
        "11"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "1938e21779d6a8310dfcb1328360b31aa03e43c7f9f99738b0018976aa997668"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-feed/route.ts",
      "rows": [
        "13"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "c68205955b5be4c4e10df747dcf58ac9f02d9f7936fd301e774494fe08140e76"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/generate-ai/route.ts",
      "rows": [
        "32"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "22676969e60adb2c06e1489c256a752fae998a6063378cb3bf24f36925520812"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/reset/route.ts",
      "rows": [
        "34"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "363778eb48378cc7f02f39367071cff6374ec3e43efe2ffab92902301ca53d6d"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-submissions/[submissionId]/route.ts",
      "rows": [
        "15",
        "18"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "50458bd332b99a544cb83c1b1b8e5f7fd678b0487a43eb677f064860d8310543"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-submissions/counts/route.ts",
      "rows": [
        "30"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "9d23785a1ebd9c459debc60ddd77e8f67205b51572e803054ecc1991549beb84"
    },
    {
      "path": "apps/web/src/app/api/strapi/writing-homework-submissions/route.ts",
      "rows": [
        "14",
        "17"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "cace0556f1e23d9786e6a214b9624f7f66b949c28ec923dc18d160795a62adfb"
    },
    {
      "path": "apps/web/src/app/api/video-proxy/route.ts",
      "rows": [
        "10",
        "41",
        "42"
      ],
      "disposition": "replaced by reviewed Strapi operation(s); source handler not copied",
      "sha256": "2c51709ab41939f65399e7464e69484be0d45d3c93f75721bcb928045ea1824b"
    }
  ],
  "schemas": {
    "LmsLearnerProfileSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "contactPhone": {
          "type": "string"
        },
        "guardianName": {
          "type": "string"
        },
        "guardianEmail": {
          "type": "string"
        },
        "guardianPhone": {
          "type": "string"
        },
        "gender": {
          "type": "string",
          "enum": [
            "MALE",
            "FEMALE",
            "NON_BINARY",
            "PREFER_NOT_TO_SAY"
          ]
        },
        "dateOfBirth": {
          "type": "string",
          "format": "date"
        },
        "homeAddress": {
          "type": "string"
        },
        "daySchool": {
          "type": "string"
        },
        "daySchoolLevel": {
          "type": "string",
          "enum": [
            "Y1",
            "Y2",
            "Y3",
            "Y4",
            "Y5",
            "Y6",
            "Y7",
            "Y8",
            "Y9",
            "Y10",
            "Y11",
            "Y12"
          ]
        },
        "points": {
          "type": "integer"
        },
        "enrolmentSource": {
          "type": "string",
          "enum": [
            "ENROL",
            "MANUAL"
          ]
        },
        "campus": {
          "$ref": "#/components/schemas/LmsCampusSafe"
        }
      }
    },
    "LmsGetProfileResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "contactPhone": {
              "type": "string"
            },
            "guardianName": {
              "type": "string"
            },
            "guardianEmail": {
              "type": "string"
            },
            "guardianPhone": {
              "type": "string"
            },
            "gender": {
              "type": "string",
              "enum": [
                "MALE",
                "FEMALE",
                "NON_BINARY",
                "PREFER_NOT_TO_SAY"
              ]
            },
            "dateOfBirth": {
              "type": "string",
              "format": "date"
            },
            "homeAddress": {
              "type": "string"
            },
            "daySchool": {
              "type": "string"
            },
            "daySchoolLevel": {
              "type": "string",
              "enum": [
                "Y1",
                "Y2",
                "Y3",
                "Y4",
                "Y5",
                "Y6",
                "Y7",
                "Y8",
                "Y9",
                "Y10",
                "Y11",
                "Y12"
              ]
            },
            "points": {
              "type": "integer"
            },
            "enrolmentSource": {
              "type": "string",
              "enum": [
                "ENROL",
                "MANUAL"
              ]
            },
            "campus": {
              "$ref": "#/components/schemas/LmsCampusSafe"
            }
          }
        }
      }
    },
    "LmsUpdateProfileRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "contactPhone": {
              "type": "string",
              "maxLength": 120
            },
            "guardianName": {
              "type": "string",
              "maxLength": 120
            },
            "guardianEmail": {
              "type": "string",
              "maxLength": 254
            },
            "guardianPhone": {
              "type": "string",
              "maxLength": 120
            },
            "gender": {
              "enum": [
                "MALE",
                "FEMALE",
                "NON_BINARY",
                "PREFER_NOT_TO_SAY"
              ]
            },
            "dateOfBirth": {
              "type": "string",
              "format": "date"
            },
            "homeAddress": {
              "type": "string",
              "maxLength": 1000
            },
            "daySchool": {
              "type": "string",
              "maxLength": 120
            },
            "daySchoolLevel": {
              "enum": [
                "Y1",
                "Y2",
                "Y3",
                "Y4",
                "Y5",
                "Y6",
                "Y7",
                "Y8",
                "Y9",
                "Y10",
                "Y11",
                "Y12"
              ]
            }
          },
          "required": []
        }
      }
    },
    "LmsUpdateProfileResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "contactPhone": {
              "type": "string"
            },
            "guardianName": {
              "type": "string"
            },
            "guardianEmail": {
              "type": "string"
            },
            "guardianPhone": {
              "type": "string"
            },
            "gender": {
              "type": "string",
              "enum": [
                "MALE",
                "FEMALE",
                "NON_BINARY",
                "PREFER_NOT_TO_SAY"
              ]
            },
            "dateOfBirth": {
              "type": "string",
              "format": "date"
            },
            "homeAddress": {
              "type": "string"
            },
            "daySchool": {
              "type": "string"
            },
            "daySchoolLevel": {
              "type": "string",
              "enum": [
                "Y1",
                "Y2",
                "Y3",
                "Y4",
                "Y5",
                "Y6",
                "Y7",
                "Y8",
                "Y9",
                "Y10",
                "Y11",
                "Y12"
              ]
            },
            "points": {
              "type": "integer"
            },
            "enrolmentSource": {
              "type": "string",
              "enum": [
                "ENROL",
                "MANUAL"
              ]
            },
            "campus": {
              "$ref": "#/components/schemas/LmsCampusSafe"
            }
          }
        }
      }
    },
    "LmsClassSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "students": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsPersonSafe"
          }
        },
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "className": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "classDayTime": {
          "type": "string"
        },
        "zoomLink": {
          "type": "string"
        },
        "coverImage": {
          "$ref": "#/components/schemas/LmsFileSafe"
        },
        "subjectLevel": {
          "$ref": "#/components/schemas/LmsSubjectLevelSafe"
        },
        "academicPeriod": {
          "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
        },
        "modules": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsModuleSafe"
          }
        }
      }
    },
    "LmsListClassesResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "students": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsPersonSafe"
                }
              },
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "className": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "classDayTime": {
                "type": "string"
              },
              "zoomLink": {
                "type": "string"
              },
              "coverImage": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "subjectLevel": {
                "$ref": "#/components/schemas/LmsSubjectLevelSafe"
              },
              "academicPeriod": {
                "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
              },
              "modules": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsModuleSafe"
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetClassResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "students": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsPersonSafe"
              }
            },
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "className": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "classDayTime": {
              "type": "string"
            },
            "zoomLink": {
              "type": "string"
            },
            "coverImage": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "academicPeriod": {
              "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
            },
            "modules": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsModuleSafe"
              }
            }
          }
        }
      }
    },
    "LmsAnnouncementSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "body": {
          "type": "string"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "targetAudience": {
          "type": "string",
          "enum": [
            "STUDENTS",
            "TUTORS",
            "ALL"
          ]
        },
        "image": {
          "$ref": "#/components/schemas/LmsFileSafe"
        }
      }
    },
    "LmsListAnnouncementsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "body": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "targetAudience": {
                "type": "string",
                "enum": [
                  "STUDENTS",
                  "TUTORS",
                  "ALL"
                ]
              },
              "image": {
                "$ref": "#/components/schemas/LmsFileSafe"
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetAnnouncementResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "body": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "targetAudience": {
              "type": "string",
              "enum": [
                "STUDENTS",
                "TUTORS",
                "ALL"
              ]
            },
            "image": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      }
    },
    "LmsMaterialSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "pdf": {
          "$ref": "#/components/schemas/LmsFileSafe"
        }
      }
    },
    "LmsListMaterialsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "pdf": {
                "$ref": "#/components/schemas/LmsFileSafe"
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetMaterialResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "pdf": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      }
    },
    "LmsWritingHomeworkSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "writingType": {
          "type": "string"
        },
        "promptText": {
          "type": "string"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "dueDate": {
          "type": "string",
          "format": "date-time"
        },
        "promptImage": {
          "$ref": "#/components/schemas/LmsFileSafe"
        },
        "criteria": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsCriterionSafe"
          }
        },
        "submissions": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          }
        }
      }
    },
    "LmsListWritingHomeworksResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "writingType": {
                "type": "string"
              },
              "promptText": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "dueDate": {
                "type": "string",
                "format": "date-time"
              },
              "promptImage": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "criteria": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsCriterionSafe"
                }
              },
              "submissions": {
                "type": "array",
                "items": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                    },
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                    }
                  ]
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetWritingHomeworkResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "writingType": {
              "type": "string"
            },
            "promptText": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "dueDate": {
              "type": "string",
              "format": "date-time"
            },
            "promptImage": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "criteria": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsCriterionSafe"
              }
            },
            "submissions": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                  },
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                  }
                ]
              }
            }
          }
        }
      }
    },
    "LmsGetWritingHomeworkFeedResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "writingType": {
                "type": "string"
              },
              "promptText": {
                "type": "string"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "dueDate": {
                "type": "string",
                "format": "date-time"
              },
              "promptImage": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "criteria": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsCriterionSafe"
                }
              },
              "submissions": {
                "type": "array",
                "items": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                    },
                    {
                      "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                    }
                  ]
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsCreateWritingSubmissionRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "homeworkId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "submissionText": {
              "type": "string",
              "maxLength": 100000
            }
          },
          "required": [
            "homeworkId"
          ]
        }
      }
    },
    "LmsWritingSubmissionSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "submissionText": {
          "type": "string"
        },
        "submissionStatus": {
          "type": "string",
          "enum": [
            "DRAFT",
            "SUBMITTED"
          ]
        },
        "submittedAt": {
          "type": "string",
          "format": "date-time"
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "writingHomework": {
          "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
        }
      }
    },
    "LmsCreateWritingSubmissionResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            }
          ]
        }
      }
    },
    "LmsUpdateWritingSubmissionRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "submissionText": {
              "type": "string",
              "maxLength": 100000
            }
          },
          "required": [
            "submissionText"
          ]
        }
      }
    },
    "LmsUpdateWritingSubmissionResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            }
          ]
        }
      }
    },
    "LmsSubmitWritingSubmissionRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {},
          "required": []
        }
      }
    },
    "LmsSubmitWritingSubmissionResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            }
          ]
        }
      }
    },
    "LmsListWritingSubmissionsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
              },
              {
                "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
              }
            ]
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetWritingSubmissionResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
            }
          ]
        }
      }
    },
    "LmsOnlineTestSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "testType": {
          "type": "string",
          "enum": [
            "MODULE",
            "ENTRANCE"
          ]
        },
        "deliveryMode": {
          "type": "string",
          "enum": [
            "ONLINE",
            "OFFLINE"
          ]
        },
        "durationSeconds": {
          "type": "integer"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "dueDate": {
          "type": "string",
          "format": "date-time"
        },
        "passages": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
          }
        },
        "questions": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
          }
        }
      }
    },
    "LmsListOnlineTestsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "testType": {
                "type": "string",
                "enum": [
                  "MODULE",
                  "ENTRANCE"
                ]
              },
              "deliveryMode": {
                "type": "string",
                "enum": [
                  "ONLINE",
                  "OFFLINE"
                ]
              },
              "durationSeconds": {
                "type": "integer"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "dueDate": {
                "type": "string",
                "format": "date-time"
              },
              "passages": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
                }
              },
              "questions": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsStartOnlineTestAttemptRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {},
          "required": []
        }
      }
    },
    "LmsOnlineTestAttemptSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "attemptStatus": {
          "type": "string",
          "enum": [
            "IN_PROGRESS",
            "SUBMITTED"
          ]
        },
        "startedAt": {
          "type": "string",
          "format": "date-time"
        },
        "elapsedSeconds": {
          "type": "integer"
        },
        "answers": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
          }
        }
      }
    },
    "LmsStartOnlineTestAttemptResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "attemptStatus": {
              "type": "string",
              "enum": [
                "IN_PROGRESS",
                "SUBMITTED"
              ]
            },
            "startedAt": {
              "type": "string",
              "format": "date-time"
            },
            "elapsedSeconds": {
              "type": "integer"
            },
            "answers": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
              }
            }
          }
        }
      }
    },
    "LmsSaveOnlineTestAttemptRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "answers": {
              "type": "array",
              "maxItems": 1000,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "questionId",
                  "selectedOptionIndices"
                ],
                "properties": {
                  "questionId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "selectedOptionIndices": {
                    "type": "array",
                    "uniqueItems": true,
                    "items": {
                      "type": "integer",
                      "minimum": 0
                    }
                  }
                }
              }
            }
          },
          "required": [
            "answers"
          ]
        }
      }
    },
    "LmsSaveOnlineTestAttemptResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "attemptStatus": {
              "type": "string",
              "enum": [
                "IN_PROGRESS",
                "SUBMITTED"
              ]
            },
            "startedAt": {
              "type": "string",
              "format": "date-time"
            },
            "elapsedSeconds": {
              "type": "integer"
            },
            "answers": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
              }
            }
          }
        }
      }
    },
    "LmsSubmitOnlineTestAttemptRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "answers": {
              "type": "array",
              "maxItems": 1000,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "questionId",
                  "selectedOptionIndices"
                ],
                "properties": {
                  "questionId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "selectedOptionIndices": {
                    "type": "array",
                    "uniqueItems": true,
                    "items": {
                      "type": "integer",
                      "minimum": 0
                    }
                  }
                }
              }
            }
          },
          "required": []
        }
      }
    },
    "LmsSubmitOnlineTestAttemptResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "$ref": "#/components/schemas/LmsOnlineTestAttemptSubmittedSafe"
        }
      }
    },
    "LmsGetOnlineTestResultResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "$ref": "#/components/schemas/LmsOnlineTestAttemptSubmittedSafe"
        }
      }
    },
    "LmsQuestionSetSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "subjectLevel": {
          "$ref": "#/components/schemas/LmsSubjectLevelSafe"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
          }
        }
      }
    },
    "LmsListQuestionSetsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              },
              "subjectLevel": {
                "$ref": "#/components/schemas/LmsSubjectLevelSafe"
              },
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetPracticeResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              },
              "subjectLevel": {
                "$ref": "#/components/schemas/LmsSubjectLevelSafe"
              },
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsCreatePracticeAttemptRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "requestId": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128,
              "pattern": "^[A-Za-z0-9_-]+$"
            },
            "questionSetId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "itemId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "questionId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "selectedOptionIndices": {
              "type": "array",
              "uniqueItems": true,
              "items": {
                "type": "integer",
                "minimum": 0
              }
            }
          },
          "required": [
            "requestId",
            "questionSetId",
            "itemId",
            "questionId",
            "selectedOptionIndices"
          ]
        }
      }
    },
    "LmsQuestionAttemptSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "isCorrect": {
          "type": "boolean"
        },
        "attemptedAt": {
          "type": "string",
          "format": "date-time"
        },
        "selectedOptionIndices": {
          "type": "array",
          "uniqueItems": true,
          "items": {
            "type": "integer",
            "minimum": 0
          }
        },
        "selectedOptionTexts": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    },
    "LmsCreatePracticeAttemptResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "isCorrect": {
              "type": "boolean"
            },
            "attemptedAt": {
              "type": "string",
              "format": "date-time"
            },
            "selectedOptionIndices": {
              "type": "array",
              "uniqueItems": true,
              "items": {
                "type": "integer",
                "minimum": 0
              }
            },
            "selectedOptionTexts": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        }
      }
    },
    "LmsGetMasteryResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "mastery": {
                "type": [
                  "number",
                  "null"
                ]
              },
              "knowledgePointId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "correct": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      }
    },
    "LmsGetScoreTrendResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "date": {
                "type": "string"
              },
              "score": {
                "type": [
                  "number",
                  "null"
                ]
              },
              "totalPoints": {
                "type": [
                  "number",
                  "null"
                ]
              }
            }
          }
        }
      }
    },
    "LmsGetSubjectLevelStatsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "subjectId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "levelId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "count": {
              "type": "integer",
              "minimum": 0
            },
            "meanScore": {
              "type": [
                "number",
                "null"
              ]
            }
          }
        }
      }
    },
    "LmsGetWritingSubmissionCountsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "submitted": {
              "type": "integer",
              "minimum": 0
            },
            "unreleased": {
              "type": "integer",
              "minimum": 0
            },
            "released": {
              "type": "integer",
              "minimum": 0
            }
          }
        }
      }
    },
    "LmsUpdateWritingMarkingRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "expectedUpdatedAt": {
              "type": "string",
              "format": "date-time"
            },
            "tutorFeedback": {
              "type": "string",
              "maxLength": 100000
            },
            "tutorCorrection": {
              "type": "string",
              "maxLength": 100000
            },
            "tutorRubric": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "criterionId",
                  "points"
                ],
                "properties": {
                  "criterionId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "points": {
                    "type": "number",
                    "minimum": 0
                  }
                }
              }
            },
            "finalScore": {
              "type": "number",
              "minimum": 0
            }
          },
          "required": [
            "expectedUpdatedAt"
          ]
        }
      }
    },
    "LmsUpdateWritingMarkingResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
            }
          ]
        }
      }
    },
    "LmsRequestWritingFeedbackRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {},
          "required": []
        }
      }
    },
    "LmsRequestWritingFeedbackResponse": {
      "$ref": "#/components/schemas/LmsError"
    },
    "LmsGetLatestWritingFeedbackResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "status": {
                  "type": "string"
                },
                "createdAt": {
                  "type": "string"
                },
                "completedAt": {
                  "type": "string"
                }
              }
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "LmsResetWritingSubmissionRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "expectedUpdatedAt": {
              "type": "string",
              "format": "date-time"
            }
          },
          "required": [
            "expectedUpdatedAt"
          ]
        }
      }
    },
    "LmsResetWritingSubmissionResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
            }
          ]
        }
      }
    },
    "LmsPublishWritingMarkRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "expectedUpdatedAt": {
              "type": "string",
              "format": "date-time"
            }
          },
          "required": [
            "expectedUpdatedAt"
          ]
        }
      }
    },
    "LmsPublishWritingMarkResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
            }
          ]
        }
      }
    },
    "LmsPreviewOnlineTestResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "$ref": "#/components/schemas/LmsOnlineTestTutorPreviewSafe"
        }
      }
    },
    "LmsGetTestScoreStatsResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "count": {
                "type": "integer",
                "minimum": 0
              },
              "meanScore": {
                "type": [
                  "number",
                  "null"
                ]
              },
              "minScore": {
                "type": [
                  "number",
                  "null"
                ]
              },
              "maxScore": {
                "type": [
                  "number",
                  "null"
                ]
              }
            }
          }
        }
      }
    },
    "LmsGetTestKpCohortResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "knowledgePointId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "correct": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              },
              "mastery": {
                "type": [
                  "number",
                  "null"
                ]
              }
            }
          }
        }
      }
    },
    "LmsModuleSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "moduleType": {
          "type": "string",
          "enum": [
            "LESSON",
            "TEST"
          ]
        },
        "assessmentType": {
          "type": "string",
          "enum": [
            "PRACTICE",
            "TERM",
            "MOCK"
          ]
        },
        "orderIndex": {
          "type": "integer"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "materials": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsMaterialSafe"
          }
        },
        "classRecordings": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsClassRecordingSafe"
          }
        },
        "homeworkVideos": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
          }
        },
        "writingHomeworks": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
          }
        },
        "onlineTests": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestSafe"
          }
        }
      }
    },
    "LmsListModulesResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "description": {
                "type": "string"
              },
              "moduleType": {
                "type": "string",
                "enum": [
                  "LESSON",
                  "TEST"
                ]
              },
              "assessmentType": {
                "type": "string",
                "enum": [
                  "PRACTICE",
                  "TERM",
                  "MOCK"
                ]
              },
              "orderIndex": {
                "type": "integer"
              },
              "startDate": {
                "type": "string",
                "format": "date-time"
              },
              "endDate": {
                "type": "string",
                "format": "date-time"
              },
              "materials": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsMaterialSafe"
                }
              },
              "classRecordings": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsClassRecordingSafe"
                }
              },
              "homeworkVideos": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
                }
              },
              "writingHomeworks": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
                }
              },
              "onlineTests": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/LmsOnlineTestSafe"
                }
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsGetModuleResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "moduleType": {
              "type": "string",
              "enum": [
                "LESSON",
                "TEST"
              ]
            },
            "assessmentType": {
              "type": "string",
              "enum": [
                "PRACTICE",
                "TERM",
                "MOCK"
              ]
            },
            "orderIndex": {
              "type": "integer"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "materials": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsMaterialSafe"
              }
            },
            "classRecordings": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsClassRecordingSafe"
              }
            },
            "homeworkVideos": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
              }
            },
            "writingHomeworks": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
              }
            },
            "onlineTests": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestSafe"
              }
            }
          }
        }
      }
    },
    "LmsClassRecordingSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "videoDuration": {
          "type": "integer"
        },
        "uploadDate": {
          "type": "string",
          "format": "date-time"
        },
        "uploadStatus": {
          "type": "string",
          "enum": [
            "PENDING",
            "UPLOADING",
            "READY",
            "FAILED"
          ]
        },
        "playbackUrl": {
          "type": "string",
          "format": "uri-reference"
        },
        "videoThumbnailUrl": {
          "type": "string",
          "format": "uri-reference"
        }
      }
    },
    "LmsGetClassRecordingResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "videoDuration": {
              "type": "integer"
            },
            "uploadDate": {
              "type": "string",
              "format": "date-time"
            },
            "uploadStatus": {
              "type": "string",
              "enum": [
                "PENDING",
                "UPLOADING",
                "READY",
                "FAILED"
              ]
            },
            "playbackUrl": {
              "type": "string",
              "format": "uri-reference"
            },
            "videoThumbnailUrl": {
              "type": "string",
              "format": "uri-reference"
            }
          }
        }
      }
    },
    "LmsHomeworkVideoSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "videoDuration": {
          "type": "integer"
        },
        "uploadDate": {
          "type": "string",
          "format": "date-time"
        },
        "uploadStatus": {
          "type": "string",
          "enum": [
            "PENDING",
            "UPLOADING",
            "READY",
            "FAILED"
          ]
        },
        "playbackUrl": {
          "type": "string",
          "format": "uri-reference"
        },
        "videoThumbnailUrl": {
          "type": "string",
          "format": "uri-reference"
        }
      }
    },
    "LmsGetHomeworkVideoResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "videoDuration": {
              "type": "integer"
            },
            "uploadDate": {
              "type": "string",
              "format": "date-time"
            },
            "uploadStatus": {
              "type": "string",
              "enum": [
                "PENDING",
                "UPLOADING",
                "READY",
                "FAILED"
              ]
            },
            "playbackUrl": {
              "type": "string",
              "format": "uri-reference"
            },
            "videoThumbnailUrl": {
              "type": "string",
              "format": "uri-reference"
            }
          }
        }
      }
    },
    "LmsMaterializeQuestionSetRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "attemptId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          },
          "required": [
            "attemptId"
          ]
        }
      }
    },
    "LmsMaterializeQuestionSetResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "name": {
              "type": "string"
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
              }
            }
          }
        }
      }
    },
    "LmsListPublicCampusesResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsListPublicClassesResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "className": {
                "type": "string"
              },
              "campus": {
                "type": "string"
              }
            }
          }
        },
        "meta": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "pagination": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "page": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageSize": {
                  "type": "integer",
                  "minimum": 0
                },
                "pageCount": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "page",
                "pageSize",
                "pageCount",
                "total"
              ]
            }
          }
        }
      }
    },
    "LmsCreateEnrolmentRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "firstName": {
              "type": "string",
              "maxLength": 120
            },
            "lastName": {
              "type": "string",
              "maxLength": 120
            },
            "contactEmail": {
              "type": "string",
              "format": "email",
              "maxLength": 254
            },
            "contactPhone": {
              "type": "string",
              "maxLength": 40
            },
            "guardianName": {
              "type": "string",
              "maxLength": 120
            },
            "guardianEmail": {
              "type": "string",
              "format": "email",
              "maxLength": 254
            },
            "guardianPhone": {
              "type": "string",
              "maxLength": 40
            },
            "campus": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          },
          "required": [
            "firstName",
            "lastName",
            "contactEmail",
            "campus"
          ]
        }
      }
    },
    "LmsCreateEnrolmentResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "accepted"
      ],
      "properties": {
        "accepted": {
          "const": true
        }
      }
    },
    "LmsAdminApproveEnrolmentRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {},
          "required": []
        }
      }
    },
    "LmsAdminApproveEnrolmentResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "data"
      ],
      "properties": {
        "data": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "enrolmentStatus": {
              "type": "string"
            },
            "provisionedUser.documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "provisionedUser": {
              "$ref": "#/components/schemas/LmsPersonSafe"
            }
          }
        }
      }
    },
    "LmsPersonSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "displayName": {
          "type": "string"
        }
      }
    },
    "LmsFileSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "mime": {
          "type": "string"
        },
        "size": {
          "type": "number"
        },
        "downloadUrl": {
          "type": "string",
          "format": "uri-reference"
        }
      }
    },
    "LmsCriterionTierSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "points": {
          "type": "number"
        },
        "description": {
          "type": "string"
        }
      }
    },
    "LmsSubjectLevelSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "displayName": {
          "type": "string"
        },
        "subject": {
          "$ref": "#/components/schemas/LmsSubjectSafe"
        },
        "level": {
          "$ref": "#/components/schemas/LmsLevelSafe"
        }
      }
    },
    "LmsSubjectSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "displayOrder": {
          "type": "integer"
        }
      }
    },
    "LmsLevelSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "value": {
          "type": "integer"
        }
      }
    },
    "LmsCampusSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        }
      }
    },
    "LmsAcademicPeriodSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "year": {
          "type": "integer"
        },
        "periodType": {
          "type": "string"
        },
        "sequence": {
          "type": "integer"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "LmsOnlineTestQuestionSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "body": {
          "type": "string"
        },
        "points": {
          "type": "number"
        },
        "answerMode": {
          "enum": [
            "SINGLE",
            "MULTIPLE"
          ]
        },
        "order": {
          "type": "integer"
        },
        "images": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        },
        "passage": {
          "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
        },
        "options": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "text": {
                "type": "string"
              },
              "image": {
                "$ref": "#/components/schemas/LmsFileSafe"
              }
            }
          }
        }
      }
    },
    "LmsOnlineTestPassageSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "body": {
          "type": "string"
        },
        "images": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        }
      }
    },
    "LmsOnlineTestAnswerSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "selectedOptionIndices": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0
          }
        },
        "selectedOptionTexts": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "question": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        }
      }
    },
    "LmsQuestionSetItemSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "order": {
          "type": "integer"
        },
        "addedAt": {
          "type": "string",
          "format": "date-time"
        },
        "resolvedAt": {
          "type": [
            "string",
            "null"
          ],
          "format": "date-time"
        },
        "masteryStreak": {
          "type": "integer"
        },
        "nextReviewAt": {
          "type": [
            "string",
            "null"
          ],
          "format": "date-time"
        },
        "question": {
          "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
        }
      }
    },
    "LmsCriterionSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "name": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "tiers": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsCriterionTierSafe"
          }
        }
      }
    },
    "LmsWritingSubmissionReleasedSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "submissionText": {
          "type": "string"
        },
        "submissionStatus": {
          "type": "string",
          "enum": [
            "DRAFT",
            "SUBMITTED"
          ]
        },
        "submittedAt": {
          "type": "string",
          "format": "date-time"
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "writingHomework": {
          "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
        },
        "tutorFeedback": {
          "type": [
            "string",
            "null"
          ]
        },
        "tutorCorrection": {
          "type": [
            "string",
            "null"
          ]
        },
        "markedAt": {
          "type": [
            "string",
            "null"
          ]
        },
        "tutorRubric": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "criterionId",
              "points"
            ],
            "properties": {
              "criterionId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "points": {
                "type": "number",
                "minimum": 0
              }
            }
          }
        },
        "finalScore": {
          "type": [
            "number",
            "null"
          ]
        },
        "releasedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "LmsWritingSubmissionTutorSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "student": {
          "$ref": "#/components/schemas/LmsPersonSafe"
        },
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "submissionText": {
          "type": "string"
        },
        "submissionStatus": {
          "type": "string",
          "enum": [
            "DRAFT",
            "SUBMITTED"
          ]
        },
        "submittedAt": {
          "type": "string",
          "format": "date-time"
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "writingHomework": {
          "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
        },
        "tutorFeedback": {
          "type": [
            "string",
            "null"
          ]
        },
        "tutorCorrection": {
          "type": [
            "string",
            "null"
          ]
        },
        "markedAt": {
          "type": [
            "string",
            "null"
          ]
        },
        "tutorRubric": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "criterionId",
              "points"
            ],
            "properties": {
              "criterionId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "points": {
                "type": "number",
                "minimum": 0
              }
            }
          }
        },
        "finalScore": {
          "type": [
            "number",
            "null"
          ]
        },
        "releasedAt": {
          "type": "string",
          "format": "date-time"
        },
        "aiDraftFeedback": {
          "type": [
            "string",
            "null"
          ]
        },
        "aiDraftCorrection": {
          "type": [
            "string",
            "null"
          ]
        },
        "aiRequestedAt": {
          "type": [
            "string",
            "null"
          ]
        },
        "aiDraftRubric": {
          "type": [
            "array",
            "null"
          ],
          "items": {
            "type": "object"
          }
        },
        "published": {
          "type": "boolean"
        }
      }
    },
    "LmsOnlineTestQuestionSubmittedSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "body": {
          "type": "string"
        },
        "points": {
          "type": "number"
        },
        "answerMode": {
          "enum": [
            "SINGLE",
            "MULTIPLE"
          ]
        },
        "order": {
          "type": "integer"
        },
        "images": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        },
        "passage": {
          "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
        },
        "options": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "text": {
                "type": "string"
              },
              "image": {
                "$ref": "#/components/schemas/LmsFileSafe"
              },
              "isCorrect": {
                "type": "boolean"
              }
            }
          }
        },
        "explanation": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "LmsOnlineTestAnswerSubmittedSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "selectedOptionIndices": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0
          }
        },
        "selectedOptionTexts": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "question": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            }
          }
        },
        "isCorrect": {
          "type": "boolean"
        },
        "pointsAwarded": {
          "type": "number"
        },
        "correctOptionIndices": {
          "type": "array",
          "items": {
            "type": "integer"
          }
        },
        "correctOptionTexts": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    },
    "LmsOnlineTestAttemptSubmittedSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "attemptStatus": {
          "type": "string",
          "enum": [
            "IN_PROGRESS",
            "SUBMITTED"
          ]
        },
        "startedAt": {
          "type": "string",
          "format": "date-time"
        },
        "elapsedSeconds": {
          "type": "integer"
        },
        "answers": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestAnswerSubmittedSafe"
          }
        },
        "score": {
          "type": "number"
        },
        "submittedAt": {
          "type": "string",
          "format": "date-time"
        },
        "analysis": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "questionId": {
                "type": "string"
              },
              "selectedOptionIndices": {
                "type": "array",
                "items": {
                  "type": "integer"
                }
              },
              "correctOptionIndices": {
                "type": "array",
                "items": {
                  "type": "integer"
                }
              },
              "pointsAwarded": {
                "type": "number"
              },
              "isCorrect": {
                "type": "boolean"
              },
              "explanation": {
                "type": [
                  "string",
                  "null"
                ]
              },
              "knowledgePoints": {
                "type": "array",
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "properties": {
                    "documentId": {
                      "type": "string"
                    },
                    "code": {
                      "type": "string"
                    },
                    "title": {
                      "type": "string"
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "LmsError": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "data": {
          "type": "null"
        },
        "error": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "status": {
              "type": "integer"
            },
            "name": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "details": {
              "type": "object"
            }
          },
          "required": [
            "status",
            "name",
            "message"
          ]
        }
      },
      "required": [
        "data",
        "error"
      ]
    },
    "LmsOnlineTestTutorPreviewSafe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "documentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "title": {
          "type": "string"
        },
        "testType": {
          "type": "string",
          "enum": [
            "MODULE",
            "ENTRANCE"
          ]
        },
        "deliveryMode": {
          "type": "string",
          "enum": [
            "ONLINE",
            "OFFLINE"
          ]
        },
        "durationSeconds": {
          "type": "integer"
        },
        "startDate": {
          "type": "string",
          "format": "date-time"
        },
        "endDate": {
          "type": "string",
          "format": "date-time"
        },
        "dueDate": {
          "type": "string",
          "format": "date-time"
        },
        "passages": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
          }
        },
        "questions": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/LmsOnlineTestQuestionSubmittedSafe"
          }
        }
      }
    }
  }
}
```


## Source capability dispositions outside the retained routes


| Source capability | Disposition | Proof required |
|---|---|---|
| Source auth handlers, username/password/reset/email verification | Existing Keycloak/web-auth boundary; no LMS auth route | No copied BFF/static service credential |
| Source feedback worker/provider execution | Later marking phase; request route has explicit unavailable prerequisite | Matrix still proves admission and scope before unavailable |
| Source attempt reset/retakes | Deferred; no retained v1 retake route | Generic CRUD/reset aliases remain closed |
| Source event-capture endpoints | Server-side append-only events inside retained operations | No human arbitrary audit-write route |
| Exam-link issue/send/redeem | Phase 8 | No token issue/redemption contract introduced here |
| Test authoring, DOCX/OMR import, assignment UI | Phase 8 admin extensions | No Student/Tutor authoring FunctionAPI or admin application role |
| Source immediate account creation on public form | Replaced with pending lead and separate approval | Public duplicate/identity side-effect assertions |
| Source marketing pages and impersonation | Dropped by fixed decisions | No recreated endpoints |
| Historical storage refresh grants | Replaced by parent-authorized namespaced file delivery | No permanent public URL or source grant credential |


Public immediate account creation is replaced by a pending lead and admin approval. No source authentication/static-service credentials, event-write API, attempt retake/reset, token issue/redeem, authoring/import extension, impersonation or marketing route is admitted by this batch. The 38 physical source handlers above are complete read-only inspected paths; backend service rows are capabilities rather than fabricated extra physical handler counts.
