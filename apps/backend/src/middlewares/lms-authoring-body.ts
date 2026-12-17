import { AUTHORING_SAVES } from "../bootstrap/request-bodies";
import { isApplicationEnabled } from "../platform/application-config";
import { higherJsonLimit, routePath } from "../platform/http-body/request-body";

/** Parses the save of an online test, with LMS on and an Authorization header. Any other request keeps the shared parser. */
export default function authoringBody() {
  return higherJsonLimit({ bytes: AUTHORING_SAVES.bytes, applies: (ctx) => isApplicationEnabled("lms")
    && AUTHORING_SAVES.methods.has(ctx.method) && AUTHORING_SAVES.path.test(routePath(ctx.path)) && Boolean(ctx.get("authorization")) });
}
