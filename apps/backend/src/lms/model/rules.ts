import type { Core, UID } from "@strapi/strapi";

export class LmsDomainError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "LmsDomainError";
  }
}

export const LMS_WRITE_ACTIONS = ["create", "update", "delete", "clone", "publish", "unpublish", "discardDraft"] as const;
export type LmsWriteAction = typeof LMS_WRITE_ACTIONS[number];
export type LmsRow = { id: number; documentId: string; [attribute: string]: unknown };
export type LmsRuleContext = {
  strapi: Core.Strapi;
  uid: string;
  action: string;
  params: { documentId?: string; data?: Record<string, unknown> };
};
export type LmsDocumentRule = {
  uid: string;
  actions: readonly LmsWriteAction[];
  check: (context: LmsRuleContext, current: LmsRow | null) => Promise<void>;
};

/** Load persisted relations for this write, never from a previous middleware invocation. */
export async function loadCurrentLmsRow(context: LmsRuleContext): Promise<LmsRow | null> {
  if (context.action === "create" || !context.params.documentId) return null;
  return context.strapi.db.query(context.uid as UID.ContentType).findOne({
    where: { documentId: context.params.documentId }, populate: true,
  }) as Promise<LmsRow | null>;
}
