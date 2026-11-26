'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { PREPARED_DECISIONS_DRAFT, type DecisionFormValues } from './acceptance-domain';

/*
 * The decider's prepared and unprepared decisions (17.1-UI-SPEC §7.1, §7.2; D-34; T-17.1-56), one store per assessment,
 * shared by every risk's decision area and the record bar without a provider, so the participant page and the analyst
 * page can each load them on demand (D-65). The store is kept in the tab's session store, keyed by the signed-in person
 * (session-drafts.ts), so a reload, a closed sheet or a navigation keeps every value; nothing is written to Strapi until
 * the person records. A refusal or a stale round keeps it; a recording clears the items it recorded.
 *
 * Code review WD-02 (§12 V4): each entry names the acceptance round it was kept in, so a round that ended before the
 * person recorded keeps their values "for when you're asked again": the next round shows them open, to check and prepare
 * again, because the risk may have changed since. Zod-free: a kept value is read back defensively.
 */

export type PreparedEntry = { values: DecisionFormValues; prepared: boolean };
type KeptEntry = PreparedEntry & { round: number };
export type PreparedEntries = Readonly<Record<string, PreparedEntry>>;
export type PreparedDecisionsScope = { assessmentId: string; roundNumber: number; ownerKey: string | null };

const EMPTY: PreparedEntries = Object.freeze({});
/* The kept text of a store the session can't hold (no owner key, or a refused write), for this page only. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

const recordIdOf = (scope: PreparedDecisionsScope) => scope.assessmentId;
const storeKeyOf = (scope: PreparedDecisionsScope) => `${scope.ownerKey ?? ''}|${recordIdOf(scope)}`;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 65_535;
const isPerson = (value: unknown): value is { documentId: string; displayName: string } =>
  typeof value === 'object' && value !== null && isText((value as Record<string, unknown>).documentId) && isText((value as Record<string, unknown>).displayName);

function readValues(value: unknown): DecisionFormValues | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.choice !== 'Accept' && candidate.choice !== 'Treat') return null;
  if (!isText(candidate.rationale) || !isText(candidate.treatmentPlan) || !isText(candidate.treatmentResolveDate) || !isText(candidate.comment)) return null;
  if (candidate.treatmentOwner !== null && !isPerson(candidate.treatmentOwner)) return null;
  if (typeof candidate.approve !== 'boolean') return null;
  const owner = candidate.treatmentOwner as { documentId: string; displayName: string } | null;
  return {
    choice: candidate.choice,
    rationale: candidate.rationale,
    treatmentPlan: candidate.treatmentPlan,
    treatmentOwner: owner ? { documentId: owner.documentId, displayName: owner.displayName } : null,
    treatmentResolveDate: candidate.treatmentResolveDate,
    approve: candidate.approve,
    comment: candidate.comment,
  };
}

/* A kept store, read back entry by entry; anything that is not one is dropped. */
function parseKept(kept: string): Readonly<Record<string, KeptEntry>> {
  try {
    const parsed: unknown = JSON.parse(kept);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const entries: Record<string, KeptEntry> = {};
    for (const [riskId, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof entry !== 'object' || entry === null) continue;
      const { prepared, round, values: kept } = entry as Record<string, unknown>;
      const values = readValues(kept);
      if (values && Number.isInteger(round)) entries[riskId] = { values, prepared: prepared === true, round: round as number };
    }
    return entries;
  } catch {
    return {};
  }
}

/* The kept entries as round `round` shows them: an entry kept in another round is open again, its values kept. */
function inRound(kept: Readonly<Record<string, KeptEntry>>, round: number): PreparedEntries {
  return Object.fromEntries(Object.entries(kept).map(([riskId, entry]) => [riskId, { values: entry.values, prepared: entry.prepared && entry.round === round }]));
}

/*
 * The session store is the source of truth when the person is known: each snapshot reads the kept text and parses it
 * again only when it or the round changed, so the snapshot stays the same object between renders. Without an owner key,
 * or when the session store refused the write, the text lives in memory for this page only.
 */
const parsedByKey = new Map<string, { kept: string | null; round: number; entries: PreparedEntries }>();

function snapshotOf(scope: PreparedDecisionsScope): PreparedEntries {
  const key = storeKeyOf(scope);
  const kept = (scope.ownerKey ? readSessionDraft(PREPARED_DECISIONS_DRAFT, scope.ownerKey, recordIdOf(scope)) : null) ?? memory.get(key) ?? null;
  const cached = parsedByKey.get(key);
  if (cached && cached.kept === kept && cached.round === scope.roundNumber) return cached.entries;
  const entries = kept === null ? EMPTY : inRound(parseKept(kept), scope.roundNumber);
  parsedByKey.set(key, { kept, round: scope.roundNumber, entries });
  return entries;
}

function write(scope: PreparedDecisionsScope, next: PreparedEntries): void {
  const key = storeKeyOf(scope);
  const empty = Object.keys(next).length === 0;
  const text = JSON.stringify(Object.fromEntries(Object.entries(next).map(([riskId, entry]) => [riskId, { ...entry, round: scope.roundNumber }])));
  memory.delete(key);
  if (scope.ownerKey) {
    if (empty) clearSessionDraft(PREPARED_DECISIONS_DRAFT, scope.ownerKey, recordIdOf(scope));
    else writeSessionDraft(PREPARED_DECISIONS_DRAFT, scope.ownerKey, recordIdOf(scope), text);
  }
  /* A store that refused the write keeps nothing; the page still shows what the person typed until it reloads. */
  if (!empty && (!scope.ownerKey || readSessionDraft(PREPARED_DECISIONS_DRAFT, scope.ownerKey, recordIdOf(scope)) === null)) memory.set(key, text);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type PreparedDecisions = {
  entries: PreparedEntries;
  /** Keeps a risk's form, prepared or not; null forgets it (the pre-fill shows again). */
  setEntry: (riskId: string, entry: PreparedEntry | null) => void;
  /** Forgets the risks a recording recorded. */
  clear: (riskIds: readonly string[]) => void;
};

/** The prepared decisions of one assessment, as its acceptance round `roundNumber` shows them, kept for the session (D-34). */
export function usePreparedDecisions(scope: PreparedDecisionsScope): PreparedDecisions {
  const { assessmentId, ownerKey, roundNumber } = scope;
  const stable = useMemo(() => ({ assessmentId, ownerKey, roundNumber }), [assessmentId, ownerKey, roundNumber]);
  const entries = useSyncExternalStore(subscribe, () => snapshotOf(stable), () => EMPTY);
  const setEntry = useCallback((riskId: string, entry: PreparedEntry | null) => {
    const { [riskId]: _previous, ...rest } = snapshotOf(stable);
    write(stable, entry ? { ...rest, [riskId]: entry } : rest);
  }, [stable]);
  const clear = useCallback((riskIds: readonly string[]) => {
    const drop = new Set(riskIds);
    write(stable, Object.fromEntries(Object.entries(snapshotOf(stable)).filter(([riskId]) => !drop.has(riskId))));
  }, [stable]);
  return { entries, setEntry, clear };
}

/** `Ctrl`/`⌘` `Enter` in any decision field asks the record bar to open its confirmation (§7.2). */
export const RECORD_DECISIONS_EVENT = 'csrm:record-decisions';

export function requestRecordConfirmation(): void {
  window.dispatchEvent(new Event(RECORD_DECISIONS_EVENT));
}
