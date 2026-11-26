import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRiskHistoryChanges,
  CONTROL_IMPLEMENTATION_HISTORY_FIELDS,
  controlImplementationChanges,
  normaliseHistoryValue,
  parseRiskHistoryChanges,
  RISK_HISTORY_CHANGES_SCHEMA_VERSION,
  RISK_HISTORY_KINDS,
  RISK_HISTORY_MAX_FIELDS,
  RISK_HISTORY_SOURCES,
  riskChanges,
  type RiskHistoryFieldChange,
} from "../src/csrm/risk-history-changes";
import { recordRiskHistory, type RiskHistoryEntry } from "../src/api/csrm-risk-history-event/services/risk-history";

/*
 * Phase 16 D-18 and D-19 (the approved record, "Risk History"): one row per change, listing only the fields whose
 * value changed after the update path's own normalisation, in a closed, versioned change envelope that a read path
 * parses without ever throwing.
 */
test("the history kinds and sources are the record's closed lists", () => {
  assert.deepEqual([...RISK_HISTORY_KINDS], [
    "created",
    "updated",
    "withdrawn",
    "reinstated",
    "control-implementation-added",
    "control-implementation-updated",
    "control-implementation-removed",
    // Phase 20 (D-19; the Phase 16 record's Phase 20 amendment, "post-release history"): the fourteen post-release kinds.
    "release-baseline",
    "progress-set",
    "progress-noted",
    "treatment-completed",
    "treatment-reopened",
    "treatment-changed",
    "status-derived",
    "evidence-added",
    "evidence-removed",
    "evidence-restored",
    "residual-reviewed",
    "risk-closed",
    "risk-reopened",
    "decision-reviewed",
  ]);
  // Phase 17 (D-19; the Phase 16 record's Phase 17 amendment): the nomination batch and an accepted response item;
  // Phase 17.1 (the Phase 16 record's Phase 17.1 amendment): the decision release and close writes; Phase 18 (the Phase
  // 16 record's Phase 18 amendment, "table and import sources"): a risk table save and an import commit, each one act
  // with its batch id, and the Security Analyst Agent's own edits, fixed when written (ruling 9); Phase 20 (the Phase 16
  // record's Phase 20 amendment): a person's act on a released risk and the scheduled run.
  assert.deepEqual([...RISK_HISTORY_SOURCES], ["analyst", "ai-run", "nomination", "response", "decision", "table", "import", "analyst-agent", "post-release", "scheduled-run"]);
  assert.ok(Object.isFrozen(RISK_HISTORY_KINDS));
  assert.ok(Object.isFrozen(RISK_HISTORY_SOURCES));
  assert.equal(RISK_HISTORY_CHANGES_SCHEMA_VERSION, 1);
  assert.equal(RISK_HISTORY_MAX_FIELDS, 40);
});

const RISK_FIELDS = ["riskStatement", "riskCause", "riskOwner", "riskType", "inherentRating", "identifiedDate", "isExempted"] as const;

const before = {
  riskStatement: "Offshore administrators can reach payroll data ",
  riskCause: "Shared administrator accounts",
  riskOwner: { id: 4, documentId: "user-ann", displayName: "Ann Analyst" },
  riskType: { documentId: "type-confidentiality", name: "Confidentiality" },
  inherentRating: "High",
  identifiedDate: "2026-10-01",
  isExempted: false,
};

const labels: Record<string, string> = {
  "user-ann": "Ann Analyst",
  "user-bob": "Bob Builder",
  "type-confidentiality": "Confidentiality",
};
const relationLabel = (_field: string, documentId: string) => labels[documentId] ?? null;

