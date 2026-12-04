import { createHash } from "node:crypto";
import { consentGiven } from "../family/consents";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled } from "../../platform/application-config";
import { loadEffectiveGrants, type GrantReader } from "../../platform/effective-grants";
import { jobDatabaseLayout } from "../../platform/jobs/database-invariants";
import { FEEDBACK_PROMPT_VERSION } from "./feedback-prompts";
import { FEEDBACK_SCHEMA_VERSION } from "./feedback-schemas";

/**
 * Writing-feedback coordination, Option B of the approved completion record (lms-writing-feedback-completion.md):
 * no global gate and no change to shared identity or catalogue write paths. Inside one short transaction (never across
 * generation), SQLite reserves its writer before any deciding read; PostgreSQL row-locks the deciding rows in one fixed
 * order shared with the human marking, publish and reset transitions:
 *
 *   actor IdamBoxUser → lms-class (+tutors, students, subjectLevel) → lms-module (+lmsClass)
 *   → lms-subject-level (+subject, level) → lms-level → lms-writing-homework (+module, criteria)
 *   → lms-criterion by id (+tier component links) → lms.rubric-tier rows by id → lms-writing-ai-settings
 *   → lms-writing-submission (+student, writingHomework, aiDraftJob) → idambox-job.
 *
 * Subject level and level sit after the module and before the homework; settings sit after the criteria and before the
 * submission. Every relevant LMS write either updates a locked row or deletes a locked link row and so waits for this
 * transaction, or commits first and is seen by the re-read. The actor's explicit LMS Tutor grant is re-read uncached
 * inside the transaction. Accepted residual: a Role, Function, FunctionAPI or account revocation that commits between
 * that re-read and this commit can still let one private, Tutor-only draft bundle land; it cannot release anything
 * and the revoked Tutor can no longer read it.
 */
export const WRITING_FEEDBACK_REQUEST_OPERATION = "POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs";
const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const LEVEL = "api::lms-level.lms-level";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const CRITERION = "api::lms-criterion.lms-criterion";
const TIER = "lms.rubric-tier";
const SETTINGS = "api::lms-writing-ai-settings.lms-writing-ai-settings";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";

export type CoordinationRefusal = "context-missing" | "context-changed" | "actor-inactive" | "grant-revoked" | "not-tutor"
  | "student-not-member" | "settings-missing" | "consent-missing";
export class WritingCoordinationRefusal extends Error {
  constructor(readonly reason: CoordinationRefusal) {
    super(`Writing feedback coordination refused: ${reason}`);
    this.name = "WritingCoordinationRefusal";
  }
}
const refuse = (reason: CoordinationRefusal): never => { throw new WritingCoordinationRefusal(reason); };

type Row = { id: number; documentId: string; [key: string]: unknown };
const relation = (row: Row | null | undefined, field: string) => (row?.[field] ?? null) as Row | null;
const many = (row: Row | null | undefined, field: string) => ((row?.[field] ?? []) as Row[]);

const SUBMISSION_POPULATE = {
  student: true, aiDraftJob: true, publishedBy: true,
  writingHomework: { populate: {
    promptImage: true, criteria: { populate: { tiers: true } },
    module: { populate: { lmsClass: { populate: { subjectLevel: { populate: { level: true, subject: true } } } } } },
  } },
};

type JoinTable = { name: string; joinColumn: { name: string } };
function joinTable(host: Core.Strapi, uid: string, attribute: string): JoinTable {
  const join = (host.db.metadata.get(uid as UID.ContentType).attributes[attribute] as { joinTable?: JoinTable } | undefined)?.joinTable;
  // Missing or ambiguous metadata is a refusal, never an unlocked fallback.
  if (!join?.name || !join.joinColumn?.name) throw new Error("LMS_WRITING_RELATION_METADATA_MISSING");
  return join;
}

/** PostgreSQL row lock of one owner row and its listed link rows; SQLite already holds the writer. */
async function lockRow(host: Core.Strapi, trx: Knex.Transaction, uid: string, id: number, links: readonly string[] = []) {
  if (host.db.dialect.client !== "postgres") return;
  const table = host.db.metadata.get(uid as UID.ContentType).tableName;
  // FOR NO KEY UPDATE on the actor is compatible with the identity service's own user lock order.
  const owner = trx(table).where({ id }).first("id");
  if (!await (uid === USER ? owner.forNoKeyUpdate() : owner.forUpdate())) refuse("context-changed");
  for (const attribute of links) {
    const join = joinTable(host, uid, attribute);
    await trx(join.name).where(join.joinColumn.name, id).forUpdate().select("*");
  }
}

