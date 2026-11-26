import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

import {
  PARTICIPATION_SQL_NAMES,
  participantsOf,
  participationFactsFrom,
  participationOf,
  whereViewerMayReadAssessment,
  whereViewerParticipates,
  type ParticipantPart,
  type ParticipationFacts,
} from "../src/api/csrm-assessment/services/assessment-participation";
import {
  PARTICIPATION_POPULATE,
  isReleasedAssessment,
  whereAssessmentReadable,
  whereAssessmentReleased,
} from "../src/api/csrm-assessment/services/released-assessment-read";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 the participation oracle (D-22, D-23, D-30; research Pattern 1, the Phase 7 D-21 and D-30 pattern). The SQL
 * twin of participationOf, whereViewerMayReadAssessment and whereViewerParticipates, selects exactly the assessments the
 * pure rule admits, on 17-03's ten cases (the Requestor, an owner, both, a former owner, an owner of withdrawn Risks only,
 * before the gate, legacy released, legacy unreleased, an analyst named owner, and Maya). participantsOf, the one
 * enumeration of an assessment's participants, lists exactly the people participationOf gives a part. Every link-table
 * and column name the twin writes is the name Strapi's metadata resolves for its relation (research Pitfall 5).
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const PARTS: ReadonlyArray<ParticipantPart | undefined> = [undefined, "requestor", "risk-owner", "executive-approver"];

type Json = Record<string, unknown>;
type CaseName = "gatedOwner" | "gatedBoth" | "gatedFormer" | "gatedWithdrawn" | "beforeGate" | "legacyReleased" | "legacyUnreleased" | "gatedAnalystOwner" | "gatedReleased"
  // Phase 17.1 (D-18; 17.1-08): the named executive approver, on an active, a withdrawn and a not-yet-shared Risk, and Jane in all three parts.
  | "gatedApprover" | "gatedWithdrawnApprover" | "beforeGateApprover" | "gatedJaneThree";
type ViewerName = "jane" | "riskOwner" | "maya" | "bob" | "approver";

const GATE = "2026-11-06T01:00:00.000Z";
const RELEASED_AT = "2026-11-06T02:00:00.000Z";

let fixturesPromise: Promise<{ ids: Record<CaseName, string>; facts: Record<CaseName, ParticipationFacts>; viewers: Record<ViewerName, { documentId: string; rowId: number }> }> | null = null;

