import assert from "node:assert/strict";
import test from "node:test";

import type { RequestStage, StageFacts } from "../src/csrm/stage-history/stage-derivation";
import {
  StageRecordingError,
  createStageRecorder,
  type LatestStageRow,
  type StageRecorderDependencies,
  type StageRecordingInput,
  type StageRowData,
} from "../src/csrm/stage-history/stage-recorder";

/*
 * Phase 21 (D-07, D-08; docs/contract-gaps/phase-21-stage-history.md, "The Recorder, the Acts and the Lock Order";
 * 21-RESEARCH R3): the recorder's rules over fake dependencies. It refuses outside a transaction, with an unknown cause
 * or without the act's instant; it locks before it reads; it appends only when the stage after the act differs from the
 * latest row or, with none, from the stage before the act; and a failed act appends nothing.
 */

const AT = new Date("2026-11-20T03:04:05.678Z");
const REQUEST = "request-document";
const GATE = "2026-11-02T09:30:00.000Z";

/** Facts that derive exactly `stage` (null: a never-submitted draft). */
function factsFor(stage: RequestStage | null): StageFacts {
  const base: StageFacts = {
    requestStatus: "submitted",
    returnedToDraft: false,
    questionnaireReleased: false,
    answersSubmitted: false,
    assessmentExists: false,
    released: false,
    openRoundKind: null,
    gateSetAt: null,
  };
  switch (stage) {
    case null: return { ...base, requestStatus: "draft" };
    case "returned-to-draft": return { ...base, requestStatus: "draft", returnedToDraft: true };
    case "intake": return base;
    case "questionnaire": return { ...base, questionnaireReleased: true };
    case "drafting": return { ...base, questionnaireReleased: true, answersSubmitted: true };
    case "response": return { ...base, assessmentExists: true, openRoundKind: "response", gateSetAt: GATE };
    case "rework": return { ...base, assessmentExists: true, gateSetAt: GATE };
    case "acceptance": return { ...base, assessmentExists: true, openRoundKind: "acceptance", gateSetAt: GATE };
    case "released": return { ...base, requestStatus: "approved", released: true };
  }
}

type Harness = {
  dependencies: StageRecorderDependencies;
  calls: string[];
  appended: StageRowData[];
};

/** Fake dependencies: the stage before and after the act, the latest row, and every call in order. */
function fakes(options: { inTransaction?: boolean; before: RequestStage | null; after: RequestStage | null; latest?: LatestStageRow | null; locked?: boolean; atLatestSequence?: number }): Harness {
  const calls: string[] = [];
  const appended: StageRowData[] = [];
  let reads = 0;
  return {
    calls,
    appended,
    dependencies: {
      inTransaction: () => {
        calls.push("inTransaction");
        return options.inTransaction ?? true;
      },
      lockRequest: async (requestDocumentId: string) => {
        calls.push(`lock:${requestDocumentId}`);
        return options.locked ?? true;
      },
      loadFacts: async (requestDocumentId: string) => {
        reads += 1;
        calls.push(`facts:${requestDocumentId}`);
        return factsFor(reads === 1 ? options.before : options.after);
      },
      readLatest: async (requestDocumentId: string) => {
        calls.push(`latest:${requestDocumentId}`);
        return options.latest ?? null;
      },
      countAtSequence: async (requestDocumentId: string, sequence: number) => {
        calls.push(`count:${requestDocumentId}:${sequence}`);
        return options.atLatestSequence ?? 1;
      },
      append: async (data: StageRowData) => {
        calls.push("append");
        appended.push(data);
        return data;
      },
    },
  };
}

function input(overrides: Partial<StageRecordingInput> = {}): StageRecordingInput {
  return { requestDocumentId: REQUEST, cause: "request-submitted", actorDocumentId: "jane-document", at: AT, ...overrides };
}

test("outside a transaction the recorder refuses and runs nothing", async () => {
  const fake = fakes({ inTransaction: false, before: null, after: "intake" });
  let ran = false;
  await assert.rejects(
    createStageRecorder(fake.dependencies)(input(), async () => { ran = true; }),
    (error: unknown) => error instanceof StageRecordingError && error.message === "CSRM stage recording requires the act's transaction.",
  );
  assert.equal(ran, false, "WORK_RAN");
  assert.deepEqual(fake.calls, ["inTransaction"], "ONLY_THE_GUARD_RAN");
  assert.deepEqual(fake.appended, [], "APPENDED");
});

