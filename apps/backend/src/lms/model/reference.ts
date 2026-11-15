import type { UID } from "@strapi/strapi";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";
const CAMPUS = "api::lms-campus.lms-campus";
const STRAND = "api::lms-strand.lms-strand";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";

function invalidField(message: string): never {
  throw new LmsDomainError("LMS_FIELD_INVALID", message);
}

export function academicPeriodName(year: unknown, periodType: unknown, sequence: unknown): string {
  if (!Number.isInteger(year) || !Number.isInteger(sequence) || !["TERM", "HOLIDAY"].includes(String(periodType))) {
    return invalidField("Academic period identity is invalid.");
  }
  return `${year} ${periodType === "TERM" ? "Term" : "Holiday"} ${sequence}`;
}

export function normaliseStrandName(name: string): string {
  const normalized = name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  if (!normalized) return invalidField("A strand name is required.");
  return normalized;
}

export function strandKey(subjectDocumentId: string, name: string): string {
  const key = `${subjectDocumentId}:${normaliseStrandName(name)}`;
  if (key.length > 255) return invalidField("The strand key exceeds its length limit.");
  return key;
}

export function canonicalKnowledgePointCode(input: unknown): string {
  if (typeof input !== "string") return invalidField("A knowledge point code is required.");
  const normalized = input.replace(/^[ \t\r\n]+/, "").replace(/[ \t\r\n]+$/, "").replace(/[ \t\r\n]+/g, " ");
  if (/[^A-Za-z0-9-]/.test(normalized)) return invalidField("Invalid knowledge point code syntax.");
  const code = normalized.toUpperCase();
  if (code.length > 40 || !/^G[0-9]+-[A-Z]+-[0-9]+$/.test(code)) return invalidField("Invalid knowledge point business code.");
  return code;
}

function immutable(current: LmsRow | null, data: Record<string, unknown>, fields: readonly string[]): void {
  if (current && fields.some((field) => data[field] !== undefined && data[field] !== current[field])) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Reference identity cannot change.");
  }
}

function derived(data: Record<string, unknown>, field: string, value: string): void {
  if (data[field] !== undefined && data[field] !== value) throw new LmsDomainError("LMS_FORGED_KEY", "The reference key is server-owned.");
  data[field] = value;
}

// Only registered families participate; later plans add their own dependency guards.
const referenceDependants: Readonly<Record<string, readonly [string, string][]>> = {
  [LEVEL]: [[SUBJECT_LEVEL, "level"]],
  [SUBJECT]: [[SUBJECT_LEVEL, "subject"], [STRAND, "subject"]],
  [SUBJECT_LEVEL]: [[KNOWLEDGE_POINT, "subjectLevel"]],
  [STRAND]: [[KNOWLEDGE_POINT, "strand"]],
};

async function refuseDependants(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!current) return;
  for (const [uid, relation] of referenceDependants[context.uid] ?? []) {
    if (await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { [relation]: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent reference records still exist.");
    }
  }
}

async function requiredParent(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<LmsRow> {
  const ids = effectiveIds(persistedIds(current?.[attribute]), context.params.data?.[attribute]);
  if (ids.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A reference parent is required.");
  const row = await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] }, populate: true }) as LmsRow | null;
  if (!row) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A reference parent is required.");
  return row;
}

async function checkAcademicPeriod(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return;
  const data = context.params.data ?? (context.params.data = {});
  immutable(current, data, ["year", "periodType", "sequence"]);
  const effective = (field: string) => data[field] === undefined ? current?.[field] : data[field];
  derived(data, "name", academicPeriodName(effective("year"), effective("periodType"), effective("sequence")));
}

async function checkCampus(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return;
  const data = context.params.data ?? (context.params.data = {});
  if (data.code === undefined) return;
  if (data.code !== null && typeof data.code !== "string") return invalidField("Invalid campus code.");
  const code = typeof data.code === "string" ? data.code.trim() || null : null;
  if (current?.code != null && current.code !== code) throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Campus code cannot change once set.");
  data.code = code;
}

async function checkStrand(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseDependants(context, current);
  const data = context.params.data ?? (context.params.data = {});
  const subject = await requiredParent(context, current, "subject", SUBJECT);
  if (current && subject.documentId !== (current.subject as LmsRow)?.documentId) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Strand subject cannot change.");
  }
  const name = data.name === undefined ? current?.name : data.name;
  if (typeof name !== "string") return invalidField("A strand name is required.");
  derived(data, "uniqueKey", strandKey(subject.documentId, name));
}

async function checkKnowledgePoint(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return;
  const data = context.params.data ?? (context.params.data = {});
  const subjectLevel = await requiredParent(context, current, "subjectLevel", SUBJECT_LEVEL);
  const strand = await requiredParent(context, current, "strand", STRAND);
  if (current && subjectLevel.documentId !== (current.subjectLevel as LmsRow)?.documentId) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Knowledge point subject-level cannot change.");
  }
  const code = canonicalKnowledgePointCode(data.code === undefined ? current?.code : data.code);
  immutable(current, { code }, ["code"]);
  if (!(subjectLevel.subject as LmsRow)?.documentId || (subjectLevel.subject as LmsRow).documentId !== (strand.subject as LmsRow)?.documentId) {
    throw new LmsDomainError("LMS_RELATION_MISMATCH", "Strand and subject-level must share a subject.");
  }
  if (Number(/^G([0-9]+)-/.exec(code)![1]) !== (subjectLevel.level as LmsRow)?.value) {
    throw new LmsDomainError("LMS_RELATION_MISMATCH", "Code grade must match the subject-level grade.");
  }
  data.code = code;
}

