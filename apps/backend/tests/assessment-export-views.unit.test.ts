import assert from "node:assert/strict";
import test from "node:test";

import { myRiskAssessmentsExportView, riskAssessmentsExportView } from "../src/csrm/exports/export-views";
import { exportViewColumns } from "../src/csrm/exports/export-vocabulary";

/*
 * BE1-06 (Phase 19 code review): the assessment list exports re-read the chosen ids with the list's scope as well, and
 * the owner export checks each record again in memory with the one released-read rule, as the released read module
 * does ("each read applies both rules twice ... so a filter is never trusted alone"). A record that leaves the
 * caller's scope between selecting the ids and hydrating them is not written.
 */

type Doc = Record<string, unknown>;

const OWNER = "user-ann";
const OWNER_STATE = { csrmAuthorization: { assessmentOwnerCollectionScope: "own", assessmentOwnerDocumentId: OWNER, viewerId: 7 } } as const;
const ANALYST_STATE = { csrmAuthorization: { assessmentRequestActor: "analyst" } } as const;

function assessment(documentId: string, changes: { requestStatus?: string; requestor?: string; assessmentStatus?: string } = {}): Doc {
  return {
    id: Number(documentId.replace(/\D/g, "")),
    documentId,
    assessmentNumber: documentId.toUpperCase(),
    assessmentStatus: changes.assessmentStatus ?? "approved",
    approvalDate: "2026-09-01T00:00:00.000Z",
    assessmentDate: "2026-09-01",
    approvedBy: { documentId: "user-max", displayName: "Max Analyst" },
    reviewedBy: null,
    overallRating: "High",
    // Phase 17 (17-07): the participation facts the hydrate now loads (PARTICIPATION_POPULATE): a legacy assessment with no
    // Risk, so its Requestor alone reads it once released.
    sharedWithParticipantsAt: null,
    risks: [],
    assessmentRequest: {
      documentId: `request-${documentId}`,
      title: `Request for ${documentId}`,
      requestStatus: changes.requestStatus ?? "approved",
      requestor: { documentId: changes.requestor ?? OWNER, displayName: "Ann Requestor" },
    },
  };
}

/*
 * A fake Strapi: the Document Service records every findMany, and every knex read (the Risk summary aggregate, the round
 * read, the My list's id selection) is one chainable builder. The id selection (the only read that selects
 * `a.document_id`) returns `selectedIds`, as if the SQL predicate kept them all; every other read returns no rows. The
 * metadata names the rounds and responses links as Strapi resolves them. Phase 22 (gap 1, a74909ff1): the round's
 * criteria snapshot column too, which the participation repository now resolves with the round's other columns.
 */
function fakeStrapi(hydrated: readonly Doc[], selectedIds: readonly string[] = []) {
  const findMany: Doc[] = [];
  const builder = (): unknown => {
    let selected: unknown[] = [];
    const chain: Record<string | symbol, unknown> = new Proxy({}, {
      get(_target, property) {
        if (property === "then") {
          const rows = selected.includes("a.document_id") ? selectedIds.map((documentId) => ({ document_id: documentId })) : [];
          return (resolve: (value: unknown) => unknown) => resolve(rows);
        }
        if (property === "select") return (...columns: unknown[]) => { selected = columns; return chain; };
        return () => chain;
      },
    });
    return chain;
  };
  const connection = Object.assign(() => builder(), { raw: (sql: string) => sql, queryBuilder: () => builder() });
  const link = (name: string, from: string, to: string) => ({ joinTable: { name, joinColumn: { name: from }, inverseJoinColumn: { name: to } } });
  const metadata = {
    get: (uid: string) => (uid.includes("csrm-assessment-round")
      ? { tableName: "csrm_assessment_rounds", attributes: { assessment: link("csrm_assessment_rounds_assessment_lnk", "csrm_assessment_round_id", "csrm_assessment_id"), kind: { columnName: "kind" }, number: { columnName: "number" }, openedAt: { columnName: "opened_at" }, closedAt: { columnName: "closed_at" }, criteria: { columnName: "criteria" } } }
      : { tableName: "csrm_round_responses", attributes: { round: link("csrm_round_responses_round_lnk", "csrm_round_response_id", "csrm_assessment_round_id"), responder: link("csrm_round_responses_responder_lnk", "csrm_round_response_id", "idambox_user_id"), status: { columnName: "status" } } }),
  };
  const strapi = {
    documents: () => ({
      count: async () => hydrated.length,
      findMany: async (query: Doc) => {
        findMany.push(query);
        return [...hydrated];
      },
    }),
    db: { connection, metadata },
  };
  return { strapi, findMany };
}

/** Every `documentId: { $in }` and every other filter key the hydrate query names, flattened. */
function filterText(query: Doc): string {
  return JSON.stringify(query.filters);
}

/*
 * Phase 17 (17-08; D-28, 19 D-05): the My export reads its list's own repository, whose SQL predicate selects and re-reads
 * each batch; the hydrate then checks every record again in memory with the participant rule (participationOf over the
 * loaded facts), so a record the predicate let through that the rule refuses is not written.
 */
