import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { deriveAssessmentStage } from "../src/api/csrm-assessment/services/assessment-participation";
import {
  OPEN_REQUEST_STAGES,
  REQUEST_STAGES,
  deriveRequestStage,
  isRequestStage,
} from "../src/csrm/stage-history/stage-derivation";
import type { RequestStage, StageFacts } from "../src/csrm/stage-history/stage-derivation";
import { STAGE_CAUSES, STAGE_CAUSE_ACTS, isStageCause } from "../src/csrm/stage-history/stage-causes";
import type { StageCause } from "../src/csrm/stage-history/stage-causes";

// Tests compile into `apps/backend/.tmp/tests-dist/tests`; five parents resolve the repository root.
const repositoryRoot = path.resolve(__dirname, "..", "..", "..", "..", "..");

const GATE = "2026-11-02T09:30:00.000Z";

/** A submitted request with nothing after it: the facts each case changes. */
function facts(overrides: Partial<StageFacts> = {}): StageFacts {
  return {
    requestStatus: "submitted",
    returnedToDraft: false,
    questionnaireReleased: false,
    answersSubmitted: false,
    assessmentExists: false,
    released: false,
    openRoundKind: null,
    gateSetAt: null,
    ...overrides,
  };
}

test("the stage vocabulary is closed: eight stages, the first six open", () => {
  assert.deepEqual([...REQUEST_STAGES], ["intake", "questionnaire", "drafting", "response", "rework", "acceptance", "returned-to-draft", "released"]);
  assert.deepEqual([...OPEN_REQUEST_STAGES], ["intake", "questionnaire", "drafting", "response", "rework", "acceptance"]);
  assert.ok(Object.isFrozen(REQUEST_STAGES));
  assert.ok(Object.isFrozen(OPEN_REQUEST_STAGES));
  for (const stage of REQUEST_STAGES) assert.equal(isRequestStage(stage), true, stage);
  for (const value of ["Intake", "released ", "draft", "", null, undefined, 3, "constructor"]) assert.equal(isRequestStage(value), false, String(value));
});

test("each row of the derivation table reads its stage (21-RESEARCH R1)", () => {
  const rows: Array<[string, StageFacts, RequestStage | null]> = [
    ["a never-submitted draft has no stage", facts({ requestStatus: "draft" }), null],
    ["a draft returned to its Requestor", facts({ requestStatus: "draft", returnedToDraft: true }), "returned-to-draft"],
    ["an approved request", facts({ requestStatus: "approved", assessmentExists: true, released: true, gateSetAt: GATE }), "released"],
    ["a closed request", facts({ requestStatus: "closed", assessmentExists: true, released: true, gateSetAt: GATE }), "released"],
    ["an approved request whose release fact was not passed", facts({ requestStatus: "approved", assessmentExists: true }), "released"],
    ["a closed request whose release fact was not passed", facts({ requestStatus: "closed", assessmentExists: true }), "released"],
    ["an open response round", facts({ requestStatus: "under-review", questionnaireReleased: true, answersSubmitted: true, assessmentExists: true, openRoundKind: "response", gateSetAt: GATE }), "response"],
    ["an open acceptance round", facts({ requestStatus: "under-review", questionnaireReleased: true, answersSubmitted: true, assessmentExists: true, openRoundKind: "acceptance", gateSetAt: GATE }), "acceptance"],
    ["the gate set and no round open", facts({ requestStatus: "under-review", questionnaireReleased: true, answersSubmitted: true, assessmentExists: true, gateSetAt: GATE }), "rework"],
    ["an assessment never shared", facts({ requestStatus: "risk-assessment-drafted", questionnaireReleased: true, answersSubmitted: true, assessmentExists: true }), "drafting"],
    ["submitted answers and no assessment yet", facts({ requestStatus: "questionnaire-in-progress", questionnaireReleased: true, answersSubmitted: true }), "drafting"],
    ["a released questionnaire waiting on answers", facts({ requestStatus: "questionnaire-in-progress", questionnaireReleased: true }), "questionnaire"],
    ["a submitted request", facts(), "intake"],
  ];
  for (const [name, input, stage] of rows) assert.equal(deriveRequestStage(input), stage, name);
});