test("an unknown cause or an invalid instant is refused before anything runs", async () => {
  for (const bad of [
    input({ cause: "manual-started" as never }),
    input({ cause: undefined as never }),
    input({ at: new Date(Number.NaN) }),
    input({ at: "2026-11-20T03:04:05.678Z" as never }),
    input({ at: null as never }),
    input({ requestDocumentId: "" }),
  ]) {
    const fake = fakes({ before: null, after: "intake" });
    let ran = false;
    await assert.rejects(createStageRecorder(fake.dependencies)(bad, async () => { ran = true; }), StageRecordingError);
    assert.equal(ran, false, "WORK_RAN");
    assert.deepEqual(fake.calls, ["inTransaction"], "ONLY_THE_GUARD_RAN");
  }
});

test("the lock runs before the first fact read, and the work between the two reads", async () => {
  const fake = fakes({ before: null, after: "intake" });
  const result = await createStageRecorder(fake.dependencies)(input(), async () => {
    fake.calls.push("work");
    return "the act's result";
  });
  assert.equal(result, "the act's result", "RESULT_RETURNED");
  assert.deepEqual(fake.calls, ["inTransaction", `lock:${REQUEST}`, `facts:${REQUEST}`, "work", `facts:${REQUEST}`, `latest:${REQUEST}`, "append"]);
});

test("with no row, an act that leaves the stage unchanged appends nothing (D-08)", async () => {
  const fake = fakes({ before: "intake", after: "intake", latest: null });
  await createStageRecorder(fake.dependencies)(input(), async () => undefined);
  assert.deepEqual(fake.appended, [], "APPENDED");
});

test("with no row, an act that changes the stage appends sequence 1 at the act's instant", async () => {
  const fake = fakes({ before: null, after: "intake", latest: null });
  await createStageRecorder(fake.dependencies)(input(), async () => undefined);
  assert.deepEqual(fake.appended, [{
    request: REQUEST,
    stage: "intake",
    enteredAt: AT.toISOString(),
    enteredBy: "jane-document",
    cause: "request-submitted",
    round: null,
    sequence: 1,
  }]);
});

test("a pre-deployment request whose act moves its stage gains its first row (D-08)", async () => {
  const fake = fakes({ before: "intake", after: "returned-to-draft", latest: null });
  await createStageRecorder(fake.dependencies)(input({ cause: "request-returned-to-draft" }), async () => undefined);
  assert.equal(fake.appended.length, 1, "ONE_ROW");
  assert.equal(fake.appended[0].stage, "returned-to-draft", "STAGE");
  assert.equal(fake.appended[0].sequence, 1, "SEQUENCE");
});

test("the latest row decides over the stage before: latest rework and after rework appends nothing", async () => {
  const fake = fakes({ before: "acceptance", after: "rework", latest: { stage: "rework", sequence: 4 } });
  await createStageRecorder(fake.dependencies)(input({ cause: "acceptance-round-recalled" }), async () => undefined);
  assert.deepEqual(fake.appended, [], "APPENDED");
});

test("latest acceptance and after rework appends the next sequence with the act's round and actor", async () => {
  const fake = fakes({ before: "rework", after: "rework", latest: { stage: "acceptance", sequence: 7 } });
  await createStageRecorder(fake.dependencies)(
    input({ cause: "acceptance-round-returned", actorDocumentId: null, roundDocumentId: "round-document" }),
    async () => undefined,
  );
  assert.deepEqual(fake.appended, [{
    request: REQUEST,
    stage: "rework",
    enteredAt: AT.toISOString(),
    enteredBy: null,
    cause: "acceptance-round-returned",
    round: "round-document",
    sequence: 8,
  }]);
});

test("a stage after the act of null (a never-submitted draft) appends nothing", async () => {
  const fake = fakes({ before: null, after: null, latest: null });
  await createStageRecorder(fake.dependencies)(input(), async () => undefined);
  assert.deepEqual(fake.appended, [], "APPENDED");
});