/** One assessment per case, each on its own request by Jane, with its Risks' owners and withdrawal facts. */
function fixtures() {
  fixturesPromise ??= (async () => {
    const h = await harnessPromise;
    const users = { jane: h.users.owner, riskOwner: h.users.riskOwner, maya: h.users.otherRequestor, bob: h.users.analyst, approver: h.users.executiveApprover };
    const specs: Record<CaseName, { gated: boolean; released: boolean; risks: Array<{ owner: ViewerName | null; approver?: ViewerName; withdrawn?: boolean }> }> = {
      gatedOwner: { gated: true, released: false, risks: [{ owner: "riskOwner" }, { owner: null }] },
      gatedBoth: { gated: true, released: false, risks: [{ owner: "riskOwner" }, { owner: "jane" }, { owner: "riskOwner" }] },
      gatedFormer: { gated: true, released: false, risks: [{ owner: "jane" }] },
      gatedWithdrawn: { gated: true, released: false, risks: [{ owner: "riskOwner", withdrawn: true }, { owner: "maya", withdrawn: true }] },
      beforeGate: { gated: false, released: false, risks: [{ owner: "riskOwner" }] },
      legacyReleased: { gated: false, released: true, risks: [{ owner: "riskOwner" }] },
      legacyUnreleased: { gated: false, released: false, risks: [{ owner: "riskOwner" }] },
      gatedAnalystOwner: { gated: true, released: false, risks: [{ owner: "bob" }] },
      gatedReleased: { gated: true, released: true, risks: [{ owner: "riskOwner" }] },
      gatedApprover: { gated: true, released: false, risks: [{ owner: "riskOwner", approver: "approver" }] },
      gatedWithdrawnApprover: { gated: true, released: false, risks: [{ owner: "riskOwner", approver: "approver", withdrawn: true }] },
      beforeGateApprover: { gated: false, released: false, risks: [{ owner: "riskOwner", approver: "approver" }] },
      gatedJaneThree: { gated: true, released: false, risks: [{ owner: "jane" }, { owner: "riskOwner", approver: "jane" }] },
    };
    const ids = {} as Record<CaseName, string>;
    let sequence = 0;
    for (const [name, spec] of Object.entries(specs) as Array<[CaseName, (typeof specs)[CaseName]]>) {
      sequence += 1;
      const number = String(sequence).padStart(2, "0");
      const request = await h.createFixtureDocument(REQUEST_UID, {
        requestNumber: `PARTICIPATION-ORACLE-${number}`, title: `Participation oracle ${name}`, requestor: users.jane,
        requestStatus: spec.released ? "approved" : "under-review",
      });
      const assessment = await h.createFixtureDocument(ASSESSMENT_UID, {
        assessmentNumber: `ASM-2026-PORC${number}`, assessmentStatus: spec.released ? "approved" : "in-review", assessmentRequest: request,
        ...(spec.released ? { approvalDate: RELEASED_AT, assessmentDate: RELEASED_AT, approvedBy: users.bob } : {}),
        ...(spec.gated ? { sharedWithParticipantsAt: GATE, sharedWithParticipantsBy: users.bob } : {}),
      });
      for (const [index, risk] of spec.risks.entries()) {
        const riskId = await h.createFixtureDocument(RISK_UID, {
          riskNumber: `RSK-2026-PORC${number}${index}`, riskStatement: `Participation oracle risk ${index}`, assessment,
          riskOwner: risk.owner === null ? null : users[risk.owner],
          ...(risk.approver === undefined ? {} : { executiveApprover: users[risk.approver] }),
        });
        if (risk.withdrawn) await h.setRiskWithdrawalFactsFixture(riskId, { withdrawnAt: GATE, withdrawnBy: users.bob, withdrawalReason: "Proposed under the wrong Risk Type" });
      }
      ids[name] = assessment;
    }
    return h.withBackendFixture(async (backend: Core.Strapi) => {
      const facts = {} as Record<CaseName, ParticipationFacts>;
      for (const [name, documentId] of Object.entries(ids) as Array<[CaseName, string]>) {
        const document = await backend.documents(ASSESSMENT_UID as never).findOne({ documentId, populate: structuredClone(PARTICIPATION_POPULATE) } as never);
        const loaded = participationFactsFrom(document, isReleasedAssessment);
        assert.ok(loaded, `FACTS_NOT_LOADED_${name}`);
        facts[name] = loaded;
      }
      const viewers = {} as Record<ViewerName, { documentId: string; rowId: number }>;
      for (const [name, documentId] of Object.entries(users) as Array<[ViewerName, string]>) {
        const [row] = await backend.db.connection("idambox_users").where("document_id", documentId).select("id") as Array<{ id: number }>;
        assert.ok(row, `VIEWER_ROW_MISSING_${name}`);
        viewers[name] = { documentId, rowId: Number(row.id) };
      }
      return { ids, facts, viewers };
    });
  })();
  return fixturesPromise;
}

async function selected(apply: (query: Knex.QueryBuilder) => void, ids: readonly string[]): Promise<string[]> {
  const h = await harnessPromise;
  return h.withBackendFixture(async (backend: Core.Strapi) => {
    const query = backend.db.connection.queryBuilder().from("csrm_assessments as a").whereIn("a.document_id", [...ids]).distinct("a.document_id as documentId");
    apply(query);
    return (await query as Array<{ documentId: string }>).map((row) => row.documentId).sort();
  });
}

const released = (query: Knex.QueryBuilder, aliases: { assessment: string; request: string }) => {
  whereAssessmentReleased(query, { assessmentAlias: aliases.assessment, requestAlias: aliases.request });
};

