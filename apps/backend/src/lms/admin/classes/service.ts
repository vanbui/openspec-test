import { validateOperationalTutors, writeOperationalTutors } from "../../model/tutor-authority";
import type { Core } from "@strapi/strapi";
import { requireAdminActor, assertNoSelfAdministration, type AdminActor } from "../../audit/admin-context";
import { requireAdminRequestMutation, runAdminRequest } from "../../audit/replay";
import { checkVersion, lockRecord, refuse } from "../../enrolment/lifecycle";
import { LMS_SCHEMAS, validateLmsValue, validateLmsInput } from "../../http/schemas";
import { effectiveRelationIds, persistedRelationIds } from "../../model/effective-relations";
import type { LmsRow } from "../../model/rules";
import { classTupleExists, assertClassReferencesMutable } from "../../model/class";
import { classProjection, classPopulate } from "./reads";
import { learnerUserIds } from "../people/reads";

export const CREATE_CLASS = "POST:/api/v1/lms/admin/classes";
export const UPDATE_CLASS = "PUT:/api/v1/lms/admin/classes/{classId}";
const CLASS = "api::lms-class.lms-class";
const REFERENCES = { campusId: ["campus", "api::lms-campus.lms-campus"], academicPeriodId: ["academicPeriod", "api::lms-academic-period.lms-academic-period"],
  subjectLevelId: ["subjectLevel", "api::lms-subject-level.lms-subject-level"] } as const;
const SCALARS = ["className", "description", "startDate", "endDate", "classDayTime", "zoomLink"] as const;
export type ClassInput = Partial<Record<typeof SCALARS[number] | keyof typeof REFERENCES, string>>;
export type ClassWriteInput = ClassInput & { requestId: string; expectedUpdatedAt?: string };

/** Pure ClassInput validation shared with imports, without request or write admission. */
export function validateClassInput(input: ClassInput): void {
  const definition = LMS_SCHEMAS.LmsAdminPortalCreateClassRequest.properties.data;
  const { requestId: _requestId, ...properties } = definition.properties;
  validateLmsValue({ type: "object", additionalProperties: false, properties,
    required: definition.required.filter(field => field !== "requestId") }, input, "class");
  if (!input.className?.trim()) return refuse(400, "EMPTY_CLASS", "Supply a class name.");
}

/** Internal persistence seam: requires the exact audited transaction, never grants relation/identity authority.
 * Check the resulting Tutor set before refusing unsupported internal relation input as defence in depth.
 * Existing self assignments are retained; no operational edit can add access to its actor.
 */