/** SQLite: take the writer before the first deciding read, so every relevant write serializes with this transaction. */
export async function reserveWritingWriter(host: Core.Strapi, trx: Knex.Transaction): Promise<void> {
  if (host.db.dialect.client !== "sqlite") return;
  const { table, columns } = jobDatabaseLayout(host);
  await trx(table).whereRaw("1 = 0").update({ [columns.id]: trx.ref(columns.id) });
}

function chain(submission: Row | null) {
  const homework = relation(submission, "writingHomework");
  const module = relation(homework, "module");
  const lmsClass = relation(module, "lmsClass");
  const subjectLevel = relation(lmsClass, "subjectLevel");
  const level = relation(subjectLevel, "level");
  return { homework, module, lmsClass, subjectLevel, level, student: relation(submission, "student") };
}
const chainKey = (submission: Row | null) => {
  const c = chain(submission);
  return JSON.stringify([c.student?.id, c.homework?.id, c.module?.id, c.lmsClass?.id, c.subjectLevel?.id, c.level?.id,
    many(c.homework, "criteria").map(criterion => [criterion.id, many(criterion, "tiers").map(tier => tier.id)])]);
};

export type WritingFeedbackSnapshot = Readonly<{
  submission: Row;
  actor: Row;
  settings: Row;
  /** The stored shape parseFeedbackContext reads. */
  stored: { submission: Row; settings: Row };
}>;

/**
 * Lock and re-read everything a completion (or a request) decides on, in the fixed order, then recheck the actor's
 * account, explicit LMS Tutor grant (uncached) and class membership. Must run inside the caller's transaction.
 */
export async function lockWritingFeedbackContext(host: Core.Strapi, trx: Knex.Transaction,
  input: { submissionDocumentId: string; actorDocumentId: string }): Promise<WritingFeedbackSnapshot> {
  if (!host.db.inTransaction()) throw new Error("LMS_WRITING_COORDINATION_TRANSACTION_REQUIRED");
  await reserveWritingWriter(host, trx);
  const read = () => host.db.query(SUBMISSION).findOne({ where: { documentId: input.submissionDocumentId }, populate: SUBMISSION_POPULATE }) as Promise<Row | null>;
  const initial = await read();
  const c = chain(initial);
  if (!initial || !c.student || !c.homework || !c.module || !c.lmsClass || !c.subjectLevel || !c.level) return refuse("context-missing");
  const actorRow = await host.db.query(USER).findOne({ where: { documentId: input.actorDocumentId } }) as Row | null;
  if (!actorRow) return refuse("actor-inactive");

  await lockRow(host, trx, USER, actorRow.id);
  await lockRow(host, trx, CLASS, c.lmsClass.id, ["tutors", "students", "subjectLevel"]);
  await lockRow(host, trx, MODULE, c.module.id, ["lmsClass"]);
  await lockRow(host, trx, SUBJECT_LEVEL, c.subjectLevel.id, ["subject", "level"]);
  await lockRow(host, trx, LEVEL, c.level.id);
  await lockRow(host, trx, HOMEWORK, c.homework.id, ["module", "criteria"]);
  const criteria = [...many(c.homework, "criteria")].sort((a, b) => a.id - b.id);
  for (const criterion of criteria) await lockRow(host, trx, CRITERION, criterion.id, ["tiers"]);
  if (host.db.dialect.client === "postgres") {
    const tierIds = criteria.flatMap(criterion => many(criterion, "tiers").map(tier => tier.id)).sort((a, b) => a - b);
    if (tierIds.length) await trx(host.db.metadata.get(TIER as UID.Component).tableName).whereIn("id", tierIds).orderBy("id").forUpdate().select("id");
  }
  const settingsRows = await host.db.query(SETTINGS).findMany({ limit: 2, orderBy: { id: "asc" } }) as Row[];
  if (settingsRows.length !== 1) return refuse("settings-missing");
  await lockRow(host, trx, SETTINGS, settingsRows[0]!.id);
  await lockRow(host, trx, SUBMISSION, initial.id, ["student", "writingHomework", "aiDraftJob"]);

  // Fresh reads after every lock wait; a changed chain needs a new whole transaction.
  const submission = await read();
  if (!submission || submission.id !== initial.id || chainKey(submission) !== chainKey(initial)) return refuse("context-changed");
  const settings = await host.db.query(SETTINGS).findOne({ where: { id: settingsRows[0]!.id } }) as Row | null;
  if (!settings) return refuse("settings-missing");
  const actor = await host.db.query(USER).findOne({ where: { id: actorRow.id } }) as Row | null;
  if (!actor || actor.documentId !== input.actorDocumentId || actor.accountStatus !== "active") return refuse("actor-inactive");

  const fresh = chain(submission);
  const member = (field: "tutors" | "students", documentId: string) => host.db.query(CLASS).findOne({
    where: { id: fresh.lmsClass!.id, [field]: { documentId } }, select: ["id"] });
  if (!await member("tutors", actor.documentId)) return refuse("not-tutor");
  if (!await member("students", fresh.student!.documentId)) return refuse("student-not-member");
  // lms-phase-20-ai-consent (option A): no AI work on a learner's writing without the guardian's AI_MARKING consent, read
  // fresh under these locks at request, generation and completion alike; absent means not given.
  if (!await consentGiven(host, fresh.student!.documentId, "AI_MARKING")) return refuse("consent-missing");
  // Uncached: never the admitted request snapshot, request memo or grant cache.
  if (!isApplicationEnabled("lms")) return refuse("grant-revoked");
  const grants = await loadEffectiveGrants(host as unknown as GrantReader, { documentId: actor.documentId }, "lms");
  if (!grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.name === "Tutor"
    && role.functions?.some(fn => fn.functionApis?.some(api => api.url === WRITING_FEEDBACK_REQUEST_OPERATION)))) return refuse("grant-revoked");

  return { submission, actor, settings, stored: { submission, settings } };
}

