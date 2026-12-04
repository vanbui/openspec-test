import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { STAGE_CAUSE_ACTS, STAGE_CAUSES } from "../src/csrm/stage-history/stage-causes";

/*
 * Phase 21 (D-05, D-07, D-28; ruling 9; docs/contract-gaps/phase-21-stage-history.md, "Write Discipline" and "The
 * Recorder, the Acts and the Lock Order"; 16-RESEARCH's static append-only precedent): four static guards over
 * apps/backend/src, each proven non-vacuous on an in-memory sample.
 * 1. Append-only: only the recorder (csrm/stage-history/stage-recorder.ts) and the management metrics seed
 *    (bootstrap/seed-management-metrics.ts) write, update or delete a stage row.
 * 2. No gate reads the history (D-05): no policy, guard or readiness module imports from csrm/stage-history/.
 * 3. Every act STAGE_CAUSE_ACTS names records through withStageRecording, directly or, for recall and send back, through
 *    the shared early close (F-I4).
 * 4. One lock order (ruling 9): send back names withRequestLock and its ASSESSMENT_CHANGED refusal.
 */

const backendDir = path.resolve(__dirname, "..", "..", "..");
const repositoryDir = path.resolve(backendDir, "..", "..");
const srcDir = path.join(backendDir, "src");

type SourceFile = { relative: string; source: string };

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|js)$/u.test(name) && !/\.d\.ts$/u.test(name)) out.push(full);
  }
  return out;
}

const SOURCES: readonly SourceFile[] = sourceFiles(srcDir).map((file) => ({
  relative: path.relative(srcDir, file).split(path.sep).join("/"),
  source: readFileSync(file, "utf8"),
}));

/* ---------------------------------------------------------------------------------------------------------------------
 * 1. Append-only
 * ------------------------------------------------------------------------------------------------------------------- */