export async function writeOperationalClass(host: Core.Strapi, actor: AdminActor, id: string | undefined, body: Record<string, unknown>) {
  await requireAdminRequestMutation(host, actor);
  if (actor.operation !== (id ? UPDATE_CLASS : CREATE_CLASS)) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  if (id && !await lockRecord(host, CLASS, id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  const current = id ? await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["tutors", "campus", "academicPeriod", "subjectLevel"] }) : null;
  const before = persistedRelationIds(current?.tutors);
  const after = effectiveRelationIds(before, body.tutors);
  assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: after.filter(person => !before.includes(person)) });
  if ("tutors" in body) await validateOperationalTutors(host, actor, before, after);
  validateLmsInput(`lms/admin-${id ? "update" : "create"}-class`, { params: id ? { classId: id } : undefined, body: { data: body } });
  if (id && ![...SCALARS, ...Object.keys(REFERENCES)].some(key => key in body)) return refuse(400, "EMPTY_CLASS", "Supply at least one class field.");
  const data: Record<string, unknown> = {};
  for (const key of SCALARS) if (body[key] !== undefined) data[key] = body[key];
  for (const [key, [field, uid]] of Object.entries(REFERENCES)) {
    const refId = body[key] as string | undefined ?? (current?.[field] as LmsRow | null)?.documentId;
    if (!refId || !await lockRecord(host, uid, refId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    if (body[key] !== undefined) data[field] = body[key];
  }
  if (!id && await classTupleExists(host, data)) return refuse(409, "CLASS_DUPLICATE", "This class already exists.");
  if (current) data.updatedAt = new Date(Math.max(Date.now(), new Date(String(current.updatedAt)).getTime() + 1)).toISOString();
  try { await assertClassReferencesMutable(host, current, data); }
  catch (error) { if ((error as { code?: string }).code === "CLASS_REFERENCES_IMMUTABLE") return refuse(409, "CLASS_REFERENCES_IMMUTABLE", "An active class keeps its campus, period and subject level."); throw error; }
  return id ? host.documents(CLASS).update({ documentId: id, data } as never) : host.documents(CLASS).create({ data } as never);
}

export async function writeAdminClass(host: Core.Strapi, actor: AdminActor, id: string | undefined, body: ClassWriteInput) {
  const create = id === undefined;
  if (actor.operation !== (create ? CREATE_CLASS : UPDATE_CLASS)) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput(`lms/admin-${create ? "create" : "update"}-class`, { params: create ? undefined : { classId: id }, body: { data: body } });
  if (!create && ![...SCALARS, ...Object.keys(REFERENCES)].some(key => key in body)) return refuse(400, "EMPTY_CLASS", "Supply at least one class field.");
  let current: LmsRow | null = null;
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "class", documentId: id ?? null } }, {
    admit: async prior => {
      const target = id ?? (prior?.documentId as string | undefined);
      if (target) {
        if (!await lockRecord(host, CLASS, target)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
        current = await host.db.query(CLASS).findOne({ where: { documentId: target }, populate: classPopulate }) as LmsRow;
      }
      // Lock references in a fixed order; deciding reads are in the audited transaction.
      for (const [key, [relation, uid]] of Object.entries(REFERENCES)) {
        const storedId = (current?.[relation] as LmsRow | null)?.documentId;
        const refId = prior ? storedId : body[key as keyof ClassInput] ?? storedId;
        if (!refId || !await lockRecord(host, uid, refId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      }
    },
    checkVersion: async () => { if (!create) checkVersion(current!, body.expectedUpdatedAt!); },
    mutate: async () => {
      const row = await writeOperationalClass(host, actor, id, body);
      if (!row) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const summary = (value: LmsRow | null) => ({ className: value?.className ?? null, ...Object.fromEntries(Object.entries(REFERENCES).map(([key, [relation]]) => [key, (value?.[relation] as LmsRow | null)?.documentId ?? null])) });
      const after = await host.db.query(CLASS).findOne({ where: { documentId: row.documentId }, populate: classPopulate }) as LmsRow;
      return { outcome: { documentId: row.documentId }, event: { eventType: create ? "CLASS_CREATED" as const : "CLASS_UPDATED" as const,
        targetType: "class", targetDocumentId: row.documentId, userDocumentId: null, payload: { before: summary(current), after: summary(after) } } };
    },
  });
  const row = await host.db.query(CLASS).findOne({ where: { documentId: result.outcome.documentId }, populate: classPopulate }) as LmsRow;
  return { data: classProjection(row, await learnerUserIds(host, ((row.tutors ?? []) as LmsRow[]).map(tutor => tutor.documentId))) };
}

export const SET_CLASS_TUTORS = "PUT:/api/v1/lms/admin/classes/{classId}/tutors";
export type ClassTutorsInput = { requestId: string; expectedUpdatedAt: string; tutorIds: string[]; reason: string };

export async function setAdminClassTutors(host: Core.Strapi, actor: AdminActor, id: string, body: ClassTutorsInput) {
  if (actor.operation !== SET_CLASS_TUTORS) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-set-class-tutors", { params: { classId: id }, body: { data: body } });
  let current: LmsRow;
  await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "class", documentId: id } }, {
    admit: async prior => {
      const snapshot = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["tutors"] });
      if (!snapshot) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const people = [...new Set([...persistedRelationIds(snapshot.tutors), ...body.tutorIds])].sort();
      // Tutor revoke locks its target person first, then all affected classes in documentId order.
      for (const person of people) await lockRecord(host, "api::idambox-user.idambox-user", person);
      await lockRecord(host, CLASS, id);
      current = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: classPopulate }) as LmsRow;
      if (!current) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const before = persistedRelationIds(current.tutors);
      if (before.some(person => !people.includes(person))) return refuse(409, "STALE_WRITE", "The class changed; review it again.");
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: body.tutorIds.filter(person => !before.includes(person)) });
      // Replay still checks self, but a later Role revoke must not turn a committed retry into another write.
      if (!prior) await validateOperationalTutors(host, actor, before, body.tutorIds);
    },
    checkVersion: async () => checkVersion(current, body.expectedUpdatedAt),
    mutate: async () => {
      await writeOperationalTutors(host, actor, id, { set: body.tutorIds });
      return { outcome: { documentId: id }, event: { eventType: "CLASS_TUTORS_CHANGED", targetType: "class", targetDocumentId: id,
        userDocumentId: null, reason: body.reason, payload: { before: { tutorIds: persistedRelationIds(current.tutors).sort().join(",") }, after: { tutorIds: [...body.tutorIds].sort().join(",") } } } };
    },
  });
  const row = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: classPopulate }) as LmsRow;
  return { data: classProjection(row, await learnerUserIds(host, persistedRelationIds(row.tutors))) };
}
