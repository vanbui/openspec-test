import assert from "node:assert/strict";
import test from "node:test";

import {
  ASSESSMENT_STAGES,
  PARTICIPANT_PARTS,
  deriveAssessmentStage,
  mayRespondOn,
  participantsOf,
  participationFactsFrom,
  participationOf,
  type Participation,
  type ParticipationFacts,
} from "../src/api/csrm-assessment/services/assessment-participation";

/*
 * Phase 17 (D-06, D-22, D-23, D-32; docs/contract-gaps/phase-17-participant-read.md, "Participants and the Gate"): the
 * one participation rule and the derived stage, pure. Jane raised the request; Ravi owns two of its Risks; Maya is
 * another Requestor; Bob is a Security Analyst. The gate is the pair written by the first release for response.
 */

const JANE = "user-jane";
const RAVI = "user-ravi";
const MAYA = "user-maya";
const BOB = "user-bob";
const FORMER = "user-former";

const GATE = "2026-11-06T09:00:00.000Z";

function facts(overrides: Partial<ParticipationFacts> = {}): ParticipationFacts {
  return {
    requestorId: JANE,
    sharedWithParticipantsAt: GATE,
    released: false,
    risks: [
      { documentId: "risk-1", ownerId: RAVI, active: true },
      { documentId: "risk-2", ownerId: RAVI, active: true },
      { documentId: "risk-3", ownerId: JANE, active: true },
      { documentId: "risk-4", ownerId: FORMER, active: false },
      { documentId: "risk-5", ownerId: null, active: true },
    ],
    ...overrides,
  };
}

const ACTIVE_RISK_IDS = ["risk-1", "risk-2", "risk-3", "risk-5"];

test("the closed vocabularies: three parts and five stages, in their recorded order (Phase 17.1 D-18, D-47 append the third and fifth)", () => {
  assert.deepEqual([...PARTICIPANT_PARTS], ["requestor", "risk-owner", "executive-approver"]);
  assert.deepEqual([...ASSESSMENT_STAGES], ["not-shared", "released-for-response", "with-security-analyst", "released", "awaiting-acceptance"]);
});

test("participation: Jane as the Requestor is a participant and reads once the gate is set", () => {
  const withoutRisks = facts({ risks: [{ documentId: "risk-1", ownerId: RAVI, active: true }] });
  assert.deepEqual(participationOf(JANE, withoutRisks), { parts: ["requestor"], ownRiskIds: [], approverRiskIds: [], mayReadNow: true, legacy: false });
});

test("participation: an owner of two active Risks is a risk owner of both", () => {
  assert.deepEqual(participationOf(RAVI, facts()), { parts: ["risk-owner"], ownRiskIds: ["risk-1", "risk-2"], approverRiskIds: [], mayReadNow: true, legacy: false });
});

test("participation: Jane owning one Risk holds both parts, in the vocabulary's order", () => {
  assert.deepEqual(participationOf(JANE, facts()), { parts: ["requestor", "risk-owner"], ownRiskIds: ["risk-3"], approverRiskIds: [], mayReadNow: true, legacy: false });
});

test("participation: a former owner, who owns no Risk today, is not a participant (participation is current)", () => {
  const reassigned = facts({ risks: [{ documentId: "risk-1", ownerId: RAVI, active: true }] });
  assert.deepEqual(participationOf(FORMER, reassigned), { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: false });
});

test("participation: the owner of withdrawn Risks only is not a participant (G-11)", () => {
  const withdrawnOnly = facts({ risks: [
    { documentId: "risk-4", ownerId: FORMER, active: false },
    { documentId: "risk-6", ownerId: FORMER, active: false },
  ] });
  assert.deepEqual(participationOf(FORMER, withdrawnOnly), { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: false });
  // A withdrawn Risk is never one of an owner's own Risks, even beside an active one.
  const mixed = facts({ risks: [
    { documentId: "risk-4", ownerId: RAVI, active: false },
    { documentId: "risk-1", ownerId: RAVI, active: true },
  ] });
  assert.deepEqual(participationOf(RAVI, mixed).ownRiskIds, ["risk-1"]);
});

test("participation: an owner before the gate is a participant who reads nothing yet (D-23)", () => {
  const beforeGate = facts({ sharedWithParticipantsAt: null, released: false });
  assert.deepEqual(participationOf(RAVI, beforeGate), { parts: ["risk-owner"], ownRiskIds: ["risk-1", "risk-2"], approverRiskIds: [], mayReadNow: false, legacy: true });
});