test("the My risk assessments export re-checks each record in memory with the participant rule and drops one that left it (BE1-06)", async () => {
  const kept = assessment("a1");
  const closed = assessment("a2", { requestStatus: "rejected" });
  const someoneElse = assessment("a3", { requestor: "user-zed" });
  const { strapi, findMany } = fakeStrapi([kept, closed, someoneElse], ["a1", "a2", "a3"]);
  const view = myRiskAssessmentsExportView(strapi);
  view.parseExportQuery({}, OWNER_STATE);
  const documents = await view.hydrate(["a1", "a2", "a3"], exportViewColumns("my-risk-assessments"));
  assert.deepEqual(documents.map((document) => document.documentId), ["a1"]);
  const hydrate = findMany.at(-1)!;
  assert.match(filterText(hydrate), /"\$in":\["a1","a2","a3"\]/);
  // The in-memory check asks the participant rule, so the hydrate loads its facts, and never the generator (D-23).
  // Phase 17.1 (D-18; 17.1-08): with each Risk's named executive approver, a participant too.
  assert.deepEqual((hydrate.populate as Doc).risks, { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } }, "the participation facts are not loaded");
  assert.equal("generatedBy" in (hydrate.populate as Doc), false, "the generator is loaded");
  assert.equal(documents[0]?.generatedBy, null, "the item names the generator");
  assert.deepEqual([documents[0]?.stage, documents[0]?.parts], ["released", ["requestor"]], "the item's stage and parts");
});

test("the analyst Risk assessments export hydrates with the list's own filters, not by id alone (BE1-06)", async () => {
  const { strapi, findMany } = fakeStrapi([assessment("a1", { assessmentStatus: "in-review" })]);
  const view = riskAssessmentsExportView(strapi);
  view.parseExportQuery({ status: "in-review" }, ANALYST_STATE);
  const documents = await view.hydrate(["a1"], exportViewColumns("risk-assessments"));
  assert.deepEqual(documents.map((document) => document.documentId), ["a1"]);
  const filters = filterText(findMany.at(-1)!);
  assert.match(filters, /"\$in":\["a1"\]/);
  assert.match(filters, /"assessmentStatus":\{"\$eq":"in-review"\}/, "the list's filter is a hydrate filter");
  // Phase 17 (D-06): the item carries its derived stage.
  assert.equal(view.project(documents[0]!, "2026-11-06").stage, "not-shared");
});

/*
 * 17-UI-SPEC §14.1 (the pilot's open item 5c): the My list shows `Overall rating` only once released, else `Not
 * released`, so the export never writes a rating the list does not show: an unreleased row's overall rating cell is
 * empty, as its Released cell already is.
 */
test("the My risk assessments export writes an unreleased row's overall rating as empty, and a released row's as its rating (open item 5c)", () => {
  const view = myRiskAssessmentsExportView(fakeStrapi([]).strapi);
  const extract = view.extractors as Readonly<Record<string, (row: never) => unknown>>;
  const row = (stage: string) => ({ ...assessment("a1"), stage, parts: ["requestor"], overallRating: "High" }) as never;
  for (const stage of ["released-for-response", "with-security-analyst"]) {
    assert.equal(extract.overallRating(row(stage)), null, `UNRELEASED_${stage}_RATING_WRITTEN`);
    assert.equal(extract.releasedAt(row(stage)), null, `UNRELEASED_${stage}_RELEASED_WRITTEN`);
  }
  assert.equal(extract.overallRating(row("released")), "High", "RELEASED_RATING_WITHHELD");
});

/*
 * 17.1-UI-SPEC §11.1 and 17.2 ruling 7: Your part names each part and counts its own risks, in the list's words. The
 * extractor knew two parts, so an executive approver exported as `Risk owner · 0 risks`.
 */
test("the My risk assessments export names the executive approver's part and counts its risks, as the list does", () => {
  const extract = myRiskAssessmentsExportView(fakeStrapi([]).strapi).extractors as Readonly<Record<string, (row: never) => unknown>>;
  const yourPart = (parts: readonly string[], counts: Doc) => extract.yourPart({ ...assessment("a1"), parts, ...counts } as never);
  assert.equal(yourPart(["executive-approver"], { ownRiskCount: 0, executiveApproverRiskCount: 1 }), "Executive approver · 1 risk");
  assert.equal(
    yourPart(["requestor", "risk-owner", "executive-approver"], { ownRiskCount: 1, executiveApproverRiskCount: 2 }),
    "Requestor · Risk owner · 1 risk · Executive approver · 2 risks",
  );
  assert.equal(yourPart(["requestor"], { ownRiskCount: 0, executiveApproverRiskCount: 0 }), "Requestor");
});

/*
 * Phase 17.1 code review BA-03 (17.1-UI-SPEC §11.1; the web's myRiskAssessmentFilterChips): the About sheet names the
 * awaiting filter as the list's chips do, under `Waiting for you`. Strapi's `any` (the web's awaiting=me, the sidebar's
 * figure) is two chips, `Awaiting your response` and `Awaiting your decision`; `me` and `decision` are one each.
 */
test("the My risk assessments export describes filters[awaiting] as the list's Waiting for you chips (BA-03)", async () => {
  const view = myRiskAssessmentsExportView(fakeStrapi([]).strapi);
  const chipsFor = async (awaiting: string) => {
    const described = await view.describe(view.parseExportQuery({ filters: { awaiting } }, OWNER_STATE));
    return described.filters.filter((chip) => chip.label === "Waiting for you" || chip.label === "Response");
  };
  assert.deepEqual(await chipsFor("any"), [
    { label: "Waiting for you", value: "Awaiting your response" },
    { label: "Waiting for you", value: "Awaiting your decision" },
  ], "THE_SIDEBAR_FIGURE'S_CHIPS");
  assert.deepEqual(await chipsFor("me"), [{ label: "Waiting for you", value: "Awaiting your response" }], "THE_RESPONSE_CHIP");
  assert.deepEqual(await chipsFor("decision"), [{ label: "Waiting for you", value: "Awaiting your decision" }], "THE_DECISION_CHIP");
});