test("the edge rows read as 21-RESEARCH R1 settles them", () => {
  assert.equal(deriveRequestStage(facts({ answersSubmitted: true, questionnaireReleased: false })), "drafting", "submitted answers before a released questionnaire");
  assert.equal(deriveRequestStage(facts({ returnedToDraft: true })), "intake", "a returned draft that was resubmitted");
  assert.equal(deriveRequestStage(facts({ requestStatus: "questionnaire-in-progress", returnedToDraft: true, questionnaireReleased: true })), "questionnaire", "revertedAt never outranks a later stage");
  assert.equal(
    deriveRequestStage(facts({ requestStatus: "under-review", assessmentExists: true, answersSubmitted: true, questionnaireReleased: true, openRoundKind: "acceptance", gateSetAt: GATE })),
    "acceptance",
    "an acceptance round with every risk decided stays in acceptance",
  );
  assert.equal(deriveRequestStage(facts({ requestStatus: "approved", assessmentExists: true, released: true, gateSetAt: null })), "released", "a legacy release with no gate");
  assert.equal(deriveRequestStage(facts({ requestStatus: "draft", returnedToDraft: true, released: true })), "returned-to-draft", "row 1 comes first");
  assert.equal(deriveRequestStage(facts({ assessmentExists: true, questionnaireReleased: false, answersSubmitted: false })), "drafting", "an assessment outranks the questionnaire facts");
});

test("the stage agrees with deriveAssessmentStage for every built input", () => {
  const expected: Record<ReturnType<typeof deriveAssessmentStage>, RequestStage> = {
    "released": "released",
    "released-for-response": "response",
    "awaiting-acceptance": "acceptance",
    "with-security-analyst": "rework",
    "not-shared": "drafting",
  };
  for (const released of [false, true]) {
    for (const openRoundKind of [null, "response", "acceptance"] as const) {
      for (const gateSetAt of [null, GATE]) {
        const assessmentStage = deriveAssessmentStage({
          released,
          responseRoundOpen: openRoundKind === "response",
          acceptanceRoundOpen: openRoundKind === "acceptance",
          sharedWithParticipantsAt: gateSetAt,
        });
        const stage = deriveRequestStage(facts({
          requestStatus: released ? "approved" : "under-review",
          questionnaireReleased: true,
          answersSubmitted: true,
          assessmentExists: true,
          released,
          openRoundKind,
          gateSetAt,
        }));
        assert.equal(stage, expected[assessmentStage], `${released} ${openRoundKind} ${gateSetAt}`);
      }
    }
  }
});

test("fourteen causes, assessment-drafted seventh and manual-start eighth, each with its act (D-07; ruling 10; 22-14 ruling 21)", () => {
  assert.deepEqual([...STAGE_CAUSES], [
    "request-submitted",
    "request-returned-to-draft",
    "questionnaire-released",
    "questionnaire-returned-to-review",
    "answers-submitted",
    "answers-returned-to-draft",
    "assessment-drafted",
    "manual-start",
    "response-round-opened",
    "response-round-closed",
    "final-assessment-submitted",
    "acceptance-round-recalled",
    "acceptance-round-returned",
    "released-and-closed",
  ]);
  assert.equal(new Set(STAGE_CAUSES).size, 14);
  assert.equal(STAGE_CAUSES[6], "assessment-drafted");
  assert.equal(STAGE_CAUSES[7], "manual-start");
  assert.ok(Object.isFrozen(STAGE_CAUSES));
  assert.ok(Object.isFrozen(STAGE_CAUSE_ACTS));
  for (const cause of STAGE_CAUSES) assert.equal(isStageCause(cause), true, cause);
  for (const value of ["manual-started", "Request-submitted", "", null, "toString"]) assert.equal(isStageCause(value), false, String(value));
  assert.deepEqual(Object.keys(STAGE_CAUSE_ACTS).sort(), [...STAGE_CAUSES].sort());
});

