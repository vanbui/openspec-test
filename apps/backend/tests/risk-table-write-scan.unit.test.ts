import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 18 code review TS-04 (18-REVIEW.md; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Write
 * Discipline"): the record says the bulk core is the only writer for a save and an import commit, that it writes only
 * through Phase 16's inner functions inside one withMutableAssessmentMutation, that no Phase 18 module writes a risk, an
 * implementation or a history row any other way, "and a static test proves it", and that no AI path calls the bulk core.
 * This is that static test. It reads apps/backend/src with comments blanked and fails, naming the file and the line, on:
 *
 * - any Strapi write in a Phase 18 risk table module (src/csrm/risk-table/**, the import and export workflows, and the
 *   risk table's controller and routes): a create, update, delete or publish method on a Document Service, a query
 *   repository, the entity service or a query builder (chained on the accessor, or through a variable bound to it), or
 *   a raw SQL write;
 * - a module importing the bulk core (risk-table/risk-changes) other than the risk table's controller and the import
 *   workflow, or calling saveRiskChanges outside those and the core;
 * - any AI module (src/csrm/ai/**, src/api/csrm-ai-run/**) importing the bulk core or naming saveRiskChanges.
 *
 * It also proves the core reaches its writes through the four inner functions, so the scan is not vacuous, and a
 * synthetic snippet per pattern proves the scanner flags it while a hash's `.update(` or a Map's `.delete(` passes.
 */

// Emitted to `.tmp/tests-dist/tests`, so three parents up is the Strapi application.
const srcDir = path.resolve(__dirname, "..", "..", "..", "src");

const PHASE18_WRITER_SCOPE: readonly string[] = [
  "csrm/risk-table/",
  "api/csrm-assessment/services/risk-import-workflow.ts",
  "api/csrm-assessment/services/risk-table-export-workflow.ts",
  "api/csrm-assessment/controllers/risk-table.ts",
  "api/csrm-assessment/routes/risk-table.ts",
];
const CORE = "csrm/risk-table/risk-changes.ts";
const CORE_IMPORTERS: readonly string[] = ["api/csrm-assessment/controllers/risk-table.ts", "api/csrm-assessment/services/risk-import-workflow.ts"];
const AI_SCOPE: readonly string[] = ["csrm/ai/", "api/csrm-ai-run/"];
/** Phase 16's inner functions, the only way the core writes a risk, an implementation and their history. */
const INNER_WRITERS: readonly string[] = [
  "updateRiskWithinMutation",
  "createRiskWithinMutation",
  "updateControlImplementationWithinMutation",
  "createControlImplementationWithinMutation",
];

/** The source with every comment replaced by spaces (newlines kept); strings, template literals included, are kept. */
export function blankComments(text: string): string {
  let result = "";
  let index = 0;
  let quote: string | null = null;
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    if (quote) {
      result += char;
      if (char === "\\") { result += next ?? ""; index += 2; continue; }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === "/" && next === "/") {
      while (index < text.length && text[index] !== "\n") { result += " "; index += 1; }
      continue;
    }
    if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      const stop = end < 0 ? text.length : end + 2;
      result += text.slice(index, stop).replace(/[^\n]/g, " ");
      index = stop;
      continue;
    }
    if (char === "\"" || char === "'" || char === "`") quote = char;
    result += char;
    index += 1;
  }
  return result;
}

const IDENTIFIER = "[A-Za-z_$][\\w$]*";
/* The ways into Strapi's persistence: documents(…) and documentsFor(…), query(…), service(…), the entity service, a knex builder. */
const ACCESSOR = "(?:\\b(?:documents|query|service)\\w*\\s*\\(|\\bentityService\\b|\\b(?:knex|connection|trx|transacting)\\s*\\(|\\.\\s*queryBuilder\\s*\\()";
const WRITE_METHOD = "(?:create|createMany|update|updateMany|delete|deleteMany|publish|unpublish|discardDraft|clone|insert|upsert|del|truncate|increment|decrement)";
const RAW_SQL_WRITE = /\b(?:insert\s+into|update\s+["`]?[\w.]+["`]?\s+set|delete\s+from|truncate\s+table|merge\s+into)\b/gi;

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

export type WriteSite = { line: number; kind: "write" | "sql"; source: string };

/** Every Strapi write site of one source text, in line order (TS-04). */
export function findStrapiWriteSites(original: string): WriteSite[] {
  const text = blankComments(original);
  const sites = new Map<number, WriteSite["kind"]>();
  const add = (index: number, kind: WriteSite["kind"]) => {
    const line = lineOf(text, index);
    if (!sites.has(line)) sites.set(line, kind);
  };
  const statementFrom = (index: number) => {
    const end = text.indexOf(";", index);
    return text.slice(index, end < 0 ? index + 600 : Math.min(end, index + 600));
  };
  const writeCall = new RegExp(`\\.\\s*${WRITE_METHOD}\\s*\\(`);
  // A write chained on the accessor within its statement.
  for (const match of text.matchAll(new RegExp(ACCESSOR, "g"))) {
    const write = writeCall.exec(statementFrom(match.index));
    if (write) add(match.index + write.index, "write");
  }
  // A write through a variable or factory bound to the accessor.
  const bound = new Set<string>();
  for (const match of text.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${IDENTIFIER})\\s*(?::[^=;]+)?=\\s*([^;]*)`, "g"))) {
    if (new RegExp(ACCESSOR).test(match[2])) bound.add(match[1]);
  }
  for (const name of bound) {
    const escaped = name.replace(/[$]/g, "\\$&");
    const use = new RegExp(`\\b${escaped}\\b(?:\\s*\\([^()]*\\))?\\s*\\??\\.\\s*${WRITE_METHOD}\\s*\\(`, "g");
    for (const match of text.matchAll(use)) add(match.index, "write");
  }
  // A raw SQL write, in any string.
  for (const match of text.matchAll(RAW_SQL_WRITE)) add(match.index, "sql");
  return [...sites.entries()].sort(([left], [right]) => left - right)
    .map(([line, kind]) => ({ line, kind, source: original.split("\n")[line - 1]?.trim() ?? "" }));
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(full);
  }
  return files.sort();
}

