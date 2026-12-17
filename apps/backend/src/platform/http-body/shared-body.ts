/**
 * strapi::body, for every request that no rule in src/bootstrap/request-bodies.ts takes. Its JSON limit is the parser's own
 * 1 MiB. It has its own file because config/middlewares.ts reads it before the application loads.
 */
export const SHARED_BODY = {
  formLimit: "6mb",
  formidable: { maxFileSize: 52_428_800, maxTotalFileSize: 262_144_000 },
};
