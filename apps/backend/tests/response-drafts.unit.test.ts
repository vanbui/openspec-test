import assert from "node:assert/strict";
import test from "node:test";

/*
 * Phase 17 response drafts (D-31, D-33 to D-35; docs/contract-gaps/phase-17-response-rounds.md "Responses" and the
 * draft and item envelopes v1). The module is pure: it parses the closed draft envelope a save carries (shape and bounds
 * only, so an incomplete control is kept: an autosave never loses input), lists what a submission still needs, maps a
 * complete draft to its items in risk then entry order, and carries a not-submitted draft into the next round. The
 * module is read at call time, so this file compiles before it exists and the RED step fails on its assertions.
 */

type Control = { key: string; title?: string; description?: string; status: "Existing" | "Planned"; ownerId?: string; dueDate?: string; evidence?: string };
type DraftRisk = { riskId: string; controls: Control[]; proposedOwner?: { ownerId: string; reason?: string }; comment?: string };
type Draft = { schemaVersion: 1; nothingToAdd: boolean; risks: DraftRisk[] };
type Issue = { riskId: string | null; key?: string; field: string };
type ItemInput = { riskId: string; position: number; kind: string; proposal: Record<string, unknown> };
type DraftsModule = {
  RESPONSE_CONTROLS_PER_RISK_MAX: number;
  RESPONSE_TITLE_MAX_LENGTH: number;
  RESPONSE_TEXT_MAX_LENGTH: number;
  RESPONSE_REASON_MAX_LENGTH: number;
  RESPONSE_ITEMS_MAX: number;
  RESPONSE_DRAFT_MAX_BYTES: number;
  PLANNED_DUE_DATE_MAX_YEARS: number;
  parseResponseDraft: (value: unknown) => Draft | null;
  responseCompletenessIssues: (draft: Draft, input: { permittedRiskIds: readonly string[]; todayUtc: string }) => Issue[];
  responseDraftToItems: (draft: Draft) => ItemInput[];
  carryForwardDraft: (previous: unknown, input: { permittedRiskIds: readonly string[]; eligibleOwnerIds: ReadonlySet<string>; assignedAnalystId?: string | null }) => Draft | null;
  emptyResponseDraft: () => Draft;
};

function drafts(): DraftsModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("../src/api/csrm-assessment/services/response-drafts") as DraftsModule;
}

const TODAY = "2026-11-06";
const RISK_A = "risk-a";
const RISK_B = "risk-b";
const OWNER = "owner-riley";

function draft(risks: unknown[], nothingToAdd = false): Record<string, unknown> {
  return { schemaVersion: 1, nothingToAdd, risks };
}

function control(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { key: "c1", title: "Dual control on payment files", status: "Existing", ownerId: OWNER, evidence: "Signed approval log", ...overrides };
}

test("the bounds are the recorded ones (research §B; the record's Bounds table)", () => {
  const module = drafts();
  assert.deepEqual([
    module.RESPONSE_CONTROLS_PER_RISK_MAX, module.RESPONSE_TITLE_MAX_LENGTH, module.RESPONSE_TEXT_MAX_LENGTH, module.RESPONSE_REASON_MAX_LENGTH,
    module.RESPONSE_ITEMS_MAX, module.RESPONSE_DRAFT_MAX_BYTES, module.PLANNED_DUE_DATE_MAX_YEARS,
  ], [10, 200, 2000, 500, 500, 262144, 5]);
  assert.deepEqual(module.emptyResponseDraft(), { schemaVersion: 1, nothingToAdd: false, risks: [] });
});