test("participation: legacy released with no gate: the Requestor reads, an owner does not (D-23)", () => {
  const legacyReleased = facts({ sharedWithParticipantsAt: null, released: true });
  assert.deepEqual(participationOf(JANE, legacyReleased), { parts: ["requestor", "risk-owner"], ownRiskIds: ["risk-3"], approverRiskIds: [], mayReadNow: true, legacy: true });
  assert.deepEqual(participationOf(RAVI, legacyReleased), { parts: ["risk-owner"], ownRiskIds: ["risk-1", "risk-2"], approverRiskIds: [], mayReadNow: false, legacy: true });
});

test("participation: legacy unreleased with no gate: nobody reads", () => {
  const legacyUnreleased = facts({ sharedWithParticipantsAt: null, released: false });
  for (const viewer of [JANE, RAVI, MAYA, BOB]) {
    assert.equal(participationOf(viewer, legacyUnreleased).mayReadNow, false, `LEGACY_UNRELEASED_READ_BY_${viewer}`);
    assert.equal(participationOf(viewer, legacyUnreleased).legacy, true);
  }
});

test("participation: a Security Analyst named as an owner is a risk owner of that Risk (D-37)", () => {
  const analystOwns = facts({ risks: [
    { documentId: "risk-1", ownerId: BOB, active: true },
    { documentId: "risk-2", ownerId: RAVI, active: true },
  ] });
  assert.deepEqual(participationOf(BOB, analystOwns), { parts: ["risk-owner"], ownRiskIds: ["risk-1"], approverRiskIds: [], mayReadNow: true, legacy: false });
});

test("participation: Maya, another Requestor, holds no part and cannot read, whatever the gate or the release", () => {
  for (const variant of [facts(), facts({ released: true }), facts({ sharedWithParticipantsAt: null, released: true })]) {
    assert.deepEqual(participationOf(MAYA, variant), { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: variant.sharedWithParticipantsAt === null });
  }
});

test("participation: an empty or missing viewer and a missing requestor match nobody", () => {
  assert.deepEqual(participationOf("", facts({ risks: [{ documentId: "risk-1", ownerId: "", active: true }] })).parts, []);
  const noRequestor = facts({ requestorId: null, risks: [] });
  assert.deepEqual(participationOf(JANE, noRequestor).parts, []);
  assert.equal(participationOf(JANE, noRequestor).mayReadNow, false);
});

test("mayRespondOn: the Requestor on any active Risk; an owner only on their own; nobody on a withdrawn Risk (D-32)", () => {
  const jane = participationOf(JANE, facts());
  const ravi = participationOf(RAVI, facts());
  for (const riskId of ACTIVE_RISK_IDS) {
    assert.equal(mayRespondOn(jane, riskId, ACTIVE_RISK_IDS), true, `REQUESTOR_REFUSED_${riskId}`);
  }
  assert.equal(mayRespondOn(ravi, "risk-1", ACTIVE_RISK_IDS), true);
  assert.equal(mayRespondOn(ravi, "risk-2", ACTIVE_RISK_IDS), true);
  assert.equal(mayRespondOn(ravi, "risk-3", ACTIVE_RISK_IDS), false, "OWNER_RESPONDED_ON_ANOTHERS_RISK");
  assert.equal(mayRespondOn(ravi, "risk-5", ACTIVE_RISK_IDS), false, "OWNER_RESPONDED_ON_AN_UNOWNED_RISK");
  for (const participation of [jane, ravi]) {
    assert.equal(mayRespondOn(participation, "risk-4", ACTIVE_RISK_IDS), false, "RESPONDED_ON_A_WITHDRAWN_RISK");
    assert.equal(mayRespondOn(participation, "risk-unknown", ACTIVE_RISK_IDS), false, "RESPONDED_ON_AN_UNKNOWN_RISK");
  }
  // An owner's Risk withdrawn since their participation was read: the active list decides.
  assert.equal(mayRespondOn(ravi, "risk-1", ["risk-2"]), false, "OWNER_RESPONDED_ON_A_RISK_WITHDRAWN_SINCE");
});

test("mayRespondOn: an empty participation, or one that may not read yet, responds on nothing", () => {
  const empty: Participation = { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: false };
  const maya = participationOf(MAYA, facts());
  const raviBeforeGate = participationOf(RAVI, facts({ sharedWithParticipantsAt: null }));
  for (const participation of [empty, maya, raviBeforeGate]) {
    for (const riskId of ACTIVE_RISK_IDS) assert.equal(mayRespondOn(participation, riskId, ACTIVE_RISK_IDS), false);
  }
});

