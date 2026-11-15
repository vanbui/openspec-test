import assert from "node:assert/strict";
import test from "node:test";

import {
  parsePeopleSearchQuery,
  peopleSearchLogTerm,
  PEOPLE_SEARCH_LIMIT,
  PEOPLE_SEARCH_MAX_LENGTH,
  PEOPLE_SEARCH_MIN_LENGTH,
} from "../src/api/csrm-assessment/services/assessment-scope";
import {
  formatSecurityEventLine,
  PEOPLE_SEARCH_SECURITY_EVENT_NAMES,
  recordPeopleSearch,
  SECURITY_EVENT_LEVELS,
  SECURITY_EVENT_PREFIX,
  securityEventLevel,
  type PeopleSearchSecurityEvent,
} from "../src/csrm/audit/security-event-log";
import {
  findEligiblePeopleByName,
  literalNamePattern,
  isEligiblePerson,
  SECURITY_ANALYST_AGENT_ROLE_NAME,
} from "../src/csrm/people/eligible-person";

/*
 * Phase 17 (D-52, D-54; ASSESS-23 criteria 1 to 3; docs/contract-gaps/phase-17-participant-read.md "The People
 * Search"): the hardened people search's parser, its set-level eligible-people query and its one log line.
 */

const AT = new Date(Date.UTC(2026, 10, 6, 9, 30, 0, 123));
const ACTOR = { documentId: "user-jane", displayName: "Jane Doe" };

test("the people search parser takes only the search key, with 2 to 100 characters after trimming", () => {
  assert.equal(PEOPLE_SEARCH_MIN_LENGTH, 2);
  assert.equal(PEOPLE_SEARCH_MAX_LENGTH, 100);
  assert.equal(PEOPLE_SEARCH_LIMIT, 20);
  assert.deepEqual(parsePeopleSearchQuery({ search: "a" }), { ok: false, reason: "TERM_TOO_SHORT" });
  assert.deepEqual(parsePeopleSearchQuery({ search: " a " }), { ok: false, reason: "TERM_TOO_SHORT" });
  assert.deepEqual(parsePeopleSearchQuery({ search: "x".repeat(101) }), { ok: false, reason: "TERM_TOO_LONG" });
  assert.deepEqual(parsePeopleSearchQuery({}), { ok: false, reason: "TERM_MISSING" });
  assert.deepEqual(parsePeopleSearchQuery({ search: "   " }), { ok: false, reason: "TERM_MISSING" });
  assert.deepEqual(parsePeopleSearchQuery({ search: "al", page: "1" }), { ok: false, reason: "UNKNOWN_PARAMETER" });
  assert.deepEqual(parsePeopleSearchQuery({ search: ["al", "be"] }), { ok: false, reason: "UNKNOWN_PARAMETER" });
  assert.deepEqual(parsePeopleSearchQuery(null), { ok: false, reason: "UNKNOWN_PARAMETER" });
  assert.deepEqual(parsePeopleSearchQuery({ search: " al " }), { ok: true, term: "al" });
  assert.deepEqual(parsePeopleSearchQuery({ search: "y".repeat(100) }), { ok: true, term: "y".repeat(100) });
});

test("the logged term is the trimmed term for a search, a short term and an unknown parameter, and null otherwise (A6)", () => {
  assert.equal(peopleSearchLogTerm({ search: " al " }, parsePeopleSearchQuery({ search: " al " })), "al");
  assert.equal(peopleSearchLogTerm({ search: " a " }, parsePeopleSearchQuery({ search: " a " })), "a");
  assert.equal(peopleSearchLogTerm({ search: "al", page: "1" }, parsePeopleSearchQuery({ search: "al", page: "1" })), "al");
  assert.equal(peopleSearchLogTerm({ search: "x".repeat(101) }, parsePeopleSearchQuery({ search: "x".repeat(101) })), null);
  assert.equal(peopleSearchLogTerm({}, parsePeopleSearchQuery({})), null);
  // An unknown parameter beside an over-long or malformed term never logs that term.
  assert.equal(peopleSearchLogTerm({ search: "x".repeat(101), page: "1" }, parsePeopleSearchQuery({ search: "x".repeat(101), page: "1" })), null);
  assert.equal(peopleSearchLogTerm({ search: ["al", "be"] }, parsePeopleSearchQuery({ search: ["al", "be"] })), null);
});

