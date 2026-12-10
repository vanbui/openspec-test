import type { Core } from "@strapi/strapi";
import { APPLICATION_SLUGS } from "../platform/application-slugs";
import catalogueFile from "./idambox-lms-role-function-api-catalogue.json";

type RoleSeed = { id: string; name: string; description?: string; application: string; birthright: boolean; functionIds: string[] };
type FunctionSeed = { id: string; name: string; description?: string; menuPath?: string; functionApiIds: string[] };
type FunctionApiSeed = { id: string; name: string; description?: string; url: string; functionId: string };
export type LmsCatalogue = { roles: RoleSeed[]; functions: FunctionSeed[]; functionApis: FunctionApiSeed[] };

// The record's "status ACTIVE" is the Application schema's `applicationStatus: "active"`; the rest matches the core seed.
const LMS_APPLICATION = { name: "IdamBox LMS", slug: APPLICATION_SLUGS.LMS, description: "Learning management module.", applicationStatus: "active" } as const;
const OPERATION = /^(GET|POST|PUT|PATCH|DELETE):\/\S+$/;

function invalid(detail: string): never {
  throw new Error(`LMS_CATALOGUE_INVALID: ${detail}`);
}

const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/** Validate the whole catalogue before any write (record 03-11 step 2). */
export function validateLmsCatalogue(value: unknown): LmsCatalogue {
  const catalogue = value as Partial<LmsCatalogue> | null;
  if (!catalogue || !Array.isArray(catalogue.roles) || !Array.isArray(catalogue.functions) || !Array.isArray(catalogue.functionApis)) invalid("shape");
  const { roles, functions, functionApis } = catalogue as LmsCatalogue;
  if (roles.length !== 4 || functions.length !== 30 || functionApis.length !== 113) invalid("counts");
  const functionIds = new Set(functions.map((entry) => entry.id));
  const apiIds = new Set(functionApis.map((entry) => entry.id));
  if (functionIds.size !== functions.length || apiIds.size !== functionApis.length) invalid("duplicate ids");
  for (const role of roles) {
    if (!text(role.id) || !text(role.name) || role.application !== APPLICATION_SLUGS.LMS || typeof role.birthright !== "boolean"
      || !Array.isArray(role.functionIds) || role.functionIds.some((id) => !functionIds.has(id))) invalid(`role ${String(role?.id)}`);
  }
  if (roles.filter((role) => role.birthright).length !== 1) invalid("birthright");
  for (const entry of functions) {
    if (!text(entry.id) || !text(entry.name) || (entry.menuPath !== undefined && !text(entry.menuPath))
      || !Array.isArray(entry.functionApiIds) || entry.functionApiIds.some((id) => !apiIds.has(id))) invalid(`function ${String(entry?.id)}`);
  }
  const urlsPerFunction = new Set<string>();
  for (const api of functionApis) {
    if (!text(api.id) || !text(api.name) || !text(api.url) || !OPERATION.test(api.url) || !functionIds.has(api.functionId)) invalid(`functionApi ${String(api?.id)}`);
    const owned = `${api.functionId} ${api.url}`;
    if (urlsPerFunction.has(owned)) invalid(`duplicate url ${api.url}`);
    urlsPerFunction.add(owned);
    if (!functions.find((entry) => entry.id === api.functionId)?.functionApiIds.includes(api.id)) invalid(`functionApi ${api.id} not listed by its Function`);
  }
  // The approved Administrator delta is closed; caller-supplied seed data cannot broaden it.
  const expectedAdmin = catalogueFile.roles.find(role => role.id === "role.lms_administrator")!;
  const admin = roles.find(role => role.id === expectedAdmin.id);
  if (!admin || admin.name !== expectedAdmin.name || admin.birthright !== false || admin.application !== "lms"
    || JSON.stringify(admin.functionIds) !== JSON.stringify(expectedAdmin.functionIds)) invalid("Administrator Role");
  for (const role of roles) if (role.id !== expectedAdmin.id && role.functionIds.some(id => id.startsWith("function.admin."))) invalid("Administrator grant leakage");
  for (const expected of catalogueFile.functions.filter(fn => fn.id.startsWith("function.admin."))) {
    const fn = functions.find(fn => fn.id === expected.id);
    if (!fn || fn.name !== expected.name || fn.menuPath !== expected.menuPath || JSON.stringify(fn.functionApiIds) !== JSON.stringify(expected.functionApiIds)) invalid("Administrator Function");
  }
  for (const expected of catalogueFile.functionApis.filter(api => api.id.startsWith("functionApi.admin."))) {
    const api = functionApis.find(api => api.id === expected.id);
    if (!api || api.url !== expected.url || api.functionId !== expected.functionId) invalid("Administrator FunctionAPI");
  }
  return { roles, functions, functionApis };
}

type Row = { documentId: string; [attribute: string]: unknown };
const sameSet = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((id) => right.includes(id));