test("the act table names each cause's site, act and move", () => {
  const moves: Record<string, { site: string; act: string; from: readonly string[]; to: RequestStage }> = {
    "request-submitted": { site: "apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts", act: "update", from: ["none", "returned-to-draft"], to: "intake" },
    "request-returned-to-draft": { site: "apps/backend/src/api/csrm-assessment-request/services/request-workflow.ts", act: "revertRequestToDraft", from: ["intake"], to: "returned-to-draft" },
    "questionnaire-released": { site: "apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts", act: "releaseQuestionnaire", from: ["intake"], to: "questionnaire" },
    "questionnaire-returned-to-review": { site: "apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts", act: "returnQuestionnaireToAnalystReview", from: ["questionnaire", "drafting"], to: "intake" },
    "answers-submitted": { site: "apps/backend/src/api/csrm-questionnaire/services/questionnaire-workflow.ts", act: "submitQuestionnaire", from: ["questionnaire"], to: "drafting" },
    "answers-returned-to-draft": { site: "apps/backend/src/api/csrm-questionnaire/services/questionnaire-workflow.ts", act: "revertQuestionnaireToDraft", from: ["drafting"], to: "questionnaire" },
    "assessment-drafted": { site: "apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts", act: "persistAssessmentDraft", from: ["questionnaire", "drafting"], to: "drafting" },
    // 22-14 (ruling 21): the draft start without AI moves the request as the draft persist does.
    "manual-start": { site: "apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts", act: "startAssessmentWithoutAi", from: ["questionnaire", "drafting"], to: "drafting" },
    "response-round-opened": { site: "apps/backend/src/api/csrm-assessment/services/response-rounds.ts", act: "openResponseRound", from: ["drafting", "rework"], to: "response" },
    "response-round-closed": { site: "apps/backend/src/api/csrm-assessment/services/response-rounds.ts", act: "closeResponseRound", from: ["response"], to: "rework" },
    "final-assessment-submitted": { site: "apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts", act: "submitFinalAssessment", from: ["drafting", "rework"], to: "acceptance" },
    "acceptance-round-recalled": { site: "apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts", act: "recallAcceptanceRound", from: ["acceptance"], to: "rework" },
    "acceptance-round-returned": { site: "apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts", act: "returnAcceptanceRound", from: ["acceptance"], to: "rework" },
    "released-and-closed": { site: "apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts", act: "releaseAssessment", from: ["acceptance"], to: "released" },
  };
  for (const cause of STAGE_CAUSES) {
    const entry = STAGE_CAUSE_ACTS[cause];
    assert.deepEqual({ site: entry.site, act: entry.act, from: [...entry.from], to: entry.to }, { ...moves[cause], from: [...moves[cause].from] }, cause);
    assert.ok(isRequestStage(entry.to), `${cause}: to`);
    for (const from of entry.from) assert.ok(from === "none" || isRequestStage(from), `${cause}: from ${from}`);
  }
  assert.equal(STAGE_CAUSE_ACTS["assessment-drafted"].to, "drafting");
  assert.ok(STAGE_CAUSE_ACTS["assessment-drafted"].from.includes("questionnaire"));
});

test("every act site exists from the repository root and declares its act (F-I4)", () => {
  assert.ok(existsSync(path.join(repositoryRoot, "apps", "backend", "package.json")), "the repository root resolves");
  for (const cause of STAGE_CAUSES) {
    const { site, act } = STAGE_CAUSE_ACTS[cause];
    assert.ok(!path.isAbsolute(site) && !site.includes("\\"), `${cause}: ${site} is repository-relative`);
    const file = path.join(repositoryRoot, ...site.split("/"));
    assert.ok(existsSync(file), `${cause}: ${site} exists`);
    const text = readFileSync(file, "utf8");
    const declaration = new RegExp(`(?:\\bfunction\\s+${act}\\s*[(<]|\\basync\\s+${act}\\s*\\()`);
    assert.match(text, declaration, `${cause}: ${site} declares ${act}`);
  }
  assert.equal(STAGE_CAUSE_ACTS["acceptance-round-recalled"].act, "recallAcceptanceRound");
  assert.equal(STAGE_CAUSE_ACTS["acceptance-round-returned"].act, "returnAcceptanceRound");
  for (const cause of STAGE_CAUSES) assert.notEqual(STAGE_CAUSE_ACTS[cause].act, "closeAcceptanceRoundAndReopen", cause);
});
