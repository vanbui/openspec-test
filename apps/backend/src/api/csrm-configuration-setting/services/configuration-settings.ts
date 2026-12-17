import type { Core } from "@strapi/strapi";

import {
  AiDataPolicyConfigurationError,
  aiPolicySourceNotice,
  aiProviderCallLimitNotice,
  deploymentClassificationCeiling,
  readAiDataPolicyConfiguration,
  type DataClassification,
} from "../../../csrm/ai/data-policy";
import { isDevelopmentRuntime } from "../../../platform/development-runtime";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { readChangeRow, type ChangeRowProblem, type ConfigurationChangeEntry } from "../../../csrm/configuration/change-entry";
import {
  CONFIGURATION_SETTING_KEYS,
  defaultSettingValue,
  isConfigurationSettingKey,
  parseSettingValue,
  settingFieldChanges,
  type ConfigurationSettingKey,
  type SettingProblem,
  type SettingValue,
} from "../../../csrm/configuration/configuration-settings";
import { replaceStoredSetting, storedSetting, type StoredSetting } from "../../../csrm/configuration/configuration-store";
import { readConfigurationChangeRows, writeConfigurationChanges, type ChangeLogStrapi } from "../../csrm-configuration-change/services/change-log";
import { parseReasonText, REVERT_REASON_MAX_LENGTH } from "../../csrm-assessment-request/services/revert-reason";

/*
 * Phase 22 (22-05; D-10, D-12; docs/contract-gaps/phase-22-configuration-and-change-log.md "The Settings and Their
 * Defaults" and "Write Discipline"): the Admin's five settings. Reads come from the committed store; a key with no row
 * reads its code default at version 0, and nothing is written at boot. The one write takes the version the Admin read and
 * a reason: under a row lock it compares the version, writes the setting row and its change row in one transaction, and
 * replaces the store only after the commit. The boot loads the store once and stops on a stored value no rule checks.
 */

export const CONFIGURATION_SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const IDAMBOX_USER_UID = "api::idambox-user.idambox-user";

/** Each setting's label, the change rows' `subjectLabel` (22-01's page titles). */
export const CONFIGURATION_SETTING_LABELS: Readonly<Record<ConfigurationSettingKey, string>> = Object.freeze({
  "risk-scale": "Scale and rating bands",
  "risk-appetite": "Risk appetite",
  "review-policy": "Peer review",
  "ai-data-policy": "AI data policy",
  "record-retention": "Records retention",
});

/** How many of a setting's latest changes its read carries (D-12). */
export const RECENT_CHANGES_LIMIT = 5;

const UPDATE_BODY_KEYS = Object.freeze(["value", "expectedVersion", "reason"] as const);

/** The most problems one refusal lists (the specification's `details.problems` maxItems). */
export const CONFIGURATION_PROBLEMS_MAX = 100;

export type ConfigurationPerson = { documentId: string; displayName: string };

/** Where the AI data policy's ceiling comes from: the Admin's setting, the deployment's value, or neither (D-16). */
export type AiPolicySource = "setting" | "deployment" | "none";

/**
 * One setting as read: its value, version, who changed it when. The AI data policy's read alone carries the policy in
 * force (22 review F HI-01, F MD-01): `source`, the ceiling that applies (`ceilingInForce`: the Admin's, else the
 * deployment's, else none) and whether this runtime is development (`developmentRuntime`, Strapi's own rule), so the web
 * words and edits what applies rather than the stored value's code default or its own environment.
 */
export type ConfigurationSettingRead = {
  key: ConfigurationSettingKey;
  value: SettingValue;
  version: number;
  changedAt: string | null;
  changedBy: ConfigurationPerson | null;
  source?: AiPolicySource;
  ceilingInForce?: DataClassification | null;
  developmentRuntime?: boolean;
};

export type ConfigurationChangeRead = ConfigurationChangeEntry & { subjectExists: boolean };
export type ConfigurationChangeUnreadableRead = { id: string | null; createdAt: string | null; unreadable: true; problems: ChangeRowProblem[] };
export type ConfigurationChangeItem = ConfigurationChangeRead | ConfigurationChangeUnreadableRead;