test("oracle: whereViewerMayReadAssessment selects exactly what participationOf(...).mayReadNow admits, on every case", async () => {
  const { ids, facts, viewers } = await fixtures();
  const all = Object.values(ids);
  const expectedReads: Record<ViewerName, CaseName[]> = {
    jane: ["gatedOwner", "gatedBoth", "gatedFormer", "gatedWithdrawn", "legacyReleased", "gatedAnalystOwner", "gatedReleased", "gatedApprover", "gatedWithdrawnApprover", "gatedJaneThree"],
    riskOwner: ["gatedOwner", "gatedBoth", "gatedReleased", "gatedApprover", "gatedJaneThree"],
    maya: [],
    bob: ["gatedAnalystOwner"],
    approver: ["gatedApprover"],
  };
  for (const [name, viewer] of Object.entries(viewers) as Array<[ViewerName, { documentId: string; rowId: number }]>) {
    const pure = (Object.keys(ids) as CaseName[]).filter((key) => participationOf(viewer.documentId, facts[key]).mayReadNow).map((key) => ids[key]).sort();
    assert.deepEqual(pure, expectedReads[name].map((key) => ids[key]).sort(), `PURE_NOT_THE_TEN_CASES_${name}`);
    const sql = await selected((query) => whereViewerMayReadAssessment(query, { viewerId: viewer.rowId, assessmentIdColumn: "a.id", released }), all);
    assert.deepEqual(sql, pure, `SQL_DIFFERS_FROM_PURE_${name}`);
    const composed = await selected((query) => whereAssessmentReadable(query, { assessmentAlias: "a", viewerId: viewer.rowId }), all);
    assert.deepEqual(composed, pure, `READABLE_DIFFERS_FROM_PURE_${name}`);
  }
});

/*
 * Phase 17.1 (D-45; code review TS-09's remaining part; Nyquist validation): the oracle on closed requests. Release and
 * close leaves the request `closed`, and the legacy rule (the Requestor reads a released assessment before any gate)
 * must read it as released exactly as the in-memory facts do: a complete release on a closed request is released, and
 * the request's status alone never is (an approved assessment with no approval date, one with no assessment date, an
 * in-review one). Each case is its own closed request by Jane, so only the release facts differ.
 */
