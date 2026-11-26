import assert from "node:assert/strict";
import test from "node:test";

import * as changesModule from "../src/csrm/risk-history-changes";
import { parseRiskHistoryChanges } from "../src/csrm/risk-history-changes";
import { recordRiskHistory, type RiskHistoryEntry } from "../src/api/csrm-risk-history-event/services/risk-history";

/*
 * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment, "post-release history"; research §R9, §R10): the writer's
 * rules for post-release rows and the system actor, and the release baseline's closed envelope.
 * - The actor is null exactly when the source is `scheduled-run`, and the run writes only `status-derived` rows and the
 *   baseline before them; every other source names a person.
 * - A post-release kind comes only from `post-release` or `scheduled-run`, and a `post-release` row names the acting
 *   person's part, `actorPart`, which no other row carries.
 * - The row's text in `reason` is bounded per kind, and `treatment-reopened` needs a reason unless it is an Undo.
 * - A refused entry writes nothing.
 */

type Row = Record<string, unknown>;

function capturingHistoryStrapi(): { rows: Row[]; strapi: unknown } {
  const rows: Row[] = [];
  return {
    rows,
    strapi: { documents: () => ({ create: async ({ data }: { data: Row }) => { rows.push(data); return { documentId: `row-${rows.length}` }; } }) },
  };
}

type BaselineModule = {
  buildReleaseBaselineChanges?: (input: { risk: unknown; controlImplementations: readonly unknown[]; fields: readonly string[] }) => unknown;
  parseReleaseBaseline?: (value: unknown) => unknown;
  POST_RELEASE_KINDS?: readonly string[];
  ACTOR_PARTS?: readonly string[];
};
/* Read by name, so a missing export fails here rather than in the compile. */
const baselineModule = changesModule as unknown as BaselineModule;

function buildBaseline(input: { risk: unknown; controlImplementations: readonly unknown[]; fields: readonly string[] }): unknown {
  assert.equal(typeof baselineModule.buildReleaseBaselineChanges, "function", "BUILD_RELEASE_BASELINE_MISSING");
  return baselineModule.buildReleaseBaselineChanges!(input);
}

function parseBaseline(value: unknown): unknown {
  assert.equal(typeof baselineModule.parseReleaseBaseline, "function", "PARSE_RELEASE_BASELINE_MISSING");
  return baselineModule.parseReleaseBaseline!(value);
}

const statusChange = { fields: [{ field: "treatmentStatus", from: "In Progress", to: "Overdue" }] };
const progressChange = (actorPart?: string) => ({ fields: [{ field: "treatmentProgress", from: "Not Started", to: "In Progress" }], ...(actorPart ? { actorPart } : {}) });

const entry = (facts: Row): RiskHistoryEntry => ({
  kind: "progress-set",
  riskDocumentId: "risk-1",
  assessmentDocumentId: "assessment-1",
  actorDocumentId: "user-jane",
  sourceKind: "post-release",
  changes: progressChange("treatment-owner"),
  ...facts,
}) as unknown as RiskHistoryEntry;

const BASELINE_FIELDS = ["treatmentPlan", "treatmentOwner", "treatmentResolveDate", "residualRating", "isExempted"] as const;
const releasedRisk = {
  treatmentPlan: "Patch the payroll hosts",
  treatmentOwner: { documentId: "user-jane", displayName: "Jane Doe" },
  treatmentResolveDate: "2026-12-01",
  residualRating: "Moderate",
  isExempted: false,
};
const releasedControls = [
  { documentId: "ci-1", controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: "2027-01-15", control: { documentId: "ctl-1" } },
  { documentId: "ci-2", controlStatus: "Existing", implementedDate: "2026-01-02", effectivenessRating: "Effective", evidence: "Annual audit", reviewDate: null },
];

test("the post-release kinds, the two sources and the five parts are exported as the record's closed lists", () => {
  assert.deepEqual(baselineModule.POST_RELEASE_KINDS, [
    "release-baseline", "progress-set", "progress-noted", "treatment-completed", "treatment-reopened", "treatment-changed", "status-derived",
    "evidence-added", "evidence-removed", "evidence-restored", "residual-reviewed", "risk-closed", "risk-reopened", "decision-reviewed",
    "control-implementation-updated",
  ], "POST_RELEASE_KINDS");
  assert.deepEqual(baselineModule.ACTOR_PARTS, ["treatment-owner", "risk-owner", "executive-approver", "control-owner", "security-analyst"], "ACTOR_PARTS");
  assert.ok(Object.isFrozen(baselineModule.POST_RELEASE_KINDS) && Object.isFrozen(baselineModule.ACTOR_PARTS), "LISTS_NOT_FROZEN");
});

