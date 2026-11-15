import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { bootDisposableStrapi } from "./helpers/lms-disposable-database";

/*
 * Plan 01-07 (record 5, P1-20): a disable bumps grantsGeneration in the same user write, and every node refuses the
 * account at its next admission whatever its cache holds. Two independent caches (two "nodes") share one real
 * database. A disable racing an in-flight load never caches or serves it; re-enabling revives nothing; a failed
 * account read refuses; the generation fails closed at its maximum; catalogue writes invalidate the cache.
 */

type Doc = { id: number; documentId: string; [key: string]: unknown };
type DocumentService = Record<string, (...args: any[]) => Promise<any>>;
type RunningStrapi = {
  documents: (uid: string) => DocumentService;
  db: { query: (uid: string) => { findOne: (input: Record<string, unknown>) => Promise<Doc | null>; update: (input: Record<string, unknown>) => Promise<unknown> } };
  destroy: () => Promise<void>;
};

const backendDir = path.resolve(__dirname, "..", "..", "..");
const USER = "api::idambox-user.idambox-user";

/** Another node: its own cache (keyed by this object), the same database. */
function node(strapi: RunningStrapi, overrides: (uid: string, service: DocumentService) => DocumentService = (_uid, service) => service) {
  return {
    documents: (uid: string) => strapi.documents(uid),
    db: { query: (uid: string) => overrides(uid, strapi.db.query(uid)) },
  };
}

test("a disable is refused on every node at once and nothing loaded before it can authorize after it", async () => {
  const booted = await bootDisposableStrapi<RunningStrapi>(backendDir, "grant_revocation", { IDAMBOX_SEED_CSRM: "true", IDAMBOX_APP_CSRM_ENABLED: "true" });
  try {
    const strapi = booted.strapi;
    const dist = (module: string) => require(path.join(backendDir, "dist", "src", module));
    const { admitEffectiveGrants } = dist("platform/effective-grants");
    const { grantCacheFor } = dist("platform/grant-cache");
    const { GRANTS_GENERATION_MAX } = dist("platform/register-role-invariants");
    const users = strapi.documents(USER);
    const [jane] = await users.findMany({ filters: { email: { $eq: "jane.doe@idambox.com" } } }) as Doc[];
    const generation = async () => (await strapi.db.query(USER).findOne({ where: { documentId: jane.documentId } }))!.grantsGeneration;
    const a = node(strapi);
    const b = node(strapi);
    const identity = { documentId: jane.documentId };

    assert.ok(await admitEffectiveGrants(a, identity, "csrm"));
    assert.ok(await admitEffectiveGrants(b, identity, "csrm"));
    assert.equal(grantCacheFor(a).size, 1);
    assert.equal(grantCacheFor(b).size, 1);
    assert.equal(await generation(), 0);

    // Disable through the Document Service: one bump, committed with the status.
    await users.update({ documentId: jane.documentId, data: { accountStatus: "inactive" } });
    assert.equal(await generation(), 1, "DISABLE_DID_NOT_BUMP_ONCE");
    assert.equal(await admitEffectiveGrants(b, identity, "csrm"), null, "WARM_NODE_ADMITTED_A_DISABLED_ACCOUNT");
    assert.equal(await admitEffectiveGrants(a, identity, "csrm"), null);
    // An inactive replay does not bump; neither does reactivation, and the old entries never come back.
    await users.update({ documentId: jane.documentId, data: { accountStatus: "inactive", displayName: "Jane Doe" } });
    assert.equal(await generation(), 1, "INACTIVE_REPLAY_BUMPED");
    await users.update({ documentId: jane.documentId, data: { accountStatus: "active" } });
    assert.equal(await generation(), 1, "REACTIVATION_BUMPED");
    assert.equal(grantCacheFor(b).get(jane.documentId, "csrm", jane.id, 1), undefined, "PRE_DISABLE_ENTRY_REVIVED");
    assert.ok(await admitEffectiveGrants(b, identity, "csrm"));

    // A disable racing an in-flight load: the load finishes after the disable commits and is neither served nor cached.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let entered!: () => void;
    const inLoad = new Promise<void>((resolve) => { entered = resolve; });
    const racing = node(strapi, (uid, service) => (uid === "api::role.role"
      ? { ...service, findMany: async (input: unknown) => { entered(); await gate; return service.findMany(input); } }
      : service));
    const pending = admitEffectiveGrants(racing, identity, "csrm");
    await inLoad;
    await users.update({ documentId: jane.documentId, data: { accountStatus: "inactive" } });
    release();
    assert.equal(await pending, null, "RACING_LOAD_SERVED");
    assert.equal(grantCacheFor(racing).size, 0, "RACING_LOAD_CACHED");
    assert.equal(await generation(), 2);
    await users.update({ documentId: jane.documentId, data: { accountStatus: "active" } });

    // A failed account read refuses.
    const broken = node(strapi, (uid, service) => (uid === USER ? { ...service, findOne: async () => { throw new Error("database unavailable"); } } : service));
    assert.equal(await admitEffectiveGrants(broken, identity, "csrm"), null, "READ_FAILURE_ADMITTED");

    // A catalogue write clears the cache; a write to the user evicts that user.
    assert.ok(await admitEffectiveGrants(a, identity, "csrm"));
    assert.equal(grantCacheFor(strapi).size, 0, "test nodes use their own caches");
    const roles = strapi.documents("api::role.role");
    const [analyst] = await roles.findMany({ filters: { name: "Security Analyst" } }) as Doc[];
    await admitEffectiveGrants(strapi, identity, "csrm");
    assert.equal(grantCacheFor(strapi).size, 1);
    await roles.update({ documentId: analyst.documentId, data: { description: "Reviews requests." } });
    assert.equal(grantCacheFor(strapi).size, 0, "CATALOGUE_WRITE_DID_NOT_INVALIDATE");
    await admitEffectiveGrants(strapi, identity, "csrm");
    await users.update({ documentId: jane.documentId, data: { displayName: "Jane D." } });
    assert.equal(grantCacheFor(strapi).size, 0, "USER_WRITE_DID_NOT_EVICT");

    // The generation fails closed at its maximum, and the disable rolls back with it.
    await strapi.db.query(USER).update({ where: { documentId: jane.documentId }, data: { grantsGeneration: GRANTS_GENERATION_MAX } });
    await assert.rejects(users.update({ documentId: jane.documentId, data: { accountStatus: "inactive" } }), /IDAMBOX_GRANTS_GENERATION_EXHAUSTED/);
    const after = await strapi.db.query(USER).findOne({ where: { documentId: jane.documentId } });
    assert.deepEqual([after!.accountStatus, after!.grantsGeneration], ["active", GRANTS_GENERATION_MAX]);
  } finally {
    await booted.close();
  }
});