export type ConfigurationSettingDetail = ConfigurationSettingRead & { recentChanges: ConfigurationChangeItem[] };

export type ConfigurationProblem = { path: string; code: SettingProblem["code"] };

export type ConfigurationActor = { readonly documentId: string };

/** A refused configuration act: its status, safe message, closed reason and details. */
export class ConfigurationSettingError extends Error {
  readonly status: 400 | 404 | 409;
  readonly reason: ConflictReason | null;
  readonly details: { problems?: ConfigurationProblem[]; current?: ConfigurationSettingDetail };

  constructor(status: 400 | 404 | 409, message: string, reason: ConflictReason | null, details: { problems?: ConfigurationProblem[]; current?: ConfigurationSettingDetail } = {}) {
    super(message);
    this.name = "ConfigurationSettingError";
    this.status = status;
    this.reason = reason;
    this.details = details;
  }
}

export const CONFIGURATION_SETTING_NOT_FOUND = "CSRM configuration setting was not found.";
export const CONFIGURATION_SETTING_INVALID = "CSRM configuration setting change is invalid.";
export const CONFIGURATION_SETTING_CHANGED = "CSRM configuration setting has changed since it was read.";

type RecordValue = Record<string, unknown>;

type RowQuery = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
};

type QueryBuilder = {
  select: (columns: string[]) => unknown;
  where: (where: RecordValue) => unknown;
  forUpdate: () => unknown;
  transacting: (trx: unknown) => unknown;
  execute: <T>() => Promise<T>;
};

