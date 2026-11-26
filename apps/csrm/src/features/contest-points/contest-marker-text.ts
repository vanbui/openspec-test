import { formatCount } from '@/lib/copy/english';

/*
 * Phase 17.2 (17.2-10; D-16, D-23; 17.2-UI-SPEC §2; the editor budget rule, form 15): the contest marker's text, its
 * accessible name and the query it writes, alone. The editor's marker (17.2-12) imports only this module, so
 * contest-domain.ts never reaches the editor's first load; contest-domain.ts re-exports these for every other caller.
 * It imports nothing but the shared English helpers (zod-client-boundary.test.ts).
 */

export type ContestMarkerCounts = { readonly open: number; readonly answered: number; readonly closed: number };

/** §2: `{o} open · {a} answered`, zero parts omitted, or `{c} closed` when every point is resolved or withdrawn. */
export function contestMarkerText(counts: ContestMarkerCounts): string {
  const live = [
    counts.open > 0 ? `${formatCount(counts.open)} open` : null,
    counts.answered > 0 ? `${formatCount(counts.answered)} answered` : null,
  ].filter((part): part is string => part !== null);
  if (live.length > 0) return live.join(' · ');
  return counts.closed > 0 ? `${formatCount(counts.closed)} closed` : '';
}

/**
 * §2: `{n} contest {point|points} on {target}: {o} open, {a} answered`, with `, {c} closed` when any point is closed
 * (17.2-UI-SPEC pilot amendment 8, R8), so the name holds the marker's visible words (WCAG 2.5.3).
 */
export function contestMarkerAccessibleName(targetLabel: string, counts: ContestMarkerCounts): string {
  const total = counts.open + counts.answered + counts.closed;
  const closed = counts.closed > 0 ? `, ${formatCount(counts.closed)} closed` : '';
  return `${formatCount(total)} contest ${total === 1 ? 'point' : 'points'} on ${targetLabel}: ${formatCount(counts.open)} open, ${formatCount(counts.answered)} answered${closed}`;
}

export type PanelPoints = 'open' | 'answered' | 'closed' | 'all';
/**
 * The points panel's filter (§4). `target` is one target's key; `targetRisk` (17.2-13; ruling 32) a risk's documentId,
 * every point on that risk, its fields and its controls (the list's served riskId). The two never both stand: the address
 * keeps `target` when it holds both.
 */
export type PanelFilter = { points: PanelPoints; round: number | null; mine: boolean; target: string | null; targetRisk: string | null };

/** The address of a filter: each key given, in the order given, mine as `1`; nothing for an unset value; `target` over `targetRisk`. */
export function panelFilterToSearchParams(filter: Partial<PanelFilter>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    if (key === 'mine') {
      if (value === true) params.set('mine', '1');
    } else if (key === 'targetRisk' && filter.target) {
      continue;
    } else if (value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  }
  return params;
}

/**
 * The query the marker writes to open the points panel filtered to its target, `?points=all&target={key}`, which the
 * panel's filter reads; a link puts it before the `#contest-points` fragment (17.2-UI-SPEC pilot amendment 2). Every
 * status (WC-03): the marker counts every point on its target, so the analyst's `Open` default never hides one.
 */
export function contestMarkerSearch(targetKey: string): string {
  return `?${panelFilterToSearchParams({ points: 'all', target: targetKey }).toString()}`;
}

/**
 * 17.2-13 (17.2-PLAN-CHECK ruling 32; 17.2-UI-SPEC pilot amendment 6): the query a risk's roll-up writes,
 * `?points=all&targetRisk={risk documentId}`, which the panel reads as the list's served riskId filter: every point on
 * the risk, its fields and its control implementations, in every status, exactly what the roll-up counts (WC-03). Never
 * `?risk=`, which the risk sheet takes.
 */
export function contestRollUpSearch(riskId: string): string {
  return `?${panelFilterToSearchParams({ points: 'all', targetRisk: riskId }).toString()}`;
}

