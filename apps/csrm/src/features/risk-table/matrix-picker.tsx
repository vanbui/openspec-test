'use client';

/*
 * The X-57 matrix picker (18-UI-SPEC §4.1; D-20, D-22; design direction "Matrix picker"): one stage's likelihood and
 * consequence chosen together on a 5 × 5 radio group from the served scale, likelihood rising up the vertical axis and
 * consequence along the horizontal, each cell in its band's severity tint. The focused cell's level descriptions show
 * below it, then `Derived rating` with its badge and `Override the rating`, which reveals the rating and the required
 * `Reason for the override`. `Apply rating` checks the edit by resolveRatingEdit, the save's own rule, and writes the
 * stage's cells as one undo step; `Cancel rating` writes nothing (orchestrator amendment 3: no plain Apply or Cancel).
 * Labels, scores, bands and descriptions come only from the served scale. The grid loads it through next/dynamic.
 */

import { Check, CircleCheckIcon, CircleGaugeIcon, OctagonAlertIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import type { AssessmentRating } from '@/features/assessments/assessment-schema';
import { riskCellReasonCopy } from '@/lib/api/risk-table-refusal-copy';
import { cn } from '@/lib/utils';
import {
  OVERRIDE_REASON_MAX_LENGTH,
  RATING_STAGE_FIELDS,
  deriveFromServedScale,
  readServedScale,
  resolveRatingEdit,
  type RatingStage,
  type ServedScale,
} from './risk-scale-domain';

/** A stage's four values as the picker reads and writes them. */
export type MatrixPickerValues = { likelihood: string | null; consequence: string | null; rating: string | null; reason: string | null };

export type MatrixPickerProps = {
  scale: ServedScale;
  stage: RatingStage;
  riskNumber: string;
  /** The stage's values now: stored, with any unsaved edit over them. */
  current: MatrixPickerValues;
  /** Opened by a typed rating that departs from the derived one: the override shows with that rating chosen (§4.2). */
  overrideRating?: string | null;
  /** The stage's fields to write, as the save will write them (resolveRatingEdit's write); `save` asks the grid to save after. */
  onApply: (write: Readonly<Record<string, string | null>>, save?: boolean) => void;
  onCancel: () => void;
  /** The grid's picker: Ctrl+S applies, then saves (§2.5's "Commit, then save"; 18-REVIEW WG-04). The sheet's panel leaves it. */
  applyOnSave?: boolean;
};

const STAGE_NAMES: Readonly<Record<RatingStage, string>> = Object.freeze({ inherent: 'Inherent', residual: 'Residual' });

/* §3.6's tints and icons by the band's place on the served scale (lowest first), as the rating badge draws them. */
const BAND_TINTS = ['bg-risk-low-subtle text-risk-low', 'bg-risk-medium-subtle text-risk-medium', 'bg-risk-high-subtle text-risk-high', 'bg-risk-critical-subtle text-risk-critical'] as const;
const BAND_ICONS: readonly LucideIcon[] = [CircleCheckIcon, CircleGaugeIcon, TriangleAlertIcon, OctagonAlertIcon];

/* The impact areas of a consequence's descriptions, named as the approved Phase 18 scale record names them. */
const IMPACT_AREAS: readonly (readonly [string, string])[] = [
  ['financial', 'Financial'],
  ['operational', 'Operational'],
  ['regulatoryLegal', 'Regulatory and legal'],
  ['reputational', 'Reputational'],
  ['privacy', 'Privacy'],
  ['safety', 'Safety'],
];

const keepInPicker = (event: SyntheticEvent) => event.stopPropagation();

const isRating = (value: string | null): value is AssessmentRating => value === 'Low' || value === 'Moderate' || value === 'High' || value === 'Critical';

/** The picker's body: the matrix, the descriptions, the derived rating and the override. Also the sheet form's (18-15). */
export function MatrixPickerPanel({ scale, stage, riskNumber, current, overrideRating = null, onApply, onCancel, applyOnSave = false }: MatrixPickerProps) {
  const titleId = useId();
  const reasonId = useId();
  const reasonHintId = useId();
  const reasonErrorId = useId();
  const ratingId = useId();
  const cells = useRef(new Map<string, HTMLButtonElement>());

  const likelihoods = useMemo(() => [...scale.likelihoods].sort((a, b) => b.score - a.score), [scale]);
  const consequences = useMemo(() => [...scale.consequences].sort((a, b) => a.score - b.score), [scale]);
  const startLikelihood = readServedScale(scale, 'likelihood', current.likelihood);
  const startConsequence = readServedScale(scale, 'consequence', current.consequence);
  const [likelihood, setLikelihood] = useState<string | null>(startLikelihood.state === 'on-scale' ? startLikelihood.label : null);
  const [consequence, setConsequence] = useState<string | null>(startConsequence.state === 'on-scale' ? startConsequence.label : null);
  const [focused, setFocused] = useState<{ likelihood: string; consequence: string }>(() => ({
    likelihood: likelihood ?? likelihoods[likelihoods.length - 1]?.label ?? '',
    consequence: consequence ?? consequences[0]?.label ?? '',
  }));
  const derivation = deriveFromServedScale(scale, likelihood, consequence);
  const storedRating = readServedScale(scale, 'rating', current.rating);
  const departs = derivation !== null && storedRating.state === 'on-scale' && storedRating.label !== derivation.rating;
  const [overriding, setOverriding] = useState(overrideRating !== null || (departs && Boolean(current.reason?.trim())));
  const [rating, setRating] = useState<string>(overrideRating ?? (storedRating.state === 'on-scale' ? storedRating.label : derivation?.rating ?? scale.bands[0]?.rating ?? ''));
  const [reason, setReason] = useState(current.reason ?? '');
  const [error, setError] = useState<string | null>(null);

  const title = `${STAGE_NAMES[stage]} rating for ${riskNumber}`;

  // Focus lands on the checked cell, or the lowest likelihood and consequence's, never on the title (APG radio group).
  useEffect(() => {
    cells.current.get(`${focused.likelihood}\u0000${focused.consequence}`)?.focus();
    // Only on opening: later moves focus their cell themselves.
  }, []);
  const bandIndex = (rated: string) => Math.max(0, scale.bands.findIndex((band) => band.rating === rated));
  const key = (l: string, c: string) => `${l}\u0000${c}`;

  const check = (l: string, c: string) => {
    setLikelihood(l);
    setConsequence(c);
    setFocused({ likelihood: l, consequence: c });
    setError(null);
    cells.current.get(key(l, c))?.focus();
  };

  const apply = (save?: boolean) => {
    const fields = RATING_STAGE_FIELDS[stage];
    const incoming: Record<string, string | null> = {
      [fields.likelihood]: likelihood,
      [fields.consequence]: consequence,
      [fields.rating]: overriding ? rating : derivation?.rating ?? null,
      [fields.overrideReason]: overriding ? reason : null,
    };
    const resolved = resolveRatingEdit(scale, stage, {
      [fields.likelihood]: current.likelihood,
      [fields.consequence]: current.consequence,
      [fields.rating]: current.rating,
      [fields.overrideReason]: current.reason,
    }, incoming);
    if (!resolved.ok) {
      setError(riskCellReasonCopy(resolved.reason, { field: resolved.field, label: resolved.field === fields.overrideReason ? 'Reason for the override' : title, personName: null, derived: derivation?.rating ?? null, riskNumber }).body);
      return;
    }
    if (save) onApply(resolved.write, true);
    else onApply(resolved.write);
  };

  const onMatrixKeyDown = (event: KeyboardEvent<HTMLButtonElement>, row: number, column: number) => {
    const moves: Readonly<Record<string, readonly [number, number]>> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      event.stopPropagation();
      const nextRow = Math.min(likelihoods.length - 1, Math.max(0, row + move[0]));
      const nextColumn = Math.min(consequences.length - 1, Math.max(0, column + move[1]));
      check(likelihoods[nextRow]!.label, consequences[nextColumn]!.label);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      apply();
    }
  };

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (applyOnSave && (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      apply(true);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  };

  const focusedLikelihood = scale.likelihoods.find((entry) => entry.label === focused.likelihood);
  const focusedConsequence = scale.consequences.find((entry) => entry.label === focused.consequence);

  return (
    <div className="grid gap-3" data-slot="matrix-picker" onKeyDown={onPanelKeyDown}>
      <h2 className="text-heading-sm text-foreground" id={titleId}>{title}</h2>
      <div aria-labelledby={titleId} className="grid w-fit grid-cols-[auto_repeat(5,2.5rem)] gap-0.5" role="radiogroup">
        {likelihoods.map((l, row) => (
          <div className="contents" key={l.label} role="presentation">
            <span className="flex items-center justify-end pr-2 text-xs text-muted-foreground" aria-hidden="true">{l.label} ({l.score})</span>
            {consequences.map((c, column) => {
              const score = l.score * c.score;
              const band = scale.bands.find((entry) => score >= entry.minScore && score <= entry.maxScore);
              const index = band ? bandIndex(band.rating) : 0;
              const Icon = BAND_ICONS[index] ?? CircleCheckIcon;
              const checked = likelihood === l.label && consequence === c.label;
              const tabbable = focused.likelihood === l.label && focused.consequence === c.label;
              return (
                <button
                  aria-checked={checked}
                  aria-label={`Likelihood ${l.label}, consequence ${c.label}: ${score}, ${band?.rating ?? ''}`}
                  className={cn(
                    'relative flex size-10 flex-col items-center justify-center rounded-sm text-xs font-medium tabular-nums outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                    BAND_TINTS[index],
                    checked && 'outline-2 -outline-offset-2 outline-ring',
                  )}
                  key={c.label}
                  onClick={() => check(l.label, c.label)}
                  onFocus={() => setFocused({ likelihood: l.label, consequence: c.label })}
                  onKeyDown={(event) => onMatrixKeyDown(event, row, column)}
                  ref={(element) => {
                    if (element) cells.current.set(key(l.label, c.label), element);
                    else cells.current.delete(key(l.label, c.label));
                  }}
                  role="radio"
                  tabIndex={tabbable ? 0 : -1}
                  type="button"
                >
                  {checked ? <Check aria-hidden="true" className="absolute top-0.5 right-0.5 size-3" /> : null}
                  <Icon aria-hidden="true" className="size-3" />
                  <span aria-hidden="true">{score}</span>
                </button>
              );
            })}
          </div>
        ))}
        <span aria-hidden="true" />
        {consequences.map((c) => (
          <span aria-hidden="true" className="flex justify-center pt-1 text-xs text-muted-foreground [writing-mode:vertical-rl]" key={c.label}>{c.label} ({c.score})</span>
        ))}
      </div>
      <div className="grid gap-2 text-sm" data-slot="matrix-picker-descriptions">
        {focusedLikelihood ? (
          <p><span className="font-medium">{focusedLikelihood.label} ({focusedLikelihood.score}).</span> {focusedLikelihood.description}</p>
        ) : null}
        {focusedConsequence ? (
          <div>
            <p className="font-medium">{focusedConsequence.label} ({focusedConsequence.score})</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {IMPACT_AREAS.filter(([area]) => focusedConsequence.descriptions?.[area]).map(([area, name]) => (
                <div className="contents" key={area}>
                  <dt className="text-muted-foreground">{name}</dt>
                  <dd>{focusedConsequence.descriptions?.[area]}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium">Derived rating</span>
        {derivation && isRating(derivation.rating) ? <RiskRatingBadge rating={derivation.rating} /> : <span className="text-muted-foreground">Set likelihood and consequence</span>}
      </div>
      {overriding ? (
        <div className="grid gap-2">
          <label className="grid gap-1 text-sm" htmlFor={ratingId}>
            <span className="font-medium">Rating</span>
            <select
              className="h-8 rounded-md border border-input bg-surface px-2 text-sm"
              id={ratingId}
              onChange={(event) => { setRating(event.target.value); setError(null); }}
              value={rating}
            >
              {scale.bands.map((band) => <option key={band.rating} value={band.rating}>{band.rating}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm" htmlFor={reasonId}>
            <span className="font-medium">Reason for the override</span>
            <textarea
              aria-describedby={[reasonHintId, error ? reasonErrorId : null].filter(Boolean).join(' ')}
              aria-invalid={error ? true : undefined}
              className="min-h-16 rounded-md border border-input bg-surface px-2 py-1 text-sm"
              id={reasonId}
              maxLength={OVERRIDE_REASON_MAX_LENGTH + 1}
              onChange={(event) => { setReason(event.target.value); setError(null); }}
              required
              value={reason}
            />
          </label>
          <p className="text-xs text-muted-foreground" id={reasonHintId}>Say why this rating differs from the matrix. Analysts and the people taking part see it.</p>
        </div>
      ) : (
        <div>
          <Button onClick={() => setOverriding(true)} size="sm" type="button" variant="ghost">Override the rating</Button>
        </div>
      )}
      {error ? <p className="text-sm text-destructive" id={reasonErrorId} role="alert">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel} size="sm" type="button" variant="ghost">Cancel rating</Button>
        <Button onClick={() => apply()} size="sm" type="button">Apply rating</Button>
      </div>
    </div>
  );
}

/** The picker in a popover anchored below the grid's cell (§4.1; from 768px). */
export function MatrixPicker(props: MatrixPickerProps) {
  return (
    <Popover open onOpenChange={(open) => { if (!open) props.onCancel(); }}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="block h-8 w-full min-w-40" data-slot="risk-table-editor-anchor" />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-auto max-w-[min(32rem,calc(100vw-2rem))] p-3"
        onClick={keepInPicker}
        onMouseDown={keepInPicker}
        // The panel focuses its checked cell itself.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <MatrixPickerPanel applyOnSave {...props} />
      </PopoverContent>
    </Popover>
  );
}

export default MatrixPicker;