test("oracle on closed requests: the twin and the pure rule read a complete release on a closed request as released and the request's status alone as not, for every viewer (D-45; TS-09)", async () => {
  const h = await harnessPromise;
  const { viewers } = await fixtures();
  const users = { jane: h.users.owner, riskOwner: h.users.riskOwner, bob: h.users.analyst, approver: h.users.executiveApprover };
  type ClosedCase = "closedReleased" | "closedNoApprovalDate" | "closedNoAssessmentDate" | "closedInReview" | "closedGatedReleased";
  const release = { assessmentStatus: "approved", approvalDate: RELEASED_AT, assessmentDate: RELEASED_AT, approvedBy: users.bob };
  const specs: Record<ClosedCase, { assessment: Json; gated: boolean; approver?: boolean }> = {
    closedReleased: { assessment: release, gated: false },
    closedNoApprovalDate: { assessment: { assessmentStatus: "approved", assessmentDate: RELEASED_AT, approvedBy: users.bob }, gated: false },
    closedNoAssessmentDate: { assessment: { assessmentStatus: "approved", approvalDate: RELEASED_AT, approvedBy: users.bob }, gated: false },
    closedInReview: { assessment: { assessmentStatus: "in-review" }, gated: false },
    closedGatedReleased: { assessment: release, gated: true, approver: true },
  };
  const ids = {} as Record<ClosedCase, string>;
  let sequence = 0;
  for (const [name, spec] of Object.entries(specs) as Array<[ClosedCase, (typeof specs)[ClosedCase]]>) {
    sequence += 1;
    const number = String(sequence).padStart(2, "0");
    const request = await h.createFixtureDocument(REQUEST_UID, {
      requestNumber: `PARTICIPATION-CLOSED-${number}`, title: `Participation oracle ${name}`, requestor: users.jane, requestStatus: "closed",
    });
    const assessment = await h.createFixtureDocument(ASSESSMENT_UID, {
      assessmentNumber: `ASM-2026-PCLS${number}`, assessmentRequest: request, ...spec.assessment,
      ...(spec.gated ? { sharedWithParticipantsAt: GATE, sharedWithParticipantsBy: users.bob } : {}),
    });
    await h.createFixtureDocument(RISK_UID, {
      riskNumber: `RSK-2026-PCLS${number}0`, riskStatement: `Participation oracle closed risk ${number}`, assessment, riskOwner: users.riskOwner,
      ...(spec.approver ? { executiveApprover: users.approver } : {}),
    });
    ids[name] = assessment;
  }
  const facts = await h.withBackendFixture(async (backend: Core.Strapi) => {
    const loaded = {} as Record<ClosedCase, ParticipationFacts>;
    for (const [name, documentId] of Object.entries(ids) as Array<[ClosedCase, string]>) {
      const document = await backend.documents(ASSESSMENT_UID as never).findOne({ documentId, populate: structuredClone(PARTICIPATION_POPULATE) } as never);
      const read = participationFactsFrom(document, isReleasedAssessment);
      assert.ok(read, `CLOSED_FACTS_NOT_LOADED_${name}`);
      loaded[name] = read;
    }
    return loaded;
  });
  assert.deepEqual((Object.keys(ids) as ClosedCase[]).filter((key) => facts[key].released).sort(), ["closedGatedReleased", "closedReleased"], "CLOSED_RELEASED_FACTS");

  const all = Object.values(ids);
  const expectedReads: Record<ViewerName, ClosedCase[]> = {
    jane: ["closedReleased", "closedGatedReleased"],
    riskOwner: ["closedGatedReleased"],
    maya: [],
    bob: [],
    approver: ["closedGatedReleased"],
  };
  for (const [name, viewer] of Object.entries(viewers) as Array<[ViewerName, { documentId: string; rowId: number }]>) {
    const expected = expectedReads[name].map((key) => ids[key]).sort();
    const pure = (Object.keys(ids) as ClosedCase[]).filter((key) => participationOf(viewer.documentId, facts[key]).mayReadNow).map((key) => ids[key]).sort();
    assert.deepEqual(pure, expected, `CLOSED_PURE_NOT_THE_CASES_${name}`);
    const sql = await selected((query) => whereViewerMayReadAssessment(query, { viewerId: viewer.rowId, assessmentIdColumn: "a.id", released }), all);
    assert.deepEqual(sql, expected, `CLOSED_SQL_DIFFERS_${name}`);
    const composed = await selected((query) => whereAssessmentReadable(query, { assessmentAlias: "a", viewerId: viewer.rowId }), all);
    assert.deepEqual(composed, expected, `CLOSED_READABLE_DIFFERS_${name}`);
  }
});

test("oracle: whereViewerParticipates with each part equals the pure parts, and ignores the gate", async () => {
  const { ids, facts, viewers } = await fixtures();
  const all = Object.values(ids);
  for (const [name, viewer] of Object.entries(viewers) as Array<[ViewerName, { documentId: string; rowId: number }]>) {
    for (const part of PARTS) {
      const pure = (Object.keys(ids) as CaseName[]).filter((key) => {
        const parts = participationOf(viewer.documentId, facts[key]).parts;
        return part === undefined ? parts.length > 0 : parts.includes(part);
      }).map((key) => ids[key]).sort();
      const sql = await selected((query) => whereViewerParticipates(query, { viewerId: viewer.rowId, assessmentIdColumn: "a.id", part }), all);
      assert.deepEqual(sql, pure, `PARTS_DIFFER_${name}_${part ?? "any"}`);
    }
  }
  // The analyst named owner and the owner before the gate take part; the withdrawn-only owner and the former owner do not.
  const riley = viewers.riskOwner;
  const parts = await selected((query) => whereViewerParticipates(query, { viewerId: riley.rowId, assessmentIdColumn: "a.id", part: "risk-owner" }), all);
  assert.deepEqual(parts, [ids.gatedOwner, ids.gatedBoth, ids.beforeGate, ids.legacyReleased, ids.legacyUnreleased, ids.gatedReleased, ids.gatedApprover, ids.beforeGateApprover, ids.gatedJaneThree].sort(), "OWNER_PARTS_NOT_THE_CASES");
  // Phase 17.1 (D-18): the approver takes part on an active Risk, before the gate too, never on a withdrawn one.
  const approves = await selected((query) => whereViewerParticipates(query, { viewerId: viewers.approver.rowId, assessmentIdColumn: "a.id", part: "executive-approver" }), all);
  assert.deepEqual(approves, [ids.gatedApprover, ids.beforeGateApprover].sort(), "APPROVER_PARTS_NOT_THE_CASES");
});

