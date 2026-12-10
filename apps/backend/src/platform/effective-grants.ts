import { isRegisteredSourceServiceUser } from "../iam/identity/source-principal";
import { isApplicationEnabled, isApplicationUsable, isKnownApplication } from "./application-config";
import { grantCacheFor } from "./grant-cache";

/*
 * App-scoped grant loading (ADR 0007, P1-18, record 2). For one application only: the active user's explicit Roles owned
 * by that application, and that application's birthright Role, each populated with only the Functions owned by the same
 * application. The application filter is in the database queries; nothing loads the global Role tree and filters it in
 * memory. A disabled, unknown or inactive application yields no grants. A registered source service keeps only its
 * dedicated Identity Provisioning Role and never receives a birthright.
 */

export type IdamBoxIdentity = { documentId: string; id?: number };
type FunctionApi = { url?: string };
type FunctionGrant = { name?: string; menuPath?: string | null; functionApis?: FunctionApi[] };
export type RoleGrant = { name?: string; birthright?: boolean; functions?: FunctionGrant[] };
export type EffectiveGrants = {
  registeredSourceService: boolean;
  displayName: string;
  explicitRoles: RoleGrant[];
  /** The application's birthright Role, held implicitly (Requestor for csrm). */
  requestorRoles: RoleGrant[];
  requestorId: number;
};

type DocumentService = {
  findMany: (params: unknown) => Promise<unknown[]>;
  findOne: (params: unknown) => Promise<unknown>;
};
export type GrantReader = {
  documents: (uid: string) => DocumentService;
  db: { query: (uid: string) => DocumentService };
};

type ActiveUser = { id?: number; documentId: string; accountStatus?: string; displayName?: string };

const IDENTITY_PROVISIONING_ROLE_NAME = "Identity Provisioning";

function scopedRolePopulate(applicationSlug: string) {
  return {
    functions: {
      where: { application: { slug: { $eq: applicationSlug } } },
      populate: { functionApis: true },
    },
  };
}

export async function loadEffectiveGrants(
  strapi: GrantReader,
  identity: IdamBoxIdentity,
  applicationSlug: string,
): Promise<EffectiveGrants | null> {
  const user = (await strapi.db.query("api::idambox-user.idambox-user").findOne({
    where: { documentId: identity.documentId },
    select: ["id", "documentId", "accountStatus", "displayName"],
  })) as ActiveUser | null;
  if (!user || user.accountStatus !== "active" || typeof user.id !== "number") return null;
  return loadGrantsForAccount(strapi, identity, applicationSlug, { ...user, id: user.id });
}

// The admission's fresh account row supplies the user fields on a miss.
async function loadGrantsForAccount(
  strapi: GrantReader,
  identity: IdamBoxIdentity,
  applicationSlug: string,
  user: { id: number; displayName?: string },
): Promise<EffectiveGrants> {
  const registeredSourceService = await isRegisteredSourceServiceUser(strapi, identity.documentId);
  const empty: EffectiveGrants = {
    displayName: user.displayName ?? "", explicitRoles: [], requestorRoles: [], requestorId: user.id, registeredSourceService,
  };
  if (!isKnownApplication(applicationSlug)) return empty;
  const [application] = (await strapi.db.query("api::application.application").findMany({
    where: { slug: { $eq: applicationSlug } }, select: ["applicationStatus"], limit: 2,
  })) as Array<{ applicationStatus?: string }>;
  if (!isApplicationUsable(applicationSlug, application?.applicationStatus)) return empty;

  const roles = strapi.db.query("api::role.role");
  const explicit = (await roles.findMany({
    where: {
      idamboxUsers: { documentId: { $eq: identity.documentId } },
      application: { slug: { $eq: applicationSlug } },
      // A malformed service grant must never become human access through a catalogue edit.
      ...(registeredSourceService ? { name: { $eq: IDENTITY_PROVISIONING_ROLE_NAME } } : {}),
    },
    select: ["name", "birthright"],
    populate: scopedRolePopulate(applicationSlug),
  })) as RoleGrant[];
  const birthright = registeredSourceService ? [] : (await roles.findMany({
    where: { birthright: { $eq: true }, application: { slug: { $eq: applicationSlug } } },
    select: ["name", "birthright"],
    populate: scopedRolePopulate(applicationSlug),
    limit: 1,
  })) as RoleGrant[];
  return { ...empty, explicitRoles: explicit, requestorRoles: birthright };
}

