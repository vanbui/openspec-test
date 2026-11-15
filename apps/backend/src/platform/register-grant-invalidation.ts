import type { Core } from "@strapi/strapi";

import { grantCacheFor } from "./grant-cache";

/*
 * Grant cache invalidation (ADR 0007, P1-19). Any Role, Function, FunctionApi or Application write clears this
 * instance's cache (catalogue edits are rare and a full clear is cheap at this scale); an IdamBox User write evicts that
 * user. It runs after the write, and again when the outermost transaction commits, so a fill racing the write can never
 * keep the old grants. A failed write only evicts. Other nodes see ordinary edits within the 60 s TTL; a disable is
 * refused everywhere at once by the account check, not by invalidation.
 */

const CATALOGUE = new Set(["api::role.role", "api::function.function", "api::function-api.function-api", "api::application.application"]);
const USER = "api::idambox-user.idambox-user";
const READS = new Set(["findOne", "findFirst", "findMany", "count"]);

type TransactionHost = { db: { inTransaction: () => boolean; transaction: (work: (context: { onCommit: (callback: () => void) => void }) => Promise<unknown>) => Promise<unknown> } };

export function registerGrantInvalidation(strapi: Core.Strapi): void {
  const cache = grantCacheFor(strapi);
  strapi.documents.use(async (context, next) => {
    const catalogue = CATALOGUE.has(context.uid);
    if ((!catalogue && context.uid !== USER) || READS.has(context.action)) return next();
    const userDocumentId = (context.params as { documentId?: string }).documentId;
    const invalidate = () => {
      if (catalogue || !userDocumentId) cache.clear();
      else cache.evictUser(userDocumentId);
    };
    try {
      return await next();
    } finally {
      invalidate();
      const host = strapi as unknown as TransactionHost;
      if (host.db.inTransaction()) {
        await host.db.transaction(async ({ onCommit }) => { onCommit(invalidate); }).catch(() => undefined);
      }
    }
  });
}
