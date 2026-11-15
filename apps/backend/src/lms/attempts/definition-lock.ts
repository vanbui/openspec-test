import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { AsyncLocalStorage } from "node:async_hooks";
import { LmsDomainError, type LmsRow } from "../model/rules";
import { changesOnlineTestDefinition } from "../model/online-test";

const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const OPTION = "lms.test-option";
const definitionModels = new Set([TEST, QUESTION, PASSAGE, OPTION, ATTEMPT]);
type Data = Record<string, unknown>;
type Write = { where?: Data; data?: Data | Data[] };

export function refuseFrozenDefinition(): never {
  throw new LmsDomainError("LMS_DEFINITION_FROZEN", "A test definition with an attempt cannot change.");
}

/** Internal numeric row ids are lock coordinates; public document identity remains unchanged. */
export async function lockTestDefinitions(host: Core.Strapi, trx: Knex.Transaction, ids: readonly number[]): Promise<void> {
  const table = host.db.metadata.get(TEST).tableName;
  if (host.db.dialect.client === "sqlite") {
    // Reserve the writer even for an empty set, before any deciding read.
    await trx(table).whereRaw("1 = 0").update({ id: trx.ref("id") });
  }
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    if (host.db.dialect.client === "postgres") await trx(table).where({ id }).forUpdate().first("id");
    else await trx(table).where({ id }).update({ id: trx.ref("id") });
  }
}

async function rows(host: Core.Strapi, uid: string, where: Data): Promise<LmsRow[]> {
  return host.db.query(uid as UID.ContentType).findMany({ where, populate: true }) as Promise<LmsRow[]>;
}

/** Include both sides of set/connect/disconnect, including the records removed by a set. Iterative, not recursive. */
async function references(host: Core.Strapi, uid: string, input: unknown): Promise<LmsRow[]> {
  const found: LmsRow[] = [];
  const pending: unknown[] = [input];
  for (let index = 0; index < pending.length; index += 1) {
    const value = pending[index];
    if (value == null) continue;
    if (Array.isArray(value)) { pending.push(...value); continue; }
    if (typeof value === "object") {
      const entry = value as Data;
      if ("id" in entry) found.push(...await rows(host, uid, { id: entry.id }));
      else if ("documentId" in entry) found.push(...await rows(host, uid, { documentId: entry.documentId }));
      else pending.push(entry.set, entry.connect, entry.disconnect);
      continue;
    }
    const key = typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value)) ? "id" : "documentId";
    found.push(...await rows(host, uid, { [key]: value }));
  }
  return found;
}

/** Test row ids that own the records: options through questions, passages directly and through referencing questions. */
async function parents(host: Core.Strapi, uid: string, records: LmsRow[]): Promise<number[]> {
  const ids: number[] = [];
  const pending: [string, LmsRow[]][] = [[uid, records]];
  for (let index = 0; index < pending.length; index += 1) {
    const [model, list] = pending[index];
    if (!list.length) continue;
    if (model === TEST) { ids.push(...list.map((row) => row.id)); continue; }
    const listIds = list.map((row) => row.id);
    if (model === OPTION) { pending.push([QUESTION, await rows(host, QUESTION, { options: { id: { $in: listIds } } })]); continue; }
    for (const row of list) {
      const test = row.onlineTest as LmsRow | null;
      if (test) ids.push(test.id);
    }
    // A shared passage also freezes through every referencing question's test.
    if (model === PASSAGE) pending.push([QUESTION, await rows(host, QUESTION, { passage: { id: { $in: listIds } } })]);
  }
  return ids;
}

function relations(host: Core.Strapi, uid: string): [string, string][] {
  return Object.entries(host.db.metadata.get(uid as UID.ContentType).attributes).flatMap(([name, attribute]) => {
    const value = attribute as { type?: string; target?: string; mappedBy?: string; inversedBy?: string };
    // A one-way reference (an answer or practice item) does not edit its target definition.
    const inverse = definitionModels.has(uid) || value.mappedBy || value.inversedBy;
    const target = value.target && definitionModels.has(value.target) && (value.target !== ATTEMPT || uid === TEST);
    return value.type === "relation" && value.target && inverse && target ? [[name, value.target] as [string, string]] : [];
  });
}

function relevant(host: Core.Strapi, uid: string, action: string, data: Data): boolean {
  if (definitionModels.has(uid)) return true;
  return relations(host, uid).some(([name]) => action.startsWith("delete") || name in data);
}

/** Resolve every affected parent, including parent-side inverse writes and old relation owners. */
async function affected(host: Core.Strapi, uid: string, action: string, input: Write): Promise<number[]> {
  const current = action.startsWith("create") ? [] : await rows(host, uid, input.where ?? {});
  const ids = definitionModels.has(uid) ? await parents(host, uid, current) : [];
  const inputs = Array.isArray(input.data) ? input.data : [input.data ?? {}];
  for (const [name, target] of relations(host, uid)) {
    if (!action.startsWith("delete") && !inputs.some((data) => name in data)) continue;
    for (const row of current) ids.push(...await parents(host, target, await references(host, target, row[name])));
    for (const data of inputs) ids.push(...await parents(host, target, await references(host, target, data[name])));
  }
  return [...new Set(ids)].sort((a, b) => a - b);
}