/*
 * Phase 17.2 (17.2-12; D-16; 17.2-UI-SPEC §2): the per-target count key the projections serve (contest-targets.ts's
 * contestTargetKey) and the counts a marker reads from the served facts, so the marker and the raise form find a target's
 * points without the contest domain. A target or risk with no points reads null, and no marker renders.
 */
export type ContestTargetRef =
  | { readonly kind: 'assessment-field'; readonly field: string }
  | { readonly kind: 'risk'; readonly riskId: string }
  | { readonly kind: 'risk-field'; readonly riskId: string; readonly field: string }
  | { readonly kind: 'control-implementation'; readonly riskId: string; readonly controlImplementationId: string };

/** `assessment:{field}`, `risk:{riskId}`, `risk:{riskId}:{field}` or `control:{controlImplementationId}`. */
export function contestTargetKeyOf(target: ContestTargetRef): string {
  switch (target.kind) {
    case 'assessment-field': return `assessment:${target.field}`;
    case 'risk': return `risk:${target.riskId}`;
    case 'risk-field': return `risk:${target.riskId}:${target.field}`;
    case 'control-implementation': return `control:${target.controlImplementationId}`;
  }
}

/** §3.2's `Where` for the assessment's own content. */
export const ASSESSMENT_DETAILS = 'Assessment details';

/** What names the page's targets: the served field labels (the target vocabulary), and its risks and their controls. */
export type ContestLabelSource = {
  readonly assessmentFields: readonly { readonly key: string; readonly label: string }[];
  readonly riskFields: readonly { readonly key: string; readonly label: string }[];
  readonly risks: readonly { readonly documentId: string; readonly riskNumber: string; readonly controls: readonly { readonly documentId: string; readonly name: string }[] }[];
};

/**
 * WC-04 ("Targets are named as the reader saw them"): every target key the page can show, by its label:
 * `Assessment details · {field label}`, `{risk number}`, `{risk number} · {field label}` or `{risk number} · {control
 * name}`, the field labels as served. The panel's chip reads it, and a key outside it is no filter (ruling 37 decision 6).
 */
export function contestTargetLabels(source: ContestLabelSource): Readonly<Record<string, string>> {
  const labels: Record<string, string> = {};
  for (const field of source.assessmentFields) labels[contestTargetKeyOf({ kind: 'assessment-field', field: field.key })] = `${ASSESSMENT_DETAILS} · ${field.label}`;
  for (const risk of source.risks) {
    labels[contestTargetKeyOf({ kind: 'risk', riskId: risk.documentId })] = risk.riskNumber;
    for (const field of source.riskFields) labels[contestTargetKeyOf({ kind: 'risk-field', riskId: risk.documentId, field: field.key })] = `${risk.riskNumber} · ${field.label}`;
    for (const control of risk.controls) labels[contestTargetKeyOf({ kind: 'control-implementation', riskId: risk.documentId, controlImplementationId: control.documentId })] = `${risk.riskNumber} · ${control.name}`;
  }
  return labels;
}

/** The served counts (ContestFacts), by target key and by risk. */
export type ContestCountFacts = {
  readonly byTarget: readonly (ContestMarkerCounts & { readonly key: string })[];
  readonly byRisk: readonly (ContestMarkerCounts & { readonly riskId: string })[];
};

const anyPoint = (counts: ContestMarkerCounts | undefined): ContestMarkerCounts | null =>
  counts && counts.open + counts.answered + counts.closed > 0 ? { open: counts.open, answered: counts.answered, closed: counts.closed } : null;

/** A target's own counts, or null when it has no point. */
export function contestTargetCounts(facts: ContestCountFacts | null | undefined, key: string): ContestMarkerCounts | null {
  return anyPoint(facts?.byTarget.find((row) => row.key === key));
}

/** §2's roll-up: every point on the risk, its fields and its control implementations; null when it has none. */
export function contestRiskCounts(facts: ContestCountFacts | null | undefined, riskId: string): ContestMarkerCounts | null {
  return anyPoint(facts?.byRisk.find((row) => row.riskId === riskId));
}
