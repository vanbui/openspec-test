<!-- generated-by: gsd-doc-writer -->
# CSRM configuration

Paths are relative to the repository root. Copy `apps/backend/.env.example` to the ignored backend .env and `apps/csrm/.env.example` to the ignored web .env.local. Never commit actual credentials. Restart the relevant server after environment changes.

## Configuration files

| File | Purpose |
|---|---|
| `apps/backend/config/server.ts` | Bind address, port and application keys |
| `apps/backend/config/admin.ts` | Admin secrets and token salts |
| `apps/backend/config/database.ts` | Database connection, SSL and pool |
| `apps/backend/config/ai.ts` | AI operation settings |
| `apps/backend/config/plugins.ts` | Upload provider and plugin security |
| `apps/backend/config/middlewares.ts` | HTTP hardening and CORS |
| `apps/csrm/next.config.ts` | Security headers, upload limits and build directory |
| `turbo.json` | Task dependencies and outputs |
| `pnpm-workspace.yaml` | Workspace, overrides and allowed dependency builds |

## Web environment

| Variable | Required | Default | Description |
|---|---|---|---|
| `CSRM_API_BASE_URL` | API use | No transport default | Absolute HTTP(S) REST base ending in /api; no credentials, query or fragment |
| `CSRM_DEV_IDENTITY` | Fixture header | Example: true | Development identity handoff within runtime gates |
| `CSRM_AUTH_OIDC_ENABLED` | No | false/unset | OIDC replaces fixture sign-in |
| `AUTH_URL` | OIDC | None | Exact registered browser origin; HTTPS in production |
| `AUTH_SECRET` | OIDC | None | At least 32 characters |
| `AUTH_KEYCLOAK_ID`, `AUTH_KEYCLOAK_SECRET` | OIDC | None | Confidential client credentials |
| `AUTH_KEYCLOAK_ISSUER` | OIDC | None | Realm issuer; HTTPS in production |
| `CSRM_NEXT_DIST_DIR` | No | Normal Next build directory | Isolated output; selects tsconfig.e2e.json |

OIDC accepts only unset/empty/false or true flag values. Other values and incomplete OIDC settings fail startup. Fixture sign-in works under next dev; a production build permits it only in the attested E2E harness. Do not use test attestation settings in a deployment.

## Backend environment

| Variable | Required | Default | Description |
|---|---|---|---|
| `HOST`, `PORT` | No | 0.0.0.0, 1337 | Server bind |
| `APP_KEYS` | Yes | Example placeholders | Application keys |
| `ADMIN_JWT_SECRET`, `API_TOKEN_SALT`, `TRANSFER_TOKEN_SALT`, `JWT_SECRET`, `ENCRYPTION_KEY` | Supply secrets | Example placeholders | Admin/token/plugin/encryption configuration |
| `IDAMBOX_APP_CSRM_ENABLED` | No | false | Exactly `true` or `false`; gates CSRM routes, seeds, workers and grant loading. Replaces the retired `csrmAppIsEnabled`, which stops the boot if still set |
| `IDAMBOX_APP_LMS_ENABLED` | No | false | Exactly `true` or `false`; gates LMS routes, seeds, workers and grant loading |
| `IDAMBOX_SEED_CORE`, `IDAMBOX_SEED_CSRM` | No | Example: true | Local core and CSRM seed data |
| `CSRM_DEV_IDENTITY`, `CSRM_ENVIRONMENT` | Fixture identity | Example: true, development | Backend also requires NODE_ENV=development |
| `CSRM_DEV_API_TOKEN` | Test-only | Empty | Leave unset in ordinary development |
| `CSRM_CORS_ALLOWED_ORIGINS` | No | Empty | Exact trusted origins; CSRM server calls need none |
| `STRAPI_ADMIN_AUTO_OPEN` | No | true | Open admin browser at startup |

Application flags (`IDAMBOX_APP_<APP>_ENABLED`, `apps/backend/src/platform/application-config.ts`): a present but empty or malformed value stops the boot naming the variable, so a typo never enables an application. The retired `csrmAppIsEnabled`, if still set to any value, stops the boot with a message naming `IDAMBOX_APP_CSRM_ENABLED`, so an environment that only set the old name cannot silently turn CSRM off. `iam` has no flag and is always served. The flags gate behaviour only: every content type stays registered whatever they say, because Strapi drops the tables of a type that is no longer registered (`docs/adr/0007-app-scoped-grants-and-grant-cache.md`). Seed switches such as `IDAMBOX_SEED_LMS` stay separate.

