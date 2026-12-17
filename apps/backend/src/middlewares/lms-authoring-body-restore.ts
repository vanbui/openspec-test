import { restoreParsedBody } from "../platform/http-body/request-body";

/** Gives the route a body that a middleware before strapi::body parsed: an authoring save, an import preview or a video. */
export default function authoringBodyRestore() {
  return restoreParsedBody();
}
