import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 22 (22-05; D-12; docs/contract-gaps/phase-22-configuration-and-change-log.md "Write Discipline"): the change log
 * has one writer. A static guard over apps/backend/src: a file that names the change type (its uid, or the
 * `CONFIGURATION_CHANGE_UID` constant that holds it) together with a create may only be the writer
 * (api/csrm-configuration-change/services/change-log.ts), and no file names it together with an update or a delete. There
 * is no allow-list. The guard is proven non-vacuous on in-memory samples first.
 */

const backendDir = path.resolve(__dirname, "..", "..", "..");
const srcDir = path.join(backendDir, "src");

const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const CHANGE_UID_CONSTANT = "CONFIGURATION_CHANGE_UID";
const WRITER = "api/csrm-configuration-change/services/change-log.ts";

type SourceFile = { relative: string; source: string };
type Violation = { file: string; kind: "create" | "update" | "delete" };

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.ts$/u.test(name) && !/\.d\.ts$/u.test(name)) out.push(full);
  }
  return out;
}

const SOURCES: readonly SourceFile[] = sourceFiles(srcDir).map((file) => ({
  relative: path.relative(srcDir, file).split(path.sep).join("/"),
  source: readFileSync(file, "utf8"),
}));

const CREATE = /\bcreate(?:Many)?\s*\(/u;
const UPDATE = /\b(?:update(?:Many)?|upsert)\s*\(/u;
const DELETE = /\b(?:delete(?:Many)?|del|truncate)\s*\(/u;

function namesTheChangeType(source: string): boolean {
  return source.includes(CHANGE_UID) || source.includes(CHANGE_UID_CONSTANT);
}

function violations(sources: readonly SourceFile[]): Violation[] {
  const found: Violation[] = [];
  for (const { relative, source } of sources) {
    if (!namesTheChangeType(source)) continue;
    if (CREATE.test(source) && relative !== WRITER) found.push({ file: relative, kind: "create" });
    if (UPDATE.test(source)) found.push({ file: relative, kind: "update" });
    if (DELETE.test(source)) found.push({ file: relative, kind: "delete" });
  }
  return found;
}

test("the guard is not vacuous: it flags a second creator, an updater and a deleter of change rows, by uid or constant", () => {
  const samples: SourceFile[] = [
    { relative: WRITER, source: `export const CONFIGURATION_CHANGE_UID = "${CHANGE_UID}"; strapi.documents(CONFIGURATION_CHANGE_UID).create({ data });` },
    { relative: "api/other/services/second-writer.ts", source: `strapi.documents("${CHANGE_UID}").create({ data });` },
    { relative: "api/other/services/editor.ts", source: `import { CONFIGURATION_CHANGE_UID } from "x"; strapi.db.query(CONFIGURATION_CHANGE_UID).update({ where, data });` },
    { relative: "api/other/services/purger.ts", source: `strapi.db.query("${CHANGE_UID}").deleteMany({ where: {} });` },
    { relative: "api/other/services/unrelated.ts", source: `strapi.documents("api::csrm-configuration-setting.csrm-configuration-setting").update({ documentId, data });` },
  ];
  assert.deepEqual(violations(samples), [
    { file: "api/other/services/second-writer.ts", kind: "create" },
    { file: "api/other/services/editor.ts", kind: "update" },
    { file: "api/other/services/purger.ts", kind: "delete" },
  ]);
  assert.deepEqual(violations([{ relative: WRITER, source: `const U = "${CHANGE_UID}"; strapi.db.query(U).delete({ where });` }]), [{ file: WRITER, kind: "delete" }], "THE_WRITER_MAY_NOT_DELETE");
});

test("only change-log.ts creates a change row, and no file under apps/backend/src updates or deletes one (D-12)", () => {
  assert.ok(SOURCES.length > 100, `WALKED_TOO_FEW_FILES ${SOURCES.length}`);
  const naming = SOURCES.filter(({ source }) => namesTheChangeType(source)).map(({ relative }) => relative);
  assert.ok(naming.includes(WRITER), `THE_WRITER_NAMES_NO_CHANGE_UID: ${JSON.stringify(naming)}`);
  const writer = SOURCES.find(({ relative }) => relative === WRITER);
  assert.ok(writer && CREATE.test(writer.source) && writer.source.includes(CHANGE_UID), "THE_WRITER_CREATES_NO_CHANGE_ROW");
  assert.deepEqual(violations(SOURCES), [], "CHANGE_ROW_WRITERS");
});