test("the scheduled run writes a status change and the baseline with no actor, and every post-release act names its person and part", async () => {
  const baseline = buildBaseline({ risk: releasedRisk, controlImplementations: releasedControls, fields: BASELINE_FIELDS });
  const accepted: Array<[string, Row, Row]> = [
    ["SCHEDULED_STATUS", { kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: null, changes: statusChange }, { actor: null, sourceKind: "scheduled-run" }],
    ["SCHEDULED_BASELINE", { kind: "release-baseline", sourceKind: "scheduled-run", actorDocumentId: null, changes: baseline }, { actor: null, sourceKind: "scheduled-run" }],
    ["ACT_BASELINE", { kind: "release-baseline", actorDocumentId: "user-jane", changes: baseline }, { actor: "user-jane", sourceKind: "post-release" }],
    ["ACT_STATUS", { kind: "status-derived", changes: { ...statusChange, actorPart: "risk-owner" } }, { actor: "user-jane", sourceKind: "post-release" }],
    ["PROGRESS_SET", {}, { actor: "user-jane", sourceKind: "post-release" }],
    ["PROGRESS_NOTED", { kind: "progress-noted", reason: "  Two hosts left to patch.  ", changes: { fields: [], actorPart: "treatment-owner" } }, { reason: "Two hosts left to patch." }],
    ["NOTE_2000", { kind: "progress-noted", reason: "n".repeat(2000), changes: { fields: [], actorPart: "treatment-owner" } }, { reason: "n".repeat(2000) }],
    ["CLOSED_500", { kind: "risk-closed", actorDocumentId: "user-bob", reason: "c".repeat(500), changes: { fields: [], actorPart: "security-analyst" } }, { reason: "c".repeat(500) }],
    ["REOPENED_WITH_REASON", { kind: "treatment-reopened", reason: "The fix regressed.", changes: { fields: [], actorPart: "risk-owner" } }, { reason: "The fix regressed.", undo: false }],
    ["REOPENED_UNDO", { kind: "treatment-reopened", undo: true, changes: { fields: [], actorPart: "treatment-owner" } }, { reason: null, undo: true }],
    ["CONTROL_DELIVERY", {
      kind: "control-implementation-updated", actorDocumentId: "user-bob",
      changes: { fields: [{ field: "controlStatus", from: "Planned", to: "Implemented" }], control: { documentId: "ci-1", controlNumber: "CTL-1", name: "MFA" }, actorPart: "security-analyst" },
    }, { sourceKind: "post-release" }],
    // The existing sources keep their rows unchanged, and no part.
    ["ANALYST_UPDATE", { kind: "updated", sourceKind: "analyst", actorDocumentId: "user-bob", changes: { fields: [{ field: "riskStatement", from: "a", to: "b" }] } }, { sourceKind: "analyst" }],
  ];
  for (const [label, facts, expected] of accepted) {
    const { rows, strapi } = capturingHistoryStrapi();
    await recordRiskHistory(strapi, entry(facts));
    assert.equal(rows.length, 1, `NOT_WRITTEN_${label}`);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(rows[0][key], value, `${label}_${key}`);
  }
  // A post-release row stores its part in its envelope, which the field envelope's parser reads back.
  const { rows, strapi } = capturingHistoryStrapi();
  await recordRiskHistory(strapi, entry({}));
  assert.deepEqual(rows[0].changes, { schemaVersion: 1, fields: progressChange().fields, actorPart: "treatment-owner" }, "PART_NOT_STORED");
  assert.deepEqual(parseRiskHistoryChanges(JSON.parse(JSON.stringify(rows[0].changes))), rows[0].changes, "PART_NOT_READ_BACK");
  // The baseline row stores the baseline envelope whole.
  const baselineRows = capturingHistoryStrapi();
  await recordRiskHistory(baselineRows.strapi, entry({ kind: "release-baseline", sourceKind: "scheduled-run", actorDocumentId: null, changes: baseline }));
  assert.deepEqual(baselineRows.rows[0].changes, baseline, "BASELINE_NOT_STORED_WHOLE");
});

