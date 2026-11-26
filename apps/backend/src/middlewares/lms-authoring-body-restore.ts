import type { Core } from "@strapi/strapi";
import { AUTHORING_BODY, type AuthoringBodyState } from "./lms-authoring-body";

type BodyParser = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<BodyParser>[0];

/** Runs after strapi::body: restores the authoring body global::lms-authoring-body parsed, and the original request. */
export default function authoringBodyRestore() {
  return async (ctx: Context, next: () => Promise<unknown>): Promise<void> => {
    const parsed = (ctx.state as AuthoringBodyState)[AUTHORING_BODY];
    if (parsed) {
      ctx.request.body = parsed.body;
      ctx.req = parsed.req;
      ctx.request.req = parsed.req;
    }
    await next();
  };
}