// ---------------------------------------------------------------------------------------------------------------
// Admission (record 5, P1-20): the authoritative account check runs before every grant decision, cache hit or not.

export type AccountState = { id: number; accountStatus: string; grantsGeneration: number; displayName: string };

/** One real database read per admission; a missing row, an inactive account, a NULL generation or an error refuses. */
export async function readAccountState(strapi: GrantReader, identity: IdamBoxIdentity): Promise<AccountState | null> {
  try {
    const row = (await strapi.db.query("api::idambox-user.idambox-user").findOne({
      where: { documentId: identity.documentId }, select: ["id", "accountStatus", "grantsGeneration", "displayName"],
    })) as { id?: unknown; accountStatus?: unknown; grantsGeneration?: unknown; displayName?: unknown } | null;
    if (!row || typeof row.id !== "number" || row.accountStatus !== "active"
      || typeof row.grantsGeneration !== "number" || !Number.isInteger(row.grantsGeneration)) return null;
    return { id: row.id, accountStatus: row.accountStatus, grantsGeneration: row.grantsGeneration,
      displayName: typeof row.displayName === "string" ? row.displayName : "" };
  } catch {
    return null;
  }
}

function isApplicationEnabledSafely(applicationSlug: string): boolean {
  try {
    return isApplicationEnabled(applicationSlug);
  } catch {
    return false;
  }
}

const requestMemos = new WeakMap<object, Map<string, Promise<EffectiveGrants | null>>>();

/**
 * Grants for a protected call. `request` (the route's request state) shares a load within one request; the account
 * check is never shared. A hit counts only for the same row and generation. A fill re-reads the account after loading
 * and is discarded, not cached and refused, if the account changed or was disabled meanwhile.
 */
export async function admitEffectiveGrants(
  strapi: GrantReader,
  identity: IdamBoxIdentity,
  applicationSlug: string,
  request?: object,
): Promise<EffectiveGrants | null> {
  const account = await readAccountState(strapi, identity);
  if (!account) return null;
  // A disabled application gives no grants, cached or not (record 9); no database read.
  if (!isApplicationEnabledSafely(applicationSlug)) {
    return { displayName: "", explicitRoles: [], requestorRoles: [], requestorId: account.id, registeredSourceService: false };
  }
  const cache = grantCacheFor<EffectiveGrants>(strapi);
  const hit = cache.get(identity.documentId, applicationSlug, account.id, account.grantsGeneration);
  if (hit) return hit;

  const memoKey = JSON.stringify([identity.documentId, applicationSlug, account.id, account.grantsGeneration]);
  const memo = request ? requestMemos.get(request) ?? new Map<string, Promise<EffectiveGrants | null>>() : undefined;
  if (request && memo && !requestMemos.has(request)) requestMemos.set(request, memo);
  const existing = memo?.get(memoKey);
  if (existing) return existing;

  const fill = (async () => {
    const epoch = cache.epoch(identity.documentId);
    const grants = await loadGrantsForAccount(strapi, identity, applicationSlug, account);
    const after = await readAccountState(strapi, identity);
    if (!grants || !after || after.id !== account.id || after.grantsGeneration !== account.grantsGeneration
      || grants.requestorId !== account.id) return null;
    cache.set(identity.documentId, applicationSlug, epoch, { value: grants, userId: account.id, generation: account.grantsGeneration });
    return grants;
  })();
  memo?.set(memoKey, fill);
  try {
    return await fill;
  } catch (error) {
    memo?.delete(memoKey);
    throw error;
  }
}
