import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Phase 22 (22-07; D-11; ruling 10; G-B11, B-B6; 22-RESEARCH §3 "A static guard"): the modules that read an open
 * acceptance round evaluate it under the round's criteria snapshot, passed explicitly, and never under the configuration
 * in force. The scan reads apps/backend/src (comments excluded), in the form of 17.1's lock-inventory test, and fails on:
 *  - a zero-argument call of a configuration getter: riskAppetite(), reviewPolicy() or riskBands();
 *  - a fallback to the configuration in force: `?? riskAppetite()` or `?? reviewPolicy()`;
 *  - a call of an appetite rule with its rating alone, so that the rule's own default (the appetite in force) applies:
 *    acceptanceAuthority, reviewIntervalMonths, isException, executiveApproverRequired, treatmentExpected; and, with the
 *    same reading, peerApprovalRequirement and ratingsFollowScale with their facts alone.
 * The matchers are proven on fixture strings, so the guard cannot pass vacuously.
 */

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
const BACKEND_DIR = path.resolve(__dirname, "..", "..", "..");
const SRC_DIR = path.join(BACKEND_DIR, "src");

/* The in-round modules (ruling 10's inventory of the pure rules and the projector; the services pass them the snapshot). */
const GUARDED = Object.freeze([
  path.join("api", "csrm-assessment", "services", "risk-decisions.ts"),
  path.join("csrm", "acceptance", "decision-sequence.ts"),
  path.join("csrm", "acceptance", "release-mapping.ts"),
  path.join("csrm", "acceptance", "readiness.ts"),
  path.join("api", "csrm-assessment", "services", "acceptance-projection.ts"),
]);

const GETTERS = Object.freeze(["riskAppetite", "reviewPolicy", "riskBands"]);
/* Each rule and the arguments a call must pass so that its default (the configuration in force) never applies. */
const RULE_ARITY: Readonly<Record<string, number>> = Object.freeze({
  acceptanceAuthority: 2,
  reviewIntervalMonths: 2,
  isException: 2,
  executiveApproverRequired: 2,
  treatmentExpected: 2,
  reviewDateFor: 3,
  peerApprovalRequirement: 2,
  ratingsFollowScale: 2,
});

/* The text without its comments, so a sentence about a getter never counts as a call. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

/*
 * The number of top-level arguments of the call whose opening parenthesis is at `open`. A comma inside a string, a
 * bracket pair or a type's angle brackets (`Readonly<Record<string, unknown>>`, an opening `<` right after a name) is
 * not an argument separator.
 */
function argumentCount(text: string, open: number): number {
  let depth = 0;
  let angles = 0;
  let count = 0;
  let sawToken = false;
  let quote: string | null = null;
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (quote !== null) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
      sawToken = true;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      depth += 1;
      if (depth === 1) continue;
    } else if (char === ")" || char === "]" || char === "}") {
      depth -= 1;
      if (depth === 0) return sawToken ? count + 1 : 0;
    } else if (char === "<" && /[\w$]/.test(text[index - 1] ?? "")) {
      angles += 1;
    } else if (char === ">" && angles > 0 && text[index - 1] !== "=") {
      angles -= 1;
    } else if (depth === 1 && angles === 0 && char === ",") {
      count += 1;
      continue;
    }
    if (depth >= 1 && !/\s/.test(char)) sawToken = true;
  }
  throw new Error("UNBALANCED_CALL");
}

