import {
  buildChangesEnvelope,
  CHANGE_ACTIONS,
  CHANGE_AREAS,
  CHANGE_ORIGINS,
  CHANGE_SUBJECT_TYPES,
  CHANGE_SYSTEM_SOURCES,
  type ChangeAction,
  type ChangeArea,
  type ChangeOperator,
  type ChangeOrigin,
  type ChangeSubjectType,
  type ChangeSystemSource,
  type ChangeValue,
} from "../../../csrm/configuration/change-entry";

/*
 * Phase 22 (22-05; D-12; docs/contract-gaps/phase-22-configuration-and-change-log.md "The Change Log" and "Write
 * Discipline"): the change log's one writer. Every configuration, list, reference data, shared view and role change
 * writes its rows here, inside the change's own transaction, so a change and its record land together or not at all. No
 * other module creates a change row, and nothing updates or deletes one (configuration-change-writer.unit.test.ts).
 *
 * The writer refuses outside a transaction (`strapi.db.inTransaction()`, createStageRecorder's form), and an entry outside
 * 22-02's vocabularies, or a CSRM change without its actor, throws: a programming error that rolls the change back.
 *
 * Each row carries `actorLabel`, a snapshot of who made the change written with the row (P22-E1 item 2), so a departed
 * person's change stays attributable after the `actor` link is gone: the CSRM user's display name (else username) for
 * origin `csrm`, the operator's name for `identity-platform`, and `Seed data` or `Unattributed` for `system`.
 */

export const CONFIGURATION_CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const IDAMBOX_USER_UID = "api::idambox-user.idambox-user";
const LABEL_MAX_LENGTH = 255;

const SYSTEM_ACTOR_LABELS: Readonly<Record<ChangeSystemSource, string>> = Object.freeze({ seed: "Seed data", unattributed: "Unattributed" });

export type ConfigurationChangeOriginDetail = { operator: ChangeOperator } | { source: ChangeSystemSource };

/** One change to record: who or what made it (`origin`), its subject, its action, its changed fields and its reason. */
export type ConfigurationChangeInput = {
  area: ChangeArea;
  subjectType: ChangeSubjectType;
  subjectRef: string;
  subjectLabel: string;
  action: ChangeAction;
  fields: ReadonlyArray<{ field: string; before: ChangeValue; after: ChangeValue }>;
  reason?: string | null;
  batchId?: string | null;
  /** The resolved IdamBox User's documentId, required for origin `csrm`. */
  actorDocumentId?: string;
  origin: ChangeOrigin;
  /** `{ operator }` for origin `identity-platform`; `{ source }` for origin `system`. */
  originDetail?: ConfigurationChangeOriginDetail;
};

type RecordValue = Record<string, unknown>;

export type ChangeLogStrapi = {
  db: {
    inTransaction: () => boolean;
    query: (uid: string) => unknown;
  };
  documents: (uid: string) => unknown;
};

/** A programming error: the change it belongs to rolls back with it. */
export class ConfigurationChangeLogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationChangeLogError";
  }
}

function bounded(text: string): string {
  return text.length <= LABEL_MAX_LENGTH ? text : text.slice(0, LABEL_MAX_LENGTH);
}