test("the writer refuses a null actor off the scheduled run, a person on it, a post-release kind from any other source and a row without its part, and writes nothing", async () => {
  const baseline = buildBaseline({ risk: releasedRisk, controlImplementations: releasedControls, fields: BASELINE_FIELDS });
  const refused: Array<[string, Row]> = [
    ["NULL_ACTOR_POST_RELEASE", { actorDocumentId: null }],
    ["NULL_ACTOR_ANALYST", { kind: "updated", sourceKind: "analyst", actorDocumentId: null, changes: { fields: [{ field: "riskStatement", from: "a", to: "b" }] } }],
    ["MISSING_ACTOR_POST_RELEASE", { actorDocumentId: undefined }],
    ["PERSON_ON_SCHEDULED_RUN", { kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: "user-jane", changes: statusChange }],
    ["UNDEFINED_ACTOR_ON_SCHEDULED_RUN", { kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: undefined, changes: statusChange }],
    ["SCHEDULED_PROGRESS_SET", { sourceKind: "scheduled-run", actorDocumentId: null, changes: progressChange() }],
    ["SCHEDULED_CLOSE", { kind: "risk-closed", sourceKind: "scheduled-run", actorDocumentId: null, reason: "Run closed it", changes: { fields: [] } }],
    ["SCHEDULED_UPDATE", { kind: "updated", sourceKind: "scheduled-run", actorDocumentId: null, changes: { fields: [{ field: "riskStatement", from: "a", to: "b" }] } }],
    ["SCHEDULED_WITH_PART", { kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: null, changes: { ...statusChange, actorPart: "risk-owner" } }],
    ["PROGRESS_FROM_ANALYST", { sourceKind: "analyst", changes: progressChange() }],
    ["STATUS_FROM_TABLE", { kind: "status-derived", sourceKind: "table", batchId: "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b", changes: statusChange }],
    ["BASELINE_FROM_ANALYST", { kind: "release-baseline", sourceKind: "analyst", changes: baseline }],
    ["CREATED_POST_RELEASE", { kind: "created", changes: { fields: [], actorPart: "security-analyst" } }],
    ["WITHDRAWN_POST_RELEASE", { kind: "withdrawn", reason: "Duplicate", changes: { fields: [], actorPart: "security-analyst" } }],
    ["POST_RELEASE_WITHOUT_PART", { changes: progressChange() }],
    ["POST_RELEASE_UNKNOWN_PART", { changes: progressChange("requestor") }],
    ["ANALYST_WITH_PART", { kind: "updated", sourceKind: "analyst", changes: { fields: [{ field: "riskStatement", from: "a", to: "b" }], actorPart: "security-analyst" } }],
    ["CONTROL_DELIVERY_WITHOUT_PART", { kind: "control-implementation-updated", changes: { fields: [{ field: "controlStatus", from: "Planned", to: "Implemented" }], control: { documentId: "ci-1", controlNumber: "CTL-1", name: "MFA" } } }],
    // The baseline's envelope is the baseline's own; a field list in its place is refused, and so is a baseline on another kind.
    ["BASELINE_AS_FIELDS", { kind: "release-baseline", changes: progressChange("treatment-owner") }],
    ["BASELINE_ON_PROGRESS_SET", { changes: baseline }],
    // The text bounds, after trimming.
    ["NOTE_MISSING", { kind: "progress-noted", changes: { fields: [], actorPart: "treatment-owner" } }],
    ["NOTE_BLANK", { kind: "progress-noted", reason: "   ", changes: { fields: [], actorPart: "treatment-owner" } }],
    ["NOTE_2001", { kind: "progress-noted", reason: "n".repeat(2001), changes: { fields: [], actorPart: "treatment-owner" } }],
    ["RESIDUAL_2001", { kind: "residual-reviewed", actorDocumentId: "user-bob", reason: "r".repeat(2001), changes: { fields: [], actorPart: "security-analyst" } }],
    ["DECISION_MISSING", { kind: "decision-reviewed", changes: { fields: [], actorPart: "risk-owner" } }],
    ["CLOSED_501", { kind: "risk-closed", actorDocumentId: "user-bob", reason: "c".repeat(501), changes: { fields: [], actorPart: "security-analyst" } }],
    ["REOPENED_RISK_MISSING", { kind: "risk-reopened", actorDocumentId: "user-bob", changes: { fields: [], actorPart: "security-analyst" } }],
    ["TREATMENT_CHANGED_501", { kind: "treatment-changed", reason: "t".repeat(501), changes: { fields: [{ field: "treatmentPlan", from: "a", to: "b" }], actorPart: "risk-owner" } }],
    ["TREATMENT_REOPENED_WITHOUT_REASON", { kind: "treatment-reopened", changes: { fields: [], actorPart: "risk-owner" } }],
    ["TREATMENT_REOPENED_UNDO_501", { kind: "treatment-reopened", undo: true, reason: "u".repeat(501), changes: { fields: [], actorPart: "treatment-owner" } }],
    ["REASON_ON_PROGRESS_SET", { reason: "Started today" }],
    ["UNDO_ON_PROGRESS_SET", { undo: true }],
  ];
  for (const [label, facts] of refused) {
    const { rows, strapi } = capturingHistoryStrapi();
    await assert.rejects(recordRiskHistory(strapi, entry(facts)), { name: "RiskHistoryError" }, label);
    assert.deepEqual(rows, [], `REFUSED_WROTE_${label}`);
  }
});

