import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import csrmAuthorization from "../src/policies/csrm-authorization";
import { captureSecurityEvents, type CapturedSecurityEvent } from "./helpers/export-files";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 (D-52 to D-54; ASSESS-23 criteria 1 to 3; docs/contract-gaps/phase-17-participant-read.md "The People
 * Search"): the mounted people search. Two to 100 characters and no other parameter; at most 20 eligible people by
 * display name, each documentId and displayName only; the service identity refused 403 in the people search's own
 * sentence whatever it holds; and one people.search security event line per search the controller handles. Registered
 * source services stay excluded before the 20-person limit: iam's iam-human-selectors.integration.test.ts proves it,
 * run unchanged beside this file.
 */

type Json = Record<string, any>;

const USER = "api::idambox-user.idambox-user";
const PEOPLE_SEARCH_REFUSED_TO_AUTOMATION = "CSRM people search is refused to automation identities.";
const PEOPLE_SEARCH_INVALID = "CSRM people search is invalid.";

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

let inactiveIds: string[] = [];
let agentRoleHolderId = "";
let activeAlphaIds: string[] = [];

before(async () => {
  const harness = await harnessPromise;
  for (let index = 0; index < 10; index++) {
    const label = String(index).padStart(2, "0");
    const inactive = index === 3 || index === 4;
    const agent = index === 5;
    const documentId = await harness.createUserFixture({
      email: `people-search-${label}@example.test`,
      username: `people-search-${label}`,
      displayName: `Alpha Search ${label}`,
      accountStatus: inactive ? "inactive" : "active",
      ...(agent ? { roles: ["Security Analyst Agent"] as const } : {}),
    });
    if (inactive) inactiveIds.push(documentId);
    else if (agent) agentRoleHolderId = documentId;
    else activeAlphaIds.push(documentId);
  }
});

async function search(harness: AuthorizationHttpHarness, query: string, identity: string): Promise<Response> {
  return harness.request({ path: `/api/v1/users${query}`, identity });
}

async function rowsOf(response: Response): Promise<Json[]> {
  assert.equal(response.status, 200, await response.clone().text());
  const body = await response.json() as { data: Json[] };
  assert.ok(Array.isArray(body.data), "PEOPLE_SEARCH_DATA_NOT_A_LIST");
  return body.data;
}

async function messageOf(response: Response): Promise<string> {
  return ((await response.json()) as { error: { message: string } }).error.message;
}

/** Runs `action` while recording the security event lines Strapi's logger writes (19-04's injected sink). */
async function withSecurityEvents<T>(harness: AuthorizationHttpHarness, action: () => Promise<T>): Promise<{ result: T; events: readonly CapturedSecurityEvent[] }> {
  const capture = await harness.withBackendFixture(async (backend) => captureSecurityEvents(backend));
  try {
    const result = await action();
    return { result, events: capture.events() };
  } finally {
    capture.restore();
  }
}

function peopleSearchEvents(events: readonly CapturedSecurityEvent[]): CapturedSecurityEvent[] {
  return events.filter((entry) => entry.event.event === "people.search");
}

async function displayNameOf(harness: AuthorizationHttpHarness, documentId: string): Promise<string> {
  return harness.withBackendFixture(async (backend) => {
    const user = await (backend.documents(USER) as unknown as { findOne: (input: Json) => Promise<Json | null> })
      .findOne({ documentId, fields: ["displayName"] });
    assert.ok(user && typeof user.displayName === "string", "PEOPLE_SEARCH_ACTOR_MISSING");
    return user.displayName as string;
  });
}

/** The authorization policy configuration of the mounted people search route, as Strapi registered it. */
type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[] } }> };
function mountedSearchPolicyConfig(harness: AuthorizationHttpHarness): Promise<PolicyConfig> {
  return harness.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, MountedRouter> }> }).apis["csrm-risk"]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === "GET" && candidate.path === "/v1/users");
    assert.ok(route, "PEOPLE_SEARCH_ROUTE_MISSING");
    const policy = route.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, "PEOPLE_SEARCH_ROUTE_POLICY_MISSING");
    return (policy as { config: PolicyConfig }).config;
  });
}

