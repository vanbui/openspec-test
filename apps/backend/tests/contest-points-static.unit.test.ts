import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 17.2 (D-05; docs/contract-gaps/phase-17.2-contest-points.md "Write Discipline"; 17.2-04 Task 4): the append-only
 * proof over the source. A point is created only by raising and its cached `status` is the only attribute ever written
 * after creation, by writeCachedContestStatus alone; an entry is only ever created; nothing deletes either; and neither
 * type has a core router, controller or service. The scan reads apps/backend/src, never a compiled copy.
 *
 * Code review TS-01 (17.2-REVIEW.md): the scan finds every way a source file can reach the contest types, in
 * scanDecisionWrites' form (17.1's TS-07, helpers/decision-write-scan.ts), and proves its matchers on synthetic texts:
 *  - its scope is wider than a literal: a file that names a contest type or table, imports a contest module or the
 *    history, or reads Strapi's model metadata (`metadata.get(`), in `.ts`, `.js`, `.mts` and `.cts`, with no symlink;
 *  - every file that names or imports a contest type is pinned with the operations it calls there, so a new file or a
 *    new operation fails first, and the history's raw reader is pinned to none;
 *  - a contest uid or table is used only as the uid of a Document Service or query-engine call (the raw reader: of its
 *    own metadata lookup), so it never reaches a helper the scan does not read;
 *  - the raw reader calls only the methods it calls today, so any new knex verb fails;
 *  - no file hands the connection or the query engine on, but the reviewed hand-offs below;
 *  - a contest `create` is made only inside raiseContestPoint and appendContestEntry, and `clone`, `publish`,
 *    `unpublish`, `discardDraft`, `createMany`, `increment`, `decrement`, `batchInsert` and `schema.` are refused in
 *    every file the scan reaches.
 */

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
const BACKEND_DIR = path.resolve(__dirname, "..", "..", "..");
const SRC_DIR = path.join(BACKEND_DIR, "src");
const CONTEST_DIR = path.join(SRC_DIR, "api", "csrm-contest-point");
const SERVICE_FILE = path.join(CONTEST_DIR, "services", "contest-points.ts");
const SERVICE_RELATIVE = path.relative(SRC_DIR, SERVICE_FILE);
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";
const CONTEST_TABLE = /csrm_contest_(points|entries)/;
const HISTORY_RELATIVE = path.join("api", "csrm-assessment", "services", "assessment-history.ts");

/* Every source file under `directory` (`.ts`, `.js`, `.mjs`, `.cjs`, `.mts`, `.cts`), and every symlink met on the way. */
function walk(directory: string, found: { files: string[]; symlinks: string[] } = { files: [], symlinks: [] }): { files: string[]; symlinks: string[] } {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) found.symlinks.push(full);
    else if (entry.isDirectory()) walk(full, found);
    else if (/\.(ts|js|mjs|cjs|mts|cts)$/.test(entry.name)) found.files.push(full);
  }
  return found;
}

function sourceFiles(directory: string): string[] {
  return walk(directory).files;
}

/* The text without its comments, so a sentence about an update never counts as one. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/* The body of a top-level function declaration, from its name to the next top-level declaration. */
function functionBody(text: string, name: string): string {
  const start = text.search(new RegExp(`\\n(?:export )?(?:async )?function ${name}\\(`));
  assert.ok(start >= 0, `FUNCTION_MISSING_${name}`);
  const rest = text.slice(start + 1);
  const end = rest.slice(1).search(/\n(?:export |async |function |const |type |\/\*)/);
  return end < 0 ? rest : rest.slice(0, end + 1);
}

