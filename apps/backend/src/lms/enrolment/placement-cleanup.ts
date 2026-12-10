import type { Core } from "@strapi/strapi";
import type { AdminActor } from "../audit/admin-context";
import type { LmsRow } from "../model/rules";
import { revokeEnrolmentPlacement } from "../exam/token-service";

/** 21-15 consumes this concrete row-bound cleanup; no learner-wide token search or work deletion. */
export async function cleanupEnrolmentPlacement(host: Core.Strapi, actor: AdminActor, lead: LmsRow): Promise<boolean> {
  const assignment = lead.placementAssignment as LmsRow | null;
  if (!assignment) return false;
  if (!host.db.inTransaction()) throw new Error("LMS_PLACEMENT_CLEANUP_TRANSACTION_REQUIRED");
  return revokeEnrolmentPlacement(host, actor, lead.documentId, assignment.documentId);
}
