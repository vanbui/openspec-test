'use client';

import { useId } from 'react';

import { nativeSelectClassName } from '@/components/csrm/native-select';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { useIsPhone } from '@/components/csrm/use-is-phone';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AUTHORITY_LABELS } from '@/features/acceptance/decision-record-model';
import { cn } from '@/lib/utils';

import { BandPreviewMatrix } from './band-preview-matrix';
import {
  APPETITE_AI_CAPTION,
  AUTHORITY_OPTIONS,
  CONSEQUENCE_LEVELS,
  IMPACT_AREAS,
  IMPACT_AREA_LABELS,
  LEVEL_SCORES,
  LIKELIHOOD_LEVELS,
  RISK_RATINGS,
  SCALE_FIXED_CAPTION,
  SCALE_PRODUCTS,
  SETTING_LABELS,
  bandRanges,
  fieldValueText,
  type AppetiteBand,
  type ConsequenceLevel,
  type LikelihoodLevel,
  type Rating,
  type RiskAppetiteValue,
  type RiskScaleValue,
} from './configuration-domain';
import type { EditorProps, FieldState } from './setting-page';

/*
 * The scale and appetite editors (22-UI-SPEC §6.2, §6.3; D-13, D-14), each a read layout and the same layout with fields
 * in place. Loaded on demand by the setting page; zod-free. Level and band names, scores and impact areas are fixed
 * (UI-D7): only the band boundaries and the descriptions change.
 */

const TABLE = 'w-full text-left text-sm';
const HEAD = 'border-b border-border py-1.5 pr-4 font-medium text-foreground-secondary';
const CELL = 'border-b border-border py-1.5 pr-4 align-top last:pr-0';
const TEXTAREA = 'min-h-16 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground [field-sizing:content] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive';

const BOUNDARIES = [
  { field: 'lowMax', label: 'Low: highest score' },
  { field: 'moderateMax', label: 'Moderate: highest score' },
  { field: 'highMax', label: 'High: highest score' },
] as const;

const highestFirst = <T extends LikelihoodLevel | ConsequenceLevel>(levels: readonly T[]): T[] => [...levels].reverse();
const levelLabel = (level: LikelihoodLevel | ConsequenceLevel) => `${level} (${LEVEL_SCORES[level]})`;

function describedBy(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}

/** One description's textarea, named by its table's heading and its level (`Financial Minor (2)`). */
function DescriptionField({ headingId, level, path, text, field, onChange }: {
  headingId: string;
  level: LikelihoodLevel | ConsequenceLevel;
  path: string;
  text: string;
  field: (path: string) => FieldState;
  onChange: EditorProps['onChange'];
}) {
  const labelId = useId();
  const state = field(path);
  return (
    <div className="grid gap-1.5">
      <label className="text-sm font-medium text-foreground" htmlFor={state.id} id={labelId}>{levelLabel(level)}</label>
      <textarea
        aria-describedby={state.describedBy}
        aria-invalid={state.error ? true : undefined}
        aria-labelledby={`${headingId} ${labelId}`}
        aria-required="true"
        className={TEXTAREA}
        id={state.id}
        onBlur={state.onBlur}
        onChange={(event) => onChange(path, event.target.value)}
        rows={2}
        value={text}
      />
      {state.help}
    </div>
  );
}

