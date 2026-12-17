import type { Core } from "@strapi/strapi";
import { UPLOAD_ROUTES } from "../bootstrap/request-bodies";
import { uploadBoundary } from "../platform/http-body/uploads";

/** Refuses an upload on a path that takes no file, or over its route's limit, before any parser reads it. */
export default function multipartBoundary(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  return uploadBoundary(strapi, UPLOAD_ROUTES);
}