type FakeUser = {
  documentId: string;
  displayName: string;
  accountStatus: "active" | "inactive";
  roles: Array<{ name: string }>;
  email: string;
  username: string;
};

type FindManyCall = { uid: string; params: Record<string, unknown> };

/**
 * An in-memory Document Service over exactly the filter shapes the agent-role read sends, and a knex connection whose
 * `raw` answers the literal name match's one SELECT (17-REVIEW BA-03) from its bindings, recorded as one call.
 */
function fakeStrapi(users: FakeUser[], serviceUserIds: string[], options: { agentCap?: number } = {}) {
  const calls: FindManyCall[] = [];
  const strapi = {
    documents(uid: string) {
      return {
        async findOne(): Promise<unknown> {
          throw new Error("UNEXPECTED_FIND_ONE");
        },
        async findMany(params: Record<string, unknown>): Promise<unknown[]> {
          calls.push({ uid, params });
          if (uid === "api::identity-source.identity-source") {
            const start = Number(params.start ?? 0);
            const limit = Number(params.limit ?? 500);
            return serviceUserIds.slice(start, start + limit).map((id, index) => ({ documentId: `source-${start + index}`, serviceUser: { documentId: id } }));
          }
          assert.equal(uid, "api::idambox-user.idambox-user");
          const filters = (params.filters ?? {}) as Record<string, any>;
          if (filters.roles) {
            assert.deepEqual(filters, { roles: { name: { $eq: SECURITY_ANALYST_AGENT_ROLE_NAME } } }, "AGENT_ROLE_FILTER_SHAPE");
            const holders = users.filter((user) => user.roles.some((role) => role.name === SECURITY_ANALYST_AGENT_ROLE_NAME));
            const cap = options.agentCap ?? holders.length;
            return Array.from({ length: Math.max(cap, holders.length) }, (_, index) => ({ documentId: holders[index]?.documentId ?? `agent-filler-${index}` }))
              .slice(0, Number(params.limit));
          }
          throw new Error("UNEXPECTED_USER_READ");
        },
      };
    },
    db: {
      connection: {
        async raw(sql: string, bindings: readonly unknown[]) {
          calls.push({ uid: "knex:raw", params: { sql, bindings: [...bindings] } });
          const [status, pattern, bound] = bindings as [string, string, number];
          const term = pattern.slice(1, -1).replace(/!(.)/g, "$1").toLowerCase();
          return users
            .filter((user) => user.accountStatus === status)
            .filter((user) => user.displayName.toLowerCase().includes(term))
            .sort((left, right) => left.displayName.localeCompare(right.displayName))
            .slice(0, bound)
            .map((user) => ({ document_id: user.documentId, display_name: user.displayName }));
        },
      },
    },
  };
  return { strapi, calls };
}

function person(index: number, overrides: Partial<FakeUser> = {}): FakeUser {
  const label = String(index).padStart(2, "0");
  return {
    documentId: `user-${label}`, displayName: `Alpha Search ${label}`, accountStatus: "active", roles: [{ name: "Requestor" }],
    email: `alpha-${label}@example.test`, username: `alpha-${label}`, ...overrides,
  };
}