/*
 * Strapi answers a policy refusal over HTTP with its generic body, so the exact sentence is read by running the route's
 * own policy configuration through the mounted policy, against this database's grants (the exports tests' pattern).
 * Null when the policy admits the caller.
 */
async function policyRefusal(harness: AuthorizationHttpHarness, config: PolicyConfig, userDocumentId: string): Promise<string | null> {
  return harness.withBackendFixture(async (backend) => {
    let refusal: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: { search: "Alpha" }, forbidden: (message: string) => { refusal = message; } },
      config,
      { strapi: backend },
    );
    return allowed ? null : refusal ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

/** Every IdamBox User as persisted, so a refused search is proven to change nothing. */
async function usersSnapshot(harness: AuthorizationHttpHarness): Promise<string> {
  return harness.withBackendFixture(async (backend) => {
    const users = await (backend.documents(USER) as unknown as { findMany: (input: Json) => Promise<Json[]> })
      .findMany({ fields: ["documentId", "displayName", "accountStatus", "updatedAt"], sort: ["documentId:asc"], limit: 1000 });
    return JSON.stringify(users);
  });
}

test("Jane's two-letter search answers only active people who do not hold the agent role, two fields each, at most 20, by display name", async () => {
  const harness = await harnessPromise;
  const rows = await rowsOf(await search(harness, "?search=al", harness.identities.owner));
  assert.ok(rows.length > 0 && rows.length <= 20, `PEOPLE_SEARCH_BOUND_${rows.length}`);
  for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["displayName", "documentId"], "PEOPLE_SEARCH_PROJECTION_OPEN");
  const ids = rows.map((row) => row.documentId as string);
  for (const id of [...inactiveIds, agentRoleHolderId, harness.users.serviceAnalystAgent, harness.users.inactiveAnalyst]) {
    assert.equal(ids.includes(id), false, `PEOPLE_SEARCH_INELIGIBLE_RESULT_${id}`);
  }

  const alpha = await rowsOf(await search(harness, "?search=Alpha%20Search", harness.identities.owner));
  assert.deepEqual(alpha.map((row) => row.documentId).sort(), [...activeAlphaIds].sort(), "PEOPLE_SEARCH_ELIGIBLE_SET");
  const names = alpha.map((row) => row.displayName as string);
  assert.deepEqual(names, [...names].sort(), "PEOPLE_SEARCH_UNSORTED");
  assert.doesNotMatch(JSON.stringify(alpha), /@example\.test|people-search-|externalSubject|roles/, "PEOPLE_SEARCH_DISCLOSES_ACCOUNT_FIELDS");
});

test("a one-letter term, an unknown parameter, an over-long term and a missing term answer 400", async () => {
  const harness = await harnessPromise;
  for (const query of ["?search=a", "?search=%20a%20", "?search=al&limit=5", `?search=${"x".repeat(101)}`, "", "?search="]) {
    const response = await search(harness, query, harness.identities.owner);
    assert.equal(response.status, 400, `PEOPLE_SEARCH_ACCEPTED_${query}`);
    assert.equal(await messageOf(response), PEOPLE_SEARCH_INVALID, `PEOPLE_SEARCH_MESSAGE_${query}`);
  }
});

test("the Requestor, the analyst and a risk owner search with 200; the service identity is refused 403 in the people search's sentence and nothing changes", async () => {
  const harness = await harnessPromise;
  for (const identity of [harness.identities.owner, harness.identities.analyst, harness.identities.riskOwner, harness.identities.otherRequestor]) {
    assert.ok(Array.isArray(await rowsOf(await search(harness, "?search=Alpha", identity))), `PEOPLE_SEARCH_REFUSED_${identity}`);
  }
  const persisted = await usersSnapshot(harness);
  const { result: refused, events } = await withSecurityEvents(harness, () => search(harness, "?search=Alpha", harness.identities.serviceAnalystAgent));
  assert.equal(refused.status, 403);
  assert.doesNotMatch(await refused.text(), /Alpha Search|@example\.test/, "PEOPLE_SEARCH_REFUSAL_DISCLOSES_PEOPLE");
  const config = await mountedSearchPolicyConfig(harness);
  assert.equal(config.operation, "GET:/api/v1/users?search={query}", "PEOPLE_SEARCH_POLICY_OPERATION");
  const message = await policyRefusal(harness, config, harness.users.serviceAnalystAgent);
  assert.equal(message, PEOPLE_SEARCH_REFUSED_TO_AUTOMATION);
  assert.doesNotMatch(String(message), /export|notification/i, "PEOPLE_SEARCH_REFUSAL_IN_ANOTHER_FAMILYS_SENTENCE");
  for (const user of [harness.users.owner, harness.users.analyst, harness.users.riskOwner]) {
    assert.equal(await policyRefusal(harness, config, user), null, `PEOPLE_SEARCH_POLICY_REFUSED_${user}`);
  }
  assert.deepEqual(peopleSearchEvents(events), [], "POLICY_DENIAL_LOGGED_AS_A_PEOPLE_SEARCH");
  assert.equal(await usersSnapshot(harness), persisted, "PEOPLE_SEARCH_REFUSAL_CHANGED_PERSISTENCE");
});

