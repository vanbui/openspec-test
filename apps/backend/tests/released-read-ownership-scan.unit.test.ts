import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * T-19-33 as a persisted test (BE2-11, Phase 19 code review): one check decides who may read an assessment, so later
 * phases widen it in one place. Phase 17 (D-29, D-30; RB-B2) split that check in place into two modules: the participant
 * rule and its SQL twin in src/api/csrm-assessment/services/assessment-participation.ts, and the released half and the
 * record read in src/api/csrm-assessment/services/released-assessment-read.ts; Phase 17.1 widens both there. No other
 * file under the assessment API or the export modules may compare a request's requestor with the viewer, as a Document
 * Service filter, in memory, through the participation facts' requestorId or as a hand-written requestor link; each must
 * call the check instead (participationOf, participantsOf, the record read). Comments are blanked before the scan.
 */

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const SCANNED_DIRECTORIES = ["src/api/csrm-assessment", "src/csrm/exports"];
const RULE_MODULES: readonly string[] = [
  "src/api/csrm-assessment/services/released-assessment-read.ts",
  "src/api/csrm-assessment/services/assessment-participation.ts",
];

/** The filter and in-memory forms: the owner filter, a requestor documentId compare, or the facts' requestorId compare. */
const FILTER_OR_MEMORY_PREDICATES: readonly RegExp[] = [
  /requestor\s*:\s*\{\s*documentId\s*:\s*\{\s*\$eq\b/u,
  /requestor\??\.documentId\s*[!=]==/u,
  /[!=]==\s*[\w$.?]*requestor\??\.documentId\b/u,
  /\.requestorId\s*[!=]==/u,
  /[!=]==\s*[\w$?.]*\.requestorId\b/u,
];
/**
 * The SQL form: the request's requestor link table, which only the SQL twin may name, literally or through the exported
 * `PARTICIPATION_SQL_NAMES.requestorLink` (TE-10).
 */
const SQL_PREDICATES: readonly RegExp[] = [/csrm_assessment_requests_requestor_lnk/u, /\brequestorLink\b/u];

function typeScriptFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return typeScriptFiles(full);
    return name.endsWith(".ts") ? [full] : [];
  });
}

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//gu, (comment) => comment.replace(/[^\n]/gu, " ")).replace(/(^|[^:"'`])\/\/.*$/gmu, "$1");
}

function linesMatching(file: string, predicates: readonly RegExp[]): string[] {
  const lines = withoutComments(readFileSync(file, "utf8")).split("\n");
  return lines.flatMap((line, index) => (predicates.some((predicate) => predicate.test(line)) ? [`${index + 1}: ${line.trim()}`] : []));
}

test("the split check holds the requestor-ownership rule, and the scan finds it there in both forms (BE2-11, RB-B2)", () => {
  const filterOrMemory: string[] = [];
  const sql: string[] = [];
  for (const module of RULE_MODULES) {
    const file = path.join(backendDir, module);
    filterOrMemory.push(...linesMatching(file, FILTER_OR_MEMORY_PREDICATES).map((line) => `${module}:${line}`));
    sql.push(...linesMatching(file, SQL_PREDICATES).map((line) => `${module}:${line}`));
  }
  const found = new Set([...filterOrMemory, ...sql]);
  assert.ok(found.size >= 2, `the scan finds the rule over the check's two modules (found ${found.size}: ${[...found].join(" | ")})`);
  assert.ok(filterOrMemory.length >= 1, "the scan finds the rule's filter or in-memory form");
  assert.ok(sql.length >= 1, "the scan finds the rule's SQL form");
});

test("the predicates catch a requestor compare written through the participation facts, dotted or optional (R2B-I1)", () => {
  for (const line of ["if (p === input.facts.requestorId) {", "return facts.requestorId === viewerId;", "p !== facts?.requestorId", "a.requestorId !== b"]) {
    assert.ok(FILTER_OR_MEMORY_PREDICATES.some((predicate) => predicate.test(line)), `MISSED ${line}`);
  }
  // A local named requestorId (export-views.ts) is not the facts' rule.
  assert.equal(FILTER_OR_MEMORY_PREDICATES.some((predicate) => predicate.test("if (requestorId === null) return null;")), false, "LOCAL_REQUESTOR_ID_MATCHED");
});

test("the SQL predicates catch the requestor link named literally or through its exported constant (TE-10)", () => {
  for (const line of [
    "query.from(\"csrm_assessment_requests_requestor_lnk as l\")",
    "query.from(`${PARTICIPATION_SQL_NAMES.requestorLink.table} as l`)",
    "const { requestorLink: requestor } = PARTICIPATION_SQL_NAMES;",
  ]) {
    assert.ok(SQL_PREDICATES.some((predicate) => predicate.test(line)), `MISSED ${line}`);
  }
  assert.equal(SQL_PREDICATES.some((predicate) => predicate.test("const requestorLinks = [];")), false, "A_LONGER_NAME_MATCHED");
});

test("no other assessment or export file compares a requestor with the viewer (T-19-33, BE2-11, RB-B2)", () => {
  const offenders: string[] = [];
  for (const directory of SCANNED_DIRECTORIES) {
    for (const file of typeScriptFiles(path.join(backendDir, directory))) {
      const relative = path.relative(backendDir, file).split(path.sep).join("/");
      if (RULE_MODULES.includes(relative)) continue;
      for (const line of linesMatching(file, [...FILTER_OR_MEMORY_PREDICATES, ...SQL_PREDICATES])) offenders.push(`${relative}:${line}`);
    }
  }
  assert.deepEqual(offenders, [], `requestor-ownership predicates outside ${RULE_MODULES.join(" and ")}`);
});