test("a failed act appends nothing and its error propagates", async () => {
  const fake = fakes({ before: null, after: "intake", latest: null });
  const failure = new Error("the act failed");
  await assert.rejects(createStageRecorder(fake.dependencies)(input(), async () => { throw failure; }), (error: unknown) => error === failure);
  assert.deepEqual(fake.appended, [], "APPENDED");
  assert.deepEqual(fake.calls, ["inTransaction", `lock:${REQUEST}`, `facts:${REQUEST}`], "NOTHING_AFTER_THE_FAILED_ACT");
});

/*
 * Phase 21 code review MD-01: the recorder never appends a row whose entry precedes the latest row's. An act whose
 * instant lags the latest row (a draft persist stamped before a return that committed while its job ran) is clamped to
 * the latest row's entry, so every episode is non-negative and the rows' entries never decrease by sequence.
 */
test("an act whose instant precedes the latest row's entry appends at the latest row's entry, never before it (MD-01)", async () => {
  const later = new Date(AT.getTime() + 90_000);
  const fake = fakes({ before: "questionnaire", after: "drafting", latest: { stage: "questionnaire", sequence: 3, enteredAt: later } });
  await createStageRecorder(fake.dependencies)(input({ cause: "assessment-drafted" }), async () => undefined);
  assert.equal(fake.appended.length, 1, "ONE_ROW");
  assert.equal(fake.appended[0].enteredAt, later.toISOString(), "CLAMPED_TO_THE_LATEST_ENTRY");
  assert.equal(fake.appended[0].sequence, 4, "SEQUENCE");
});

test("an act whose instant follows the latest row's entry appends at its own instant (MD-01)", async () => {
  const earlier = new Date(AT.getTime() - 90_000);
  const fake = fakes({ before: "questionnaire", after: "drafting", latest: { stage: "questionnaire", sequence: 3, enteredAt: earlier } });
  await createStageRecorder(fake.dependencies)(input({ cause: "assessment-drafted" }), async () => undefined);
  assert.equal(fake.appended[0].enteredAt, AT.toISOString(), "THE_ACT'S_INSTANT");
});

/*
 * Phase 22 (22-14; the pilot's ruling P22-E1 item 8; LW-08's recorder guard, code only): the recorder refuses, before the
 * act runs, a request row its lock did not find, and refuses, appending nothing, a history whose latest sequence two rows
 * hold. No index or migration backs either: the unique (request, sequence) index stays deferred to R-08-37's owner.
 */
test("a request row the lock does not find is refused before the act runs, and nothing is appended (P22-E1 item 8)", async () => {
  const fake = fakes({ before: null, after: "intake", locked: false });
  let ran = false;
  await assert.rejects(
    createStageRecorder(fake.dependencies)(input(), async () => { ran = true; }),
    (error: unknown) => error instanceof StageRecordingError && error.message === "CSRM stage recording needs the request.",
  );
  assert.equal(ran, false, "WORK_RAN");
  assert.deepEqual(fake.calls, ["inTransaction", `lock:${REQUEST}`], "NOTHING_AFTER_THE_LOCK");
  assert.deepEqual(fake.appended, [], "APPENDED");
});

test("two rows at the latest sequence are refused, appending nothing; one row there records as before (P22-E1 item 8)", async () => {
  const fake = fakes({ before: "questionnaire", after: "drafting", latest: { stage: "questionnaire", sequence: 3, enteredAt: AT }, atLatestSequence: 2 });
  await assert.rejects(
    createStageRecorder(fake.dependencies)(input({ cause: "assessment-drafted" }), async () => undefined),
    (error: unknown) => error instanceof StageRecordingError && error.message === "CSRM stage history has two rows at one sequence.",
  );
  assert.deepEqual(fake.appended, [], "APPENDED");
  assert.deepEqual(fake.calls.slice(-2), [`latest:${REQUEST}`, `count:${REQUEST}:3`], "THE_COUNT_FOLLOWS_THE_LATEST_READ");

  const single = fakes({ before: "questionnaire", after: "drafting", latest: { stage: "questionnaire", sequence: 3, enteredAt: AT } });
  await createStageRecorder(single.dependencies)(input({ cause: "assessment-drafted" }), async () => undefined);
  assert.equal(single.appended.length, 1, "ONE_ROW");
  assert.equal(single.appended[0].sequence, 4, "SEQUENCE");
});