test("each handled search writes exactly one people.search line, never a result", async () => {
  const harness = await harnessPromise;
  const jane = { documentId: harness.users.owner, displayName: await displayNameOf(harness, harness.users.owner) };
  const { result, events } = await withSecurityEvents(harness, async () => {
    const first = await rowsOf(await search(harness, "?search=Alpha%20Search", harness.identities.owner));
    const second = await rowsOf(await search(harness, "?search=%20al%20", harness.identities.owner));
    return { first, second };
  });
  const lines = peopleSearchEvents(events);
  assert.equal(lines.length, 2, "PEOPLE_SEARCH_LINE_COUNT");
  assert.deepEqual(lines.map((line) => line.level), ["info", "info"]);
  const [first, second] = lines.map((line) => line.event);
  assert.deepEqual(Object.keys(first!), ["event", "schemaVersion", "at", "actor", "term", "resultCount", "outcome"]);
  assert.deepEqual(first!.actor, jane);
  assert.equal(first!.term, "Alpha Search");
  assert.equal(first!.resultCount, result.first.length);
  assert.equal(first!.outcome, "searched");
  assert.match(String(first!.at), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(second!.term, "al");
  assert.equal(second!.resultCount, result.second.length);
  const serialised = JSON.stringify(lines);
  for (const row of [...result.first, ...result.second]) {
    assert.equal(serialised.includes(row.documentId as string), false, "PEOPLE_SEARCH_LINE_HOLDS_A_RESULT");
  }

  const refusals = await withSecurityEvents(harness, async () => {
    for (const query of ["?search=a", "?search=al&limit=5", `?search=${"x".repeat(101)}`, ""]) {
      assert.equal((await search(harness, query, harness.identities.owner)).status, 400, `PEOPLE_SEARCH_ACCEPTED_${query}`);
    }
  });
  const refused = peopleSearchEvents(refusals.events).map((line) => line.event);
  assert.deepEqual(refused.map((event) => [event.outcome, event.reason, event.term, event.resultCount]), [
    ["refused", "TERM_TOO_SHORT", "a", 0],
    ["refused", "UNKNOWN_PARAMETER", "al", 0],
    ["refused", "TERM_TOO_LONG", null, 0],
    ["refused", "TERM_MISSING", null, 0],
  ]);
  for (const event of refused) assert.deepEqual(event.actor, jane);
});

test("the term is matched literally: `%`, `_` and `!` match only themselves, so a wildcard never lists everyone (BA-03; D-52)", async () => {
  const harness = await harnessPromise;
  const literal = await harness.createUserFixture({
    email: "people-search-literal@example.test",
    username: "people-search-literal",
    displayName: "Wild 100%_Card! Person",
    accountStatus: "active",
  });
  // Two wildcard characters would match every name; literally, nobody but the one person holding them.
  for (const [query, expected] of [
    ["?search=__", []],
    ["?search=%25%25", []],
    ["?search=!!", []],
    ["?search=%25_", [literal]],
    ["?search=0%25", [literal]],
    ["?search=d!", [literal]],
    ["?search=_c", [literal]],
    ["?search=!%25", []],
  ] as const) {
    const rows = await rowsOf(await search(harness, query, harness.identities.owner));
    assert.deepEqual(rows.map((row) => row.documentId), expected, `PEOPLE_SEARCH_LITERAL_${query}`);
  }
});