const STAGE_UID_LITERAL = "api::csrm-stage-transition.csrm-stage-transition";
const STAGE_WRITERS = Object.freeze(["csrm/stage-history/stage-recorder.ts", "bootstrap/seed-management-metrics.ts"]);
const WRITE_CALL = /\.(create|update|delete|createMany|updateMany|deleteMany|insert|del|truncate)\(/u;
/* The names a stage write would go through: the UID literal, the recorder's exported constant and the table. */
const STAGE_TARGET = /api::csrm-stage-transition\.csrm-stage-transition|\bSTAGE_TRANSITION_UID\b|\bcsrm_stage_transitions\b/gu;

/** Every file outside the two writers that writes a stage row, by the plan's file rule and by statement. */
function stageWriteOffences(files: readonly SourceFile[]): string[] {
  const offences: string[] = [];
  for (const { relative, source } of files) {
    if (STAGE_WRITERS.includes(relative)) continue;
    // The plan's rule: a file naming the stage-transition UID never calls a write.
    if (source.includes(STAGE_UID_LITERAL) && WRITE_CALL.test(source)) offences.push(`${relative}: names the stage UID and writes`);
    // And by statement: no write is aimed at the UID, the recorder's constant or the table, whichever name it goes by.
    for (const match of source.matchAll(STAGE_TARGET)) {
      const at = match.index as number;
      const lineStart = source.lastIndexOf("\n", at) + 1;
      const line = source.slice(lineStart, source.indexOf("\n", at) < 0 ? source.length : source.indexOf("\n", at));
      if (/^\s*(\/\/|\*|\/\*|import\b|export\s+const\s+STAGE_TRANSITION_UID\b)/u.test(line)) continue;
      const end = source.indexOf(";", at);
      const statement = source.slice(lineStart, end < 0 ? Math.min(source.length, at + 400) : Math.min(end, at + 400));
      if (WRITE_CALL.test(statement)) offences.push(`${relative}: writes ${match[0]}`);
    }
  }
  return offences;
}

test("static: only the recorder and the management metrics seed write, update or delete a stage row (T-21-10; Write Discipline)", () => {
  assert.ok(SOURCES.some((file) => file.relative === "csrm/stage-history/stage-recorder.ts"), "THE_RECORDER_IS_NOT_SCANNED");
  const recorder = SOURCES.find((file) => file.relative === "csrm/stage-history/stage-recorder.ts") as SourceFile;
  // Non-vacuous on today's sources: the recorder itself would be an offence were it not the allowed writer.
  assert.notDeepEqual(stageWriteOffences([{ ...recorder, relative: "csrm/stage-history/elsewhere.ts" }]), [], "THE_SCAN_DOES_NOT_SEE_THE_RECORDER'S_WRITE");
  assert.deepEqual(stageWriteOffences(SOURCES), [], "A_STAGE_ROW_IS_WRITTEN_OUTSIDE_THE_RECORDER");
});

test("self-test: the append-only scan refuses an update, a delete and a raw write of a stage row anywhere else", () => {
  for (const source of [
    `await strapi.documents("${STAGE_UID_LITERAL}").update({ documentId, data: { stage: "released" } });`,
    "await strapi.db.query(STAGE_TRANSITION_UID).delete({ where: { id } });",
    "await trx(\"csrm_stage_transitions\").insert({ stage: \"intake\" });",
  ]) {
    assert.notDeepEqual(stageWriteOffences([{ relative: "api/csrm-assessment/services/sneaky.ts", source }]), [], `NOT_REFUSED ${source}`);
  }
  // A read is no write, and a writer allowed by name passes.
  assert.deepEqual(stageWriteOffences([{ relative: "api/x/controllers/x.ts", source: "const n = await strapi.db.query(STAGE_TRANSITION_UID).count({ where });" }]), [], "A_COUNT_IS_REFUSED");
  assert.deepEqual(stageWriteOffences([{ relative: "bootstrap/seed-management-metrics.ts", source: `await strapi.documents("${STAGE_UID_LITERAL}").create({ data });` }]), [], "THE_SEED_IS_REFUSED");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 2. No gate reads the history (D-05)
 * ------------------------------------------------------------------------------------------------------------------- */

function isGate(relative: string): boolean {
  return relative.startsWith("policies/") || /(-policy|-guard|readiness)\.(ts|js)$/u.test(relative);
}

const STAGE_HISTORY_MODULE = /["'`][^"'`\n]*stage-history\/[^"'`\n]*["'`]/u;

function gateOffences(files: readonly SourceFile[]): string[] {
  return files.filter((file) => isGate(file.relative) && STAGE_HISTORY_MODULE.test(file.source)).map((file) => file.relative);
}

test("static: no policy, guard or readiness module imports from csrm/stage-history/ (D-05: no gate reads the history)", () => {
  const gates = SOURCES.filter((file) => isGate(file.relative));
  assert.ok(gates.some((file) => file.relative.startsWith("policies/")), "NO_POLICY_IS_SCANNED");
  assert.ok(gates.some((file) => /readiness\.ts$/u.test(file.relative)), "NO_READINESS_MODULE_IS_SCANNED");
  assert.deepEqual(gateOffences(SOURCES), [], "A_GATE_READS_THE_STAGE_HISTORY");
});

test("self-test: the no-gate scan refuses a guard, a policy and a readiness module that read the stage history", () => {
  for (const [relative, source] of [
    ["csrm/acceptance/stage-guard.ts", "import { loadStageFacts } from \"../stage-history/stage-facts\";"],
    ["policies/csrm-stage.ts", "const { deriveRequestStage } = await import(\"../csrm/stage-history/stage-derivation\");"],
    ["csrm/acceptance/readiness.ts", "import type { RequestStage } from \"../stage-history/stage-derivation\";"],
  ] as const) {
    assert.deepEqual(gateOffences([{ relative, source }]), [relative], `NOT_REFUSED ${relative}`);
  }
  assert.deepEqual(gateOffences([{ relative: "csrm/insights/stage-report.ts", source: "import { stageStatistics } from \"../stage-history/stage-derivation\";" }]), [], "A_REPORT_IS_REFUSED");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 3. Every act records through the recorder; 4. send back's lock order
 * ------------------------------------------------------------------------------------------------------------------- */

/* The index just past the bracket closing the one opening at `open`, skipping strings and comments, or null. */
function closingIndex(source: string, open: number): number | null {
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  const stack: string[] = [];
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\"" || char === "'" || char === "`") {
      for (index += 1; index < source.length && source[index] !== char; index += 1) if (source[index] === "\\") index += 1;
      continue;
    }
    if (char === "/" && source[index + 1] === "/") {
      index = source.indexOf("\n", index);
      if (index < 0) return null;
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      index = source.indexOf("*/", index) + 1;
      continue;
    }
    if (pairs[char]) stack.push(pairs[char]);
    else if (char === ")" || char === "}" || char === "]") {
      if (char !== stack.pop()) return null;
      if (stack.length === 0) return index + 1;
    }
  }
  return null;
}

/**
 * The text of a declared function or method `name`, from `function name(` or `async name(` to its body's closing brace,
 * or null. The body is the first `{` after the parameters outside a type's angle brackets (`Promise<{ … }>`).
 */
function declarationOf(source: string, name: string): string | null {
  const match = new RegExp(`(?:function|async)\\s+${name}\\s*(?:<[^(]*>)?\\(`, "u").exec(source);
  if (!match) return null;
  const parameters = closingIndex(source, match.index + match[0].length - 1);
  if (parameters === null) return null;
  let angle = 0;
  for (let index = parameters; index < source.length; index += 1) {
    const char = source[index];
    if (char === "<") angle += 1;
    else if (char === ">" && source[index - 1] !== "=") angle -= 1;
    else if (char === "{" && angle === 0) {
      const end = closingIndex(source, index);
      return end === null ? null : source.slice(match.index, end);
    }
  }
  return null;
}

const SHARED_CLOSE = "closeAcceptanceRoundAndReopen";
const SHARED_CLOSE_CAUSES = Object.freeze(["acceptance-round-recalled", "acceptance-round-returned"]);

/** Each cause whose act does not reach withStageRecording with its cause, read from the act sources it names. */
function unrecordedActs(acts: Readonly<Record<string, { site: string; act: string }>>, read: (site: string) => string): string[] {
  const missing: string[] = [];
  for (const [cause, entry] of Object.entries(acts)) {
    const source = read(entry.site);
    const body = declarationOf(source, entry.act);
    if (body === null) { missing.push(`${cause}: ${entry.act} not declared in ${entry.site}`); continue; }
    if (body.includes("withStageRecording(") && body.includes(`"${cause}"`)) continue;
    // F-I4: the two early closes reach the shared close, which records with either cause.
    const shared = SHARED_CLOSE_CAUSES.includes(cause) && body.includes(`${SHARED_CLOSE}(`) ? declarationOf(source, SHARED_CLOSE) : null;
    if (shared !== null && shared.includes("withStageRecording(") && shared.includes(`"${cause}"`)) continue;
    missing.push(`${cause}: ${entry.act} does not record through withStageRecording`);
  }
  return missing;
}

const readSite = (site: string) => readFileSync(path.join(repositoryDir, site), "utf8");

test("static: every act STAGE_CAUSE_ACTS names records its cause through withStageRecording, recall and send back through the shared close (D-07; F-I4)", () => {
  assert.deepEqual(Object.keys(STAGE_CAUSE_ACTS).sort(), [...STAGE_CAUSES].sort(), "THE_TABLE_NAMES_EVERY_CAUSE");
  assert.equal(STAGE_CAUSES.length, 13, "THIRTEEN_CAUSES");
  assert.deepEqual(unrecordedActs(STAGE_CAUSE_ACTS, readSite), [], "AN_ACT_DOES_NOT_RECORD");
});

test("self-test: the act scan refuses an act that never reaches the recorder, and one whose shared close does not record", () => {
  const sources: Record<string, string> = {
    plain: "export async function releaseQuestionnaire(input: { strapi: unknown }): Promise<{ ok: true }> {\n  await write(input);\n  return { ok: true };\n}\n",
    shared: "export async function recallAcceptanceRound(input: unknown): Promise<unknown> {\n  return closeAcceptanceRoundAndReopen({ outcome: \"recalled\" });\n}\nexport async function closeAcceptanceRoundAndReopen(input: unknown): Promise<unknown> {\n  return write(input);\n}\n",
    recorded: "export async function releaseQuestionnaire(input: { strapi: unknown }): Promise<{ ok: true }> {\n  return withStageRecording(input.strapi, { cause: \"questionnaire-released\" }, async () => ({ ok: true }));\n}\n",
  };
  const read = (site: string) => sources[site];
  assert.equal(unrecordedActs({ "questionnaire-released": { site: "plain", act: "releaseQuestionnaire" } }, read).length, 1, "AN_UNRECORDED_ACT_PASSES");
  assert.equal(unrecordedActs({ "acceptance-round-recalled": { site: "shared", act: "recallAcceptanceRound" } }, read).length, 1, "AN_UNRECORDED_SHARED_CLOSE_PASSES");
  assert.deepEqual(unrecordedActs({ "questionnaire-released": { site: "recorded", act: "releaseQuestionnaire" } }, read), [], "A_RECORDED_ACT_IS_REFUSED");
});

const ACCEPTANCE_SITE = "apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts";

/** What send back's declaration lacks of ruling 9's order: the request lock and the refusal of a moved request. */
function sendBackLockOrderGaps(source: string): string[] {
  const body = declarationOf(source, "returnAcceptanceRound");
  if (body === null) return ["returnAcceptanceRound is not declared"];
  const gaps: string[] = [];
  if (!body.includes("withRequestLock(")) gaps.push("withRequestLock(");
  if (!body.includes("ASSESSMENT_CHANGED")) gaps.push("ASSESSMENT_CHANGED");
  // The request lock is asked for before the assessment's.
  const requestLock = body.indexOf("withRequestLock(");
  const assessmentLock = body.indexOf("withAssessmentLock(");
  if (requestLock >= 0 && assessmentLock >= 0 && requestLock > assessmentLock) gaps.push("withRequestLock( before withAssessmentLock(");
  return gaps;
}

test("static: send back names withRequestLock before its assessment lock and refuses a moved request ASSESSMENT_CHANGED (ruling 9; R-08-37)", () => {
  assert.deepEqual(sendBackLockOrderGaps(readSite(ACCEPTANCE_SITE)), [], "SEND_BACK_LOCK_ORDER");
});

test("self-test: the lock-order scan refuses a send back under the assessment lock alone", () => {
  const alone = "export async function returnAcceptanceRound(input: unknown): Promise<unknown> {\n  return withAssessmentLock(strapi, id, async () => { throw new AssessmentWorkflowError(409, \"x\", \"ASSESSMENT_CHANGED\"); });\n}\n";
  assert.deepEqual(sendBackLockOrderGaps(alone), ["withRequestLock("], "A_SEND_BACK_WITHOUT_THE_REQUEST_LOCK_PASSES");
});
