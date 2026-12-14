import assert from "node:assert/strict";
import test, { after } from "node:test";

import { SERVICE_IDENTITY_REFUSED_OPERATIONS } from "../src/policies/csrm-authorization";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-16; D-09, D-02; reverses 12 D-33 and 16 D-44 in part; R-08-42; T-22-41, T-22-42): the service agent's
 * role review concludes with every explicit grant of role.security_analyst_agent withdrawn. The seeded agent identity
 * (`serviceAnalystAgent`, holding the Security Analyst Agent role alone) keeps only the Requestor birthright, less every
 * operation Strapi refuses the service identity: it reads neither the risk register nor the analyst review queue, its
 * own effective access lists birthright operations only, it still raises and reads its own request, and the Admin's
 * access review still flags it (`holds-agent-role`) for deactivation in the identity platform.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json; text: string };
type Rows = { count: (query?: Json) => Promise<number> };
type Backend = { db: { query: (uid: string) => Rows } };

const RISK_UID = "api::csrm-risk.csrm-risk";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

let sequence = 0;

async function send(h: Harness, identity: string, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, identity, ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

/** The rows a refused read must leave as they were: the register, the requests and the assessments. */
function persisted(h: Harness): Promise<number[]> {
  return h.withBackendFixture(async (strapi) => {
    const backend = strapi as unknown as Backend;
    return Promise.all([RISK_UID, REQUEST_UID, ASSESSMENT_UID].map((uid) => backend.db.query(uid).count()));
  });
}

async function operationsOf(h: Harness, identity: string): Promise<string[]> {
  const reply = await send(h, identity, "/api/v1/me/access");
  assert.equal(reply.status, 200, `ME_ACCESS_${identity}: ${reply.text.slice(0, 300)}`);
  return (reply.body.data as { operations: string[] }).operations;
}

test("the agent can no longer read the risk register or the analyst review queue, each refused with persistence unchanged (D-09)", async () => {
  const h = await harnessPromise;
  // The human Security Analyst still reads both, so each refusal is the agent's alone.
  for (const readPath of ["/api/v1/risks", "/api/v1/assessment_requests?pagination[page]=1&pagination[pageSize]=10"]) {
    const analyst = await send(h, h.identities.analyst, readPath);
    assert.equal(analyst.status, 200, `ANALYST_READ_${readPath}: ${analyst.text.slice(0, 300)}`);
    const before = await persisted(h);
    const agent = await send(h, h.identities.serviceAnalystAgent, readPath);
    assert.equal(agent.status, 403, `AGENT_READ_NOT_REFUSED_${readPath}: ${agent.text.slice(0, 300)}`);
    assert.equal(agent.body.data ?? null, null, `AGENT_REFUSAL_DISCLOSED_DATA_${readPath}`);
    assert.deepEqual(await persisted(h), before, `AGENT_REFUSAL_WROTE_${readPath}`);
  }
});

test("the agent's effective access lists only birthright operations, none the service identity is refused (D-09)", async () => {
  const h = await harnessPromise;
  const jane = await operationsOf(h, h.identities.owner);
  const agent = await operationsOf(h, h.identities.serviceAnalystAgent);
  // Jane holds the Requestor birthright alone; the agent holds exactly that, less every service-identity refusal.
  assert.deepEqual(agent, jane.filter((operation) => !SERVICE_IDENTITY_REFUSED_OPERATIONS.has(operation)), "AGENT_ACCESS_IS_NOT_THE_BIRTHRIGHT");
  for (const operation of agent) {
    assert.equal(SERVICE_IDENTITY_REFUSED_OPERATIONS.has(operation), false, `AGENT_OFFERED_A_REFUSED_OPERATION_${operation}`);
  }
  for (const operation of ["GET:/api/v1/risks", "GET:/api/v1/assessment_requests", "GET:/api/v1/risk_assessments"]) {
    assert.equal(agent.includes(operation), false, `AGENT_STILL_HOLDS_${operation}`);
  }
});

test("the agent still raises and reads its own request through the Requestor birthright (D-09)", async () => {
  const h = await harnessPromise;
  sequence += 1;
  const title = `Agent birthright request ${process.pid}-${sequence}`;
  const before = await h.countRequestsForUser(h.users.serviceAnalystAgent);
  const created = await send(h, h.identities.serviceAnalystAgent, "/api/csrm-assessment-requests",
    json("POST", { data: { requestNumber: `AGENT-OWN-${process.pid}-${sequence}`, title, requestStatus: "draft" } }));
  // Strapi's core create answers 200.
  assert.equal(created.status, 200, `AGENT_CANNOT_RAISE_A_REQUEST: ${created.text.slice(0, 300)}`);
  const documentId = String((created.body.data as Json).documentId);
  assert.equal(await h.countRequestsForUser(h.users.serviceAnalystAgent), before + 1, "AGENT_REQUEST_IS_NOT_ITS_OWN");
  const read = await send(h, h.identities.serviceAnalystAgent, `/api/csrm-assessment-requests/${encodeURIComponent(documentId)}`);
  assert.equal(read.status, 200, `AGENT_CANNOT_READ_ITS_REQUEST: ${read.text.slice(0, 300)}`);
  assert.equal((read.body.data as Json).title, title, "AGENT_READ_ANOTHER_REQUEST");
});

test("the Admin's role holders read still lists the agent identity with the holds-agent-role note (D-09, T-22-42)", async () => {
  const h = await harnessPromise;
  const reply = await send(h, h.identities.admin, "/api/v1/role_holders?role=security-analyst-agent&pageSize=100&page=1");
  assert.equal(reply.status, 200, `ROLE_HOLDERS: ${reply.text.slice(0, 300)}`);
  const people = (reply.body.data as { people: Array<{ documentId: string; reviewNotes: Array<{ code: string }> }> }).people;
  const agent = people.find((person) => person.documentId === h.users.serviceAnalystAgent);
  assert.ok(agent, "AGENT_NOT_LISTED");
  assert.deepEqual(agent.reviewNotes, [{ code: "holds-agent-role" }], "AGENT_NOTE");
});
