import assert from "node:assert/strict";
import test from "node:test";

import { GRANT_CACHE_CAPACITY, GRANT_CACHE_TTL_MS, GrantCache, grantCacheFor } from "../src/platform/grant-cache";
import { admitEffectiveGrants } from "../src/platform/effective-grants";
import { evaluateFunctionApiGate, admittedFunctionApiGrants, type GateState } from "../src/platform/function-api-gate";
import { readEffectiveAccess } from "../src/api/csrm-current-user/services/effective-access";

/*
 * Plan 01-07 (ADR 0007, record 5): the per-instance grant cache, on a fake clock, and admission's request memo.
 */

test("an entry lives exactly 60 s, for its own user, application, numeric row and generation", () => {
  let now = 1_000;
  const cache = new GrantCache<string>(GRANT_CACHE_CAPACITY, GRANT_CACHE_TTL_MS, () => now);
  assert.equal(GRANT_CACHE_CAPACITY, 1000);
  assert.equal(GRANT_CACHE_TTL_MS, 60_000);
  assert.ok(cache.set("jane", "csrm", cache.epoch("jane"), { value: "grants", userId: 7, generation: 3 }));
  assert.equal(cache.get("jane", "csrm", 7, 3), "grants");
  assert.equal(cache.get("jane", "lms", 7, 3), undefined, "APPLICATION_SHARED");
  assert.equal(cache.get("bob", "csrm", 7, 3), undefined, "USER_SHARED");
  assert.equal(cache.get("jane", "csrm", 8, 3), undefined, "ROW_ID_NOT_BOUND");
  cache.set("jane", "csrm", cache.epoch("jane"), { value: "grants", userId: 7, generation: 3 });
  assert.equal(cache.get("jane", "csrm", 7, 4), undefined, "GENERATION_NOT_BOUND");
  cache.set("jane", "csrm", cache.epoch("jane"), { value: "grants", userId: 7, generation: 3 });
  now += GRANT_CACHE_TTL_MS - 1;
  assert.equal(cache.get("jane", "csrm", 7, 3), "grants");
  now += 1;
  assert.equal(cache.get("jane", "csrm", 7, 3), undefined, "EXPIRY_NOT_EXACT");
  assert.equal(cache.size, 0);
});

test("the LRU keeps the most recently used entries within capacity", () => {
  const cache = new GrantCache<number>(3, GRANT_CACHE_TTL_MS, () => 0);
  for (const user of ["a", "b", "c"]) cache.set(user, "csrm", cache.epoch(user), { value: 1, userId: 1, generation: 0 });
  cache.get("a", "csrm", 1, 0);
  cache.set("d", "csrm", cache.epoch("d"), { value: 1, userId: 1, generation: 0 });
  assert.equal(cache.size, 3);
  assert.equal(cache.get("b", "csrm", 1, 0), undefined, "LEAST_RECENT_KEPT");
  for (const user of ["a", "c", "d"]) assert.equal(cache.get(user, "csrm", 1, 0), 1);
});

test("an invalidation during a fill stops that fill from inserting", () => {
  const cache = new GrantCache<string>(10, GRANT_CACHE_TTL_MS, () => 0);
  const userEpoch = cache.epoch("jane");
  cache.evictUser("jane");
  assert.equal(cache.set("jane", "csrm", userEpoch, { value: "stale", userId: 1, generation: 0 }), false);
  const globalEpoch = cache.epoch("jane");
  cache.set("bob", "csrm", cache.epoch("bob"), { value: "bob", userId: 2, generation: 0 });
  cache.clear();
  assert.equal(cache.set("jane", "csrm", globalEpoch, { value: "stale", userId: 1, generation: 0 }), false);
  assert.equal(cache.size, 0);
  cache.set("jane", "csrm", cache.epoch("jane"), { value: "fresh", userId: 1, generation: 0 });
  cache.set("bob", "csrm", cache.epoch("bob"), { value: "bob", userId: 2, generation: 0 });
  cache.evictUser("jane");
  assert.deepEqual([cache.get("jane", "csrm", 1, 0), cache.get("bob", "csrm", 2, 0)], [undefined, "bob"]);
  assert.notEqual(grantCacheFor({}), grantCacheFor({}), "INSTANCES_SHARE_A_CACHE");
});