test("stage: released whenever released, with or without the gate and a round (D-05)", () => {
  for (const sharedWithParticipantsAt of [GATE, null]) {
    for (const responseRoundOpen of [false, true]) {
      assert.equal(deriveAssessmentStage({ released: true, responseRoundOpen, acceptanceRoundOpen: false, sharedWithParticipantsAt }), "released");
    }
  }
});

test("stage: released for response while a round is open (D-06)", () => {
  assert.equal(deriveAssessmentStage({ released: false, responseRoundOpen: true, acceptanceRoundOpen: false, sharedWithParticipantsAt: GATE }), "released-for-response");
});

test("stage: with the Security Analyst once shared and no round is open (D-06)", () => {
  assert.equal(deriveAssessmentStage({ released: false, responseRoundOpen: false, acceptanceRoundOpen: false, sharedWithParticipantsAt: GATE }), "with-security-analyst");
});

test("stage: awaiting acceptance while an acceptance round is open, and with the Security Analyst again after a recall (Phase 17.1 D-47)", () => {
  assert.equal(deriveAssessmentStage({ released: false, responseRoundOpen: false, acceptanceRoundOpen: true, sharedWithParticipantsAt: GATE }), "awaiting-acceptance");
  assert.equal(deriveAssessmentStage({ released: false, responseRoundOpen: false, acceptanceRoundOpen: false, sharedWithParticipantsAt: GATE }), "with-security-analyst");
  assert.equal(deriveAssessmentStage({ released: true, responseRoundOpen: false, acceptanceRoundOpen: true, sharedWithParticipantsAt: GATE }), "released");
});

test("participation: the named executive approver of an active Risk takes the part executive-approver with it; of a withdrawn Risk only, no part (Phase 17.1 D-18)", () => {
  const named = facts({ risks: [
    { documentId: "risk-1", ownerId: RAVI, approverId: MAYA, active: true },
    { documentId: "risk-2", ownerId: RAVI, approverId: MAYA, active: false },
    { documentId: "risk-3", ownerId: JANE, active: true },
  ] });
  assert.deepEqual(participationOf(MAYA, named), { parts: ["executive-approver"], ownRiskIds: [], approverRiskIds: ["risk-1"], mayReadNow: true, legacy: false });
  const withdrawnOnly = facts({ risks: [{ documentId: "risk-2", ownerId: RAVI, approverId: MAYA, active: false }] });
  assert.deepEqual(participationOf(MAYA, withdrawnOnly).parts, [], "A_WITHDRAWN_RISK'S_APPROVER_TAKES_PART");
  // An executive approver responds on nothing (mayRespondOn), and before the gate reads nothing.
  assert.equal(mayRespondOn(participationOf(MAYA, named), "risk-1", ["risk-1", "risk-3"]), false, "AN_APPROVER_RESPONDS");
  assert.equal(participationOf(MAYA, { ...named, sharedWithParticipantsAt: null }).mayReadNow, false, "AN_APPROVER_READS_BEFORE_THE_GATE");
});

test("participation: a Requestor who owns one Risk and approves another holds all three parts, and participantsOf lists the approver after the owners (Phase 17.1 D-18)", () => {
  const three = facts({ risks: [
    { documentId: "risk-1", ownerId: JANE, active: true },
    { documentId: "risk-2", ownerId: RAVI, approverId: JANE, active: true },
    { documentId: "risk-3", ownerId: RAVI, approverId: BOB, active: true },
  ] });
  assert.deepEqual(participationOf(JANE, three), { parts: ["requestor", "risk-owner", "executive-approver"], ownRiskIds: ["risk-1"], approverRiskIds: ["risk-2"], mayReadNow: true, legacy: false });
  assert.deepEqual(participantsOf(three).map((entry) => [entry.personId, entry.parts, entry.approverRiskIds]), [
    [JANE, ["requestor", "risk-owner", "executive-approver"], ["risk-2"]],
    [RAVI, ["risk-owner"], []],
    [BOB, ["executive-approver"], ["risk-3"]],
  ], "THE_PARTICIPANTS");
});

test("participationFactsFrom reads each Risk's executive approver, and refuses a malformed one (Phase 17.1 D-18)", () => {
  const document = loadedAssessment();
  (document.risks as Array<Record<string, unknown>>)[0].executiveApprover = { documentId: MAYA };
  assert.equal(participationFactsFrom(document, NOT_RELEASED)?.risks[0].approverId, MAYA, "THE_APPROVER");
  (document.risks as Array<Record<string, unknown>>)[0].executiveApprover = "not-a-relation";
  assert.equal(participationFactsFrom(document, NOT_RELEASED), null, "A_MALFORMED_APPROVER_READ");
});

