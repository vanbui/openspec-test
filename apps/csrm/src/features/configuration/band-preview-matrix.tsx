import { CircleCheckIcon, CircleGaugeIcon, OctagonAlertIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';

import { deriveFromServedScale, type ServedScale } from '@/features/risk-table/risk-scale-domain';
import { cn } from '@/lib/utils';

import { CONSEQUENCE_LEVELS, LEVEL_SCORES, LIKELIHOOD_LEVELS, RISK_RATINGS, servedBands, type ScaleBands } from './configuration-domain';

/*
 * X-75's band preview matrix (22-UI-SPEC §6.2; D-13; UI-D6): where rating bands are shown or edited, the 5 × 5 matrix as a
 * read-only native table captioned `Rating bands on the 5 × 5 matrix`, likelihood rows highest first and consequence
 * columns, each cell drawn as 18-12's Matrix picker cell (the band's tint, the score and the band icon) with no radio,
 * focus stop or count. Each cell's band comes from 18-12's shared rating function over the bands given, so the preview is
 * the rating CSRM would derive; while bands are edited it is labelled `Preview` and redraws on each change.
 */

const BAND_TINTS = ['bg-risk-low-subtle text-risk-low', 'bg-risk-medium-subtle text-risk-medium', 'bg-risk-high-subtle text-risk-high', 'bg-risk-critical-subtle text-risk-critical'] as const;
const BAND_ICONS: readonly LucideIcon[] = [CircleCheckIcon, CircleGaugeIcon, TriangleAlertIcon, OctagonAlertIcon];

/** The fixed levels with the given bands, as the shared rating function reads a served scale. */
function previewScale(bands: ScaleBands): ServedScale {
  return {
    likelihoods: LIKELIHOOD_LEVELS.map((label) => ({ label, score: LEVEL_SCORES[label] })),
    consequences: CONSEQUENCE_LEVELS.map((label) => ({ label, score: LEVEL_SCORES[label] })),
    bands: servedBands(bands),
  };
}

export function BandPreviewMatrix({ bands, preview = false }: { bands: ScaleBands; preview?: boolean }) {
  const scale = previewScale(bands);
  const rows = [...LIKELIHOOD_LEVELS].reverse();
  return (
    <div className="grid gap-2" data-slot="band-preview-matrix">
      {preview ? <p className="text-xs font-medium text-foreground-secondary">Preview</p> : null}
      <div className="overflow-x-auto">
        <table className="w-fit border-separate border-spacing-0.5 text-xs">
          <caption className="mb-1 text-left text-sm font-medium text-foreground">Rating bands on the 5 × 5 matrix</caption>
          <thead>
            <tr>
              <td aria-hidden="true" />
              {CONSEQUENCE_LEVELS.map((level) => (
                <th aria-label={`${level} (${LEVEL_SCORES[level]})`} className="max-w-20 px-1 pb-1 text-center align-bottom font-normal text-muted-foreground" key={level} scope="col">
                  <span aria-hidden="true" className="hidden md:inline">{`${level} (${LEVEL_SCORES[level]})`}</span>
                  <span aria-hidden="true" className="md:hidden">{LEVEL_SCORES[level]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((likelihood) => (
              <tr key={likelihood}>
                <th className="pr-2 text-right font-normal whitespace-nowrap text-muted-foreground" scope="row">{`${likelihood} (${LEVEL_SCORES[likelihood]})`}</th>
                {CONSEQUENCE_LEVELS.map((consequence) => {
                  const derived = deriveFromServedScale(scale, likelihood, consequence);
                  const index = derived ? RISK_RATINGS.indexOf(derived.rating as (typeof RISK_RATINGS)[number]) : 0;
                  const Icon = BAND_ICONS[index] ?? CircleCheckIcon;
                  const score = LEVEL_SCORES[likelihood] * LEVEL_SCORES[consequence];
                  return (
                    <td className={cn('size-10 rounded-sm text-center align-middle font-medium tabular-nums', BAND_TINTS[index])} key={consequence}>
                      <span aria-hidden="true" className="flex flex-col items-center justify-center gap-0.5">
                        <Icon className="size-3" />
                        {score}
                      </span>
                      <span className="sr-only">{`${score}, ${derived?.rating ?? ''}`}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