test("riskChanges lists only the fields whose normalised value differs, a relation as documentId and label", () => {
  const after = {
    riskStatement: "Offshore administrators can reach and change payroll data",
    riskCause: "  Shared administrator accounts  ",
    riskOwner: "user-bob",
    riskType: "type-confidentiality",
    inherentRating: "High",
    identifiedDate: "2026-10-01",
    isExempted: false,
  };
  assert.deepEqual(riskChanges(before, after, RISK_FIELDS, { relationLabel }), [
    { field: "riskStatement", from: "Offshore administrators can reach payroll data", to: "Offshore administrators can reach and change payroll data" },
    { field: "riskOwner", from: { documentId: "user-ann", label: "Ann Analyst" }, to: { documentId: "user-bob", label: "Bob Builder" } },
  ]);
});

test("trailing spaces on one side only are not a change, and identical inputs give no changes", () => {
  const after = { ...before, riskStatement: "Offshore administrators can reach payroll data" };
  assert.deepEqual(riskChanges(before, after, RISK_FIELDS, { relationLabel }), []);
  assert.deepEqual(riskChanges(before, { ...before }, RISK_FIELDS, { relationLabel }), []);
});

test("an empty string and an absent value both read as null", () => {
  assert.deepEqual(riskChanges({ riskCause: "" }, { riskCause: null }, ["riskCause"]), []);
  assert.deepEqual(riskChanges({ riskCause: "  " }, {}, ["riskCause"]), []);
  assert.deepEqual(riskChanges({}, { riskCause: "Shared accounts" }, ["riskCause"]), [{ field: "riskCause", from: null, to: "Shared accounts" }]);
});

test("changes follow the order of the fields named and ignore every other field", () => {
  const changes = riskChanges(
    { riskCause: "a", riskStatement: "b", comments: "c" },
    { riskCause: "x", riskStatement: "y", comments: "z" },
    ["riskStatement", "riskCause"],
  );
  assert.deepEqual(changes.map((change) => change.field), ["riskStatement", "riskCause"]);
});

test("the label falls back to the related record's own name, and to null when none is known", () => {
  assert.deepEqual(riskChanges({ riskType: null }, { riskType: { documentId: "type-integrity", name: "Integrity" } }, ["riskType"]), [
    { field: "riskType", from: null, to: { documentId: "type-integrity", label: "Integrity" } },
  ]);
  assert.deepEqual(riskChanges({ riskType: null }, { riskType: "type-unknown" }, ["riskType"]), [
    { field: "riskType", from: null, to: { documentId: "type-unknown", label: null } },
  ]);
});

test("dates are compared as YYYY-MM-DD strings", () => {
  assert.equal(normaliseHistoryValue("identifiedDate", new Date("2026-10-01T00:00:00.000Z")), "2026-10-01");
  assert.equal(normaliseHistoryValue("identifiedDate", "2026-10-01"), "2026-10-01");
  assert.deepEqual(riskChanges({ identifiedDate: new Date("2026-10-01T00:00:00.000Z") }, { identifiedDate: "2026-10-01" }, ["identifiedDate"]), []);
});

const control = { documentId: "ci-1", controlNumber: "CTL-0007", name: "Privileged access review" };

const implementation = {
  control: { documentId: "control-7", name: "Privileged access review" },
  controlOwner: { documentId: "user-ann", displayName: "Ann Analyst" },
  controlStatus: "Implemented",
  effectivenessRating: "Effective",
  evidence: "Quarterly review minutes",
  implementationDueDate: "2026-11-01",
  implementedDate: "2026-10-20",
  reviewDate: "2027-01-15",
};

test("a removed control implementation keeps every value with to null", () => {
  const changes = controlImplementationChanges(implementation, null, { relationLabel });
  assert.deepEqual(changes.map((change) => change.field), [...CONTROL_IMPLEMENTATION_HISTORY_FIELDS]);
  for (const change of changes) assert.equal(change.to, null);
  assert.deepEqual(changes[0], { field: "control", from: { documentId: "control-7", label: "Privileged access review" }, to: null });
  assert.deepEqual(changes[1], { field: "controlOwner", from: { documentId: "user-ann", label: "Ann Analyst" }, to: null });
});