test("parseResponseDraft keeps a half-filled Planned control (no due date, no owner) and trims its text (D-31: no lost input)", () => {
  const parsed = drafts().parseResponseDraft(draft([{ riskId: RISK_A, controls: [{ key: "c1", title: "  Payroll file signing  ", status: "Planned" }] }]));
  assert.deepEqual(parsed, { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: RISK_A, controls: [{ key: "c1", title: "Payroll file signing", status: "Planned" }] }] });
  // An optional text cleared to nothing is absent, never an empty value.
  const cleared = drafts().parseResponseDraft(draft([{ riskId: RISK_A, controls: [{ key: "c1", title: "   ", status: "Existing", evidence: "" }], comment: " " }]));
  assert.deepEqual(cleared?.risks[0], { riskId: RISK_A, controls: [{ key: "c1", status: "Existing" }] });
  // A full entry: controls, a proposed owner with a reason and a comment.
  const full = drafts().parseResponseDraft(draft([{
    riskId: RISK_A,
    controls: [control({ description: "Two people approve each file." }), control({ key: "c2", status: "Planned", dueDate: "2027-03-31", evidence: undefined })],
    proposedOwner: { ownerId: "owner-sam", reason: "Sam runs payroll." },
    comment: "We review this every quarter.",
  }]));
  assert.equal(full?.risks[0].controls.length, 2);
  assert.deepEqual(full?.risks[0].proposedOwner, { ownerId: "owner-sam", reason: "Sam runs payroll." });
  assert.equal(full?.risks[0].comment, "We review this every quarter.");
});

test("parseResponseDraft refuses anything outside the closed envelope or its bounds (D-33; T-17-30)", () => {
  const { parseResponseDraft } = drafts();
  const eleven = Array.from({ length: 11 }, (_, index) => control({ key: `c${index}` }));
  const cases: ReadonlyArray<readonly [string, unknown]> = [
    ["NOT_AN_OBJECT", "draft"],
    ["WRONG_VERSION", { ...draft([]), schemaVersion: 2 }],
    ["EXTRA_TOP_KEY", { ...draft([]), submitted: true }],
    ["EXTRA_RISK_KEY", draft([{ riskId: RISK_A, controls: [], decision: "accepted" }])],
    ["EXTRA_CONTROL_KEY", draft([{ riskId: RISK_A, controls: [control({ controlId: "lib-1" })] }])],
    ["EXTRA_OWNER_KEY", draft([{ riskId: RISK_A, controls: [], proposedOwner: { ownerId: OWNER, reason: "x", decidedBy: "bob" } }])],
    ["ELEVENTH_CONTROL", draft([{ riskId: RISK_A, controls: eleven }])],
    ["TITLE_201", draft([{ riskId: RISK_A, controls: [control({ title: "t".repeat(201) })] }])],
    ["DUPLICATE_CONTROL_KEY", draft([{ riskId: RISK_A, controls: [control(), control({ title: "Another" })] }])],
    ["DUPLICATE_RISK", draft([{ riskId: RISK_A, controls: [] }, { riskId: RISK_A, controls: [] }])],
    ["COMMENT_2001", draft([{ riskId: RISK_A, controls: [], comment: "c".repeat(2001) }])],
    ["DESCRIPTION_2001", draft([{ riskId: RISK_A, controls: [control({ description: "d".repeat(2001) })] }])],
    ["EVIDENCE_2001", draft([{ riskId: RISK_A, controls: [control({ evidence: "e".repeat(2001) })] }])],
    ["REASON_501", draft([{ riskId: RISK_A, controls: [], proposedOwner: { ownerId: OWNER, reason: "r".repeat(501) } }])],
    ["UNKNOWN_STATUS", draft([{ riskId: RISK_A, controls: [control({ status: "Retired" })] }])],
    ["NO_STATUS", draft([{ riskId: RISK_A, controls: [{ key: "c1", title: "Untyped" }] }])],
    ["BAD_DATE", draft([{ riskId: RISK_A, controls: [control({ status: "Planned", dueDate: "2027-02-30" })] }])],
    ["DATE_TIME", draft([{ riskId: RISK_A, controls: [control({ status: "Planned", dueDate: "2027-02-01T00:00:00Z" })] }])],
    ["CONTROL_CHARACTER", draft([{ riskId: RISK_A, controls: [], comment: "bell\u0007" }])],
    ["LINE_BREAK_IN_TITLE", draft([{ riskId: RISK_A, controls: [control({ title: "two\nlines" })] }])],
    ["NUMBER_TITLE", draft([{ riskId: RISK_A, controls: [control({ title: 7 })] }])],
    ["EMPTY_KEY", draft([{ riskId: RISK_A, controls: [control({ key: "" })] }])],
    ["EMPTY_RISK_ID", draft([{ riskId: "", controls: [] }])],
    ["NO_CONTROLS", draft([{ riskId: RISK_A }])],
    ["OWNER_WITHOUT_ID", draft([{ riskId: RISK_A, controls: [], proposedOwner: { reason: "Somebody else" } }])],
    ["NOTHING_TO_ADD_STRING", { ...draft([]), nothingToAdd: "yes" }],
  ];
  for (const [label, value] of cases) assert.equal(parseResponseDraft(value), null, label);
  // The item bound: 500 items in all, and the byte bound on the stored envelope.
  const items = (count: number) => Array.from({ length: Math.ceil(count / 10) }, (_, risk) => ({
    riskId: `risk-${risk}`, controls: Array.from({ length: Math.min(10, count - risk * 10) }, (__, index) => control({ key: `c${index}` })),
  }));
  assert.notEqual(parseResponseDraft(draft(items(500))), null, "FIVE_HUNDRED_ITEMS_REFUSED");
  assert.equal(parseResponseDraft(draft(items(501))), null, "FIVE_HUNDRED_AND_ONE_ITEMS_ACCEPTED");
  const large = Array.from({ length: 140 }, (_, risk) => ({ riskId: `risk-${risk}`, controls: [], comment: "x".repeat(2000) }));
  assert.equal(parseResponseDraft(draft(large)), null, "OVER_THE_BYTE_BOUND_ACCEPTED");
});

