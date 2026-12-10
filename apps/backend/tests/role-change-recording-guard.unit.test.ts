import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 22 (22-11; D-08; C-W3; T-22-28): role changes are recorded by a document middleware, so nothing in
 * apps/backend/src may write IdamBox Users or Roles around it. This static check reads every `.ts` file under `src`,
 * resolves the module constants bound to the two uids (a `const X = "api::idambox-user.idambox-user"` or
 * `"api::role.role"`, and a name imported from a module that binds one, such as iam's `USER` and `ROLE`), and fails on:
 *
 * - a query-layer write: `.query(<uid or resolved constant>)` chained to `.create(`, `.createMany(`, `.update(`,
 *   `.updateMany(`, `.delete(` or `.deleteMany(`, directly, through a cast, or through a variable bound to the query;
 * - a knex write naming the users table, the roles table or their link table (`.insert(`, `.update(`, `.del(` or
 *   `.delete(` in the statement that names the table), or raw SQL that inserts, updates or deletes their rows.
 *
 * The allow-list is empty: Keycloak linkage writes through the Document Service (`writeKeycloakLinkage` →
 * `runKeycloakLinkage`). Console access stays 22-01's recorded privileged residual.
 */

const backendDir = path.resolve(__dirname, "..", "..", "..");
const srcDir = path.join(backendDir, "src");

const GUARDED_UIDS: ReadonlySet<string> = new Set(["api::idambox-user.idambox-user", "api::role.role"]);
const QUERY_WRITES = ["create", "createMany", "update", "updateMany", "delete", "deleteMany"];
const KNEX_WRITES = ["insert", "update", "del", "delete"];
/** The users table, the roles table and their link table (collectionNames `idambox_users`, `idambox_roles`). */
const GUARDED_TABLE = /^(?:idambox_users|idambox_roles|idambox_users_roles_lnk)(?:\s+as\s+\w+)?$/i;
const RAW_SQL_WRITE = /\b(?:UPDATE|INSERT\s+INTO|DELETE\s+FROM)\s+["`]?(?:idambox_users|idambox_roles|idambox_users_roles_lnk)\b/i;

export type IdentityWrite = { file: string; line: number; kind: "query" | "knex" | "sql"; text: string };

const STRING_BINDING = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*(["'`])([^"'`\n]+)\2/g;
const NAMED_IMPORT = /\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;
const QUERY_CALL = /\.query\(\s*([^()]*?)\s*\)/g;
const TABLE_CALL = /\b(?:connection|trx|knex|table|from|into)\(\s*(["'`])([^"'`]+)\1\s*\)/g;

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

/** The text from `index` to the end of its statement (the next `;`, or the file's end). */
function statementFrom(source: string, index: number): string {
  const end = source.indexOf(";", index);
  return source.slice(index, end === -1 ? source.length : end);
}

function stringBindings(source: string): Map<string, string> {
  const bindings = new Map<string, string>();
  for (const match of source.matchAll(STRING_BINDING)) bindings.set(match[1], match[3]);
  return bindings;
}

function resolveModule(files: ReadonlyMap<string, string>, from: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), specifier);
  for (const candidate of [`${base}.ts`, path.join(base, "index.ts"), base]) if (files.has(candidate)) return candidate;
  return null;
}

/** Every name in `file` bound to a guarded uid: its own constants and the names it imports from a module binding one. */
export function guardedNames(files: ReadonlyMap<string, string>, file: string): Set<string> {
  const source = files.get(file) ?? "";
  const names = new Set<string>();
  for (const [name, value] of stringBindings(source)) if (GUARDED_UIDS.has(value)) names.add(name);
  for (const match of source.matchAll(NAMED_IMPORT)) {
    const target = resolveModule(files, file, match[2]);
    if (target === null) continue;
    const exported = stringBindings(files.get(target) ?? "");
    for (const specifier of match[1].split(",")) {
      const [imported, local] = specifier.replace(/^\s*type\s+/, "").split(/\s+as\s+/).map((part) => part.trim());
      if (!imported) continue;
      const value = exported.get(imported);
      if (value !== undefined && GUARDED_UIDS.has(value)) names.add(local || imported);
    }
  }
  return names;
}

/** The uid a `.query(…)` argument names, when it is a guarded literal or a guarded constant (a cast is ignored). */
function guardedArgument(argument: string, names: ReadonlySet<string>): boolean {
  const bare = argument.replace(/\s+as\s+[\s\S]*$/, "").trim();
  const literal = /^(["'`])([^"'`]+)\1$/.exec(bare);
  if (literal) return GUARDED_UIDS.has(literal[2]);
  return names.has(bare);
}

const WRITE_CHAIN = new RegExp(`^\\s*(?:as\\s+[^;]*?\\)\\s*)?\\.\\s*(?:${QUERY_WRITES.join("|")})\\s*\\(`);

/** Every query-layer, knex or raw SQL write to users or roles in the given files (path → source). */
export function findIdentityWrites(files: ReadonlyMap<string, string>): IdentityWrite[] {
  const found: IdentityWrite[] = [];
  for (const [file, source] of files) {
    const names = guardedNames(files, file);
    for (const match of source.matchAll(QUERY_CALL)) {
      if (!guardedArgument(match[1], names)) continue;
      const index = match.index ?? 0;
      const after = index + match[0].length;
      if (WRITE_CHAIN.test(statementFrom(source, after))) {
        found.push({ file, line: lineOf(source, index), kind: "query", text: match[0] });
        continue;
      }
      // A variable bound to the query itself (nothing but a cast after it): `const users = strapi.db.query(USER);` then
      // `users.update(…)`.
      if (!/^\s*(?:as\s[^;]*)?$/.test(statementFrom(source, after))) continue;
      const statementStart = Math.max(source.lastIndexOf(";", index), source.lastIndexOf("{", index), source.lastIndexOf("}", index));
      const binding = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=[^=]/.exec(source.slice(statementStart + 1, index));
      if (!binding) continue;
      const use = new RegExp(`\\b${binding[1].replace(/\$/g, "\\$")}\\s*!?\\.\\s*(?:${QUERY_WRITES.join("|")})\\s*\\(`);
      const write = use.exec(source.slice(after));
      if (write) found.push({ file, line: lineOf(source, after + write.index), kind: "query", text: write[0] });
    }
    for (const match of source.matchAll(TABLE_CALL)) {
      if (!GUARDED_TABLE.test(match[2].trim())) continue;
      const index = match.index ?? 0;
      const statement = statementFrom(source, index);
      if (new RegExp(`\\.\\s*(?:${KNEX_WRITES.join("|")})\\s*\\(`).test(statement)) {
        found.push({ file, line: lineOf(source, index), kind: "knex", text: match[0] });
      }
    }
    for (const match of source.matchAll(new RegExp(RAW_SQL_WRITE.source, "gi"))) {
      found.push({ file, line: lineOf(source, match.index ?? 0), kind: "sql", text: match[0] });
    }
  }
  return found;
}

function sourceFiles(directory: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const [file, source] of sourceFiles(full)) files.set(file, source);
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.set(full, readFileSync(full, "utf8"));
    }
  }
  return files;
}

test("nothing in apps/backend/src writes IdamBox Users or Roles through the query layer or knex", () => {
  const files = sourceFiles(srcDir);
  assert.ok(files.size > 100, "the scan reads the backend source");
  // The resolution is live: iam's constants, lms's cast constants and an imported name are found.
  const identityWrites = path.join(srcDir, "iam", "identity", "register-identity-writes.ts");
  assert.deepEqual([...guardedNames(files, identityWrites)].sort(), ["ROLE", "USER"], "iam's USER and ROLE resolve");
  assert.deepEqual([...guardedNames(files, path.join(srcDir, "lms", "family", "links.ts"))].sort(), ["ROLE", "USER"], "lms's cast constants resolve");
  const violations = findIdentityWrites(files).map((write) => `${path.relative(backendDir, write.file)}:${write.line} ${write.kind} ${write.text}`);
  assert.deepEqual(violations, [], "IDENTITY_WRITE_AROUND_THE_ROLE_CHANGE_RECORDER");
});

test("the check fails on a query-layer write to a resolved constant, an imported name, a bound query, a cast and knex", () => {
  const root = path.join(path.sep, "fixture", "src");
  const file = (name: string) => path.join(root, name);
  const fixture = (name: string, source: string) => new Map([[file(name), source]]);

  const direct = fixture("direct.ts", 'const USER = "api::idambox-user.idambox-user";\nexport async function write(strapi) {\n  await strapi.db.query(USER).update({ where: { id: 1 }, data: { accountStatus: "inactive" } });\n}\n');
  assert.deepEqual(findIdentityWrites(direct).map((write) => [write.kind, write.line]), [["query", 3]], "a resolved constant");

  const imported = new Map([
    [file("ids.ts"), 'export const ROLE = "api::role.role";\n'],
    [file("roles.ts"), 'import { ROLE as R } from "./ids";\nexport const drop = (strapi) => strapi.db.query(R).deleteMany({ where: {} });\n'],
  ]);
  assert.deepEqual(findIdentityWrites(imported).map((write) => write.file), [file("roles.ts")], "an imported name");

  const bound = fixture("bound.ts", 'const USER = "api::idambox-user.idambox-user" as UID.ContentType;\nexport async function write(strapi) {\n  const users = strapi.db.query(USER as never);\n  await users.createMany({ data: [] });\n}\n');
  assert.equal(findIdentityWrites(bound).length, 1, "a bound query and a cast constant");

  const cast = fixture("cast.ts", 'export const write = (strapi) => (strapi.db.query("api::role.role") as { update: (input: unknown) => Promise<unknown> }).update({});\n');
  assert.equal(findIdentityWrites(cast).length, 1, "a literal uid behind a cast");

  const knex = fixture("knex.ts", 'export const write = (strapi) => strapi.db.connection("idambox_users_roles_lnk").where({ role_id: 1 }).del();\n');
  assert.deepEqual(findIdentityWrites(knex).map((write) => write.kind), ["knex"], "a knex write to the link table");

  const sql = fixture("sql.ts", 'export const write = (strapi) => strapi.db.connection.raw("UPDATE idambox_users SET account_status = ?", ["inactive"]);\n');
  assert.deepEqual(findIdentityWrites(sql).map((write) => write.kind), ["sql"], "raw SQL");

  const reads = fixture("reads.ts", 'const USER = "api::idambox-user.idambox-user";\nexport const read = (strapi) => strapi.db.query(USER).findMany({ where: {} });\nexport const join = (strapi) => strapi.db.connection("idambox_users as owner").select("owner.id");\nexport const other = (strapi) => strapi.db.query("api::csrm-risk.csrm-risk").update({});\n');
  assert.deepEqual(findIdentityWrites(reads), [], "reads and other types pass");
});