/** Canonical UTF-8 JSON: sorted keys at every level, arrays in source order, no undefined or non-finite values. */
export function canonicalJson(value: unknown): string {
  if (value === undefined || (typeof value === "number" && !Number.isFinite(value)) || typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") {
    throw new Error("LMS_WRITING_DIGEST_VALUE_INVALID");
  }
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
}

const nullable = (value: unknown) => value === undefined ? null : value;
const instant = (value: unknown) => value == null ? null : new Date(String(value)).toISOString();

/**
 * The record's input digest over everything a generation reads: submission identity, state, time and exact text;
 * task title, text, type and image reference; the full parent chain and level value; criteria and tiers in source
 * order; the settings identity and all three templates; the adaptation and schema versions; the configuration digest.
 * Reviewed marks, finalScore, markedAt, generic timestamps and credentials are excluded.
 */
export function writingFeedbackInputDigest(stored: { submission: Row; settings: Row }, configDigest: string): string {
  const { submission, settings } = stored;
  const c = chain(submission);
  if (!c.student || !c.homework || !c.module || !c.lmsClass || !c.subjectLevel || !c.level) throw new Error("LMS_WRITING_DIGEST_CONTEXT_MISSING");
  const image = relation(c.homework, "promptImage");
  return createHash("sha256").update(canonicalJson({
    adaptationVersion: FEEDBACK_PROMPT_VERSION,
    schemaVersion: FEEDBACK_SCHEMA_VERSION,
    configDigest,
    submission: {
      documentId: submission.documentId, student: c.student.documentId, writingHomework: c.homework.documentId,
      submissionStatus: nullable(submission.submissionStatus), submittedAt: instant(submission.submittedAt), submissionText: nullable(submission.submissionText),
    },
    task: {
      title: nullable(c.homework.title), promptText: nullable(c.homework.promptText), writingType: nullable(c.homework.writingType),
      promptImage: image ? image.documentId ?? image.id : null,
    },
    parents: {
      module: c.module.documentId, lmsClass: c.lmsClass.documentId, subjectLevel: c.subjectLevel.documentId,
      subject: relation(c.subjectLevel, "subject")?.documentId ?? null, level: c.level.documentId, levelValue: nullable(c.level.value),
    },
    criteria: many(c.homework, "criteria").map((criterion, index) => ({
      index, documentId: criterion.documentId, name: nullable(criterion.name), description: nullable(criterion.description),
      tiers: many(criterion, "tiers").map((tier, tierIndex) => ({ index: tierIndex, points: nullable(tier.points), description: nullable(tier.description) })),
    })),
    settings: {
      documentId: settings.documentId, feedbackPrompt: nullable(settings.feedbackPrompt),
      correctionPrompt: nullable(settings.correctionPrompt), rubricPrompt: nullable(settings.rubricPrompt),
    },
  }), "utf8").digest("hex");
}