test("responseCompletenessIssues names every missing value, in order, and an empty draft needs Nothing to add (D-31, D-35)", () => {
  const { parseResponseDraft, responseCompletenessIssues } = drafts();
  const issuesOf = (value: unknown, permittedRiskIds: readonly string[] = [RISK_A, RISK_B]) => {
    const parsed = parseResponseDraft(value);
    assert.ok(parsed, "DRAFT_NOT_PARSED");
    return responseCompletenessIssues(parsed, { permittedRiskIds, todayUtc: TODAY });
  };
  assert.deepEqual(issuesOf(draft([{ riskId: RISK_A, controls: [
    { key: "c1", status: "Planned" },
    { key: "c2", title: "Signed files", status: "Existing", ownerId: OWNER },
    { key: "c3", title: "Past", status: "Planned", ownerId: OWNER, dueDate: "2026-11-05" },
    { key: "c4", title: "Too far", status: "Planned", ownerId: OWNER, dueDate: "2031-11-07" },
  ], proposedOwner: { ownerId: OWNER } }])), [
    { riskId: RISK_A, key: "c1", field: "title" },
    { riskId: RISK_A, key: "c1", field: "ownerId" },
    { riskId: RISK_A, key: "c1", field: "dueDate" },
    { riskId: RISK_A, key: "c2", field: "evidence" },
    { riskId: RISK_A, key: "c3", field: "dueDate" },
    { riskId: RISK_A, key: "c4", field: "dueDate" },
    { riskId: RISK_A, field: "reason" },
  ]);
  // Today and exactly five years ahead are both allowed; evidence is optional when Planned.
  assert.deepEqual(issuesOf(draft([{ riskId: RISK_A, controls: [
    { key: "c1", title: "Today", status: "Planned", ownerId: OWNER, dueDate: TODAY },
    { key: "c2", title: "Five years", status: "Planned", ownerId: OWNER, dueDate: "2031-11-06" },
  ] }])), []);
  // A comment alone, or a proposed owner with its reason, is a complete response.
  assert.deepEqual(issuesOf(draft([{ riskId: RISK_B, controls: [], comment: "Please call me." }])), []);
  assert.deepEqual(issuesOf(draft([{ riskId: RISK_B, controls: [], proposedOwner: { ownerId: OWNER, reason: "Riley runs it." } }])), []);
  // No item: Nothing to add must be chosen; an entry with nothing in it is no item.
  assert.deepEqual(issuesOf(draft([])), [{ riskId: null, field: "nothingToAdd" }]);
  assert.deepEqual(issuesOf(draft([{ riskId: RISK_A, controls: [] }])), [{ riskId: null, field: "nothingToAdd" }]);
  assert.deepEqual(issuesOf(draft([], true)), []);
});