test("findEligiblePeopleByName returns at most 20 eligible people by display name, as documentId and displayName only", async () => {
  const users: FakeUser[] = [
    ...Array.from({ length: 24 }, (_, index) => person(index)),
    person(90, { displayName: "Alpha Search Inactive", accountStatus: "inactive" }),
    person(91, { displayName: "Alpha Search Agent", roles: [{ name: "Requestor" }, { name: SECURITY_ANALYST_AGENT_ROLE_NAME }] }),
    person(92, { displayName: "Alpha Search Service" }),
    person(93, { displayName: "Alpha Search Protected Analyst", roles: [{ name: "Security Analyst" }] }),
    person(94, { displayName: "Beta Person" }),
  ];
  const { strapi, calls } = fakeStrapi(users, ["user-92"]);
  const rows = await findEligiblePeopleByName(strapi as never, "alpha search");
  assert.equal(rows.length, 20, "PEOPLE_SEARCH_LIMIT_NOT_APPLIED");
  for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["displayName", "documentId"], "PEOPLE_SEARCH_PROJECTION_OPEN");
  const ids = rows.map((row) => row.documentId);
  for (const excluded of ["user-90", "user-91", "user-92", "user-94"]) assert.equal(ids.includes(excluded), false, `PEOPLE_SEARCH_INCLUDED_${excluded}`);
  // Every returned person would also pass the one eligible-person predicate (D-16), the registered-service binding included.
  for (const id of ids) {
    const user = users.find((entry) => entry.documentId === id)!;
    assert.equal(isEligiblePerson({ ...user, registeredSourceService: id === "user-92" }), true, `PEOPLE_SEARCH_INELIGIBLE_${id}`);
  }
  // The protected human analyst stays searchable (iam's position (1)).
  const protectedRows = await findEligiblePeopleByName(strapi as never, "Protected");
  assert.deepEqual(protectedRows.map((row) => row.documentId), ["user-93"]);

  const search = calls.filter((call) => call.uid === "knex:raw")[0]!;
  // One literal SELECT over-fetching by the two excluded people (the agent and the registered service).
  assert.deepEqual(search.params, {
    sql: "SELECT document_id, display_name FROM idambox_users WHERE account_status = ? AND LOWER(display_name) LIKE LOWER(?) ESCAPE '!' ORDER BY display_name ASC LIMIT ?",
    bindings: ["active", "%alpha search%", 22],
  }, "PEOPLE_SEARCH_QUERY_SHAPE");
  assert.equal(JSON.stringify(search.params).includes("$not\""), false, "PEOPLE_SEARCH_USES_A_JOIN_NOT");
  const agentRead = calls.find((call) => (call.params.filters as Record<string, unknown> | undefined)?.roles)!;
  assert.deepEqual(agentRead.params.fields, ["documentId"]);
  assert.equal(agentRead.params.limit, 1000);
});

test("the name pattern escapes `!`, `%` and `_` with `!`, so the term matches literally (BA-03)", () => {
  assert.equal(literalNamePattern("al"), "%al%");
  assert.equal(literalNamePattern("1%_a!"), "%1!%!_a!!%");
});

test("findEligiblePeopleByName over-fetches only by the excluded count, and fails closed when the agent-role read reaches its cap", async () => {
  const { strapi, calls } = fakeStrapi([person(1)], []);
  assert.deepEqual(await findEligiblePeopleByName(strapi as never, "alpha"), [{ documentId: "user-01", displayName: "Alpha Search 01" }]);
  const search = calls.find((call) => call.uid === "knex:raw")!;
  assert.equal((search.params.bindings as unknown[])[2], 20, "OVER_FETCH_WITHOUT_EXCLUSION");

  const capped = fakeStrapi([person(1)], [], { agentCap: 1000 });
  await assert.rejects(findEligiblePeopleByName(capped.strapi as never, "alpha"), /PEOPLE_SEARCH_AGENT_ROLE_CAP/);
  assert.equal(capped.calls.some((call) => call.uid === "knex:raw"), false,
    "SEARCH_RAN_AFTER_A_CAPPED_EXCLUSION");
});

test("excluded people who sort first are left out and 20 eligible people still come back (17-REVIEW BA-03)", async () => {
  const users: FakeUser[] = [
    person(80, { displayName: "Alpha Aaron Agent", roles: [{ name: "Requestor" }, { name: SECURITY_ANALYST_AGENT_ROLE_NAME }] }),
    person(81, { displayName: "Alpha Abby Service" }),
    ...Array.from({ length: 22 }, (_, index) => person(index)),
  ];
  const { strapi } = fakeStrapi(users, ["user-81"]);
  const rows = await findEligiblePeopleByName(strapi as never, "alpha");
  assert.equal(rows.length, 20, "EXCLUSION_COST_ELIGIBLE_PEOPLE");
  assert.deepEqual(rows.map((row) => row.documentId), Array.from({ length: 20 }, (_, index) => `user-${String(index).padStart(2, "0")}`));
});

