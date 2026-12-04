/*
 * Who may review a decision now (Phase 20 D-17): an eligible person, active and never the Agent role or a registered
 * source service. The decision review act and the reminder run read it alike, so the run reminds exactly the reviewer
 * the act would admit (20-review BT-07; record 2: the reviewer is D-17's).
 */
import { isRegisteredSourceServiceUser } from "../../iam/identity/source-principal";
import { isEligiblePerson } from "../people/eligible-person";

const USER_UID = "api::idambox-user.idambox-user";

type UserDocuments = { findOne: (query: Record<string, unknown>) => Promise<Record<string, unknown> | null> };

/** Whether the IdamBox User `documentId` may review a decision now. */
export async function eligibleReviewer(strapi: unknown, documentId: string): Promise<boolean> {
  if (await isRegisteredSourceServiceUser(strapi as never, documentId)) return false;
  const user = await (strapi as { documents: (uid: string) => UserDocuments }).documents(USER_UID)
    .findOne({ documentId, fields: ["documentId", "accountStatus"], populate: { roles: { fields: ["name"] } } });
  return Boolean(user) && isEligiblePerson({ accountStatus: user?.accountStatus, roles: Array.isArray(user?.roles) ? user?.roles as { name?: unknown }[] : null });
}

/** eligibleReviewer for each of a risk's possible reviewers (its risk owner and executive approver), read once each. */
export async function eligibleReviewers(strapi: unknown, documentIds: ReadonlyArray<string | null>): Promise<(documentId: string) => boolean> {
  const eligible = new Map<string, boolean>();
  for (const id of documentIds) {
    if (typeof id === "string" && !eligible.has(id)) eligible.set(id, await eligibleReviewer(strapi, id));
  }
  return (documentId) => eligible.get(documentId) === true;
}
