import { PUBLIC_FORMS } from "../bootstrap/request-bodies";
import { lowerJsonLimit, routePath } from "../platform/http-body/request-body";

/** Bounds the public LMS forms before the shared parser sees any bytes. */
export default function publicBody() {
  return lowerJsonLimit({ bytes: PUBLIC_FORMS.bytes, applies: (ctx) => ctx.method === "POST" && PUBLIC_FORMS.paths.has(routePath(ctx.path)) });
}