test("participantsOf lists exactly the people participationOf gives a part, each once, the Requestor first, whatever the gate", async () => {
  const { ids, facts, viewers } = await fixtures();
  const everyone = Object.values(viewers).map((viewer) => viewer.documentId);
  for (const key of Object.keys(ids) as CaseName[]) {
    const listed = participantsOf(facts[key]);
    assert.equal(new Set(listed.map((entry) => entry.personId)).size, listed.length, `LISTED_TWICE_${key}`);
    if (listed.length > 0) assert.equal(listed[0].personId, viewers.jane.documentId, `REQUESTOR_NOT_FIRST_${key}`);
    for (const person of everyone) {
      const participation = participationOf(person, facts[key]);
      const entry = listed.find((candidate) => candidate.personId === person);
      if (participation.parts.length === 0) {
        assert.equal(entry, undefined, `NON_PARTICIPANT_LISTED_${key}`);
      } else {
        assert.deepEqual(entry, { personId: person, parts: participation.parts, ownRiskIds: participation.ownRiskIds, approverRiskIds: participation.approverRiskIds }, `ENTRY_DIFFERS_${key}`);
      }
    }
    assert.deepEqual(participantsOf({ ...facts[key], sharedWithParticipantsAt: null }), listed, `GATE_CHANGED_THE_LIST_${key}`);
    assert.deepEqual(participantsOf({ ...facts[key], sharedWithParticipantsAt: GATE }), listed, `GATE_CHANGED_THE_LIST_${key}`);
  }
  assert.deepEqual(participantsOf(facts.gatedBoth).map((entry) => [entry.personId, entry.parts]), [
    [viewers.jane.documentId, ["requestor", "risk-owner"]],
    [viewers.riskOwner.documentId, ["risk-owner"]],
  ], "BOTH_PARTS_LIST");
  assert.deepEqual(participantsOf(facts.gatedWithdrawn).map((entry) => entry.personId), [viewers.jane.documentId], "WITHDRAWN_ONLY_OWNERS_LISTED");
  assert.deepEqual(participantsOf(facts.gatedJaneThree).map((entry) => [entry.personId, entry.parts]), [
    [viewers.jane.documentId, ["requestor", "risk-owner", "executive-approver"]],
    [viewers.riskOwner.documentId, ["risk-owner"]],
  ], "THREE_PARTS_LIST");
  assert.deepEqual(participantsOf(facts.gatedApprover).map((entry) => [entry.personId, entry.parts]), [
    [viewers.jane.documentId, ["requestor"]],
    [viewers.riskOwner.documentId, ["risk-owner"]],
    [viewers.approver.documentId, ["executive-approver"]],
  ], "APPROVER_LIST");
  assert.deepEqual(participantsOf(facts.gatedWithdrawnApprover).map((entry) => entry.personId), [viewers.jane.documentId], "WITHDRAWN_RISK_APPROVER_LISTED");
  assert.deepEqual(participantsOf(facts.gatedFormer).map((entry) => entry.personId), [viewers.jane.documentId], "FORMER_OWNER_LISTED");
  assert.deepEqual(participantsOf({ ...facts.gatedOwner, requestorId: null }).map((entry) => entry.personId), [viewers.riskOwner.documentId], "OWNERS_WITHOUT_A_REQUESTOR");
});