test("stage: not shared before the gate and with no round (D-05)", () => {
  assert.equal(deriveAssessmentStage({ released: false, responseRoundOpen: false, acceptanceRoundOpen: false, sharedWithParticipantsAt: null }), "not-shared");
});

const NOT_RELEASED = (): boolean => false;

function loadedAssessment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    documentId: "assessment-1",
    sharedWithParticipantsAt: GATE,
    assessmentRequest: { documentId: "request-1", requestor: { documentId: JANE } },
    risks: [
      { documentId: "risk-1", withdrawnAt: null, riskOwner: { documentId: RAVI } },
      { documentId: "risk-2", riskOwner: { documentId: RAVI } },
      { documentId: "risk-4", withdrawnAt: "2026-11-01T00:00:00.000Z", riskOwner: { documentId: FORMER } },
      { documentId: "risk-5", withdrawnAt: null, riskOwner: null },
    ],
    ...overrides,
  };
}

test("participationFactsFrom reads the requestor, the owners, the gate and the caller's release rule, and active through isActiveRisk", () => {
  assert.deepEqual(participationFactsFrom(loadedAssessment(), NOT_RELEASED), {
    requestorId: JANE,
    sharedWithParticipantsAt: GATE,
    released: false,
    risks: [
      { documentId: "risk-1", ownerId: RAVI, approverId: null, active: true },
      { documentId: "risk-2", ownerId: RAVI, approverId: null, active: true },
      { documentId: "risk-4", ownerId: FORMER, approverId: null, active: false },
      { documentId: "risk-5", ownerId: null, approverId: null, active: true },
    ],
  });
  const seen: unknown[] = [];
  const released = participationFactsFrom(loadedAssessment({ sharedWithParticipantsAt: null }), (assessment) => {
    seen.push(assessment.documentId);
    return true;
  });
  assert.equal(released?.released, true);
  assert.equal(released?.sharedWithParticipantsAt, null);
  assert.deepEqual(seen, ["assessment-1"], "RELEASE_RULE_NOT_ASKED_ONCE");
  // A Date from a raw read is normalised to its ISO string.
  assert.equal(participationFactsFrom(loadedAssessment({ sharedWithParticipantsAt: new Date(GATE) }), NOT_RELEASED)?.sharedWithParticipantsAt, GATE);
  // The facts feed the rule: Ravi owns the two active Risks, not the withdrawn one.
  const facts = participationFactsFrom(loadedAssessment(), NOT_RELEASED);
  assert.ok(facts);
  assert.deepEqual(participationOf(RAVI, facts).ownRiskIds, ["risk-1", "risk-2"]);
  assert.deepEqual(participationOf(FORMER, facts).parts, []);
});

test("participationFactsFrom returns null for a malformed document: never a guess", () => {
  for (const [label, document] of [
    ["NULL", null],
    ["STRING", "assessment-1"],
    ["ARRAY", [loadedAssessment()]],
    ["NO_REQUEST", loadedAssessment({ assessmentRequest: undefined })],
    ["NULL_REQUEST", loadedAssessment({ assessmentRequest: null })],
    ["RISKS_NOT_AN_ARRAY", loadedAssessment({ risks: { documentId: "risk-1" } })],
    ["RISKS_MISSING", loadedAssessment({ risks: undefined })],
    ["RISK_NOT_AN_OBJECT", loadedAssessment({ risks: ["risk-1"] })],
    ["RISK_WITHOUT_ID", loadedAssessment({ risks: [{ riskOwner: { documentId: RAVI } }] })],
    ["OWNER_WITHOUT_ID", loadedAssessment({ risks: [{ documentId: "risk-1", riskOwner: { name: "Ravi" } }] })],
    ["REQUESTOR_WITHOUT_ID", loadedAssessment({ assessmentRequest: { requestor: { name: "Jane" } } })],
    ["GATE_NOT_A_DATE", loadedAssessment({ sharedWithParticipantsAt: 42 })],
    ["GATE_INVALID_DATE", loadedAssessment({ sharedWithParticipantsAt: new Date("not a date") })],
  ] as const) {
    assert.equal(participationFactsFrom(document, NOT_RELEASED), null, `MALFORMED_ACCEPTED_${label}`);
  }
  // A request with no requestor link (an unlinked legacy row) is well formed: nobody holds the Requestor part.
  assert.equal(participationFactsFrom(loadedAssessment({ assessmentRequest: { documentId: "request-1", requestor: null } }), NOT_RELEASED)?.requestorId, null);
});