test("parseReleaseBaseline round-trips the built baseline and is null on any deviation; the field parser is null for a baseline", () => {
  const baseline = buildBaseline({ risk: releasedRisk, controlImplementations: releasedControls, fields: BASELINE_FIELDS }) as {
    schemaVersion: number; baseline: { risk: Row; controlImplementations: Row[] };
  };
  assert.deepEqual(baseline, {
    schemaVersion: 1,
    baseline: {
      risk: { treatmentPlan: "Patch the payroll hosts", treatmentOwner: { documentId: "user-jane", label: "Jane Doe" }, treatmentResolveDate: "2026-12-01", residualRating: "Moderate", isExempted: false },
      controlImplementations: [
        { documentId: "ci-1", controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: "2027-01-15" },
        { documentId: "ci-2", controlStatus: "Existing", implementedDate: "2026-01-02", effectivenessRating: "Effective", evidence: "Annual audit", reviewDate: null },
      ],
    },
  }, "BASELINE_BUILT");
  // Every listed field is present, null when unset.
  const sparse = buildBaseline({ risk: { treatmentPlan: "Patch" }, controlImplementations: [], fields: BASELINE_FIELDS }) as typeof baseline;
  assert.deepEqual(Object.keys(sparse.baseline.risk), [...BASELINE_FIELDS], "BASELINE_FIELDS_NOT_ALL_PRESENT");
  assert.equal(sparse.baseline.risk.treatmentOwner, null, "UNSET_FIELD_NOT_NULL");
  const stored = JSON.parse(JSON.stringify(baseline));
  assert.deepEqual(parseBaseline(stored), baseline, "BASELINE_NOT_ROUND_TRIPPED");
  assert.ok(Object.isFrozen(parseBaseline(stored)), "BASELINE_NOT_FROZEN");
  assert.equal(parseRiskHistoryChanges(stored), null, "FIELD_PARSER_READ_A_BASELINE");

  const without = (value: Row, key: string): Row => { const copy = { ...value }; delete copy[key]; return copy; };
  const control0 = stored.baseline.controlImplementations[0] as Row;
  const deviations: Array<[string, unknown]> = [
    ["VERSION_2", { ...stored, schemaVersion: 2 }],
    ["EXTRA_TOP_KEY", { ...stored, fields: [] }],
    ["EXTRA_BASELINE_KEY", { ...stored, baseline: { ...stored.baseline, extra: true } }],
    ["MISSING_RISK", { ...stored, baseline: without(stored.baseline, "risk") }],
    ["MISSING_CONTROLS", { ...stored, baseline: without(stored.baseline, "controlImplementations") }],
    ["RISK_NOT_AN_OBJECT", { ...stored, baseline: { ...stored.baseline, risk: [] } }],
    ["RISK_VALUE_UNREADABLE", { ...stored, baseline: { ...stored.baseline, risk: { treatmentPlan: { nested: true } } } }],
    ["CONTROL_WITHOUT_DOCUMENT_ID", { ...stored, baseline: { ...stored.baseline, controlImplementations: [without(control0, "documentId")] } }],
    ["CONTROL_EMPTY_DOCUMENT_ID", { ...stored, baseline: { ...stored.baseline, controlImplementations: [{ ...control0, documentId: "" }] } }],
    ["CONTROL_EXTRA_KEY", { ...stored, baseline: { ...stored.baseline, controlImplementations: [{ ...control0, control: "ctl-1" }] } }],
    ["CONTROL_MISSING_KEY", { ...stored, baseline: { ...stored.baseline, controlImplementations: [without(control0, "reviewDate")] } }],
    ["CONTROLS_NOT_AN_ARRAY", { ...stored, baseline: { ...stored.baseline, controlImplementations: {} } }],
    ["FIELD_ENVELOPE", { schemaVersion: 1, fields: [] }],
    ["NULL", null],
    ["STRING", "baseline"],
    ["ARRAY", []],
  ];
  for (const [label, value] of deviations) {
    assert.doesNotThrow(() => parseBaseline(value), label);
    assert.equal(parseBaseline(value), null, `BASELINE_PARSED_${label}`);
  }
  const hostile = { schemaVersion: 1, get baseline(): never { throw new Error("boom"); } };
  assert.equal(parseBaseline(hostile), null, "HOSTILE_BASELINE_PARSED");
  // A control implementation without its documentId is a writer bug: the builder throws.
  assert.throws(() => buildBaseline({ risk: releasedRisk, controlImplementations: [{ controlStatus: "Planned" }], fields: BASELINE_FIELDS }), "BASELINE_BUILT_WITHOUT_A_CONTROL_ID");
});