test("every link-table and column name the twin writes is the name Strapi's metadata resolves (research Pitfall 5)", async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    const metadata = backend.db.metadata as unknown as { get: (uid: string) => { tableName: string; attributes: Record<string, { columnName?: string; joinTable?: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }> } };
    const names = PARTICIPATION_SQL_NAMES;
    assert.equal(metadata.get(ASSESSMENT_UID).tableName, names.assessments, "ASSESSMENTS_TABLE");
    assert.equal(metadata.get(RISK_UID).tableName, names.risks, "RISKS_TABLE");
    assert.equal(metadata.get(REQUEST_UID).tableName, names.requests, "REQUESTS_TABLE");
    const gate = metadata.get(ASSESSMENT_UID).attributes.sharedWithParticipantsAt;
    assert.equal(gate.columnName ?? "shared_with_participants_at", names.gateColumn, "GATE_COLUMN");
    const withdrawn = metadata.get(RISK_UID).attributes.withdrawnAt;
    assert.equal(withdrawn.columnName ?? "withdrawn_at", "withdrawn_at", "WITHDRAWN_COLUMN");
    for (const [label, uid, attribute, link] of [
      ["ASSESSMENT_REQUEST", ASSESSMENT_UID, "assessmentRequest", names.assessmentRequestLink],
      ["REQUESTOR", REQUEST_UID, "requestor", names.requestorLink],
      ["RISK_ASSESSMENT", RISK_UID, "assessment", names.riskAssessmentLink],
      ["RISK_OWNER", RISK_UID, "riskOwner", names.riskOwnerLink],
      ["EXECUTIVE_APPROVER", RISK_UID, "executiveApprover", names.executiveApproverLink],
    ] as const) {
      const joinTable = metadata.get(uid).attributes[attribute].joinTable;
      assert.ok(joinTable, `${label}_NOT_A_LINK`);
      assert.deepEqual({ table: joinTable.name, from: joinTable.joinColumn.name, to: joinTable.inverseJoinColumn.name }, link, `${label}_LINK_NAMES`);
    }
    const columns = await backend.db.connection("csrm_assessments").columnInfo();
    assert.ok(names.gateColumn in columns, "GATE_COLUMN_NOT_IN_THE_TABLE");
  });
});

test("the twin refuses a malformed viewer or column (C-I2)", () => {
  const query = { whereExists: () => query, where: () => query } as unknown as Knex.QueryBuilder;
  for (const viewerId of [0, -1, 1.5, Number.NaN]) {
    assert.throws(() => whereViewerMayReadAssessment(query, { viewerId, assessmentIdColumn: "a.id", released }), /viewer/u, `VIEWER_${viewerId}`);
    assert.throws(() => whereViewerParticipates(query, { viewerId, assessmentIdColumn: "a.id" }), /viewer/u, `PARTICIPATES_VIEWER_${viewerId}`);
  }
  for (const column of ["a.id; drop table x", "id", "A.id", "a.id or 1=1"]) {
    assert.throws(() => whereViewerMayReadAssessment(query, { viewerId: 1, assessmentIdColumn: column, released }), /column/u, `COLUMN_${column}`);
  }
});

/*
 * TE-13 (C-I2): the twin binds the viewer. Each form, built on this database's own knex connection and never run, carries
 * the viewer's row id among its bindings and nowhere in its SQL text, so a viewer interpolated into a raw fragment fails.
 */
test("the twin binds the viewer: a real knex query carries the viewer id as a binding, never in its SQL text (C-I2)", async () => {
  const h = await harnessPromise;
  const viewerId = 987_654_321;
  await h.withBackendFixture(async (backend: Core.Strapi) => {
    const connection = backend.db.connection as unknown as Knex;
    const cases: Array<[string, Knex.QueryBuilder]> = [
      ["READABLE", whereViewerMayReadAssessment(connection("csrm_assessments as a").select("a.id"), { viewerId, assessmentIdColumn: "a.id", released })],
      ...PARTS.map((part): [string, Knex.QueryBuilder] => [
        `PARTICIPATES_${part ?? "ANY"}`,
        whereViewerParticipates(connection("csrm_assessments as a").select("a.id"), { viewerId, assessmentIdColumn: "a.id", ...(part ? { part } : {}) }),
      ]),
    ];
    for (const [label, query] of cases) {
      const { sql, bindings } = query.toSQL();
      assert.ok(bindings.includes(viewerId), `${label}_VIEWER_NOT_BOUND: ${JSON.stringify(bindings)}`);
      assert.equal(sql.includes(String(viewerId)), false, `${label}_VIEWER_IN_THE_SQL_TEXT`);
    }
  });
});
