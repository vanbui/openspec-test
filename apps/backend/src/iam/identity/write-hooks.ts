import type { Core } from "@strapi/strapi";

/**
 * What a product adds to the identity write path, which imports no product (docs/adr/0013). LMS registers all three at
 * startup (lms/register.ts). A write that meets no registration is refused, so a missing one never skips a check.
 */
export type IdentityWriteHooks = Readonly<{
  /**
   * Runs a Document Service write to a user, inside the identity lock and transaction. It is apart from the next one so
   * that the write-discipline check can follow the user table into the product's own code.
   */
  aroundUserWrite: <T>(strapi: Core.Strapi, documentId: string | undefined, work: () => Promise<T>, data: Record<string, unknown>) => Promise<T>;
  /** The same for a write to another identity table (`uid`) that may change who holds a Role. */
  aroundRoleWrite: <T>(strapi: Core.Strapi, uid: string, documentId: string | undefined, work: () => Promise<T>, data: Record<string, unknown>) => Promise<T>;
  /** The one user create that an enrolment approval authorises, taken from its locked lead. */
  takeEnrolmentUserCreate: (strapi: Core.Strapi) => Promise<Readonly<Record<string, unknown>>>;
}>;

const registered = new WeakMap<object, IdentityWriteHooks>();

export function registerIdentityWriteHooks(strapi: Core.Strapi, hooks: IdentityWriteHooks): void {
  if (registered.has(strapi)) throw new Error("IAM_IDENTITY_WRITE_HOOKS_DUPLICATE");
  registered.set(strapi, hooks);
}

export function identityWriteHooks(strapi: Core.Strapi): IdentityWriteHooks {
  const hooks = registered.get(strapi);
  if (!hooks) throw new Error("IAM_IDENTITY_WRITE_HOOKS_MISSING");
  return hooks;
}
