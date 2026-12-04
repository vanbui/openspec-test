/*
 * The closed set of analyst reports (D-13).
 *
 * GET /api/v1/reports lists these definitions in this order (the display order,
 * which Phase 21's ruling 15 keeps apart from REPORT_KEYS' append order), so the
 * Reports index is data-driven. The web's report-copy.json is the canonical copy
 * (UI-D19): these strings restate it, and the mounted report test asserts that
 * the served key, title and description of every report equal that map.
 */

export const REPORT_KEYS = Object.freeze([
  "risk-exposure",
  "treatment-performance",
  "assessment-throughput",
  "control-effectiveness",
  // Phase 21 (21-08; D-03; ruling 15): appended fifth; 21-11 and 21-14 append theirs after it.
  "cycle-times",
  // Phase 21 (21-11; D-03, D-13; ruling 15): appended sixth. REPORT_DEFINITIONS (the display order) lists it before cycle-times.
  "risk-trend",
  // Phase 21 (21-14; D-03, D-21 to D-23; ruling 15): appended seventh, and listed last in REPORT_DEFINITIONS too.
  "ai-assistance",
] as const);
export type ReportKey = typeof REPORT_KEYS[number];

export type ReportDefinition = Readonly<{ key: ReportKey; title: string; description: string }>;

export const REPORT_DEFINITIONS: readonly ReportDefinition[] = Object.freeze([
  Object.freeze({
    key: "risk-exposure",
    title: "Risk exposure",
    description: "Released Risks by rating and treatment status, the most exposed Information Systems, and the Risks still under assessment.",
  }),
  Object.freeze({
    key: "treatment-performance",
    title: "Treatment performance",
    description: "Risk treatments by due state and treatment status, and the most overdue treatments. Includes Risks under assessment.",
  }),
  Object.freeze({
    key: "assessment-throughput",
    title: "Assessment throughput",
    description: "Assessment Requests by lifecycle state, Risk Assessments released each month, and time from submission to release.",
  }),
  Object.freeze({
    key: "control-effectiveness",
    title: "Control effectiveness",
    description: "Mitigation controls on open Risks by implementation status and effectiveness rating. Includes Risks under assessment.",
  }),
  // Phase 21 (21-11; ruling 15): 21-UI-SPEC's Copywriting Contract orders the new cards Risk trend, Cycle times.
  Object.freeze({
    key: "risk-trend",
    title: "Risk trend",
    description: "Released open Risks by residual rating at the end of each month, with the Risks behind each point.",
  }),
  Object.freeze({
    key: "cycle-times",
    title: "Cycle times",
    description: "How long requests spend in each stage, the slowest items, rounds and queue ageing.",
  }),
  // Phase 21 (21-14; ruling 15): 21-UI-SPEC's Copywriting Contract orders the new cards Risk trend, Cycle times, AI assistance.
  Object.freeze({
    key: "ai-assistance",
    title: "AI assistance",
    description: "AI runs by outcome, failed runs, and how analysts used what the AI proposed.",
  }),
] as const);

const REPORT_KEY_SET: ReadonlySet<string> = new Set(REPORT_KEYS);

/** True only for one of the closed report keys, matched exactly. */
export function isReportKey(value: unknown): value is ReportKey {
  return typeof value === "string" && REPORT_KEY_SET.has(value);
}