test("responseDraftToItems maps a draft to item inputs in risk then entry order: controls, the proposed owner, the comment (D-31)", () => {
  const { parseResponseDraft, responseDraftToItems } = drafts();
  const parsed = parseResponseDraft(draft([
    { riskId: RISK_B, controls: [], comment: "Second risk comment" },
    {
      riskId: RISK_A,
      controls: [control(), control({ key: "c2", status: "Planned", dueDate: "2027-03-31", evidence: undefined, description: "Signing key in the HSM." })],
      proposedOwner: { ownerId: "owner-sam", reason: "Sam runs payroll." },
      comment: "Reviewed quarterly.",
    },
  ]));
  assert.ok(parsed);
  assert.deepEqual(responseDraftToItems(parsed), [
    { riskId: RISK_B, position: 1, kind: "comment", proposal: { schemaVersion: 1, text: "Second risk comment" } },
    { riskId: RISK_A, position: 2, kind: "proposed-control", proposal: {
      schemaVersion: 1, key: "c1", title: "Dual control on payment files", description: null, status: "Existing", ownerId: OWNER, dueDate: null, evidence: "Signed approval log",
    } },
    { riskId: RISK_A, position: 3, kind: "proposed-control", proposal: {
      schemaVersion: 1, key: "c2", title: "Dual control on payment files", description: "Signing key in the HSM.", status: "Planned", ownerId: OWNER, dueDate: "2027-03-31", evidence: null,
    } },
    { riskId: RISK_A, position: 4, kind: "proposed-owner", proposal: { schemaVersion: 1, ownerId: "owner-sam", reason: "Sam runs payroll." } },
    { riskId: RISK_A, position: 5, kind: "comment", proposal: { schemaVersion: 1, text: "Reviewed quarterly." } },
  ]);
});

test("carryForwardDraft keeps only risks still permitted and clears owners no longer eligible (D-34)", () => {
  const { carryForwardDraft } = drafts();
  const previous = draft([
    { riskId: RISK_A, controls: [control(), control({ key: "c2", ownerId: "owner-left" })], proposedOwner: { ownerId: "owner-left", reason: "Left the team" } },
    { riskId: RISK_B, controls: [control()], comment: "No longer mine" },
  ], true);
  const carried = carryForwardDraft(previous, { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set([OWNER]) });
  assert.deepEqual(carried, { schemaVersion: 1, nothingToAdd: false, risks: [
    { riskId: RISK_A, controls: [control(), { key: "c2", title: "Dual control on payment files", status: "Existing", evidence: "Signed approval log" }] },
  ] });
  // A proposed owner who is now the assigned analyst is dropped too, and a Risk entry left with nothing carries nothing
  // (17-REVIEW BR-03): no seed, so no `carriedFromRound`.
  const assignee = carryForwardDraft(draft([{ riskId: RISK_A, controls: [], proposedOwner: { ownerId: OWNER, reason: "Riley" } }]),
    { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set([OWNER]), assignedAnalystId: OWNER });
  assert.equal(assignee, null, "AN_EMPTY_ENTRY_CARRIED");
  const ineligible = carryForwardDraft(draft([{ riskId: RISK_A, controls: [], proposedOwner: { ownerId: "owner-left", reason: "Left the team" } }]),
    { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set([OWNER]) });
  assert.equal(ineligible, null, "AN_INELIGIBLE_OWNER_ONLY_ENTRY_CARRIED");
  const mixed = carryForwardDraft(draft([{ riskId: RISK_A, controls: [] }, { riskId: RISK_B, controls: [], comment: "Still relevant." }]),
    { permittedRiskIds: [RISK_A, RISK_B], eligibleOwnerIds: new Set() });
  assert.deepEqual(mixed, { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: RISK_B, controls: [], comment: "Still relevant." }] }, "EMPTY_ENTRY_BESIDE_A_KEPT_ONE");
  // Nothing left, a malformed draft or no draft carries nothing.
  assert.equal(carryForwardDraft(draft([{ riskId: RISK_B, controls: [] }]), { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set() }), null);
  assert.equal(carryForwardDraft({ schemaVersion: 9 }, { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set() }), null);
  assert.equal(carryForwardDraft(null, { permittedRiskIds: [RISK_A], eligibleOwnerIds: new Set() }), null);
});