/** A fake reader: one active user, one Role, counting account reads and Role loads; the Role load can fail once. */
function reader(options: { failRoleLoad?: boolean } = {}) {
  const counts = { account: 0, users: 0, roles: 0 };
  let fail = options.failRoleLoad ?? false;
  const strapi = {
    documents(uid: string) {
      if (uid === "api::idambox-user.idambox-user") {
        return { findOne: async (input: { fields?: string[] }) => {
          counts.users++;
          if (input.fields?.includes("grantsGeneration")) counts.account++;
          return { id: 5, documentId: "jane", accountStatus: "active", displayName: "Jane", grantsGeneration: 0 };
        } };
      }
      if (uid === "api::identity-source.identity-source") return { findMany: async () => [] };
      if (uid === "api::application.application") return { findMany: async () => [{ applicationStatus: "active" }] };
      if (uid === "api::role.role") {
        return { findMany: async () => {
          counts.roles++;
          if (fail) { fail = false; throw new Error("database unavailable"); }
          return [{ name: "Requestor", functions: [{ name: "Access", functionApis: [{ url: "GET:/api/v1/me/access" }] }] }];
        } };
      }
      throw new Error(`unexpected ${uid}`);
    },
  };
  return { strapi: {
    ...strapi,
    db: { query: (uid: string) => {
      const service = strapi.documents(uid);
      return {
        findOne: (input: { select?: string[] }) => service.findOne!({ fields: input.select }),
        findMany: () => service.findMany!(),
      };
    } },
  }, counts };
}

test("a request shares one load, every call still checks the account, a hit skips the load, and a failed load is not shared", async () => {
  const saved = process.env.IDAMBOX_APP_CSRM_ENABLED;
  process.env.IDAMBOX_APP_CSRM_ENABLED = "true";
  try {
    const { strapi, counts } = reader();
    const request = {};
    const [first, second] = await Promise.all([
      admitEffectiveGrants(strapi as never, { documentId: "jane" }, "csrm", request),
      admitEffectiveGrants(strapi as never, { documentId: "jane" }, "csrm", request),
    ]);
    assert.ok(first && second);
    assert.equal(counts.roles, 2, "one load: explicit Roles and the birthright Role");
    // Each admission reads the account; each fill reads it again after loading.
    assert.equal(counts.account, 3);
    assert.equal(counts.users, 3, "FILL_READ_USER_AGAIN");
    await admitEffectiveGrants(strapi as never, { documentId: "jane" }, "csrm");
    assert.equal(counts.roles, 2, "HIT_LOADED_AGAIN");
    assert.equal(counts.account, 4, "HIT_SKIPPED_THE_ACCOUNT_CHECK");

    const failing = reader({ failRoleLoad: true });
    const failedRequest = {};
    await assert.rejects(admitEffectiveGrants(failing.strapi as never, { documentId: "jane" }, "csrm", failedRequest), /database unavailable/);
    assert.ok(await admitEffectiveGrants(failing.strapi as never, { documentId: "jane" }, "csrm", failedRequest), "REJECTION_MEMOIZED");
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_APP_CSRM_ENABLED;
    else process.env.IDAMBOX_APP_CSRM_ENABLED = saved;
  }
});

test("effective access reuses only the matching server policy admission without another loader evaluation", async () => {
  const saved = process.env.IDAMBOX_APP_CSRM_ENABLED;
  process.env.IDAMBOX_APP_CSRM_ENABLED = "true";
  try {
    const { strapi, counts } = reader();
    const identity = { documentId: "jane" };
    const state: GateState = { idamboxUser: identity };
    const operation = "GET:/api/v1/me/access";
    // Parsed string properties cannot supply the symbol-keyed server admission.
    Object.assign(state, { admittedGrants: { requestorId: 5 }, grants: { requestorId: 5 } });
    await assert.rejects(readEffectiveAccess(strapi as never, identity, "csrm", state), /CSRM FunctionAPI access is denied/);
    assert.equal(counts.users, 0, "HANDLER_LOADED_WITHOUT_POLICY");

    assert.ok((await evaluateFunctionApiGate(strapi as never, state, { application: "csrm", operation })).ok);
    const before = { ...counts };
    const access = await readEffectiveAccess(strapi as never, identity, "csrm", state);
    assert.deepEqual(access.operations, [operation]);
    assert.deepEqual(counts, before, "HANDLER_REPEATED_ADMISSION");
    assert.equal(admittedFunctionApiGrants(state, "lms", operation), null);
    assert.equal(admittedFunctionApiGrants(state, "csrm", "GET:/api/v1/risks"), null);
    state.idamboxUser = { documentId: "bob" };
    assert.equal(admittedFunctionApiGrants(state, "csrm", operation), null);
    state.idamboxUser = identity;
    state.idamboxClient = { clientId: "lms", application: "lms" };
    assert.equal(admittedFunctionApiGrants(state, "csrm", operation), null);
    assert.equal((await evaluateFunctionApiGate(strapi as never, state, { application: "csrm", operation })).ok, false);
    delete state.idamboxClient;
    await assert.rejects(readEffectiveAccess(strapi as never, identity, "csrm", state), /CSRM FunctionAPI access is denied/);
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_APP_CSRM_ENABLED;
    else process.env.IDAMBOX_APP_CSRM_ENABLED = saved;
  }
});