/**
 * The LMS capability catalogue (record 03-11): Application lms, Student (birthright) and Tutor, 15 Functions and 44
 * FunctionAPIs, behind exactly IDAMBOX_SEED_LMS=true. Validates fully before the first write, writes in one
 * transaction, reads and writes no other application's rows, assigns no user and deletes nothing.
 */
export async function seedLmsData(strapi: Core.Strapi, source: unknown = catalogueFile): Promise<void> {
  if (process.env.IDAMBOX_SEED_LMS !== "true") return;
  const catalogue = validateLmsCatalogue(source);
  await strapi.db.transaction(async () => {
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as {
      findMany: (input: Record<string, unknown>) => Promise<Row[]>;
      create: (input: { data: Record<string, unknown> }) => Promise<Row>;
      update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row>;
    };
    const applications = docs("api::application.application");
    const [existingApplication] = await applications.findMany({ filters: { slug: { $eq: LMS_APPLICATION.slug } }, limit: 1 });
    const application = existingApplication ?? await applications.create({ data: { ...LMS_APPLICATION } });

    // Conflicts first, so a refusal writes nothing.
    const roles = docs("api::role.role");
    const existingRoles = new Map<string, Row>();
    for (const seed of catalogue.roles) {
      const [role] = await roles.findMany({ filters: { name: { $eq: seed.name } }, populate: { application: true, functions: true }, limit: 1 });
      if (!role) continue;
      if ((role.application as Row | null)?.documentId !== application.documentId) throw new Error("CATALOGUE_ROLE_APPLICATION_CONFLICT");
      existingRoles.set(seed.id, role);
    }

    const functions = docs("api::function.function");
    const functionApis = docs("api::function-api.function-api");
    const seededFunctions = new Map<string, string>();
    for (const seed of catalogue.functions) {
      const [found] = await functions.findMany({
        filters: { name: { $eq: seed.name }, application: { documentId: { $eq: application.documentId } },
          // An API-only Function stores no menuPath; match it as NULL, as the CSRM seeder does.
          menuPath: seed.menuPath === undefined ? { $null: true } : { $eq: seed.menuPath } },
        populate: { functionApis: true }, limit: 1,
      });
      const fn = found ?? await functions.create({ data: { name: seed.name, description: seed.description, menuPath: seed.menuPath, application: application.documentId } });
      if (found && found.description !== (seed.description ?? null)) await functions.update({ documentId: fn.documentId, data: { description: seed.description } });
      const held = ((found?.functionApis as Row[] | undefined) ?? []);
      const apiDocumentIds: string[] = [];
      for (const apiSeed of catalogue.functionApis.filter((entry) => entry.functionId === seed.id)) {
        // Only the reviewed platform access key is renamed; retain the existing grant identity.
        const existing = held.find((api) => api.url === apiSeed.url)
          ?? (apiSeed.id === "function.dashboard.dashboard.api.01"
            ? held.find((api) => api.url === "GET:/api/v1/current_user/effective_access") : undefined);
        const api = existing ?? await functionApis.create({ data: { name: apiSeed.name, description: apiSeed.description, url: apiSeed.url } });
        if (existing && (existing.name !== apiSeed.name || existing.description !== (apiSeed.description ?? null) || existing.url !== apiSeed.url)) {
          await functionApis.update({ documentId: api.documentId, data: { name: apiSeed.name, description: apiSeed.description, url: apiSeed.url } });
        }
        apiDocumentIds.push(api.documentId);
      }
      if (!sameSet(held.map((api) => api.documentId), apiDocumentIds)) await functions.update({ documentId: fn.documentId, data: { functionApis: apiDocumentIds } });
      seededFunctions.set(seed.id, fn.documentId);
    }

    for (const seed of catalogue.roles) {
      const functionDocumentIds = seed.functionIds.map((id) => seededFunctions.get(id) ?? invalid(`function ${id}`));
      const existing = existingRoles.get(seed.id);
      if (!existing) {
        await roles.create({ data: { name: seed.name, description: seed.description, application: application.documentId, birthright: seed.birthright, functions: functionDocumentIds } });
        continue;
      }
      if (existing.birthright !== seed.birthright) throw new Error("CATALOGUE_ROLE_BIRTHRIGHT_CONFLICT");
      const held = ((existing.functions as Row[] | undefined) ?? []).map((fn) => fn.documentId);
      if (!sameSet(held, functionDocumentIds) || existing.description !== (seed.description ?? null)) {
        await roles.update({ documentId: existing.documentId, data: { description: seed.description, functions: functionDocumentIds } });
      }
    }
  });
  strapi.log.info(`IdamBox LMS catalogue seed complete: ${catalogue.roles.length} Roles (${catalogue.roles.map((role) => role.name).join(", ")}), `
    + `${catalogue.functions.length} Functions and ${catalogue.functionApis.length} FunctionAPIs`);
}