export function subjectLevelKey(subjectDocumentId: string, levelDocumentId: string): string {
  return `${subjectDocumentId}:${levelDocumentId}`;
}

function invalidRelation(): never {
  throw new LmsDomainError("LMS_RELATION_INPUT_INVALID", "Use document identifiers for relations.");
}

function relationIds(input: unknown): string[] {
  const values = Array.isArray(input) ? input : [input];
  return values.map((value) => {
    if (typeof value === "string" && value && !/^\d+$/.test(value)) return value;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const ref = value as Record<string, unknown>;
      if (Object.keys(ref).length === 1 && typeof ref.documentId === "string") return relationIds(ref.documentId)[0];
    }
    return invalidRelation();
  });
}

function effectiveIds(current: unknown, input: unknown): string[] {
  const before = current == null ? [] : relationIds(current);
  if (input === undefined) return before;
  if (input === null) return [];
  if (typeof input === "string" || Array.isArray(input)) return relationIds(input);
  if (!input || typeof input !== "object") return invalidRelation();
  const delta = input as Record<string, unknown>;
  if ("documentId" in delta) return relationIds(delta);
  if (!Object.keys(delta).length || Object.keys(delta).some((key) => !["set", "connect", "disconnect"].includes(key))
    || ("set" in delta && ("connect" in delta || "disconnect" in delta))) return invalidRelation();
  const result = new Set("set" in delta ? relationIds(delta.set) : before);
  if ("disconnect" in delta) for (const id of relationIds(delta.disconnect)) result.delete(id);
  if ("connect" in delta) for (const id of relationIds(delta.connect)) result.add(id);
  return [...result];
}

function persistedIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(persistedIds);
  return value && typeof value === "object" ? { documentId: (value as LmsRow).documentId } : value;
}

async function parent(context: LmsRuleContext, current: LmsRow | null, attribute: "subject" | "level"): Promise<string> {
  const ids = effectiveIds(persistedIds(current?.[attribute]), context.params.data?.[attribute]);
  if (ids.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A subject and level are required.");
  const uid = attribute === "subject" ? SUBJECT : LEVEL;
  if (!await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A subject and level are required.");
  }
  return ids[0];
}

async function checkSubjectLevel(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseDependants(context, current);
  if (["delete", "publish", "unpublish", "discardDraft"].includes(context.action)) return;
  const subject = await parent(context, current, "subject");
  const level = await parent(context, current, "level");
  if (current && (subject !== (current.subject as LmsRow)?.documentId || level !== (current.level as LmsRow)?.documentId)) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Subject-level identity cannot change.");
  }
  const data = context.params.data ?? (context.params.data = {});
  const key = subjectLevelKey(subject, level);
  if ("uniqueKey" in data && data.uniqueKey !== key) throw new LmsDomainError("LMS_FORGED_KEY", "The subject-level key is server-owned.");
  data.uniqueKey = key;
}

function referenceIdentity(fields: readonly string[]): LmsDocumentRule["check"] {
  return async (context, current) => {
    if (!current) return;
    if (context.action === "delete") {
      return refuseDependants(context, current);
    }
    const data = context.params.data ?? {};
    if (fields.some((field) => field in data && data[field] !== current[field])) {
      throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Reference identity cannot change.");
    }
    if ("subjectLevels" in data) {
      const before = relationIds(persistedIds(current.subjectLevels) ?? []);
      const after = effectiveIds(persistedIds(current.subjectLevels), data.subjectLevels);
      if (before.some((id) => !after.includes(id))) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A subject-level cannot lose its parent.");
      if (after.some((id) => !before.includes(id))) throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "Subject-level identity cannot change.");
    }
  };
}

export const referenceRules: readonly LmsDocumentRule[] = [
  { uid: LEVEL, actions: LMS_WRITE_ACTIONS, check: referenceIdentity(["name", "value"]) },
  { uid: SUBJECT, actions: LMS_WRITE_ACTIONS, check: referenceIdentity(["name"]) },
  { uid: SUBJECT_LEVEL, actions: LMS_WRITE_ACTIONS, check: checkSubjectLevel },
  { uid: ACADEMIC_PERIOD, actions: LMS_WRITE_ACTIONS, check: checkAcademicPeriod },
  { uid: CAMPUS, actions: LMS_WRITE_ACTIONS, check: checkCampus },
  { uid: STRAND, actions: LMS_WRITE_ACTIONS, check: checkStrand },
  { uid: KNOWLEDGE_POINT, actions: LMS_WRITE_ACTIONS, check: checkKnowledgePoint },
];
