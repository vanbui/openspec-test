import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 17.2 (D-11, D-18; 17.1 D-25; the assumption-delta invariant; 17.2-PLAN-CHECK F-W1;
 * docs/contract-gaps/phase-17.2-contest-points.md "Sending Back and Readiness"): an acceptance round closes early,
 * `recalled` or `returned`, through one function only, closeAcceptanceRoundAndReopen in acceptance-rounds.ts, and recall
 * and send back each call it. Release and close's `completed` close (assessment-workflow.ts) and the response round's
 * `closed` close stay outside it, so the scan reads only the two early outcomes.
 */

const strapiDir = path.resolve(__dirname, "..", "..", "..");
const srcDir = path.join(strapiDir, "src");
const SHARED_FILE = path.join("api", "csrm-assessment", "services", "acceptance-rounds.ts");
const SHARED = "closeAcceptanceRoundAndReopen";
const EARLY_OUTCOMES = ["recalled", "returned"] as const;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|js)$/u.test(name) && !/\.d\.ts$/u.test(name)) out.push(full);
  }
  return out;
}

/*
 * The index just past the bracket that closes the one opening at `open` (`(` or `{`), skipping strings and comments, or
 * null when the text cannot be read so (a regular expression literal with a quote, say); a caller then reads the text
 * near it instead.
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

/* A span that cannot be read as balanced text is read as the 600 characters after its start. */
const NEAR = 600;
const spanEnd = (source: string, start: number, open: number) => closingIndex(source, open) ?? Math.min(source.length, start + NEAR);

/* The spans of a named function's declaration body, from `export async function <name>(` to its closing brace. */
function declarationSpan(source: string, name: string): [number, number] | null {
  const start = source.indexOf(`export async function ${name}(`);
  if (start < 0) return null;
  const parameters = closingIndex(source, source.indexOf("(", start));
  if (parameters === null) return null;
  const body = source.indexOf("{", parameters);
  const end = closingIndex(source, body);
  return end === null ? null : [start, end];
}

/* The spans of every call `<name>(…)` that is not its declaration. */
function callSpans(source: string, name: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const pattern = new RegExp(`(?<!function )\\b${name}\\(`, "gu");
  for (const match of source.matchAll(pattern)) {
    const open = (match.index as number) + name.length;
    spans.push([match.index as number, spanEnd(source, match.index as number, open)]);
  }
  return spans;
}

/* The spans of every Document Service or query write call, `.update(…)`, `.updateMany(…)` or `.create(…)` (TS-10). */
function writeSpans(source: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const match of source.matchAll(/\.(update|updateMany|create)\(/gu)) {
    const open = (match.index as number) + match[0].length - 1;
    spans.push([match.index as number, spanEnd(source, match.index as number, open)]);
  }
  return spans;
}

const inside = (spans: ReadonlyArray<[number, number]>, at: number) => spans.some(([start, end]) => at >= start && at < end);

const files = sourceFiles(srcDir);
const shared = readFileSync(path.join(srcDir, SHARED_FILE), "utf8");
const sharedDeclaration = declarationSpan(shared, SHARED);