type RecordedLine = { level: "info" | "warn"; line: string };

function recordingSink() {
  const lines: RecordedLine[] = [];
  return { lines, logger: { info: (line: string) => lines.push({ level: "info", line }), warn: (line: string) => lines.push({ level: "warn", line }) } };
}

function parse(line: string): Record<string, unknown> {
  assert.ok(line.startsWith(`${SECURITY_EVENT_PREFIX} `), "PEOPLE_SEARCH_LINE_PREFIX");
  return JSON.parse(line.slice(SECURITY_EVENT_PREFIX.length + 1)) as Record<string, unknown>;
}

test("recordPeopleSearch writes one people.search line at info: UTC time, the actor, the term, the count and the outcome, never a result", () => {
  assert.deepEqual([...PEOPLE_SEARCH_SECURITY_EVENT_NAMES], ["people.search"]);
  assert.equal((SECURITY_EVENT_LEVELS as Readonly<Record<string, string>>)["people.search"], "info");
  const { lines, logger } = recordingSink();
  recordPeopleSearch(logger, { actor: ACTOR, term: "al", resultCount: 7, outcome: "searched" }, AT);
  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.level, "info");
  const parsed = parse(lines[0]!.line);
  assert.deepEqual(parsed, {
    event: "people.search", schemaVersion: 1, at: "2026-11-06T09:30:00.123Z", actor: ACTOR, term: "al", resultCount: 7, outcome: "searched",
  });
  for (const key of ["data", "results", "people", "email", "username", "externalSubject", "roles", "displayNames", "documentIds"]) {
    assert.equal(key in parsed, false, `PEOPLE_SEARCH_LINE_HOLDS_${key}`);
  }
});

test("a refused people search logs its closed reason after the outcome, a null term, and stays at info", () => {
  const { lines, logger } = recordingSink();
  recordPeopleSearch(logger, { actor: ACTOR, term: "a", resultCount: 0, outcome: "refused", reason: "TERM_TOO_SHORT" }, AT);
  recordPeopleSearch(logger, { actor: ACTOR, term: null, resultCount: 0, outcome: "refused", reason: "TERM_TOO_LONG" }, AT);
  assert.deepEqual(lines.map((line) => line.level), ["info", "info"]);
  const short = parse(lines[0]!.line);
  assert.equal(short.term, "a");
  assert.equal(short.reason, "TERM_TOO_SHORT");
  assert.equal(Object.keys(short).slice(-1)[0], "reason", "the reason follows the outcome");
  assert.equal(parse(lines[1]!.line).term, null);
});

test("the people.search line closes its keys, cuts the term as an export's search and drops anything a caller adds", () => {
  const event = {
    name: "people.search",
    actor: { documentId: "user-jane", displayName: "Jane\u0000 Doe‮" },
    term: "t".repeat(300) + "\u0007",
    resultCount: 1.5,
    outcome: "searched; drop",
    reason: "not a reason",
    results: [{ documentId: "user-01", displayName: "Alpha Search 01" }],
    email: "jane@example.test",
  } as unknown as PeopleSearchSecurityEvent;
  const parsed = parse(formatSecurityEventLine(event, AT));
  assert.deepEqual(Object.keys(parsed), ["event", "schemaVersion", "at", "actor", "term", "resultCount", "outcome", "reason"]);
  assert.equal(parsed.term, "t".repeat(255));
  assert.deepEqual(parsed.actor, { documentId: "user-jane", displayName: "Jane Doe" });
  assert.equal(parsed.resultCount, null);
  assert.equal(parsed.outcome, "invalid");
  assert.equal(parsed.reason, "INVALID_REASON");
  assert.equal(securityEventLevel(event), "info");
});