/** Caller owns the transaction through the complete mutation, not just the lifecycle check. */
export async function guardDefinitionWrite(host: Core.Strapi, trx: Knex.Transaction, uid: string, action: string, input: Write): Promise<void> {
  const data = Array.isArray(input.data) ? input.data : [input.data ?? {}];
  if (!data.some((entry) => relevant(host, uid, action, entry))) return;
  // SQLite must reserve its writer before discovering parent relations.
  if (host.db.dialect.client === "sqlite") await lockTestDefinitions(host, trx, []);
  const ids = await affected(host, uid, action, input);
  await lockTestDefinitions(host, trx, ids);
  // A concurrent reparent may have committed while waiting. Refuse rather than use a stale lock set.
  const after = await affected(host, uid, action, input);
  if (after.some((id) => !ids.includes(id))) {
    throw new LmsDomainError("LMS_DEFINITION_RETRY", "The definition parents changed; retry the write.");
  }
  if (uid === ATTEMPT) {
    // Retaining the attempt is the durable no-snapshot freeze marker.
    if (action.startsWith("delete")) {
      if ((await rows(host, ATTEMPT, input.where ?? {})).some((row) => Array.isArray(row.answers) && row.answers.length)) {
        throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
      }
      refuseFrozenDefinition();
    }
    if (action.startsWith("create")) {
      for (const entry of data) {
        if ((await references(host, TEST, entry.onlineTest)).length !== 1) {
          throw new LmsDomainError("LMS_REQUIRED_RELATION", "An attempt needs its test.");
        }
      }
    }
    if (!action.startsWith("create") && data.some((entry) => "onlineTest" in entry)) {
      const current = await rows(host, ATTEMPT, input.where ?? {});
      for (const row of current) {
        const before = (row.onlineTest as LmsRow | null)?.id;
        const value = data[0].onlineTest;
        const delta = value && typeof value === "object" && !Array.isArray(value) ? value as Data : null;
        let proposed = (await references(host, TEST, value)).map((test) => test.id);
        if (delta && ("connect" in delta || "disconnect" in delta)) {
          const removed = (await references(host, TEST, delta.disconnect)).map((test) => test.id);
          proposed = [...new Set([...(before && !removed.includes(before) ? [before] : []),
            ...(await references(host, TEST, delta.connect)).map((test) => test.id)])];
        }
        if (proposed.length !== 1 || proposed[0] !== before) {
          throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "This relation cannot change after create.");
        }
      }
    }
    return;
  }
  if (uid === TEST && !data.some((entry) => changesOnlineTestDefinition(action, entry))) return;
  if (ids.length && await host.db.query(ATTEMPT).findOne({ where: { onlineTest: { id: { $in: ids } } } })) {
    if (uid === TEST && action.startsWith("delete")) throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
    refuseFrozenDefinition();
  }
}

/** Install below repositories as relation helpers and component writes do not all emit lifecycles. */
/** `bulkPrecheck` runs existing bulk-write refusals first, so they keep their codes ahead of a freeze refusal. */
export function registerDefinitionLocks(host: Core.Strapi, translate: (error: unknown) => unknown,
  bulkPrecheck?: (uid: string, action: string, input: Write) => Promise<void>): void {
  // Rule-only hosts have no database write capability. Full Strapi repositories require this manager.
  if (!host.db.entityManager) return;
  const creatingAttempt = new AsyncLocalStorage<Data>();
  host.documents.use(async (context, next) => {
    if (!["create", "update", "delete", "clone", "publish", "unpublish", "discardDraft"].includes(context.action)) return next();
    const params = context.params as { documentId?: string; data?: Data };
    if (!relevant(host, context.uid, context.action, params.data ?? {})) return next();
    try {
      return await host.db.transaction(async ({ trx }) => {
        await guardDefinitionWrite(host, trx, context.uid, context.action, { where: { documentId: params.documentId }, data: params.data });
        return next();
      });
    } catch (error) { throw translate(error); }
  });
  // Repositories delegate to this same instance, including their explicit relation methods.
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  // The repository's explicit relation methods open a manual transaction before calling the manager.
  // Establish the ambient transaction first so their join-table writes and our locks use the same connection.
  const repositories = host.db.entityManager as unknown as {
    getRepository(uid: string): Record<string, (...args: unknown[]) => Promise<unknown>>;
  };
  const getRepository = repositories.getRepository.bind(repositories);
  const wrapped = new WeakSet<object>();
  repositories.getRepository = (uid) => {
    const repository = getRepository(uid);
    if (!wrapped.has(repository)) {
      wrapped.add(repository);
      for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
        const original = repository[method];
        repository[method] = (...args) => {
          if (!relevant(host, uid, method, (args[1] ?? {}) as Data)) return original.apply(repository, args);
          return host.db.transaction(() => original.apply(repository, args));
        };
      }
    }
    return repository;
  };
  for (const action of ["create", "update", "delete", "createMany", "updateMany", "deleteMany", "attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[action];
    manager[action] = async function (uidValue, ...args) {
      const uid = String(uidValue);
      const relation = action.endsWith("Relations");
      const input: Write = relation ? { where: { id: args[0] }, data: (args[1] ?? {}) as Data } : (args[0] ?? {}) as Write;
      const data = Array.isArray(input.data) ? input.data : [input.data ?? {}];
      if (!data.some((entry) => relevant(host, uid, action, entry))) return original.call(this, uidValue, ...args);
      try {
        return await host.db.transaction(async ({ trx }) => {
          if (action.endsWith("Many")) await bulkPrecheck?.(uid, action, input);
          // The framework inserts an attempt row before attaching its initial relations. Only that exact
          // create's data object may establish the first parent; later attach calls cannot move the marker.
          const initialAttach = uid === ATTEMPT && action === "attachRelations" && creatingAttempt.getStore() === input.data;
          await guardDefinitionWrite(host, trx, uid, initialAttach ? "create" : action, input);
          if (uid === ATTEMPT && action === "create") {
            return creatingAttempt.run(input.data as Data, () => original.call(this, uidValue, ...args));
          }
          return original.call(this, uidValue, ...args);
        });
      } catch (error) { throw translate(error); }
    };
  }
}