test("static: closeAcceptanceRoundAndReopen is declared once, in acceptance-rounds.ts, and writes the round's outcome from its parameter (17.2 D-11; 17.1 D-25)", () => {
  assert.ok(sharedDeclaration, "THE_SHARED_CLOSE_IS_NOT_DECLARED");
  const declaring = files.filter((file) => readFileSync(file, "utf8").includes(`function ${SHARED}(`)).map((file) => path.relative(srcDir, file));
  assert.deepEqual(declaring, [SHARED_FILE], "THE_SHARED_CLOSE_IS_DECLARED_ELSEWHERE");
  const body = shared.slice(...sharedDeclaration);
  const writes = writeSpans(body).map(([start, end]) => body.slice(start, end)).filter((call) => /\boutcome\b/u.test(call));
  assert.equal(writes.length, 1, "THE_SHARED_CLOSE_HAS_ONE_ROUND_WRITE");
  assert.match(writes[0], /\boutcome,/u, "THE_SHARED_CLOSE_WRITES_THE_OUTCOME_IT_IS_GIVEN");
  assert.match(writes[0], /closedByParts/u, "THE_SHARED_CLOSE_WRITES_THE_SENDER'S_PARTS");
  assert.match(body, /readNotificationsOnReversal\(/u, "THE_SHARED_CLOSE_RUNS_THE_REVERSAL_READ");
});

test("static: \"recalled\" and \"returned\" are written to a round's outcome only through closeAcceptanceRoundAndReopen, and no other write sets an outcome from a variable, closedByParts or outcomeReason (17.2 D-11, D-18; the assumption-delta invariant; TS-10)", () => {
  const offences: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const relative = path.relative(srcDir, file);
    const allowed: Array<[number, number]> = [...callSpans(source, SHARED)];
    if (relative === SHARED_FILE && sharedDeclaration) allowed.push(sharedDeclaration);
    // Every early outcome literal on an `outcome` key sits in the shared close or in a call to it.
    for (const match of source.matchAll(/\boutcome\s*:\s*(["'`])(recalled|returned)\1/gu)) {
      if (!inside(allowed, match.index as number)) offences.push(`${relative}: outcome "${match[2]}" outside ${SHARED}`);
    }
    // Every write whose data names an `outcome` key gives it a literal other than the two early outcomes, or is the
    // shared close: a shorthand `outcome` or a value from a variable is refused anywhere else. A property read such as
    // `outcome.provenance` is no key.
    for (const [start, end] of writeSpans(source)) {
      const call = source.slice(start, end);
      if (inside(allowed, start)) continue;
      for (const match of call.matchAll(/(?<![.\w$])outcome\s*(?::\s*(["'`])([a-z-]+)\1|(:)|[,}])/gu)) {
        const literal = match[2];
        if (literal === undefined || (EARLY_OUTCOMES as readonly string[]).includes(literal)) {
          offences.push(`${relative}: a write sets outcome ${literal === undefined ? "from a variable" : `"${literal}"`} outside ${SHARED}`);
        }
      }
      // TS-10 (Write Discipline): `closedByParts` is written only by the shared close, and `outcomeReason` only by recall
      // and send back, which write it through the shared close. A key of either, in any form, is refused anywhere else.
      for (const match of call.matchAll(/(?<![.\w$])(closedByParts|outcomeReason)\s*[:,}]/gu)) {
        offences.push(`${relative}: a write sets ${match[1]} outside ${SHARED}`);
      }
    }
  }
  assert.deepEqual(offences, [], offences.join("\n"));
});

test("static: recallAcceptanceRound and returnAcceptanceRound each close the round through closeAcceptanceRoundAndReopen and write no round themselves (17.2 D-11; 17.1 D-25)", () => {
  for (const [caller, outcome] of [["recallAcceptanceRound", "recalled"], ["returnAcceptanceRound", "returned"]] as const) {
    const span = declarationSpan(shared, caller);
    assert.ok(span, `${caller}_NOT_DECLARED`);
    const body = shared.slice(...span);
    const calls = callSpans(body, SHARED).map(([start, end]) => body.slice(start, end));
    assert.equal(calls.length, 1, `${caller}_DOES_NOT_CALL_THE_SHARED_CLOSE_ONCE`);
    assert.match(calls[0], new RegExp(`\\boutcome:\\s*"${outcome}"`, "u"), `${caller}_PASSES_ITS_OUTCOME`);
    assert.equal(writeSpans(body).filter(([start, end]) => /\boutcome\b|closedAt/u.test(body.slice(start, end))).length, 0, `${caller}_WRITES_A_ROUND_ITSELF`);
    assert.doesNotMatch(body, /readNotificationsOnReversal\(/u, `${caller}_RUNS_ITS_OWN_REVERSAL_READ`);
  }
});