const WRITE_CALL = /\.(update|updateMany|delete|deleteMany)\(/g;
const RAW_QUERY = /\bdb\.query\(|\.connection\(|\bknex\(/;
/* A knex write: insert, update, delete, upsert, truncate or a raw statement. */
const RAW_WRITE = /\.(insert|update|del|delete|upsert|merge|truncate|raw)\(/;
/*
 * The one reviewed raw reader of the contest tables (17.2-08, recorded in its summary): the history's knex joins, one
 * read per source, because the Document Service's populates cost about 30 queries. It holds no write of any kind.
 */
const RAW_READERS: ReadonlySet<string> = new Set([HISTORY_RELATIVE]);
/*
 * TS-01: every method the raw reader calls today, knex builder and plain JavaScript alike (read 2026-11-18). A new knex
 * verb, `batchInsert`, `schema` or a write fails the guard until it is reviewed here.
 */
const RAW_READER_CALLS: ReadonlySet<string> = new Set([
  "base", "connection", "contestEvents", "decisionEvents", "documents", "filter", "find", "forEach", "freeze", "get", "getTime", "has",
  "includes", "isArray", "isFinite", "isNaN", "isSafeInteger", "join", "keys", "leftJoin", "length", "localeCompare", "map", "max",
  "orderBy", "parse", "push", "reduce", "responseEvents", "reverse", "reviewEvents", "reworkEvents", "roundEvents", "select", "set",
  "slice", "some", "sort", "startsWith", "test", "toISOString", "where", "whereIn", "whereNotNull",
]);

/* The operations that write a contest type wherever they are called on it (the Document Service, the query engine, knex). */
const CONTEST_WRITE_OPERATIONS: readonly string[] = Object.freeze([
  "update", "updateMany", "delete", "deleteMany", "upsert", "publish", "unpublish", "discardDraft", "del", "truncate", "insert", "merge",
  "raw", "clone", "createMany", "increment", "decrement", "batchInsert",
]);
/* TS-01's forms, refused anywhere in a file the scan reaches, whatever they are called on. */
const REFUSED_FORMS: ReadonlyArray<readonly [string, RegExp]> = [
  ["clone", /\.\s*clone\s*\(/], ["publish", /\.\s*publish\s*\(/], ["unpublish", /\.\s*unpublish\s*\(/], ["discardDraft", /\.\s*discardDraft\s*\(/],
  ["createMany", /\.\s*createMany\s*\(/], ["increment", /\.\s*increment\s*\(/], ["decrement", /\.\s*decrement\s*\(/],
  ["batchInsert", /\bbatchInsert\s*\(/], ["schema", /\bschema\s*\./],
];
/* The functions alone allowed to create a contest row: a point by raising, an entry by its act. */
const CREATING_FUNCTIONS = ["raiseContestPoint", "appendContestEntry"] as const;

/*
 * The connection or the query engine (`strapi.db.connection`, `strapi.db.query`, or the same through another name for
 * Strapi, such as `s.db.connection`) used other than by calling it: handed to a call, held under another name, put in a
 * literal, returned, or a builder made from it handed on. Each is a way for a write to leave the file the scan reads.
 */
const DATABASE_HANDLE = /\b[A-Za-z_$][\w$]*\s*\.\s*db\s*\.\s*(?:connection|query)\b(?!\s*\()/g;
/*
 * TS-01's reviewed hand-offs (read 2026-11-18). The participation repository names the contest point type for its open
 * points reads (a Document Service findMany, pinned below) and hands the connection on for reads of other tables:
 *  - riskSummariesFor (the same file): the lists' active-risk count and highest rating, a select over the risks;
 *  - pendingAcceptanceActOf (assessment-participation.ts), twice: a where-exists subquery over the risks, on a builder.
 * Neither names a contest type or table, and no contest name in the file reaches either (strayContestNames).
 */
const REVIEWED_HANDOFFS: Readonly<Record<string, readonly string[]>> = {
  [path.join("api", "csrm-assessment", "services", "assessment-participation-repository.ts")]: ["pendingAcceptanceActOf", "pendingAcceptanceActOf", "riskSummariesFor"],
};

/* Where each database handle in `text` is handed: the callee whose argument holds it, `=` for an alias, or the bracket. */
function databaseHandoffs(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(DATABASE_HANDLE)) {
    const at = match.index ?? 0;
    if (/\btypeof\s+$/.test(text.slice(Math.max(0, at - 12), at))) continue;
    // A method called on the handle (`s.db.connection.queryBuilder()…`) is a query of the file's own, unless what it
    // makes is handed to a call.
    const used = /^\s*\.\s*[A-Za-z_$][\w$]*\s*\(/.test(text.slice(at + match[0].length, at + match[0].length + 80));
    let depth = 0;
    let callee: string | null = null;
    for (let index = at - 1; index >= 0; index -= 1) {
      const character = text[index];
      if (character === ")" || character === "]" || character === "}") depth += 1;
      else if (character === "(" || character === "[" || character === "{") {
        if (depth === 0) {
          callee = character === "(" ? /([A-Za-z_$][\w$]*)\s*$/.exec(text.slice(Math.max(0, index - 80), index))?.[1] ?? "(" : character;
          break;
        }
        depth -= 1;
      } else if (character === ";" && depth === 0) break;
      else if (character === "=" && depth === 0 && !"=!<>".includes(text[index - 1] ?? "") && text[index + 1] !== "=" && text[index + 1] !== ">") {
        callee = "=";
        break;
      }
    }
    if (callee === null || ["if", "while", "switch"].includes(callee)) continue;
    if (used && !/^[A-Za-z_$]/.test(callee)) continue;
    found.push(callee);
  }
  return found.sort();
}

const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/*
 * A specifier, as `from` (a path relative to src) imports it, that reaches a contest module or the history: anything
 * under api/csrm-contest-point/ (a relative import inside the folder resolved first), or assessment-history.
 */
function isContestSpecifier(specifier: string, from: string): boolean {
  const posix = specifier.split("\\").join("/");
  const resolved = posix.startsWith(".") ? path.posix.join(path.posix.dirname(from.split(path.sep).join("/")), posix) : posix;
  return resolved.startsWith("api/csrm-contest-point/") || resolved.includes("csrm-contest-point/")
    || (resolved.split("/").pop() ?? "").replace(/\.(ts|js|mts|cts)$/, "") === "assessment-history";
}

/* The bindings `from` imports from a contest module or the history (`{ a, b as c }`, a default, `* as m`). */
function contestBindings(text: string, from: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(/\b(?:import|export)\s+(?:type\s+)?((?:[A-Za-z_$][\w$]*\s*,\s*)?(?:\{[^{}]*\}|\*\s+as\s+[A-Za-z_$][\w$]*|\*|[A-Za-z_$][\w$]*))\s+from\s*["']([^"']+)["']/g)) {
    if (!isContestSpecifier(match[2], from)) continue;
    const clause = match[1];
    const braces = /\{([\s\S]*)\}/.exec(clause);
    if (braces) for (const part of braces[1].split(",")) {
      const local = part.replace(/^\s*type\s+/, "").split(/\s+as\s+/).pop()?.trim();
      if (local) names.push(local);
    }
    const outside = clause.replace(/\{[\s\S]*\}/, "").replace(/\*\s+as\s+/, "").split(",").map((part) => part.trim()).filter((part) => /^[A-Za-z_$][\w$]*$/.test(part));
    names.push(...outside);
  }
  return names;
}

const CONTEST_LITERALS = [POINT_UID, ENTRY_UID, "csrm_contest_points", "csrm_contest_entries"].map((literal) => `["'\`]${escape(literal)}["'\`]`);

/* The constants `from` binds to a contest uid or table, with their aliases, and what it imports from a contest module. */
function contestConstants(text: string, from: string): { declared: string[]; imported: string[] } {
  const declared: string[] = [];
  for (const match of text.matchAll(new RegExp(`(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*(?::[^=]+)?=\\s*(?:${CONTEST_LITERALS.join("|")})`, "gu"))) declared.push(match[1]);
  const imported = contestBindings(text, from);
  for (let grown = true; grown;) {
    grown = false;
    for (const match of text.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*([A-Za-z_$][\w$]*)\s*;/gu)) {
      if ((declared.includes(match[2]) || imported.includes(match[2])) && !declared.includes(match[1])) { declared.push(match[1]); grown = true; }
    }
  }
  return { declared, imported };
}

/* The calls a contest uid may be handed to: the Document Service, a file's own helper for it, and the query engine. */
const UID_CALLEES: readonly string[] = ["\\bdocuments", "\\bdocumentsOf", "\\bdb\\s*\\.\\s*query"];

/*
 * TS-01: every use of a contest uid or table is its own declaration or the uid of a call in `callees`, so no contest
 * name reaches a helper, the model metadata or a raw query the scan does not read. Returns each other use, in context.
 */
function strayContestNames(text: string, from: string, callees: readonly string[] = UID_CALLEES): string[] {
  const { declared } = contestConstants(text, from);
  const stray: string[] = [];
  const uses = [...CONTEST_LITERALS, ...declared.map((name) => `(?<![\\w$.])${escape(name)}\\b`)];
  const asUidBefore = new RegExp(`(?:${callees.join("|")})\\s*\\(\\s*(?:[\\w$.]+\\s*,\\s*)?$`);
  for (const match of text.matchAll(new RegExp(uses.join("|"), "gu"))) {
    const at = match.index ?? 0;
    const before = text.slice(Math.max(0, at - 80), at);
    const after = text.slice(at + match[0].length, at + match[0].length + 3);
    const declaration = /(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*(?::[^=;]+)?=\s*$/.test(before) || /(?:const|let|var)\s+$/.test(before);
    const asUid = asUidBefore.test(before) && /^\s*\)/.test(after);
    if (!declaration && !asUid) stray.push(`${before.slice(-30)}${match[0]}${after}`.replace(/\s+/g, " ").trim());
  }
  return stray;
}

/* The expression that starts at `index`: up to the next semicolon or comma outside brackets, or the end of the text. */
function statementFrom(text: string, index: number): string {
  let depth = 0;
  for (let at = index; at < text.length; at += 1) {
    const character = text[at];
    if (character === "(" || character === "{" || character === "[") depth += 1;
    else if (character === ")" || character === "}" || character === "]") {
      if (depth === 0) return text.slice(index, at);
      depth -= 1;
    } else if ((character === ";" || character === ",") && depth === 0) return text.slice(index, at);
  }
  return text.slice(index);
}

/* The method names called at the top level of a chain: `.name(` after each closing bracket or identifier. */
function chainedCalls(chain: string): string[] {
  const calls: string[] = [];
  let depth = 0;
  for (let at = 0; at < chain.length; at += 1) {
    const character = chain[at];
    if (character === "(" || character === "{" || character === "[") depth += 1;
    else if (character === ")" || character === "}" || character === "]") depth -= 1;
    else if (character === "." && depth <= 0) {
      const match = /^\.\s*([A-Za-z_$][\w$]*)\s*\(/u.exec(chain.slice(at));
      if (match) calls.push(match[1]);
    }
  }
  return calls;
}

/* Every operation `text` calls on a contest type: on a name's service, on a holder of it, or along a chain from a name. */
function contestOperations(text: string, from: string): string[] {
  const { declared, imported } = contestConstants(text, from);
  const names = [...CONTEST_LITERALS, ...[...declared, ...imported].map((name) => `\\b${escape(name)}\\b`)];
  const named = `(?:${names.join("|")})`;
  const service = new RegExp(`\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)`, "gu");
  const holders: string[] = [];
  for (const match of text.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*([^;]*)/gu)) {
    const right = match[2].trim().replace(/\s+as\s+[\w<>[\]. ,|]+$/u, "");
    if (new RegExp(`^(?:(?:async\\s*)?(?:\\([^()]*\\)|[A-Za-z_$][\\w$]*)\\s*(?::\\s*[^=]+)?=>\\s*)?(?:await\\s+)?[\\w$.]+\\s*\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)$`, "u").test(right)) holders.push(match[1]);
  }
  for (const match of text.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)[^{]*\{\s*return\s+([^;]*);?\s*\}/gu)) {
    const returned = match[2].trim().replace(/\s+as\s+[\w<>[\]. ,|]+$/u, "");
    if (new RegExp(`^[\\w$.]+\\s*\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)$`, "u").test(returned)) holders.push(match[1]);
  }
  const called = new Set<string>();
  for (const match of text.matchAll(service)) {
    for (const call of chainedCalls(statementFrom(text, (match.index ?? 0) + match[0].length))) called.add(call);
  }
  for (const holder of holders) {
    for (const match of text.matchAll(new RegExp(`(?<![\\w$.])${escape(holder)}\\b(\\s*\\([^()]*\\))?(?=\\s*\\.)`, "gu"))) {
      for (const call of chainedCalls(statementFrom(text, (match.index ?? 0) + match[0].length))) called.add(call);
    }
  }
  return [...called].sort();
}

type ScanFile = { path: string; text: string };
type ContestScan = {
  /** Why each scanned file is in scope: `name` (a contest uid or table), `import` (a contest module or the history), `metadata`. */
  scope: Record<string, string[]>;
  /** Every file that names or imports a contest type, with the operations it calls on it, sorted. */
  operations: Record<string, string[]>;
  /** `file: what` for every write, refused form, stray contest name, hand-off or unreviewed raw call found. */
  offending: string[];
};

/** Scans `files` (a path relative to src and its text each) for every way they reach the contest types (TS-01). */
function scanContestSources(files: readonly ScanFile[]): ContestScan {
  const scope: Record<string, string[]> = {};
  const operations: Record<string, string[]> = {};
  const offending: string[] = [];
  for (const file of files) {
    const text = withoutComments(file.text);
    const triggers: string[] = [];
    if (text.includes(POINT_UID) || text.includes(ENTRY_UID) || CONTEST_TABLE.test(text)) triggers.push("name");
    if ([...text.matchAll(IMPORT_SPECIFIER)].some((match) => isContestSpecifier(match[1], file.path))) triggers.push("import");
    if (/\bmetadata\s*\.\s*get\s*\(/.test(text)) triggers.push("metadata");
    if (triggers.length === 0) continue;
    scope[file.path] = triggers;
    // A file in scope only by reading metadata names no contest type and imports none: nothing of it reaches one.
    if (!triggers.includes("name") && !triggers.includes("import")) continue;
    const ops = contestOperations(text, file.path);
    operations[file.path] = ops;
    for (const op of ops) {
      if (file.path === SERVICE_RELATIVE && (op === "update" || op === "create")) continue;
      if (op === "create" || CONTEST_WRITE_OPERATIONS.includes(op)) offending.push(`${file.path}: ${op}`);
    }
    if (file.path === SERVICE_RELATIVE) {
      let outside = text;
      for (const name of CREATING_FUNCTIONS) if (outside.includes(`function ${name}(`)) outside = outside.replace(functionBody(outside, name), "");
      if (contestOperations(outside, file.path).includes("create")) offending.push(`${file.path}: create outside ${CREATING_FUNCTIONS.join(" and ")}`);
    }
    for (const [form, pattern] of REFUSED_FORMS) if (pattern.test(text)) offending.push(`${file.path}: ${form}`);
    const handoffs = databaseHandoffs(text);
    const reviewed = [...(REVIEWED_HANDOFFS[file.path] ?? [])].sort();
    if (handoffs.join(",") !== reviewed.join(",")) {
      offending.push(`${file.path}: the connection or the query engine handed on (${handoffs.join(", ") || "none"}; reviewed: ${reviewed.join(", ") || "none"})`);
    }
    const callees = RAW_READERS.has(file.path) ? [...UID_CALLEES, "\\bmodelOf"] : UID_CALLEES;
    for (const use of strayContestNames(text, file.path, callees)) offending.push(`${file.path}: a contest name used other than as a uid: ${use}`);
    if (RAW_READERS.has(file.path)) {
      if (RAW_WRITE.test(text)) offending.push(`${file.path}: a raw write`);
      for (const match of text.matchAll(/\.\s*([A-Za-z_$][\w$]*)\s*(?:<[^()]*>)?\s*\(/g)) {
        if (!RAW_READER_CALLS.has(match[1])) offending.push(`${file.path}: .${match[1]}( outside the raw reader's reviewed calls`);
      }
    } else if (triggers.includes("name")) {
      if (file.path !== SERVICE_RELATIVE && [...text.matchAll(WRITE_CALL)].length > 0) offending.push(`${file.path}: a write call in a file that names a contest type`);
      if (RAW_QUERY.test(text)) offending.push(`${file.path}: a raw query`);
    }
  }
  return { scope, operations, offending: [...new Set(offending)] };
}

const SOURCE = walk(SRC_DIR);
const SCANNED: ScanFile[] = SOURCE.files.map((file) => ({ path: path.relative(SRC_DIR, file), text: readFileSync(file, "utf8") }));

test("the only write to a contest point after creation is writeCachedContestStatus, and it writes only the status (D-05)", () => {
  const service = withoutComments(readFileSync(SERVICE_FILE, "utf8"));
  const writes = [...service.matchAll(WRITE_CALL)].map((match) => match[0]);
  assert.deepEqual(writes, [".update("], "SERVICE_WRITES");
  const body = functionBody(service, "writeCachedContestStatus");
  assert.match(body, /pointDocuments\(strapi\)\.update\(\{ documentId: pointDocumentId, data: \{ status \} \}\)/, "CACHED_STATUS_WRITE");
  assert.equal([...body.matchAll(WRITE_CALL)].length, 1, "CACHED_STATUS_WRITES_ONE");
  assert.ok(!service.replace(body, "").includes(".update("), "AN_UPDATE_OUTSIDE_THE_CACHED_STATUS");
  // The two document helpers name exactly the two types, and the entry helper is only ever created on and read.
  assert.match(service, /const pointDocuments = \(strapi: ContestStrapi\): Documents => documentsOf\(strapi, POINT_UID\);/, "POINT_HELPER");
  assert.match(service, /const entryDocuments = \(strapi: ContestStrapi\): Documents => documentsOf\(strapi, ENTRY_UID\);/, "ENTRY_HELPER");
  const entryCalls = [...service.matchAll(/entryDocuments\(strapi\)\.(\w+)\(/g)].map((match) => match[1]);
  assert.ok(entryCalls.length > 0, "ENTRY_CALLS_NONE");
  assert.deepEqual([...new Set(entryCalls)].sort(), ["create", "findMany"], "ENTRY_CALLS");
  const pointCalls = [...service.matchAll(/pointDocuments\(strapi\)\.(\w+)\(/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(pointCalls)].sort(), ["count", "create", "findMany", "update"], "POINT_CALLS");
  assert.equal(pointCalls.filter((call) => call === "update").length, 1, "POINT_UPDATES");
  assert.ok(!RAW_QUERY.test(service), "SERVICE_RAW_QUERY");
  // TS-01: a point is created once, by raising; an entry once, by its act.
  assert.equal([...service.matchAll(/pointDocuments\(strapi\)\.create\(/g)].length, 1, "POINT_CREATES");
  assert.match(functionBody(service, "raiseContestPoint"), /pointDocuments\(strapi\)\.create\(/, "POINT_CREATED_BY_RAISING");
  assert.equal([...service.matchAll(/entryDocuments\(strapi\)\.create\(/g)].length, 1, "ENTRY_CREATES");
  assert.match(functionBody(service, "appendContestEntry"), /entryDocuments\(strapi\)\.create\(/, "ENTRY_CREATED_BY_ITS_ACT");
});

test("no source file writes a contest type outside its act, or reaches either type by a raw query, but the history's read-only joins (D-05; 17.2-08; TS-01)", () => {
  const scanned = scanContestSources(SCANNED);
  assert.deepEqual(scanned.offending, [], "A_CONTEST_WRITE_OUTSIDE_ITS_ACT");
  assert.ok(Object.keys(scanned.operations).includes(SERVICE_RELATIVE), "SERVICE_NOT_FOUND_BY_THE_SCAN");
  for (const reader of RAW_READERS) assert.ok(Object.keys(scanned.operations).includes(reader), `RAW_READER_NOT_FOUND_BY_THE_SCAN_${reader}`);
});

test("every file that names or imports a contest type is pinned with the operations it calls there, and the history's raw reader with none (D-05; TS-01)", () => {
  const scanned = scanContestSources(SCANNED);
  assert.deepEqual(scanned.operations, {
    // 21-06 (D-10): the cycle-times report's contest-point counts and first answers, read through the Document Service
    // with findMany alone, no raw query and no write.
    [path.join("api", "csrm-analyst-insight", "services", "contest-measure-reads.ts")]: ["findMany"],
    [path.join("api", "csrm-assessment", "controllers", "csrm-assessment.ts")]: [],
    [path.join("api", "csrm-assessment", "services", "acceptance-rounds.ts")]: [],
    // 17.2-08: the history reads the contest tables through its knex joins, with no Document Service operation and no write.
    [HISTORY_RELATIVE]: [],
    [path.join("api", "csrm-assessment", "services", "assessment-participation-repository.ts")]: ["findMany"],
    [path.join("api", "csrm-assessment", "services", "assessment-review.ts")]: [],
    [path.join("api", "csrm-assessment", "services", "assessment-workflow.ts")]: [],
    // 18-09 (D-24): the risk table's export reads the assessment's points through loadContestPointsForAssessment for its
    // Contest points column, with no Document Service operation of its own and no write.
    [path.join("api", "csrm-assessment", "services", "risk-table-export-workflow.ts")]: [],
    [path.join("api", "csrm-assessment-request", "services", "request-lifecycle.ts")]: ["findMany"],
    [path.join("api", "csrm-contest-point", "controllers", "contest-point.ts")]: [],
    [path.join("api", "csrm-contest-point", "routes", "contest-points.ts")]: [],
    [SERVICE_RELATIVE]: ["count", "create", "findMany", "update"],
    [path.join("api", "csrm-notification", "services", "notification-decision-context.ts")]: ["findMany"],
  }, "THE_FILES_NAMING_OR_IMPORTING_A_CONTEST_TYPE_AND_THEIR_OPERATIONS");
  // The wider trigger is not vacuous: files that read Strapi's model metadata are scanned too. None of them names or
  // imports a contest type, so nothing of theirs reaches one; they are not pinned by path, so another workstream's
  // files stay theirs to move.
  const metadataOnly = Object.entries(scanned.scope).filter(([, why]) => why.length === 1 && why[0] === "metadata").map(([file]) => file);
  assert.ok(metadataOnly.length > 0, "THE_METADATA_TRIGGER_FOUND_NOTHING");
  assert.deepEqual(scanned.scope[HISTORY_RELATIVE], ["name", "metadata"], "THE_HISTORY'S_SCOPE");
});

test("apps/backend/src holds no symlink, so the scan reads every source file where it is (TS-01)", () => {
  assert.deepEqual(SOURCE.symlinks.map((file) => path.relative(SRC_DIR, file)), [], "A_SYMLINK_UNDER_SRC");
  assert.ok(SOURCE.files.length > 500, `the scan read only ${SOURCE.files.length} source files`);
});

test("the D-05 scan's matchers flag each write form TS-01 lists, and pass a reader (TS-01)", () => {
  const header = `const POINT_UID = "${POINT_UID}";\nconst ENTRY_UID = "${ENTRY_UID}";\n`;
  const reader = path.join("api", "csrm-x", "services", "x.ts");
  const offends = (text: string, file = reader) => scanContestSources([{ path: file, text: header + text }]).offending;
  // A reader is clean, and its operation is found.
  assert.deepEqual(offends("export async function read(strapi) { return strapi.documents(POINT_UID).findMany({}); }"), [], "A_READER_FLAGGED");
  assert.deepEqual(scanContestSources([{ path: reader, text: `${header}strapi.documents(POINT_UID).findMany({});` }]).operations[reader], ["findMany"]);
  // The forms 17.2-REVIEW.md TS-01 names, then the rest of its refused set, in any file and in the raw reader.
  const forms: ReadonlyArray<readonly [string, string]> = [
    ["BATCH_INSERT", "strapi.db.connection.batchInsert(P.tableName, rows);"],
    ["QUERY_ENGINE_CREATE", 'strapi.db.query("api::csrm-contest-point.csrm-contest-point").create({});'],
    ["DOCUMENT_CLONE", "strapi.documents(POINT_UID).clone({});"],
    ["SCHEMA_DROP", "strapi.db.connection.schema.dropTable(t);"],
    ["INCREMENT", 'q.increment("number");'],
    ["HANDED_OFF", "writeRows(strapi.db.connection, P.tableName);"],
    ["QUERY_ENGINE_HANDED_OFF", "writeRows(strapi.db.query, P.tableName);"],
    ["ALIASED", "const knex = strapi.db.connection;"],
    ["BUILDER_HANDED_OFF", "writeRows(s.db.connection.queryBuilder(), P.tableName);"],
    ["UID_TO_A_HELPER", "const table = tableOf(strapi, POINT_UID);"],
    ["CREATE_MANY", "strapi.documents(ENTRY_UID).createMany({});"],
    ["DECREMENT", 'q.decrement("number");'],
    ["PUBLISH", "strapi.documents(POINT_UID).publish({});"],
    ["UNPUBLISH", "strapi.documents(POINT_UID).unpublish({});"],
    ["DISCARD_DRAFT", "strapi.documents(POINT_UID).discardDraft({});"],
    ["DOCUMENT_CREATE", "strapi.documents(ENTRY_UID).create({ data: {} });"],
    ["HELD_DELETE", "const rows = strapi.documents(ENTRY_UID);\nrows.delete({});"],
    ["HELPER_UPDATE", "function points(strapi) { return strapi.documents(POINT_UID); }\npoints(strapi).update({});"],
    ["KNEX_UPDATE", 'knex("csrm_contest_entries").where({ id: 1 }).update({ body: "x" });'],
  ];
  for (const [label, text] of forms) {
    assert.ok(offends(text).length > 0, `NOT_FLAGGED_${label}`);
    assert.ok(offends(text, HISTORY_RELATIVE).length > 0, `NOT_FLAGGED_IN_THE_RAW_READER_${label}`);
  }
  // A method the raw reader never called is refused there, even on another table.
  assert.ok(offends("strapi.db.connection(`${U.tableName}`).truncate();", HISTORY_RELATIVE).some((line) => line.includes(".truncate(")), "NOT_FLAGGED_A_NEW_KNEX_VERB");
  // Scope is wider than a literal: an imported uid constant, the history imported, a relative import inside the folder,
  // and an `.mts` file.
  const imported = 'import { CONTEST_POINT_UID } from "../../csrm-contest-point/uids";\nstrapi.documents(CONTEST_POINT_UID).delete({});';
  assert.ok(scanContestSources([{ path: reader, text: imported }]).offending.includes(`${reader}: delete`), "NOT_FLAGGED_AN_IMPORTED_UID");
  const viaHistory = 'import { getAssessmentHistory } from "./assessment-history";\nstrapi.db.connection.batchInsert(t, rows);';
  assert.ok(scanContestSources([{ path: reader, text: viaHistory }]).offending.some((line) => line.endsWith("batchInsert")), "NOT_FLAGGED_AN_IMPORT_OF_THE_HISTORY");
  const inFolder = 'import { POINT } from "../services/uids";\nstrapi.documents(POINT).update({});';
  assert.ok(scanContestSources([{ path: path.join("api", "csrm-contest-point", "controllers", "x.ts"), text: inFolder }]).offending.some((line) => line.endsWith(": update")), "NOT_FLAGGED_A_RELATIVE_IMPORT_IN_THE_FOLDER");
  assert.ok(scanContestSources([{ path: "x.mts", text: `${header}strapi.documents(ENTRY_UID).update({});` }]).offending.includes("x.mts: update"), "NOT_FLAGGED_AN_MTS_FILE");
  // A contest create in the service only inside raiseContestPoint and appendContestEntry.
  const service = `${header}\nasync function raiseContestPoint() {\n  await pointDocuments(strapi).create({});\n}\n\nasync function appendContestEntry() {\n  await entryDocuments(strapi).create({});\n}\nconst pointDocuments = (strapi) => documentsOf(strapi, POINT_UID);\nconst entryDocuments = (strapi) => documentsOf(strapi, ENTRY_UID);\n`;
  assert.deepEqual(scanContestSources([{ path: SERVICE_RELATIVE, text: service }]).offending, [], "THE_TWO_CREATING_FUNCTIONS_FLAGGED");
  const stray = `${service}\nasync function somethingElse() {\n  await pointDocuments(strapi).create({});\n}\n`;
  assert.deepEqual(scanContestSources([{ path: SERVICE_RELATIVE, text: stray }]).offending, [`${SERVICE_RELATIVE}: create outside raiseContestPoint and appendContestEntry`], "NOT_FLAGGED_A_STRAY_CREATE");
});

/*
 * Code review TS-05 (a): the contract's lock rule ("Every write … runs in one transaction under the assessment's
 * serialisation and row lock", Write Discipline) over the source. The harness's SQLite serialises every transaction, so a
 * mounted race alone cannot fail on a missing lock; this proves where each writer's reads and writes sit.
 */

/*
 * The index just past the bracket that closes the one opening at `open` (`(` or `{`), skipping strings and comments
 * (acceptance-round-close.unit.test.ts's reader), or null when the text cannot be read so.
 */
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

/* A top-level function declaration's span, from `function <name>(` to its body's closing brace. */
function declarationSpan(source: string, name: string): [number, number] {
  const start = source.search(new RegExp(`(?:^|\\n)(?:export )?(?:async )?function ${name}\\(`));
  assert.ok(start >= 0, `DECLARATION_MISSING_${name}`);
  const parameters = closingIndex(source, source.indexOf("(", source.indexOf(`function ${name}(`, start)));
  assert.ok(parameters !== null, `PARAMETERS_UNREADABLE_${name}`);
  // The body's brace ends its line; a return type's object literal (`Promise<{ point: … }>`) does not.
  const end = closingIndex(source, source.indexOf("{\n", parameters));
  assert.ok(end !== null, `BODY_UNREADABLE_${name}`);
  return [start, end];
}

/* The spans of every call `<name>(…)` in `source`, but its declaration. */
function callSpans(source: string, name: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const match of source.matchAll(new RegExp(`(?<![\\w$.]|function )\\b${name}\\(`, "gu"))) {
    const end = closingIndex(source, (match.index as number) + name.length);
    assert.ok(end !== null, `CALL_UNREADABLE_${name}`);
    spans.push([match.index as number, end]);
  }
  return spans;
}

const insideAny = (spans: ReadonlyArray<[number, number]>, at: number) => spans.some(([start, end]) => at > start && at < end);

/* What a writer may do only under the lock: every write, notification and read-state change, and the reads a decision rests on. */
const LOCKED_CALLS = /\.(create|update|updateMany|delete|deleteMany|count|findMany|findOne)\(|\b(appendContestEntry|writeCachedContestStatus|tellContest|notify|readOwnAboutPoint|readContestPointNotifications|closeAcceptanceRoundAndReopen|countOwnOpenPointsInRound|loadContestPoint|lockedPoint|loadParticipantProjection|withMovedOnFacts)\(/gu;
const ACCEPTANCE_FILE = path.join(SRC_DIR, "api", "csrm-assessment", "services", "acceptance-rounds.ts");
/* Each contest writer, and the calls that prove the scan reaches its writes (non-vacuous). */
const LOCKED_WRITERS: ReadonlyArray<readonly [string, string, readonly string[]]> = [
  [SERVICE_FILE, "raiseContestPoint", [".count(", ".create(", "tellContest("]],
  [SERVICE_FILE, "replyToContestPoint", ["appendContestEntry(", "tellContest(", "readOwnAboutPoint("]],
  [SERVICE_FILE, "answerContestPoint", ["appendContestEntry(", "tellContest(", "readOwnAboutPoint("]],
  [SERVICE_FILE, "raiserAct", ["appendContestEntry(", "readContestPointNotifications("]],
  [ACCEPTANCE_FILE, "returnAcceptanceRound", ["countOwnOpenPointsInRound(", "closeAcceptanceRoundAndReopen("]],
];

test("every contest writer reaches its reads and writes only inside one withAssessmentLock callback, and the entry and status writes are called only from inside one (TS-05; Write Discipline)", () => {
  for (const [file, name, expected] of LOCKED_WRITERS) {
    const source = readFileSync(file, "utf8");
    const [start, end] = declarationSpan(source, name);
    const body = source.slice(start, end);
    const locks = callSpans(body, "withAssessmentLock");
    assert.equal(locks.length, 1, `${name}_TAKES_THE_LOCK_ONCE`);
    const calls = [...withoutComments(body).matchAll(LOCKED_CALLS)].map((match) => match[0]);
    for (const call of expected) assert.ok(calls.includes(call), `${name}_SCAN_DOES_NOT_REACH_${call}`);
    for (const match of body.matchAll(LOCKED_CALLS)) {
      const at = match.index as number;
      // A call named in a comment is no call.
      const line = body.slice(body.lastIndexOf("\n", at) + 1, at);
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      assert.ok(insideAny(locks, at), `${name}_CALLS_${match[0]}_OUTSIDE_THE_LOCK`);
    }
  }
  const service = readFileSync(SERVICE_FILE, "utf8");
  const serviceLocks = callSpans(service, "withAssessmentLock");
  const appends = callSpans(service, "appendContestEntry");
  assert.equal(appends.length, 3, "APPEND_CALLS");
  for (const [at] of appends) assert.ok(insideAny(serviceLocks, at), "APPEND_OUTSIDE_THE_LOCK");
  const appendSpan = declarationSpan(service, "appendContestEntry");
  const statusWrites = callSpans(service, "writeCachedContestStatus");
  assert.equal(statusWrites.length, 1, "STATUS_WRITE_CALLS");
  for (const [at] of statusWrites) assert.ok(at > appendSpan[0] && at < appendSpan[1], "STATUS_WRITTEN_OUTSIDE_THE_APPEND");
  // Neither is exported, and no other source file names either.
  for (const name of ["appendContestEntry", "writeCachedContestStatus"]) {
    assert.doesNotMatch(service, new RegExp(`export (?:async )?function ${name}\\(|export \\{[^}]*\\b${name}\\b`), `${name}_EXPORTED`);
    const elsewhere = SCANNED.filter((file) => file.path !== SERVICE_RELATIVE && withoutComments(file.text).includes(name)).map((file) => file.path);
    assert.deepEqual(elsewhere, [], `${name}_NAMED_ELSEWHERE`);
  }
});

test("neither contest type has a core router, controller or service: the folder holds only its own route file and handlers (D-02)", () => {
  const files = sourceFiles(CONTEST_DIR).map((file) => path.relative(CONTEST_DIR, file).split(path.sep).join("/")).sort();
  assert.deepEqual(files, ["controllers/contest-point.ts", "operations.ts", "routes/contest-points.ts", "services/contest-points.ts"], "CONTEST_FOLDER_FILES");
  for (const file of sourceFiles(CONTEST_DIR)) {
    const text = readFileSync(file, "utf8");
    for (const factory of ["createCoreRouter", "createCoreController", "createCoreService"]) {
      assert.ok(!text.includes(factory), `CORE_FACTORY_${factory}_${path.basename(file)}`);
    }
  }
  const routes = readFileSync(path.join(CONTEST_DIR, "routes", "contest-points.ts"), "utf8");
  const handlers = [...routes.matchAll(/handler: "api::csrm-contest-point\.contest-point\.(\w+)"/g)].map((match) => match[1]);
  const strategies = (routes.match(/strategies: \["idambox-keycloak"\]/g) ?? []).length;
  assert.equal(strategies, handlers.length, "EVERY_ROUTE_NAMES_THE_STRATEGY");
  assert.ok(!routes.includes("content-api-token"), "CONTENT_API_TOKEN_STRATEGY");
});