test("an added control implementation lists its values with from null, and an update only what changed", () => {
  const added = controlImplementationChanges(null, implementation, { relationLabel });
  assert.equal(added.length, CONTROL_IMPLEMENTATION_HISTORY_FIELDS.length);
  for (const change of added) assert.equal(change.from, null);
  assert.deepEqual(controlImplementationChanges(implementation, { ...implementation, controlStatus: "Retired", evidence: "Quarterly review minutes " }), [
    { field: "controlStatus", from: "Implemented", to: "Retired" },
  ]);
  assert.deepEqual(controlImplementationChanges(null, null), []);
});

test("a built envelope round-trips deep-equal through the closed parser", () => {
  const fields: RiskHistoryFieldChange[] = [
    { field: "riskStatement", from: "Old", to: "New" },
    { field: "riskOwner", from: { documentId: "user-ann", label: "Ann Analyst" }, to: null },
    { field: "isExempted", from: false, to: true },
    { field: "inherentLikelihood", from: null, to: "Likely" },
  ];
  const built = buildRiskHistoryChanges({ fields });
  assert.deepEqual(built, { schemaVersion: 1, fields });
  assert.deepEqual(parseRiskHistoryChanges(JSON.parse(JSON.stringify(built))), built);
  const withControl = buildRiskHistoryChanges({ fields: controlImplementationChanges(implementation, null, { relationLabel }), control });
  assert.deepEqual(parseRiskHistoryChanges(JSON.parse(JSON.stringify(withControl))), withControl);
  const empty = buildRiskHistoryChanges({ fields: [] });
  assert.deepEqual(parseRiskHistoryChanges(empty), { schemaVersion: 1, fields: [] });
  const parsed = parseRiskHistoryChanges(JSON.parse(JSON.stringify(withControl)));
  assert.ok(parsed && Object.isFrozen(parsed) && Object.isFrozen(parsed.fields));
});

test("the parser returns null on anything else and never throws", () => {
  const fortyOne = Array.from({ length: 41 }, (_, index) => ({ field: `field${index}`, from: null, to: "x" }));
  const malformed: unknown[] = [
    { schemaVersion: 2, fields: [] },
    { schemaVersion: 1, fields: [], extra: true },
    // Phase 20 (D-19): a part off the closed list, and a release baseline, are not field envelopes.
    { schemaVersion: 1, fields: [], actorPart: "requestor" },
    { schemaVersion: 1, fields: [], actorPart: null },
    { schemaVersion: 1, baseline: { risk: {}, controlImplementations: [] } },
    { schemaVersion: 1, fields: fortyOne },
    { schemaVersion: 1 },
    { schemaVersion: 1, fields: [{ field: "riskStatement", from: "a" }] },
    { schemaVersion: 1, fields: [{ field: "riskStatement", from: "a", to: "b", note: 1 }] },
    { schemaVersion: 1, fields: [{ field: "riskStatement", from: { documentId: "x" }, to: null }] },
    { schemaVersion: 1, fields: [{ field: "riskStatement", from: [1], to: null }] },
    { schemaVersion: 1, fields: [{ field: "", from: null, to: null }] },
    { schemaVersion: 1, fields: [], control: { documentId: "ci-1", controlNumber: "CTL-1" } },
    { schemaVersion: 1, fields: [], control: null },
    null,
    undefined,
    "changes",
    42,
    [],
  ];
  for (const value of malformed) {
    assert.doesNotThrow(() => parseRiskHistoryChanges(value));
    assert.equal(parseRiskHistoryChanges(value), null, `value ${JSON.stringify(value)?.slice(0, 80)} must not parse`);
  }
  const hostile = { schemaVersion: 1, get fields(): never { throw new Error("boom"); } };
  assert.equal(parseRiskHistoryChanges(hostile), null);
});