function usable(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function within<T extends string>(vocabulary: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (vocabulary as readonly string[]).includes(value);
}

/** An entry inside 22-02's vocabularies, with what its origin needs; anything else is a programming error. */
function checkEntry(entry: ConfigurationChangeInput): void {
  if (!within(CHANGE_AREAS, entry?.area)) throw new ConfigurationChangeLogError("CSRM change log needs a known area.");
  if (!within(CHANGE_SUBJECT_TYPES, entry.subjectType)) throw new ConfigurationChangeLogError("CSRM change log needs a known subject type.");
  if (!within(CHANGE_ACTIONS, entry.action)) throw new ConfigurationChangeLogError("CSRM change log needs a known action.");
  if (!within(CHANGE_ORIGINS, entry.origin)) throw new ConfigurationChangeLogError("CSRM change log needs a known origin.");
  if (!usable(entry.subjectRef) || typeof entry.subjectLabel !== "string") throw new ConfigurationChangeLogError("CSRM change log needs its subject.");
  if (!Array.isArray(entry.fields)) throw new ConfigurationChangeLogError("CSRM change log needs the changed fields.");
  if (entry.origin === "csrm" && !usable(entry.actorDocumentId)) throw new ConfigurationChangeLogError("CSRM change log needs the CSRM change's actor.");
  if (entry.origin === "system") {
    const detail = entry.originDetail;
    if (detail === undefined || !("source" in detail) || !within(CHANGE_SYSTEM_SOURCES, detail.source)) {
      throw new ConfigurationChangeLogError("CSRM change log needs the system's source.");
    }
  }
}

/** Who made the change, as the row's `actorLabel` snapshot, read inside the change's transaction. */
async function actorLabelOf(strapi: ChangeLogStrapi, entry: ConfigurationChangeInput): Promise<string> {
  switch (entry.origin) {
    case "csrm": {
      const users = strapi.db.query(IDAMBOX_USER_UID) as { findOne: (query: RecordValue) => Promise<RecordValue | null> };
      const actor = typeof entry.actorDocumentId === "string" && entry.actorDocumentId !== ""
        ? await users.findOne({ where: { documentId: entry.actorDocumentId }, select: ["documentId", "displayName", "username"] })
        : null;
      if (actor === null || actor === undefined) throw new ConfigurationChangeLogError("CSRM change log needs an actor that resolves to an IdamBox User.");
      if (usable(actor.displayName)) return bounded(actor.displayName.trim());
      if (usable(actor.username)) return bounded(actor.username.trim());
      throw new ConfigurationChangeLogError("CSRM change log needs an actor with a display name or username.");
    }
    case "identity-platform": {
      const detail = entry.originDetail;
      if (detail === undefined || !("operator" in detail) || !usable(detail.operator.name)) {
        throw new ConfigurationChangeLogError("CSRM change log needs the identity platform's operator.");
      }
      return bounded(detail.operator.name.trim());
    }
    case "system": {
      const detail = entry.originDetail;
      if (detail === undefined || !("source" in detail)) throw new ConfigurationChangeLogError("CSRM change log needs the system's source.");
      return SYSTEM_ACTOR_LABELS[detail.source];
    }
    default:
      throw new ConfigurationChangeLogError("CSRM change log needs a known origin.");
  }
}

/**
 * Writes one change row per entry, in order, through the Document Service, inside the caller's transaction; returns the
 * rows' document ids. Each field's values are bounded to 1,000 characters (`truncated: true` when cut). Outside a
 * transaction it writes nothing and throws; every entry is checked before the first row is written.
 */
export async function writeConfigurationChanges(strapi: ChangeLogStrapi, entries: readonly ConfigurationChangeInput[]): Promise<string[]> {
  if (!strapi.db.inTransaction()) throw new ConfigurationChangeLogError("CSRM change log writes only inside the change's transaction.");
  for (const entry of entries) checkEntry(entry);
  const changes = strapi.documents(CONFIGURATION_CHANGE_UID) as { create: (query: { data: RecordValue }) => Promise<RecordValue> };
  const written: string[] = [];
  for (const entry of entries) {
    const actorLabel = await actorLabelOf(strapi, entry);
    const row = await changes.create({
      data: {
        area: entry.area,
        subjectType: entry.subjectType,
        subjectRef: entry.subjectRef,
        // 22-REVIEW-BACKEND MD-01: bounded as the actor's label is (a Control's number and name can reach 511 characters).
        subjectLabel: bounded(entry.subjectLabel),
        action: entry.action,
        changes: buildChangesEnvelope(entry.fields),
        reason: entry.reason ?? null,
        actor: entry.origin === "csrm" ? entry.actorDocumentId : null,
        actorLabel,
        origin: entry.origin,
        originDetail: entry.origin === "csrm" ? null : entry.originDetail ?? null,
        batchId: entry.batchId ?? null,
      },
    });
    written.push(String(row.documentId));
  }
  return written;
}

/**
 * The latest change rows of one subject, newest first (`createdAt`, then `id`), with the actor's document id and display
 * name; a read only, raw rows for `readChangeRow`. Kept beside the writer so the change type is named in this module
 * alone outside its schema.
 */
export async function readConfigurationChangeRows(
  strapi: Pick<ChangeLogStrapi, "db">,
  subject: { subjectType: ChangeSubjectType; subjectRef: string },
  limit: number,
): Promise<RecordValue[]> {
  const rows = strapi.db.query(CONFIGURATION_CHANGE_UID) as { findMany: (query: RecordValue) => Promise<RecordValue[]> };
  return rows.findMany({
    where: { subjectType: subject.subjectType, subjectRef: subject.subjectRef },
    populate: { actor: { select: ["documentId", "displayName"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    limit,
  });
}

/**
 * Phase 22 (22-13; D-20): the change rows of many subjects of one type with one of `actions`, newest first (`createdAt`,
 * then `id`), as each row's subject reference, action and instant: a read only, for a page's derived facts (a shared
 * view's `sharedAt`). Kept beside the writer so the change type is named in this module alone outside its schema.
 */
export async function readSubjectsChangeInstants(
  strapi: Pick<ChangeLogStrapi, "db">,
  query: { subjectType: ChangeSubjectType; subjectRefs: readonly string[]; actions: readonly ChangeAction[] },
): Promise<Array<{ subjectRef: string; action: string; createdAt: unknown }>> {
  if (query.subjectRefs.length === 0 || query.actions.length === 0) return [];
  const rows = strapi.db.query(CONFIGURATION_CHANGE_UID) as { findMany: (query: RecordValue) => Promise<RecordValue[]> };
  const found = await rows.findMany({
    select: ["subjectRef", "action", "createdAt"],
    where: { subjectType: query.subjectType, subjectRef: { $in: [...query.subjectRefs] }, action: { $in: [...query.actions] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return found.map((row) => ({ subjectRef: String(row.subjectRef), action: String(row.action), createdAt: row.createdAt }));
}