/** A level and its description, as a read table named by its heading. */
function DescriptionTable({ headingId, rows }: { headingId: string; rows: { level: LikelihoodLevel | ConsequenceLevel; text: string }[] }) {
  return (
    <div className="overflow-x-auto">
      <table aria-labelledby={headingId} className={TABLE}>
        <thead><tr><th className={HEAD} scope="col">Level</th><th className={HEAD} scope="col">Description</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.level}>
              <th className={cn(CELL, 'font-medium whitespace-nowrap')} scope="row">{levelLabel(row.level)}</th>
              <td className={cn(CELL, 'whitespace-pre-wrap [overflow-wrap:anywhere]')}>{row.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The scale and its rating bands (§6.2; X-75). */
export function ScaleEditor({ mode, value, onChange, field }: EditorProps<RiskScaleValue>) {
  const bandsId = useId();
  const likelihoodId = useId();
  const consequenceId = useId();
  const areaId = useId();
  const editing = mode === 'edit';
  const ranges = bandRanges(value.bands);

  return (
    <div className="grid gap-8">
      {editing ? <p className="text-xs text-foreground-secondary">{SCALE_FIXED_CAPTION}</p> : null}

      <section aria-labelledby={bandsId} className="grid gap-4">
        <h2 className="text-heading-sm text-foreground" id={bandsId}>Rating bands</h2>
        {editing ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {BOUNDARIES.map(({ field: boundary, label }) => {
              const state = field(`bands.${boundary}`);
              return (
                <div className="grid content-start gap-1.5" key={boundary}>
                  <label className="text-sm font-medium text-foreground" htmlFor={state.id}>{label}</label>
                  <select
                    aria-describedby={state.describedBy}
                    aria-invalid={state.error ? true : undefined}
                    className={cn(nativeSelectClassName, 'w-full tabular-nums')}
                    id={state.id}
                    onBlur={state.onBlur}
                    onChange={(event) => onChange(`bands.${boundary}`, Number(event.target.value))}
                    value={value.bands[boundary]}
                  >
                    {SCALE_PRODUCTS.map((product) => <option key={product} value={product}>{product}</option>)}
                  </select>
                  {state.help}
                </div>
              );
            })}
            <p className="text-sm text-foreground tabular-nums sm:col-span-3">{`Critical: scores above ${value.bands.highMax}`}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table aria-labelledby={bandsId} className={cn(TABLE, 'max-w-md')}>
              <thead><tr><th className={HEAD} scope="col">Band</th><th className={HEAD} scope="col">Scores</th></tr></thead>
              <tbody>
                {RISK_RATINGS.map((rating) => (
                  <tr key={rating}>
                    <td className={CELL}><RiskRatingBadge rating={rating} /></td>
                    <td className={cn(CELL, 'tabular-nums')}>{ranges[rating]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <BandPreviewMatrix bands={value.bands} preview={editing} />
      </section>

      <section aria-labelledby={likelihoodId} className="grid gap-4">
        <h2 className="text-heading-sm text-foreground" id={likelihoodId}>Likelihood</h2>
        {editing ? (
          <div className="grid gap-4">
            {highestFirst(LIKELIHOOD_LEVELS).map((level) => (
              <DescriptionField field={field} headingId={likelihoodId} key={level} level={level} onChange={onChange} path={`likelihoodDescriptions.${level}`} text={value.likelihoodDescriptions[level]} />
            ))}
          </div>
        ) : (
          <DescriptionTable headingId={likelihoodId} rows={highestFirst(LIKELIHOOD_LEVELS).map((level) => ({ level, text: value.likelihoodDescriptions[level] }))} />
        )}
      </section>

      <section aria-labelledby={consequenceId} className="grid gap-6">
        <h2 className="text-heading-sm text-foreground" id={consequenceId}>Consequence</h2>
        {IMPACT_AREAS.map((area) => {
          const headingId = `${areaId}-${area}`;
          return (
            <div className="grid gap-3" key={area}>
              <h3 className="text-heading-sm text-foreground" id={headingId}>{IMPACT_AREA_LABELS[area]}</h3>
              {editing ? (
                <div className="grid gap-4">
                  {highestFirst(CONSEQUENCE_LEVELS).map((level) => (
                    <DescriptionField field={field} headingId={headingId} key={level} level={level} onChange={onChange} path={`consequenceDescriptions.${level}.${area}`} text={value.consequenceDescriptions[level][area]} />
                  ))}
                </div>
              ) : (
                <DescriptionTable headingId={headingId} rows={highestFirst(CONSEQUENCE_LEVELS).map((level) => ({ level, text: value.consequenceDescriptions[level][area] }))} />
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

const MONTHS_INPUT = 'h-9 w-20 rounded-md border border-input bg-surface px-3 text-sm text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive';

/** One band's three fields (§6.3): who decides, whether treatment is expected, and the review interval in months. */
function appetiteFields({ band, entry, field, onChange }: { band: Rating; entry: AppetiteBand; field: (path: string) => FieldState; onChange: EditorProps['onChange'] }) {
  const authority = field(`bands.${band}.authority`);
  const treatment = field(`bands.${band}.treatmentExpected`);
  const months = field(`bands.${band}.reviewIntervalMonths`);
  const interval = entry.reviewIntervalMonths as number | null;
  return {
    authority: (
      <div className="grid gap-1.5">
        <Select onValueChange={(next) => onChange(`bands.${band}.authority`, next)} value={entry.authority}>
          <SelectTrigger
            aria-describedby={authority.describedBy}
            aria-invalid={authority.error ? true : undefined}
            aria-label={`Who decides for ${band}`}
            className="w-full max-w-80 whitespace-normal text-left"
            id={authority.id}
            onBlur={authority.onBlur}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AUTHORITY_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {authority.help}
      </div>
    ),
    treatment: (
      <div className="grid gap-1.5">
        <Switch
          aria-describedby={treatment.describedBy}
          aria-invalid={treatment.error ? true : undefined}
          aria-label={`Treatment expected for ${band}`}
          checked={entry.treatmentExpected}
          id={treatment.id}
          onBlur={treatment.onBlur}
          onCheckedChange={(checked) => onChange(`bands.${band}.treatmentExpected`, checked)}
        />
        {treatment.help}
      </div>
    ),
    months: (
      <div className="grid gap-1.5">
        <div className="flex items-center gap-2">
          <input
            aria-describedby={months.describedBy}
            aria-invalid={months.error ? true : undefined}
            aria-label={`Review within for ${band}`}
            className={MONTHS_INPUT}
            id={months.id}
            inputMode="numeric"
            onBlur={months.onBlur}
            onChange={(event) => onChange(`bands.${band}.reviewIntervalMonths`, event.target.value === '' ? null : Number(event.target.value))}
            step={1}
            type="number"
            value={interval === null || Number.isNaN(interval) ? '' : interval}
          />
          <span className="text-sm text-foreground-secondary">months</span>
        </div>
        {months.help}
      </div>
    ),
  };
}

/** The risk appetite (§6.3; D-14): from 768px a table, one row per band, Low first; below it, one card per band. */
export function AppetiteEditor({ mode, value, onChange, field }: EditorProps<RiskAppetiteValue>) {
  const cardId = useId();
  const isPhone = useIsPhone();
  const editing = mode === 'edit';
  const read = (band: Rating) => {
    const entry = value.bands[band];
    return {
      authority: <span>{AUTHORITY_LABELS[entry.authority]}</span>,
      treatment: <span>{entry.treatmentExpected ? 'Yes' : 'No'}</span>,
      months: <span className="tabular-nums">{fieldValueText('risk-appetite', `bands.${band}.reviewIntervalMonths`, entry.reviewIntervalMonths)}</span>,
    };
  };
  const cells = (band: Rating) => (editing ? appetiteFields({ band, entry: value.bands[band], field, onChange }) : read(band));

  return (
    <div className="grid gap-3">
      {isPhone ? (
        <div className="grid gap-3">
          {RISK_RATINGS.map((band) => {
            const parts = cells(band);
            return (
              <section aria-labelledby={`${cardId}-${band}`} className="grid gap-3 rounded-lg border border-border bg-surface p-4" key={band}>
                <h3 id={`${cardId}-${band}`}><RiskRatingBadge rating={band} /></h3>
                <dl className="grid gap-3">
                  <div className="grid gap-1"><dt className="text-sm text-foreground-secondary">Who decides</dt><dd className="text-sm text-foreground">{parts.authority}</dd></div>
                  <div className="grid gap-1"><dt className="text-sm text-foreground-secondary">Treatment expected</dt><dd className="text-sm text-foreground">{parts.treatment}</dd></div>
                  <div className="grid gap-1"><dt className="text-sm text-foreground-secondary">Review within</dt><dd className="text-sm text-foreground">{parts.months}</dd></div>
                </dl>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={SETTING_LABELS['risk-appetite']} className={TABLE}>
            <thead>
              <tr>
                <th className={HEAD} scope="col">Residual rating</th>
                <th className={HEAD} scope="col">Who decides</th>
                <th className={HEAD} scope="col">Treatment expected</th>
                <th className={HEAD} scope="col">Review within</th>
              </tr>
            </thead>
            <tbody>
              {RISK_RATINGS.map((band) => {
                const parts = cells(band);
                return (
                  <tr key={band}>
                    <td className={CELL}><RiskRatingBadge rating={band} /></td>
                    <td className={CELL}>{parts.authority}</td>
                    <td className={CELL}>{parts.treatment}</td>
                    <td className={CELL}>{parts.months}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-foreground-secondary">{APPETITE_AI_CAPTION}</p>
    </div>
  );
}