test("the builder refuses more than forty fields and malformed changes", () => {
  const fortyOne = Array.from({ length: 41 }, (_, index) => ({ field: `field${index}`, from: null, to: "x" }));
  assert.throws(() => buildRiskHistoryChanges({ fields: fortyOne }));
  assert.equal(buildRiskHistoryChanges({ fields: fortyOne.slice(0, 40) }).fields.length, 40);
  assert.throws(() => buildRiskHistoryChanges({ fields: [{ field: "riskStatement", from: "a", to: "b" }, { field: "riskStatement", from: "b", to: "c" }] }));
  assert.throws(() => buildRiskHistoryChanges({ fields: [], control: { documentId: "", controlNumber: "CTL-1", name: "x" } }));
});

/*
 * Phase 17 (D-19; the Phase 16 record's Phase 17 amendment, the writer's rule): a `nomination` row carries the batch's
 * `batchId` (a UUID), a `response` row the accepted response item in `proposalItem` (1 to 64 characters), and an
 * `ai-run` row keeps its optional `proposalItem`. A `batchId` on any other source, and a `proposalItem` on any source
 * but `ai-run` and `response`, is refused, and a refused entry writes nothing.
 */
function capturingHistoryStrapi(): { rows: Array<Record<string, unknown>>; strapi: unknown } {
  const rows: Array<Record<string, unknown>> = [];
  return {
    rows,
    strapi: { documents: () => ({ create: async ({ data }: { data: Record<string, unknown> }) => { rows.push(data); return { documentId: `row-${rows.length}` }; } }) },
  };
}

const BATCH_ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
const ownerChange = { fields: [{ field: "riskOwner", from: null, to: { documentId: "user-jane", label: "Jane Doe" } }] };
const historyEntry = (entry: Record<string, unknown>): RiskHistoryEntry => ({
  kind: "updated", riskDocumentId: "risk-1", assessmentDocumentId: "assessment-1", actorDocumentId: "user-bob", changes: ownerChange, ...entry,
}) as unknown as RiskHistoryEntry;