export type ConfigurationStrapi = ChangeLogStrapi & {
  db: ChangeLogStrapi["db"] & {
    transaction: <T>(work: (context: { trx: unknown; onCommit?: (callback: () => void) => void }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => QueryBuilder;
  };
  config: { get: (key: string) => unknown };
  log?: { info?: (message: string) => void; warn?: (message: string) => void };
};

function isPlainObject(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function instant(value: unknown): string | null {
  const date = value instanceof Date ? value : typeof value === "string" || typeof value === "number" ? new Date(value) : null;
  return date === null || Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function personOf(value: unknown): ConfigurationPerson | null {
  if (!isPlainObject(value) || typeof value.documentId !== "string" || value.documentId === "") return null;
  return { documentId: value.documentId, displayName: typeof value.displayName === "string" ? value.displayName : "" };
}

/** A key's committed setting, or its code default at version 0 with nobody and no instant. */
export function settingSnapshot(key: ConfigurationSettingKey): ConfigurationSettingRead {
  const stored = storedSetting(key);
  if (stored !== undefined) {
    return { key, value: stored.value, version: stored.version, changedAt: stored.changedAt, changedBy: stored.changedBy === null ? null : { ...stored.changedBy } };
  }
  return { key, value: defaultSettingValue(key), version: 0, changedAt: null, changedBy: null };
}

/**
 * The AI data policy's source (D-16): `setting` when the store holds the Admin's `ai-data-policy`, `deployment` when the
 * deployment configures a ceiling (`readAiDataPolicyConfiguration`), else `none`. A deployment ceiling that does not
 * parse is no ceiling here; the AI path refuses on it as before.
 */
export function aiPolicySource(strapi: { config: { get: (key: string) => unknown } }): AiPolicySource {
  if (storedSetting("ai-data-policy") !== undefined) return "setting";
  try {
    return readAiDataPolicyConfiguration(strapi).ceiling === null ? "none" : "deployment";
  } catch (error) {
    if (error instanceof AiDataPolicyConfigurationError) return "none";
    throw error;
  }
}

/**
 * The ceiling in force (22 review F HI-01): `readAiDataPolicyConfiguration`'s, the one every AI path evaluates. A
 * deployment ceiling that does not parse is no ceiling here, as in `aiPolicySource`; the AI path refuses on it as before.
 */
function ceilingInForce(strapi: { config: { get: (key: string) => unknown } }): DataClassification | null {
  try {
    return readAiDataPolicyConfiguration(strapi).ceiling;
  } catch (error) {
    if (error instanceof AiDataPolicyConfigurationError) return null;
    throw error;
  }
}

/** A key's snapshot as served: the AI data policy's read with the policy in force, every other key's without. */
function servedSnapshot(strapi: ConfigurationStrapi, key: ConfigurationSettingKey): ConfigurationSettingRead {
  const snapshot = settingSnapshot(key);
  if (key !== "ai-data-policy") return snapshot;
  return { ...snapshot, source: aiPolicySource(strapi), ceilingInForce: ceilingInForce(strapi), developmentRuntime: isDevelopmentRuntime() };
}

/**
 * Loads every stored setting into the store, once at boot (after the administration-boot return). Each row is parsed by
 * the key's one parser; a row no rule can read stops the boot with `CONFIGURATION_INVALID: {key}` rather than serve a
 * value nothing checked. The store is replaced only when every row reads. Writes nothing.
 */
export async function loadConfigurationStore(instance: Core.Strapi | ConfigurationStrapi): Promise<void> {
  const strapi = instance as unknown as ConfigurationStrapi;
  const rows = await (strapi.db.query(CONFIGURATION_SETTING_UID) as RowQuery).findMany({
    populate: { changedBy: { select: ["documentId", "displayName"] } },
    orderBy: { id: "asc" },
  });
  const loaded: StoredSetting[] = [];
  for (const row of rows) {
    const key = row.key;
    if (!isConfigurationSettingKey(key)) throw new Error(`CONFIGURATION_INVALID: ${String(key)}`);
    const parsed = parseSettingValue(key, row.value);
    const version = Number(row.version);
    const changedAt = instant(row.changedAt);
    if (!parsed.ok || !Number.isSafeInteger(version) || version < 1 || changedAt === null) throw new Error(`CONFIGURATION_INVALID: ${key}`);
    loaded.push({ key, value: parsed.value, version, changedAt, changedBy: personOf(row.changedBy) });
  }
  for (const stored of loaded) replaceStoredSetting(stored);
  logBootNotices(strapi);
}

/*
 * Phase 22 (D-16; ruling 16): the boot's configuration notices, once per load. The AI data policy's source when the
 * Admin's recorded ceiling and CSRM_AI_DATA_CLASSIFICATION_CEILING differ (info), and a provider-call bound override
 * the bound ignores (warn). An unreadable deployment ceiling names no notice here: the AI path refuses on it as before.
 */
function logBootNotices(strapi: ConfigurationStrapi): void {
  let deploymentCeiling: ReturnType<typeof deploymentClassificationCeiling> = null;
  try {
    deploymentCeiling = deploymentClassificationCeiling(strapi);
  } catch (error) {
    if (!(error instanceof AiDataPolicyConfigurationError)) throw error;
  }
  const sourceNotice = aiPolicySourceNotice(storedSetting("ai-data-policy")?.value.ceiling, deploymentCeiling);
  if (sourceNotice !== null) strapi.log?.info?.(sourceNotice);
  const limitNotice = aiProviderCallLimitNotice();
  if (limitNotice !== null) strapi.log?.warn?.(limitNotice);
}

/** The five settings, in `CONFIGURATION_SETTING_KEYS` order. */
export function listConfigurationSettings(strapi: ConfigurationStrapi): ConfigurationSettingRead[] {
  return CONFIGURATION_SETTING_KEYS.map((key) => servedSnapshot(strapi, key));
}

/**
 * A setting's latest changes, newest first, selected by its subject (type `setting`, ref the key). Each row is read by
 * 22-02's `readChangeRow`: a readable one as its change, an unreadable one served in its place with its problems and
 * logged once (P22-E1 item 2), never dropped.
 */
async function recentChanges(strapi: ConfigurationStrapi, key: ConfigurationSettingKey): Promise<ConfigurationChangeItem[]> {
  const rows = await readConfigurationChangeRows(strapi, { subjectType: "setting", subjectRef: key }, RECENT_CHANGES_LIMIT);
  return rows.map((row): ConfigurationChangeItem => {
    const read = readChangeRow(row);
    if (read.readable) {
      const { id, createdAt, area, subjectType, subjectRef, subjectLabel, action, fields, reason, changedBy, batchId } = read.entry;
      return { id, createdAt, area, subjectType, subjectRef, subjectLabel, subjectExists: true, action, fields, reason, changedBy, batchId };
    }
    strapi.log?.warn?.(`CSRM change log row ${read.id ?? "(no id)"} could not be read: ${read.problems.join(", ")}.`);
    return { id: read.id, createdAt: read.createdAt, unreadable: true, problems: read.problems };
  });
}

/** One setting with its latest five changes. */
export async function readConfigurationSetting(strapi: ConfigurationStrapi, key: ConfigurationSettingKey): Promise<ConfigurationSettingDetail> {
  return { ...servedSnapshot(strapi, key), recentChanges: await recentChanges(strapi, key) };
}

type UpdateRequest = { value: SettingValue; expectedVersion: number; reason: string };

/**
 * The closed update body `{ value, expectedVersion, reason }`, every problem listed (D-10): a key outside the three is
 * `not-allowed` at its name; a missing or null `value` or `expectedVersion` is `required`; an `expectedVersion` that is
 * not a non-negative integer is `not-integer`; the reason, by the shared reason rule, is `required` when absent or blank
 * and `too-long` over 500 characters; the value's problems are its parser's, at their own paths (`value` for the
 * envelope itself). Any problem is 400 CONFIGURATION_INVALID before anything is read for update.
 */
function parseUpdateBody(key: ConfigurationSettingKey, body: unknown): UpdateRequest {
  const record: RecordValue = isPlainObject(body) ? body : {};
  const problems: ConfigurationProblem[] = [];
  for (const name of Object.keys(record)) {
    if (!(UPDATE_BODY_KEYS as readonly string[]).includes(name)) problems.push({ path: name, code: "not-allowed" });
  }
  let value: SettingValue | null = null;
  if (record.value === undefined || record.value === null) {
    problems.push({ path: "value", code: "required" });
  } else {
    const parsed = parseSettingValue(key, record.value);
    if (parsed.ok) value = parsed.value;
    else for (const problem of parsed.problems) problems.push({ path: problem.path === "" ? "value" : problem.path, code: problem.code });
  }
  const expectedVersion = record.expectedVersion;
  if (expectedVersion === undefined || expectedVersion === null) problems.push({ path: "expectedVersion", code: "required" });
  else if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) problems.push({ path: "expectedVersion", code: "not-integer" });
  const reason = parseReasonText(record.reason);
  if (reason === null) {
    const tooLong = typeof record.reason === "string" && record.reason.trim().length > REVERT_REASON_MAX_LENGTH;
    problems.push({ path: "reason", code: tooLong ? "too-long" : "required" });
  }
  if (problems.length > 0 || value === null || reason === null) {
    throw new ConfigurationSettingError(400, CONFIGURATION_SETTING_INVALID, "CONFIGURATION_INVALID", { problems: problems.slice(0, CONFIGURATION_PROBLEMS_MAX) });
  }
  return { value, expectedVersion: expectedVersion as number, reason };
}

/**
 * A first create that met another first create of the same key: the schema's `unique` key as Strapi's validator refuses it
 * (a ValidationError at the path `key`), or a physical unique index's violation (PostgreSQL 23505, SQLite's
 * SQLITE_CONSTRAINT_UNIQUE, MySQL's ER_DUP_ENTRY).
 */
function isUniqueKeyViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const failure = error as { name?: unknown; message?: unknown; code?: unknown; details?: unknown; cause?: unknown; nativeError?: unknown };
  if (failure.name === "ValidationError" && isPlainObject(failure.details) && Array.isArray(failure.details.errors)) {
    return failure.details.errors.some((entry: unknown) => isPlainObject(entry) && Array.isArray(entry.path) && entry.path[0] === "key"
      && typeof entry.message === "string" && /unique/iu.test(entry.message));
  }
  if (["23505", "SQLITE_CONSTRAINT_UNIQUE", "ER_DUP_ENTRY"].includes(String(failure.code))) return true;
  return isUniqueKeyViolation(failure.cause) || isUniqueKeyViolation(failure.nativeError);
}

/** The setting row's lock, bound to the transaction (release-baseline's `forUpdate` form; SQLite ignores it). */
async function lockSettingRow(strapi: ConfigurationStrapi, key: ConfigurationSettingKey, trx: unknown): Promise<void> {
  const query = strapi.db.queryBuilder(CONFIGURATION_SETTING_UID);
  query.select(["id"]);
  query.where({ key });
  query.forUpdate();
  query.transacting(trx);
  await query.execute<unknown>();
}

/**
 * The Admin's change to one setting. The body is checked first, so a refused body reads nothing for update. Then, in one
 * transaction under the row's lock: a version other than the stored one (0 without a row) is 409 CONFIGURATION_CHANGED;
 * a value with no changed field answers the current read and writes nothing; otherwise the row is created at version 1
 * or raised by one, its change row written by the change log's writer, and the store replaced after the commit.
 */
export async function updateConfigurationSetting(
  strapi: ConfigurationStrapi,
  input: { key: ConfigurationSettingKey; body: unknown; actor: ConfigurationActor },
): Promise<ConfigurationSettingDetail> {
  const { key, actor } = input;
  const request = parseUpdateBody(key, input.body);
  try {
    await writeSetting(strapi, key, request, actor);
  } catch (error) {
    // A stale version carries the current read (D-10), read after the rollback from the committed store and rows; a first
    // create that met another's key is the same refusal, never a 500 (recorded planning decision).
    if ((error instanceof ConfigurationSettingError && error.status === 409) || isUniqueKeyViolation(error)) {
      throw new ConfigurationSettingError(409, CONFIGURATION_SETTING_CHANGED, "CONFIGURATION_CHANGED", { current: await readConfigurationSetting(strapi, key) });
    }
    throw error;
  }
  return readConfigurationSetting(strapi, key);
}

/** The write itself, in one transaction under the row's lock; a version other than the stored one throws the 409. */
async function writeSetting(strapi: ConfigurationStrapi, key: ConfigurationSettingKey, request: UpdateRequest, actor: ConfigurationActor): Promise<void> {
  const settings = strapi.db.query(CONFIGURATION_SETTING_UID) as RowQuery;
  const documents = strapi.documents(CONFIGURATION_SETTING_UID) as {
    create: (query: { data: RecordValue }) => Promise<RecordValue>;
    update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
  };
  await strapi.db.transaction(async ({ trx, onCommit }) => {
    await lockSettingRow(strapi, key, trx);
    const row = await settings.findOne({ where: { key } });
    const currentVersion = row === null || row === undefined ? 0 : Number(row.version);
    if (request.expectedVersion !== currentVersion) {
      throw new ConfigurationSettingError(409, CONFIGURATION_SETTING_CHANGED, "CONFIGURATION_CHANGED");
    }
    const current = row === null || row === undefined ? { ok: true as const, value: defaultSettingValue(key) } : parseSettingValue(key, row.value);
    if (!current.ok) throw new Error(`CONFIGURATION_INVALID: ${key}`);
    const fields = settingFieldChanges(key, current.value as never, request.value as never);
    if (fields.length === 0) return;

    const person = await (strapi.db.query(IDAMBOX_USER_UID) as RowQuery).findOne({ where: { documentId: actor.documentId }, select: ["documentId", "displayName"] });
    const changedBy = personOf(person);
    if (changedBy === null) throw new Error("CSRM configuration change needs an actor that resolves to an IdamBox User.");
    const changedAt = new Date().toISOString();
    const version = currentVersion + 1;
    const data = { value: request.value, version, changedBy: changedBy.documentId, changedAt };
    if (row === null || row === undefined) await documents.create({ data: { key, ...data } });
    else await documents.update({ documentId: String(row.documentId), data });
    await writeConfigurationChanges(strapi, [{
      area: "configuration",
      subjectType: "setting",
      subjectRef: key,
      subjectLabel: CONFIGURATION_SETTING_LABELS[key],
      action: "updated",
      fields,
      reason: request.reason,
      origin: "csrm",
      actorDocumentId: changedBy.documentId,
    }]);
    const stored: StoredSetting = { key, value: request.value, version, changedAt, changedBy } as StoredSetting;
    if (onCommit === undefined) throw new Error("CSRM configuration change needs the transaction's commit hook.");
    onCommit(() => replaceStoredSetting(stored));
  });
}