/** Every finding in a source text: the getter calls, the fallbacks and the rule calls short of their arguments. */
function roundCriteriaFindings(source: string): string[] {
  const text = withoutComments(source);
  const findings: string[] = [];
  for (const match of text.matchAll(/\?\?\s*(riskAppetite|reviewPolicy|riskBands)\s*\(/g)) findings.push(`fallback ${match[1]}`);
  const calls = /(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
  for (const match of text.matchAll(calls)) {
    const name = match[1];
    const before = text.slice(Math.max(0, (match.index ?? 0) - 9), match.index ?? 0);
    if (/function\s*$/.test(before)) continue;
    const open = (match.index ?? 0) + match[0].length - 1;
    if (GETTERS.includes(name)) {
      if (argumentCount(text, open) === 0) findings.push(`getter ${name}()`);
      continue;
    }
    const arity = RULE_ARITY[name];
    if (arity !== undefined && argumentCount(text, open) < arity) findings.push(`rule ${name} with ${argumentCount(text, open)} argument(s)`);
  }
  return findings;
}

test("the guard's matchers fail a getter call, a fallback and a rule called with its rating alone, and pass the explicit forms (ruling 10)", () => {
  assert.deepEqual(roundCriteriaFindings("const authority = acceptanceAuthority(rating);"), ["rule acceptanceAuthority with 1 argument(s)"], "THE_RATING_ALONE");
  assert.deepEqual(roundCriteriaFindings("const appetite = input.appetite ?? riskAppetite();"), ["fallback riskAppetite", "getter riskAppetite()"], "THE_FALLBACK");
  assert.deepEqual(roundCriteriaFindings("peerApprovalRequirement(risks, options.policy ?? reviewPolicy())"), ["fallback reviewPolicy", "getter reviewPolicy()"], "THE_POLICY_FALLBACK");
  assert.deepEqual(roundCriteriaFindings("const bands = riskBands( );"), ["getter riskBands()"], "THE_BANDS_GETTER");
  assert.deepEqual(roundCriteriaFindings("reviewDateFor(rating, input.today)"), ["rule reviewDateFor with 2 argument(s)"], "THE_REVIEW_DATE");
  assert.deepEqual(roundCriteriaFindings("isException(input.rating)\nexecutiveApproverRequired(rating)\ntreatmentExpected(rating)\nreviewIntervalMonths(rating)"), [
    "rule isException with 1 argument(s)", "rule executiveApproverRequired with 1 argument(s)", "rule treatmentExpected with 1 argument(s)", "rule reviewIntervalMonths with 1 argument(s)",
  ], "EVERY_RULE");
  assert.deepEqual(roundCriteriaFindings("ratingsFollowScale(risk as unknown as Readonly<Record<string, unknown>>)"), ["rule ratingsFollowScale with 1 argument(s)"], "THE_SCALE_RULE");
  // The explicit forms, nested calls and comments pass.
  assert.deepEqual(roundCriteriaFindings([
    "const authority = acceptanceAuthority(rating, appetite);",
    "reviewDateFor(rating, input.today, input.appetite)",
    "isException(scaleLabel(\"rating\", stored), criteriaAppetite(criteriaFor(round)))",
    "peerApprovalRequirement(risks.map((risk) => ({ riskNumber: risk.riskNumber, residualRating: null })), options.policy)",
    "ratingsFollowScale(risk as unknown as Readonly<Record<string, unknown>>, options.bands)",
    "// acceptanceAuthority(rating) in a line comment, and riskAppetite() too",
    "/* isException(rating) ?? riskAppetite() in a block comment */",
    "const text = \"a call in a string: (\";",
    "export function acceptanceAuthority(rating: RiskRating, appetite: RiskAppetite): AcceptanceAuthority {",
    "entry.reviewIntervalMonths(rating)",
  ].join("\n")), [], "THE_EXPLICIT_FORMS");
});

test("the in-round modules read no configuration in force: every rule takes the round's appetite and policy explicitly (D-11; ruling 10; B-B6)", () => {
  for (const relative of GUARDED) {
    const source = readFileSync(path.join(SRC_DIR, relative), "utf8");
    assert.ok(source.length > 0, `THE_MODULE_IS_EMPTY ${relative}`);
    assert.deepEqual(roundCriteriaFindings(source), [], `THE_MODULE_READS_THE_CONFIGURATION_IN_FORCE ${relative}`);
  }
  // The inventory is the five modules of the plan, by name.
  assert.deepEqual(GUARDED.map((relative) => path.basename(relative)), ["risk-decisions.ts", "decision-sequence.ts", "release-mapping.ts", "readiness.ts", "acceptance-projection.ts"]);
});