### Database

`DATABASE_CLIENT` defaults to sqlite and `DATABASE_FILENAME` to .tmp/data.db under the backend. Configuration also has postgres and mysql branches, but their drivers are not declared in the backend package.

Those branches use `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME` and `DATABASE_PASSWORD`. Defaults are localhost, the engine's usual port, and strapi for name/user/password. PostgreSQL additionally supports `DATABASE_URL` and `DATABASE_SCHEMA` (public). Replace credential defaults before deployment. SSL uses `DATABASE_SSL` and the DATABASE_SSL_* settings in the config. Pool defaults are min 2/max 10 and connection timeout is 60000 ms.

### Keycloak

| Variable | Required | Default | Description |
|---|---|---|---|
| `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` | OIDC actor resolution | false | Verify caller token; ignore fixture header |
| `KEYCLOAK_ISSUER` | Verification | None | Realm issuer; absolute HTTP(S), no credentials/query/fragment, HTTPS in production; trailing slashes removed |
| `KEYCLOAK_TOKEN_CLIENT_IDS` | Multi-client verification | Unset | Comma-separated accepted client ids; takes precedence whenever present |
| `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS` | When client list is present | Unset | JSON object mapping every accepted client to `csrm` or `lms` |
| `KEYCLOAK_TOKEN_CLIENT_ID` | Legacy verification, when list is absent | None | Deprecated single-client configuration; binds only to `csrm` |
| `IDAMBOX_KEYCLOAK_PROVISIONING` | No | false | Mirror IdamBox User writes |
| `KEYCLOAK_BASE_URL`, `KEYCLOAK_REALM`, `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET` | Provisioning | None in validator | Admin service-account connection |
| `KEYCLOAK_REQUEST_TIMEOUT_MS` | No | 5000 | Per-request timeout |

Token verification is required for the web OIDC mode to resolve its actor in Strapi. Provisioning is optional; a failure blocks the user save. Production issuers require HTTPS. The example client secrets are local-only.

Verification off reads only `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION`; issuer, timeout and client settings are ignored. Committed defaults keep verification and LMS enablement off. To accept both clients, these are opt-in backend settings:

```env
KEYCLOAK_TOKEN_CLIENT_IDS=idambox-csrm,idambox-lms
KEYCLOAK_TOKEN_CLIENT_APPLICATIONS={"idambox-csrm":"csrm","idambox-lms":"lms"}
```

While verification is on, list entries are trimmed and must be unique, nonempty, 1–255 characters from `[A-Za-z0-9._-]`, with no inner whitespace. An explicitly empty list is invalid, not a fallback. The mapping must parse as a JSON plain object whose key set exactly equals the list, with string values `csrm` or `lms` only (`iam` and unknown slugs refused). Multiple clients may map to one human application; each client maps to one application. These settings do not configure service authentication or enable an application's routes.

If the legacy id is also present, its trimmed value must belong to the list, otherwise boot fails; membership emits a deprecation warning naming variables only. With the list absent, a mapping is invalid even if a legacy id exists. With both new settings absent, the required nonempty trimmed legacy id forms the single accepted client and binds to **csrm**, irrespective of its name; it does not receive the list's character validation. An LMS deployment must use the explicit list and mapping. Configuration errors stop startup and name variables without echoing values. A blank/unset JWKS timeout uses 5000 ms; any other timeout must be a positive integer.

`createApplicationAccessTokenVerifier` retains RS256, exact issuer, required expiry/nonempty subject, expiry/not-before with 5 s tolerance and `typ: Bearer`. `aud` must contain an accepted client; the verified `azp` must itself be accepted and present in `aud`. It returns `{ subject, clientId, application }` using the configured mapping, even for a multi-audience token. `createAccessTokenVerifier` retains its single-client signature and `Promise<string>` result.

Identity resolution filters by `externalSubject = sub` and active status, looks up at most two rows and requires exactly one active IdamBox User. Inactive rows sharing the subject do not count as ambiguity; two active matches fail closed. Only a successful match sets both `idamboxUser` and `idamboxClient`. The grant gate refuses an existing application binding that differs from the route, irrespective of held grants or caller-supplied query/header values. Unusable tokens or lookups leave identity unset and receive the ordinary 403; logs contain the error name only.

