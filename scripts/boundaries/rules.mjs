/*
 * The repository's import rules, for dependency-cruiser (docs/adr/0013-backend-import-direction.md).
 * scripts/boundaries/check.mjs runs them. Paths are relative to the repository root.
 */

const BACKEND = '^apps/backend/src';
const TESTS = '\\.(?:test|spec)\\.[cm]?[jt]sx?$';

/** The modules of a web application that may call Strapi: its transport and the feature services built on it. */
const CSRM_CALLERS = '^apps/csrm/src/(?:lib/(?:api|auth|capabilities)/|features/.+-service\\.ts$)';
const LMS_CALLERS = '^apps/lms/src/(?:lib/(?:api|auth)/|features/.+[-/]service\\.ts$)';
const TRANSPORT = '^(?:packages/strapi-client/|apps/csrm/src/lib/api/transport/|apps/lms/src/lib/api/(?:server|public)-client\\.ts$)';

export const rules = [
  {
    name: 'platform-imports-no-higher-layer',
    comment: 'platform/ is the lowest layer but utils/ (ADR 0013). Let the higher layer register what platform/ needs.',
    from: { path: `${BACKEND}/platform/` },
    to: { path: `${BACKEND}/(?!(?:platform|utils)/)` },
  },
  {
    name: 'utils-imports-no-backend-code',
    comment: 'utils/ is a base every layer may import, so it imports nothing else from the backend (ADR 0013, E5).',
    from: { path: `${BACKEND}/utils/` },
    to: { path: `${BACKEND}/(?!utils/)` },
  },
  {
    name: 'identity-imports-only-platform',
    comment: 'iam/ and keycloak/ form the identity layer and import only platform/ and utils/ (ADR 0013).',
    from: { path: `${BACKEND}/(?:iam|keycloak)/` },
    to: { path: `${BACKEND}/(?!(?:platform|utils|iam|keycloak)/)` },
  },
  {
    name: 'csrm-imports-no-higher-code',
    comment: 'csrm/ imports platform/, utils/ and identity. api/csrm-* calls into csrm/, never the other way (ADR 0013).',
    from: { path: `${BACKEND}/csrm/` },
    to: { path: `${BACKEND}/(?!(?:platform|utils|iam|keycloak|csrm)/)` },
  },
  {
    name: 'lms-imports-no-higher-code',
    comment: 'lms/ imports platform/, utils/ and identity, never CSRM or api/ (ADR 0013).',
    from: { path: `${BACKEND}/lms/` },
    to: { path: `${BACKEND}/(?!(?:platform|utils|iam|keycloak|lms)/)` },
  },
  {
    name: 'content-types-stay-in-their-product',
    comment: 'The content types of one product never import the other product.',
    from: { path: `${BACKEND}/api/(csrm|lms)-` },
    to: { path: `${BACKEND}/(?:(?:csrm|lms)/|api/(?:csrm|lms)-)`, pathNot: `${BACKEND}/(?:$1/|api/$1-)` },
  },
  {
    name: 'applications-import-no-application',
    comment: 'Share code through packages/*.',
    from: { path: '^apps/([^/]+)/' },
    to: { path: '^apps/', pathNot: '^apps/$1/' },
  },
  {
    name: 'packages-import-no-application',
    comment: 'A package is used by applications and knows none.',
    from: { path: '^packages/' },
    to: { path: '^apps/' },
  },
  {
    name: 'csrm-web-calls-strapi-through-services',
    comment: 'Only a feature service or the session code calls the transport. Importing one of its types is fine.',
    from: { path: '^apps/csrm/(?:src|app)/', pathNot: [CSRM_CALLERS, TESTS] },
    to: { path: TRANSPORT, dependencyTypesNot: ['type-only'] },
  },
  {
    name: 'lms-web-calls-strapi-through-services',
    comment: 'Only a feature service or the session code calls the transport. Importing one of its types is fine.',
    from: { path: '^apps/lms/src/', pathNot: [LMS_CALLERS, TESTS] },
    to: { path: TRANSPORT, dependencyTypesNot: ['type-only'] },
  },
  {
    name: 'generated-client-stays-in-the-data-layer',
    comment: 'The generated API types are read by the transport and by feature schemas and services, not by screens.',
    from: { path: '^apps/(?:csrm|lms)/(?:src|app)/.*\\.tsx$', pathNot: TESTS },
    to: { path: '^apps/(?:csrm|lms)/src/lib/api/generated/' },
  },
  {
    name: 'no-cycles',
    comment: 'Two modules that need each other are one module, or need a third.',
    from: {},
    to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } },
  },
].map((rule) => ({ severity: 'error', ...rule }));
