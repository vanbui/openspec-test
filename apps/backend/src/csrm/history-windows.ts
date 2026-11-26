/*
 * Phase 17.2 (D-15; research §4 and Pitfall 4; 17.2-UI-SPEC §9; docs/contract-gaps/phase-17.2-contest-points.md
 * "Comparisons and History"): the assessment history groups by time windows, never by a round key. At most one round
 * of either kind is open per assessment, so the rounds of both kinds, sorted by their opening, partition time: window
 * `i` runs from round `i`'s opening to the next round's opening, or to now, and an act between rounds (a rework answer,
 * a withdrawal's void) reads as the end of its round's story. Participants see one group per window; analysts see each
 * window split at the round's close into the round and the period after it, which the web words from the round it
 * follows, `After {response|acceptance} round {n}` (17.2-UI-SPEC pilot amendment 8). One read holds whole windows,
 * newest first, up to HISTORY_EVENTS_PER_READ_MAX events, and always at least one window. The module is pure and
 * imports nothing from Strapi.
 */

/** The history's closed event kinds (17.2-08 projects them; the web words each kind). */
export const HISTORY_EVENT_KINDS = Object.freeze([
  "response-round-opened",
  "response-submitted",
  "response-round-closed",
  "acceptance-round-opened",
  "acceptance-round-recalled",
  "acceptance-round-returned",
  "acceptance-round-completed",
  "decision-recorded",
  "decision-voided",
  "contest-point-raised",
  "contest-point-replied",
  "contest-point-answered",
  "contest-point-resolved",
  "contest-point-withdrawn",
  "contest-point-undone",
  "review-logged",
  "rework-risks-changed",
] as const);
export type HistoryEventKind = (typeof HISTORY_EVENT_KINDS)[number];

/** The kinds only analysts read: 17.1's review log, and each rework period's changed risks (Phase 16's history). */
export const HISTORY_ANALYST_ONLY_KINDS = Object.freeze(["review-logged", "rework-risks-changed"] as const);

/** `rounds=recent`, the default: the two newest windows. */
export const HISTORY_RECENT_WINDOWS = 2;
/** At most this many events in one read; a window is never split to fit. */
export const HISTORY_EVENTS_PER_READ_MAX = 5_000;

export type HistoryInstant = string | number | Date;

/** One round as the windows read it. Callers may carry more fields; every window keeps its round whole. */
export type HistoryRoundFacts = Readonly<{
  kind: "response" | "acceptance";
  number: number;
  openedAt: HistoryInstant;
  closedAt: HistoryInstant | null;
}>;

export type HistoryWindow<R extends HistoryRoundFacts = HistoryRoundFacts> = Readonly<{
  /** The window's position, oldest first. */
  index: number;
  round: R;
  /** The round's opening (ISO 8601). */
  from: string;
  /** The next round's opening, or now for the newest window (ISO 8601). */
  to: string;
}>;

function epochOf(value: HistoryInstant): number {
  const at = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(at)) throw new RangeError("The history instant is not readable.");
  return at;
}

function iso(value: HistoryInstant): string {
  return new Date(epochOf(value)).toISOString();
}

/** The windows of an assessment's rounds of both kinds, oldest first. */
export function buildHistoryWindows<R extends HistoryRoundFacts>(input: { rounds: readonly R[]; now: HistoryInstant }): HistoryWindow<R>[] {
  // A response round sorts before an acceptance round opened at the same instant: response rounds come first in a life.
  const sorted = [...input.rounds].sort((left, right) => epochOf(left.openedAt) - epochOf(right.openedAt)
    || (left.kind === right.kind ? left.number - right.number : left.kind === "response" ? -1 : 1));
  return sorted.map((round, index) => ({
    index,
    round,
    from: iso(round.openedAt),
    to: index + 1 < sorted.length ? iso(sorted[index + 1].openedAt) : iso(input.now),
  }));
}

/**
 * The index of the window an event at `at` belongs to: the window whose opening is the latest at or before it. Null
 * for an event before the first round opened (it belongs to no round's story) or with no windows at all.
 */
export function placeHistoryEvent(windows: readonly HistoryWindow[], at: HistoryInstant): number | null {
  const when = epochOf(at);
  let placed: number | null = null;
  for (const window of windows) if (epochOf(window.from) <= when) placed = window.index;
  return placed;
}

export type HistoryWindowPart = Readonly<{ from: string; to: string }>;

export type AnalystWindowSplit = Readonly<{
  round: HistoryWindowPart;
  /**
   * From the round's close to the window's end; null while the round is open or when it closed at the window's end. The
   * web words it from the round it follows, `After {response|acceptance} round {roundNumber}` (17.2-UI-SPEC pilot
   * amendment 8; BR-07). `nextRoundNumber` (served as `toRoundNumber`) is `roundNumber` plus one, a sequence
   * position, not a promise that a round of that kind and number exists or will exist (the record's amendment of
   * 2026-11-18).
   */
  between: (HistoryWindowPart & Readonly<{ roundNumber: number; nextRoundNumber: number }>) | null;
}>;

/** An analyst's view of one window: the round up to its close, then the period between rounds. */
export function splitAnalystWindow(window: HistoryWindow, closedAt: HistoryInstant | null): AnalystWindowSplit {
  const end = epochOf(window.to);
  if (closedAt === null) return { round: { from: window.from, to: window.to }, between: null };
  const closed = Math.min(Math.max(epochOf(closedAt), epochOf(window.from)), end);
  if (closed >= end) return { round: { from: window.from, to: window.to }, between: null };
  const at = new Date(closed).toISOString();
  return {
    round: { from: window.from, to: at },
    between: { from: at, to: window.to, roundNumber: window.round.number, nextRoundNumber: window.round.number + 1 },
  };
}

/** Which part of an analyst's split window an event at `at` falls in: the round, or between rounds from the close on. */
export function splitPartOf(split: AnalystWindowSplit, at: HistoryInstant): "round" | "between" {
  return split.between !== null && epochOf(at) >= epochOf(split.between.from) ? "between" : "round";
}

/**
 * The windows one read returns: the newest HISTORY_RECENT_WINDOWS (`recent`) or every window (`all`), adding whole
 * windows newest first until the next would pass HISTORY_EVENTS_PER_READ_MAX, always at least one. `eventCounts[i]` is
 * window `i`'s event count for this reader and filter. `selected` keeps the windows' order, oldest first;
 * `earlierWindowCount` is how many older windows the read left out.
 */
export function selectHistoryWindows<R extends HistoryRoundFacts>(input: {
  windows: readonly HistoryWindow<R>[];
  mode: "recent" | "all";
  eventCounts: readonly number[];
}): { selected: HistoryWindow<R>[]; earlierWindowCount: number } {
  const { windows, eventCounts } = input;
  if (eventCounts.length !== windows.length) throw new RangeError("Each history window needs its event count.");
  const candidates = input.mode === "recent" ? Math.min(HISTORY_RECENT_WINDOWS, windows.length) : windows.length;
  const selected: HistoryWindow<R>[] = [];
  let total = 0;
  for (let position = windows.length - 1; position >= windows.length - candidates; position -= 1) {
    const count = Math.max(0, eventCounts[position]);
    if (selected.length > 0 && total + count > HISTORY_EVENTS_PER_READ_MAX) break;
    selected.unshift(windows[position]);
    total += count;
  }
  return { selected, earlierWindowCount: windows.length - selected.length };
}
