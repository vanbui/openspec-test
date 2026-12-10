import type { Core, UID } from "@strapi/strapi";
import { LmsDomainError, type LmsRow } from "./rules";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";

export const ENROLMENT_LIFECYCLE_FIELDS = Object.freeze(["lifecycleStatus", "lmsClass", "academicPeriod", "subjectLevel",
  "predecessor", "lifecycleChangedAt", "waitlistedAt", "closedAt", "decisionReason", "trialSession", "trialOutcome", "placementAssignment", "pendingContacts"]);
const approved = ["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED", "WITHDRAWN", "TRANSFERRED"];
const refuse = (message: string): never => { throw new LmsDomainError("LMS_ENROLMENT_TRANSITION_FORBIDDEN", message); };

/** Null lifecycle remains representable for historical rows; no schema default rewrites their meaning. */
export function assertDecisionLifecycle(decision: unknown, lifecycle: unknown): void {
  if (!["PENDING", "APPROVED", "REJECTED"].includes(String(decision))) refuse("Unknown enrolment decision.");
  if (lifecycle == null) return;
  if (!(decision === "PENDING" && lifecycle === "APPLICANT") && !(decision === "REJECTED" && lifecycle === "REJECTED")
    && !(decision === "APPROVED" && approved.includes(String(lifecycle)))) refuse("Decision and lifecycle disagree.");
}

export function assertUnmanagedLifecycle(data: Record<string, unknown>, applicant = false): void {
  if (ENROLMENT_LIFECYCLE_FIELDS.some(field => field in data && !(applicant && field === "lifecycleStatus" && data[field] === "APPLICANT"))) {
    refuse("Lifecycle fields require a trusted enrolment workflow.");
  }
}

/** Shared validation for trusted lifecycle writes, including upgrade evidence. Does not confer write authority. */
export async function assertEnrolmentAssociations(host: Core.Strapi, row: LmsRow, previous: LmsRow | null): Promise<void> {
  assertDecisionLifecycle(row.enrolmentStatus, row.lifecycleStatus);
  const ref = (value: unknown) => persistedRelationIds(value)[0];
  const predecessor = ref(row.predecessor);
  if (previous && predecessor !== ref(previous.predecessor)) refuse("Predecessor is immutable.");
  const seen = new Set([row.documentId]);
  let next = predecessor;
  while (next) {
    if (seen.has(next)) refuse("Predecessor cycle.");
    seen.add(next);
    const source = await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: next }, populate: ["predecessor", "provisionedUser"] }) as LmsRow | null;
    if (!source) return refuse("Predecessor does not exist.");
    if (ref(row.provisionedUser) && ref(source.provisionedUser) !== ref(row.provisionedUser)) refuse("Successor must retain the verified learner.");
    next = ref(source.predecessor);
  }
  if (row.lifecycleStatus == null) return;
  const lifecycle = String(row.lifecycleStatus);
  if (approved.includes(lifecycle) && (!ref(row.provisionedUser) || !ref(row.campus) || !ref(row.subjectLevel) || !ref(row.academicPeriod))) refuse("Approved lifecycle needs learner, campus, subject-level and period.");
  if (["WITHDRAWN", "TRANSFERRED"].includes(lifecycle) && !row.closedAt) refuse("Closed lifecycle needs closedAt.");
  if (["ENROLLED", "TRANSFERRED"].includes(lifecycle) && !ref(row.lmsClass)) refuse("Placed lifecycle needs a class.");
  if (ref(row.lmsClass) && !["ENROLLED", "TRANSFERRED", "WITHDRAWN"].includes(lifecycle)) refuse("This lifecycle cannot retain a class.");
  for (const [field, uid] of [["lmsClass", "api::lms-class.lms-class"], ["trialSession", "api::lms-session.lms-session"]]) {
    const id = ref(row[field]);
    if (!id) { if (field === "trialSession" && lifecycle === "TRIAL") refuse("TRIAL needs a session."); continue; }
    const target = await host.db.query(uid as UID.ContentType).findOne({ where: { documentId: id }, populate: field === "trialSession"
      ? { lmsClass: { populate: ["academicPeriod", "subjectLevel", "campus"] }, campus: true } : ["academicPeriod", "subjectLevel", "campus"] }) as LmsRow | null;
    const placement = field === "trialSession" ? target?.lmsClass as LmsRow | null : target;
    // A completed/cancelled booking is historical evidence even if staff later move the session.
    if (field === "trialSession" && lifecycle !== "TRIAL" && row.trialOutcome != null) {
      if (!target) refuse("Trial evidence must retain its session.");
      continue;
    }
    if (!target || !placement || ["academicPeriod", "subjectLevel"].some(key => ref(placement[key]) !== ref(row[key]))
      || ref(target.campus) !== ref(row.campus)) refuse("Placement associations disagree.");
  }
  if (row.trialOutcome != null && !["ATTENDED", "NO_SHOW", "CANCELLED"].includes(String(row.trialOutcome))) refuse("Unknown trial outcome.");
  if (lifecycle === "ENROLLED" && ref(row.trialSession) && row.trialOutcome == null) refuse("Trial completion is required before placement.");
  const assignment = ref(row.placementAssignment);
  if (lifecycle === "PLACEMENT" && !assignment) refuse("PLACEMENT needs an assignment.");
  if (assignment) {
    const target = await host.db.query("api::lms-online-test-assignment.lms-online-test-assignment").findOne({ where: { documentId: assignment }, populate: { enrolment: true, student: true, onlineTest: { populate: ["subjectLevel"] } } }) as LmsRow | null;
    const test = target?.onlineTest as LmsRow | null;
    if (!target || ref(target.enrolment) !== row.documentId || target.purpose !== "PLACEMENT" || ref(target.student) !== ref(row.provisionedUser)
      || test?.testType !== "ENTRANCE" || test.deliveryMode !== "ONLINE" || ref(test.subjectLevel) !== ref(row.subjectLevel)) refuse("Placement assignment disagrees with the enrolment.");
  }
  if (row.pendingContacts != null && (!Array.isArray(row.pendingContacts) || row.pendingContacts.length > 50)) refuse("Contact backlog is invalid.");
}

export function effectiveEnrolmentRow(current: LmsRow, data: Record<string, unknown>): LmsRow {
  const row = { ...current, ...data };
  for (const field of ["lmsClass", "academicPeriod", "subjectLevel", "predecessor", "trialSession", "placementAssignment", "provisionedUser", "campus"]) {
    row[field] = effectiveRelationIds(persistedRelationIds(current[field]), data[field]).map(documentId => ({ documentId }));
  }
  return row;
}
