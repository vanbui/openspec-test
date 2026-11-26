import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/*
 * Phase 17.1 code review TS-07 (D-32, D-35; record 2 "Write Discipline"): the static scan behind "no code path updates
 * or deletes a decision row". A decision row is the immutable record of who accepted what risk, so the scan finds every
 * way a source file can reach the decision content type and every operation it calls there:
 *  - the names a file gives it: the uid, the table and every constant holding either;
 *  - the holders: a variable bound to the service itself (`const rows = documentsFor(UID)`), or a function returning it
 *    (`function decisions(strapi) { return strapi.documents(UID) }`);
 *  - the operations: a call straight on a name's service (`documents(strapi, UID).create(`), on a holder
 *    (`rows.update(`, `decisions(strapi).delete(`), or anywhere in a chained statement that starts at a name
 *    (`knex("csrm_risk_decisions").where(...).update(`).
 * A write operation (update, delete and their bulk forms, upsert, publish, unpublish, a knex del or truncate) in any of
 * these is offending. The caller pins every file that names the content type with the operations it calls, so a new
 * file, or a new operation in a known one, fails the scan too.
 */

export const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
export const DECISION_TABLE = "csrm_risk_decisions";
export const DECISION_WRITE_OPERATIONS = Object.freeze(["update", "updateMany", "delete", "deleteMany", "upsert", "publish", "unpublish", "discardDraft", "del", "truncate"]);

export type DecisionWriteScan = {
  /** `file: operation` for every write operation found, in file order. */
  offending: string[];
  /** Every file that names the content type, with the operations it calls on it, sorted. */
  operations: Record<string, string[]>;
};

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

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

/** Scans `files` (a path and its text each) for the decision content type's operations. */
export function scanDecisionWrites(files: ReadonlyArray<{ path: string; text: string }>): DecisionWriteScan {
  const offending: string[] = [];
  const operations: Record<string, string[]> = {};
  for (const file of files) {
    const { text } = file;
    if (!text.includes(DECISION_UID) && !text.includes(DECISION_TABLE)) continue;
    const literals = [DECISION_UID, DECISION_TABLE].map((literal) => `["'\`]${escape(literal)}["'\`]`);
    const constants: string[] = [];
    for (const match of text.matchAll(new RegExp(`(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*(?::[^=]+)?=\\s*(?:${literals.join("|")})`, "gu"))) constants.push(match[1]);
    // An alias of a constant: const uid = DECISION_UID.
    for (let grown = true; grown;) {
      grown = false;
      for (const match of text.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*([A-Za-z_$][\w$]*)\s*;/gu)) {
        if (constants.includes(match[2]) && !constants.includes(match[1])) { constants.push(match[1]); grown = true; }
      }
    }
    const names = [...literals, ...constants.map((name) => `\\b${escape(name)}\\b`)];
    const named = `(?:${names.join("|")})`;
    // A name passed as a call's last argument: documents(UID), documents(strapi, UID), db.query(UID), knex(TABLE).
    const service = new RegExp(`\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)`, "gu");

    const holders: string[] = [];
    // A variable bound to the service itself: the right-hand side ends with the call that names it.
    for (const match of text.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*([^;]*)/gu)) {
      const right = match[2].trim().replace(/\s+as\s+[\w<>[\]. ,|]+$/u, "");
      // Optionally an arrow function returning it: const decisions = (strapi) => strapi.documents(UID).
      if (new RegExp(`^(?:(?:async\\s*)?(?:\\([^()]*\\)|[A-Za-z_$][\\w$]*)\\s*(?::\\s*[^=]+)?=>\\s*)?(?:await\\s+)?[\\w$.]+\\s*\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)$`, "u").test(right)) holders.push(match[1]);
    }
    // A function whose body returns the service.
    for (const match of text.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)[^{]*\{\s*return\s+([^;]*);?\s*\}/gu)) {
      const returned = match[2].trim().replace(/\s+as\s+[\w<>[\]. ,|]+$/u, "");
      if (new RegExp(`^[\\w$.]+\\s*\\(\\s*(?:[^()]*?,\\s*)?${named}\\s*\\)$`, "u").test(returned)) holders.push(match[1]);
    }

    const called = new Set<string>();
    for (const match of text.matchAll(service)) {
      for (const call of chainedCalls(statementFrom(text, (match.index ?? 0) + match[0].length))) called.add(call);
    }
    for (const holder of holders) {
      // The holder, called or not, then a chain: rows.update(...), decisions(strapi).delete(...).
      for (const match of text.matchAll(new RegExp(`(?<![\\w$.])${escape(holder)}\\b(\\s*\\([^()]*\\))?(?=\\s*\\.)`, "gu"))) {
        for (const call of chainedCalls(statementFrom(text, (match.index ?? 0) + match[0].length))) called.add(call);
      }
    }
    for (const call of called) if (DECISION_WRITE_OPERATIONS.includes(call)) offending.push(`${file.path}: ${call}`);
    operations[file.path] = [...called].sort();
  }
  return { offending, operations };
}

/** Every TypeScript source file under `directory`, as a path relative to `root` and its text. */
export function sourceFilesUnder(root: string, directory: string = root): Array<{ path: string; text: string }> {
  return readdirSync(directory).flatMap((name) => {
    const entry = path.join(directory, name);
    if (statSync(entry).isDirectory()) return sourceFilesUnder(root, entry);
    return name.endsWith(".ts") ? [{ path: path.relative(root, entry), text: readFileSync(entry, "utf8") }] : [];
  });
}