test("the writer requires a batchId on a nomination, table or import row and a proposalItem on a response row, and keeps ai-run's optional item", async () => {
  const accepted: Array<[string, Record<string, unknown>, { batchId: unknown; proposalItem: unknown }]> = [
    ["NOMINATION_WITH_BATCH", { sourceKind: "nomination", batchId: BATCH_ID }, { batchId: BATCH_ID, proposalItem: null }],
    ["RESPONSE_WITH_ITEM", { sourceKind: "response", proposalItem: "response-item-1" }, { batchId: null, proposalItem: "response-item-1" }],
    ["RESPONSE_WITH_LONGEST_ITEM", { sourceKind: "response", proposalItem: "i".repeat(64) }, { batchId: null, proposalItem: "i".repeat(64) }],
    ["AI_RUN_WITH_ITEM", { sourceKind: "ai-run", aiRunDocumentId: "run-1", proposalItem: "change-1" }, { batchId: null, proposalItem: "change-1" }],
    ["AI_RUN_WITHOUT_ITEM", { sourceKind: "ai-run", aiRunDocumentId: "run-1" }, { batchId: null, proposalItem: null }],
    ["ANALYST", { sourceKind: "analyst" }, { batchId: null, proposalItem: null }],
    // Phase 18 (the Phase 16 record's Phase 18 amendment): a table save's and an import commit's rows carry their batch id.
    ["TABLE_WITH_BATCH", { sourceKind: "table", batchId: BATCH_ID }, { batchId: BATCH_ID, proposalItem: null }],
    ["IMPORT_WITH_BATCH", { sourceKind: "import", batchId: BATCH_ID }, { batchId: BATCH_ID, proposalItem: null }],
    // Phase 18 (ruling 9): the Security Analyst Agent's edit names no run, item or batch.
    ["ANALYST_AGENT", { sourceKind: "analyst-agent" }, { batchId: null, proposalItem: null }],
  ];
  for (const [label, entry, expected] of accepted) {
    const { rows, strapi } = capturingHistoryStrapi();
    await recordRiskHistory(strapi, historyEntry(entry));
    assert.equal(rows.length, 1, label);
    assert.deepEqual({ batchId: rows[0].batchId, proposalItem: rows[0].proposalItem, sourceKind: rows[0].sourceKind }, { ...expected, sourceKind: entry.sourceKind }, label);
  }
  const refused: Array<[string, Record<string, unknown>]> = [
    ["NOMINATION_WITHOUT_BATCH", { sourceKind: "nomination" }],
    ["NOMINATION_WITH_NULL_BATCH", { sourceKind: "nomination", batchId: null }],
    ["NOMINATION_WITH_MALFORMED_BATCH", { sourceKind: "nomination", batchId: "batch-1" }],
    ["NOMINATION_WITH_ITEM", { sourceKind: "nomination", batchId: BATCH_ID, proposalItem: "item-1" }],
    ["RESPONSE_WITHOUT_ITEM", { sourceKind: "response" }],
    ["RESPONSE_WITH_EMPTY_ITEM", { sourceKind: "response", proposalItem: "" }],
    ["RESPONSE_WITH_LONG_ITEM", { sourceKind: "response", proposalItem: "i".repeat(65) }],
    ["RESPONSE_WITH_BATCH", { sourceKind: "response", proposalItem: "item-1", batchId: BATCH_ID }],
    ["ANALYST_WITH_BATCH", { sourceKind: "analyst", batchId: BATCH_ID }],
    ["ANALYST_WITH_ITEM", { sourceKind: "analyst", proposalItem: "item-1" }],
    ["AI_RUN_WITH_BATCH", { sourceKind: "ai-run", aiRunDocumentId: "run-1", batchId: BATCH_ID }],
    ["NOMINATION_WITH_RUN", { sourceKind: "nomination", batchId: BATCH_ID, aiRunDocumentId: "run-1" }],
    ["RESPONSE_WITH_RUN", { sourceKind: "response", proposalItem: "item-1", aiRunDocumentId: "run-1" }],
    // Phase 18: a table or import row needs its batch id, a UUID, and carries no AI run or proposal item.
    ["TABLE_WITHOUT_BATCH", { sourceKind: "table" }],
    ["TABLE_WITH_MALFORMED_BATCH", { sourceKind: "table", batchId: "batch-1" }],
    ["IMPORT_WITHOUT_BATCH", { sourceKind: "import" }],
    ["IMPORT_WITH_NULL_BATCH", { sourceKind: "import", batchId: null }],
    ["TABLE_WITH_ITEM", { sourceKind: "table", batchId: BATCH_ID, proposalItem: "item-1" }],
    ["IMPORT_WITH_RUN", { sourceKind: "import", batchId: BATCH_ID, aiRunDocumentId: "run-1" }],
    ["ANALYST_AGENT_WITH_BATCH", { sourceKind: "analyst-agent", batchId: BATCH_ID }],
    ["ANALYST_AGENT_WITH_RUN", { sourceKind: "analyst-agent", aiRunDocumentId: "run-1" }],
    ["ANALYST_AGENT_WITH_ITEM", { sourceKind: "analyst-agent", proposalItem: "item-1" }],
    // The read's fallback is never written (ruling 8).
    ["UNRECOGNISED", { sourceKind: "unrecognised" }],
    ["UNRECOGNISED_KIND", { sourceKind: "analyst", kind: "unrecognised" }],
  ];
  for (const [label, entry] of refused) {
    const { rows, strapi } = capturingHistoryStrapi();
    await assert.rejects(recordRiskHistory(strapi, historyEntry(entry)), { name: "RiskHistoryError" }, label);
    assert.deepEqual(rows, [], label);
  }
});
