import type { Core } from '@strapi/strapi';

import { SHARED_BODY } from '../src/platform/http-body/shared-body';
import { CORS_ALLOWED_ORIGINS_VARIABLE, parseCorsAllowedOrigins } from '../src/utils/cors-allowed-origins';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Middlewares => [
  'global::scim-request-logger',
  'global::lms-admin-cache',
  'strapi::errors',
  'global::scim-boundary',
  'strapi::security',
  {
    name: 'strapi::cors',
    config: {
      // R-08-11: Strapi's default echoes any origin with credentials, the admin panel's access-token
      // route included. No browser needs cross-origin access here, so only the origins listed in
      // CSRM_CORS_ALLOWED_ORIGINS are granted, and by default that list is empty. An empty list
      // (never an undefined one, which Strapi reads as a wildcard) grants no origin.
      origin: parseCorsAllowedOrigins(env(CORS_ALLOWED_ORIGINS_VARIABLE, '')),
    },
  },
  'strapi::query',
  // The body middlewares run in this order around strapi::body (ADR 0015). Their limits are in
  // src/bootstrap/request-bodies.ts.
  // Platform D-11: refuses an upload on a path that takes no file, or over its route's limit, before any parser reads it.
  'global::multipart-boundary',
  'global::lms-public-body',
  // B-WR-05: authoring saves up to 4 MiB; every other request keeps strapi::body unchanged.
  'global::lms-import-body',
  'global::lms-authoring-body',
  // Quick task 261119-cxl (D-02): with LMS on, an admin Media Library video upload may carry up to
  // 500 MiB; every other request keeps strapi::body and its limits unchanged.
  'global::lms-video-upload-body',
  {
    name: 'strapi::body',
    config: SHARED_BODY,
  },
  'global::lms-authoring-body-restore',
  // D-11, D-25: removes every multipart part's temporary file after every request, refused callers included.
  'global::csrm-multipart-cleanup',
  'strapi::session',
  'strapi::favicon',
  'strapi::public',
];

export default config;