type Scanned = { file: string; original: string; text: string };

function scanSource(): Scanned[] {
  return sourceFiles(srcDir).map((full) => {
    const original = readFileSync(full, "utf8");
    return { file: path.relative(srcDir, full).split(path.sep).join("/"), original, text: blankComments(original) };
  });
}

const inScope = (file: string, scope: readonly string[]) => scope.some((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry));

/* The module specifiers of one source's imports, re-exports, dynamic imports and requires, comments blanked. */
function specifiers(text: string): string[] {
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["'`]([^"'`]+)["'`]/gm)].map((match) => match[1]);
}

/* Whether a specifier written in `file` resolves to the bulk core. */
function namesTheCore(file: string, specifier: string): boolean {
  if (!specifier.startsWith(".")) return false;
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier)).replace(/\.(?:ts|js)$/, "");
  return `${resolved}.ts` === CORE;
}

test("no Phase 18 risk table module writes through Strapi directly: no Document Service, query, entity service or builder write and no raw SQL write (TS-04; Write Discipline)", () => {
  const scanned = scanSource();
  assert.ok(scanned.length > 100, `TOO_FEW_SOURCE_FILES_SCANNED_${scanned.length}`);
  const scope = scanned.filter(({ file }) => inScope(file, PHASE18_WRITER_SCOPE));
  for (const expected of [CORE, "csrm/risk-table/risk-import.ts", "csrm/risk-table/risk-table-export.ts", ...PHASE18_WRITER_SCOPE.filter((entry) => !entry.endsWith("/"))]) {
    assert.ok(existsSync(path.join(srcDir, ...expected.split("/"))) && scope.some(({ file }) => file === expected), `SCOPE_FILE_NOT_SCANNED_${expected}`);
  }
  const writes = scope.flatMap(({ file, original }) => findStrapiWriteSites(original).map((site) => `${file}:${site.line} (${site.kind}) ${site.source}`));
  assert.deepEqual(writes, [], `PHASE18_DIRECT_WRITE:\n${writes.join("\n")}`);
});

test("the bulk core writes only through Phase 16's inner functions, inside one withMutableAssessmentMutation (TS-04; Write Discipline)", () => {
  const core = blankComments(readFileSync(path.join(srcDir, ...CORE.split("/")), "utf8"));
  for (const name of INNER_WRITERS) assert.ok(new RegExp(`\\b${name}\\s*\\(`).test(core), `CORE_DOES_NOT_REACH_${name}`);
  assert.equal([...core.matchAll(/\bwithMutableAssessmentMutation\s*\(/g)].length, 1, "CORE_TAKES_THE_MUTATION_ONCE");
});

test("only the risk table's controller and the import workflow import the bulk core, and no AI module reaches it (TS-04; Write Discipline: AI never saves or imports)", () => {
  const scanned = scanSource();
  const importers = scanned.filter(({ file, text }) => specifiers(text).some((specifier) => namesTheCore(file, specifier))).map(({ file }) => file).sort();
  assert.deepEqual(importers, [...CORE_IMPORTERS].sort(), "BULK_CORE_IMPORTERS");
  const callers = scanned.filter(({ file, text }) => file !== CORE && /\bsaveRiskChanges\s*\(/.test(text)).map(({ file }) => file).sort();
  assert.deepEqual(callers, [...CORE_IMPORTERS].sort(), "SAVE_RISK_CHANGES_CALLERS");
  const ai = scanned.filter(({ file }) => inScope(file, AI_SCOPE));
  assert.ok(ai.some(({ file }) => file === "csrm/ai/risk-proposals/risk-proposal-decisions.ts"), "AI_SCOPE_NOT_SCANNED");
  const reached = ai.filter(({ file, text }) => /\bsaveRiskChanges\b/.test(text) || specifiers(text).some((specifier) => /risk-table\/risk-changes(?:\.[jt]s)?$/.test(specifier) || namesTheCore(file, specifier))).map(({ file }) => file);
  assert.deepEqual(reached, [], "AI_MODULE_REACHES_THE_BULK_CORE");
});

test("the scanner flags each write form and passes reads, a hash's update and a Map's delete (TS-04; synthetic sources)", () => {
  const flagged = (source: string) => findStrapiWriteSites(source).length;
  for (const [label, source] of [
    ["DOCUMENTS_UPDATE", "await strapi.documents(\"api::csrm-risk.csrm-risk\").update({ documentId, data });"],
    ["HELPER_CREATE", "const RISK_UID = \"api::csrm-risk.csrm-risk\";\nawait documents(strapi, RISK_UID).create({ data });"],
    ["MULTILINE_CHAIN", "await documents(strapi, CONTROL_UID)\n  .update({\n    documentId,\n    data,\n  });"],
    ["BOUND_VARIABLE", "const risks = strapi.documents(RISK_UID);\nawait risks.delete({ documentId });"],
    ["BOUND_FACTORY", "const history = (s: S) => s.documents(HISTORY_UID);\nawait history(strapi).create({ data });"],
    ["QUERY_REPOSITORY", "await strapi.db.query(\"api::csrm-risk-history-event.csrm-risk-history-event\").create({ data });"],
    ["ENTITY_SERVICE", "await strapi.entityService.update(\"api::csrm-risk.csrm-risk\", id, { data });"],
    ["QUERY_BUILDER", "await strapi.db.connection(\"csrm_risks\").where({ id }).update({ risk_statement: value });"],
    ["RAW_INSERT", "await strapi.db.connection.raw(\"INSERT INTO csrm_risk_history_events (id) VALUES (?)\", [1]);"],
    ["RAW_UPDATE", "await trx.raw(`UPDATE csrm_risks SET withdrawn_at = NULL WHERE id = ?`, [id]);"],
    ["RAW_DELETE", "await knex.raw(\"delete from csrm_control_implementations where id = ?\", [id]);"],
  ] as const) {
    assert.equal(flagged(source), 1, `SCAN_MISSED_${label}`);
  }
  for (const [label, source] of [
    ["DOCUMENTS_READ", "await documents(strapi, RISK_UID).findMany({ filters: {} });"],
    ["FIND_ONE", "if (!await documents(context.strapi, uid).findOne({ documentId: id })) cells.push(cell(ref, field, \"RECORD_NOT_FOUND\"));"],
    ["HASH_UPDATE", "const digest = createHash(\"sha256\").update(input.bytes).digest(\"hex\");"],
    ["MAP_DELETE", "for (const [token, record] of store) if (record.expiresAt <= now) store.delete(token);"],
    ["INNER_FUNCTION", "const updated = await updateRiskWithinMutation({ strapi, documentId, data });"],
    ["COMMENTED_WRITE", "// await strapi.documents(RISK_UID).update({ documentId, data });\nconst note = 1;"],
    ["PROSE", "const message = \"CSRM risk changes have invalid cells.\";"],
  ] as const) {
    assert.equal(flagged(source), 0, `SCAN_FLAGGED_${label}`);
  }
});

test("the importer check reads every import form, relative to the importing file (TS-04; synthetic specifiers)", () => {
  const imports = (file: string, source: string) => specifiers(blankComments(source)).some((specifier) => namesTheCore(file, specifier));
  assert.equal(imports("csrm/ai/risk-proposals/x.ts", "import { saveRiskChanges } from \"../../risk-table/risk-changes\";"), true, "IMPORT_FROM_MISSED");
  assert.equal(imports("csrm/ai/x.ts", "const core = await import(\"../risk-table/risk-changes\");"), true, "DYNAMIC_IMPORT_MISSED");
  assert.equal(imports("api/csrm-ai-run/services/x.ts", "const core = require(\"../../../csrm/risk-table/risk-changes\");"), true, "REQUIRE_MISSED");
  assert.equal(imports("csrm/ai/x.ts", "export { saveRiskChanges } from \"../risk-table/risk-changes\";"), true, "RE_EXPORT_MISSED");
  assert.equal(imports("csrm/ai/x.ts", "import \"../risk-table/risk-changes\";"), true, "SIDE_EFFECT_IMPORT_MISSED");
  assert.equal(imports("csrm/ai/x.ts", "import { parseRiskChangesBody } from \"../risk-table/risk-changes-body\";"), false, "BODY_MODULE_FLAGGED");
  assert.equal(imports("csrm/ai/x.ts", "// import { saveRiskChanges } from \"../risk-table/risk-changes\";"), false, "COMMENTED_IMPORT_FLAGGED");
});