Both applications send only the user's access token as `Authorization: Bearer <token>`, authenticated by the explicitly selected `idambox-keycloak` content-API strategy. Verification on ignores the development headers; with it off, `x-csrm-dev-identity` binds to `csrm` and `x-lms-dev-identity` to `lms` ([record](../contract-gaps/lms-development-bridge.md)). The local realm provides `basic` and a separate audience mapper per confidential client, with CSRM on 3000 and LMS on 3001. See [Docker OIDC values](../../docker/README.md#oidc-values) for the local-only convention, callbacks and import setup, and [backend configuration](../../apps/backend/README.md#keycloak-access-token-verification) for details.

## AI settings

| Variable | Required | Default | Description |
|---|---|---|---|
| `CSRM_AI_PROVIDER` | No | deterministic | deterministic or openai-compatible |
| `CSRM_AI_PROVIDER_LABEL` | No | openai-compatible | Provider label |
| `CSRM_AI_STRUCTURED_OUTPUT` | No | true | Structured-output request; responses are always validated |
| `CSRM_AI_REQUEST_TIMEOUT_MS` | No | 60000 | Request bound |
| `CSRM_AI_REASONING_EFFORT` | No | Empty | Optional compatible-provider setting |
| `CSRM_AI_ASSESSMENT_BASE_URL`, `CSRM_AI_ASSESSMENT_MODEL` | Compatible provider | None | Assessment endpoint and model |
| `CSRM_AI_QUESTIONNAIRE_BASE_URL`, `CSRM_AI_QUESTIONNAIRE_MODEL` | Compatible provider | None | Questionnaire endpoint and model |
| `CSRM_AI_ASSESSMENT_API_KEY`, `CSRM_AI_QUESTIONNAIRE_API_KEY` | If endpoint needs keys | Empty | Operation-specific credentials |
| `CSRM_AI_ASSESSMENT_MAX_OUTPUT_TOKENS` | No | 8000 | Assessment output cap |
| `CSRM_AI_QUESTIONNAIRE_MAX_OUTPUT_TOKENS` | No | 16000 | Questionnaire output cap |
| `CSRM_AI_DATA_CLASSIFICATION_CEILING` | Outside development | Empty | Public, Internal, Restricted or Critical Infrastructure Sensitive |
| `CSRM_AI_COMPLETION_TRANSCRIPT_DIAGNOSTICS` | No | false | Development-only diagnostics |

Both NODE_ENV and CSRM_ENVIRONMENT must be development to allow an empty ceiling. Elsewhere generation is refused until it is set. Use the commented compatible-provider block in the backend example as a local reference. AI remains advisory and cannot release an assessment.

<!-- VERIFY: Confirm the deployed endpoint, available model, complete-context capacity and approved classification ceiling with the operator. -->

## Request attachments

| Variable | Required | Default | Description |
|---|---|---|---|
| `CSRM_ATTACHMENT_STORAGE` | Outside development to enable files | local in development | local or s3 |
| `CSRM_ATTACHMENT_LOCAL_DIR` | No for local | .tmp/attachments | Private directory outside public |
| `CSRM_ATTACHMENT_S3_BUCKET`, `CSRM_ATTACHMENT_S3_KMS_KEY_ID` | s3 | None | Bucket and SSE-KMS key |
| `CSRM_ATTACHMENT_S3_REGION` | No | ap-southeast-2 | Storage region |
| `CSRM_ATTACHMENT_S3_ENDPOINT` | No | AWS provider default | Compatible endpoint; HTTPS outside development |
| `CSRM_ATTACHMENT_SCANNER` | Outside development to enable files | development in development | development or clamav |
| `CSRM_CLAMAV_HOST`, `CSRM_CLAMAV_PORT` | clamav | None | Private TCP endpoint |
| `CSRM_CLAMAV_TIMEOUT_MS` | No | 60000 | Allowed range 1000–600000 ms |

Unset storage or scanner outside development disables attachments while the rest of CSRM runs. Invalid or incomplete selected settings stop startup. The development scanner is refused outside development. S3 credentials use the standard AWS provider chain.

[Backend README](../../apps/backend/README.md) records bucket, backup, IAM, scanner and proxy requirements.

<!-- VERIFY: Confirm the deployed private bucket, SSE-KMS policy, backups, ClamAV signatures and reverse-proxy limits; source configuration cannot prove deployed infrastructure. -->

## Minimal local configuration

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/csrm/.env.example apps/csrm/.env.local
pnpm dev
```

Create the Strapi token and replace the web placeholder as described in [Getting started](../guides/getting-started.md).
