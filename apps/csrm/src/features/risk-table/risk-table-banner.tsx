/*
 * The risk table's read-only banner (18-UI-SPEC §7.1; D-05). The mode is the server's riskTableMode, read for the analyst
 * by Strapi's own editable guard (18-04); the banner only says why it is read-only, never infers it, and every write
 * re-runs the guard. It renders on the server above the table, so the Risks route's first load carries no code for it.
 * The first lines are the earlier contracts' own: the released line (§7.1), 17 §5.1's pause, 17.1 §5.2's pause with
 * `Go to round {n}`, and 17.1 §5.4's line for an analyst named on the risks (17 §5.2's successor, which names both parts).
 */

import { CirclePause, Info, LockKeyhole } from 'lucide-react';
import Link from 'next/link';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { acceptancePausedLines, namedPartLine } from '@/features/acceptance/acceptance-lines';
import type { RiskTableMode } from '@/features/assessments/assessment-schema';
import { roundPauseLine } from '@/features/responses/response-domain';

/** §7.1's second line, under every read-only banner. */
export const READ_ONLY_SECOND_LINE = 'You can still select, copy and export the risks.';

/** The banner's first line for the server's reason, or null when it names none this banner reads. */
export function riskTableBannerLine(mode: RiskTableMode, assessmentNumber: string): string | null {
  switch (mode.reason) {
    case 'ASSESSMENT_NOT_MUTABLE':
      return `${assessmentNumber} is released, so its risks are read-only.`;
    case 'RESPONSE_ROUND_OPEN':
      return mode.roundNumber === null ? null : roundPauseLine(mode.roundNumber);
    case 'ACCEPTANCE_ROUND_OPEN':
      return mode.roundNumber === null ? null : acceptancePausedLines(mode.roundNumber).risks;
    case 'ACTOR_IS_RISK_OWNER':
      return namedPartLine('risk-owner');
    case 'ACTOR_IS_EXECUTIVE_APPROVER':
      return namedPartLine('executive-approver');
    default:
      return null;
  }
}

export function RiskTableBanner({ mode, assessmentNumber, roundHref }: {
  /** The server's riskTableMode: the only input that decides whether, and why, the table is read-only. */
  mode: RiskTableMode;
  assessmentNumber: string;
  /** The Overview's acceptance round panel, for `Go to round {n}`. */
  roundHref: string;
}) {
  if (mode.editable) return null;
  const line = riskTableBannerLine(mode, assessmentNumber);
  const paused = mode.reason === 'RESPONSE_ROUND_OPEN' || mode.reason === 'ACCEPTANCE_ROUND_OPEN';
  const Icon = paused ? CirclePause : mode.reason === 'ACTOR_IS_RISK_OWNER' || mode.reason === 'ACTOR_IS_EXECUTIVE_APPROVER' ? LockKeyhole : Info;
  return (
    <Alert data-slot="risk-table-banner" role="status">
      <Icon aria-hidden="true" />
      {line ? <AlertTitle className="line-clamp-none font-normal">{line}</AlertTitle> : null}
      <AlertDescription>
        <p>{READ_ONLY_SECOND_LINE}</p>
        {mode.reason === 'ACCEPTANCE_ROUND_OPEN' && mode.roundNumber !== null ? (
          <Link className="record-link" href={roundHref}>{`Go to round ${mode.roundNumber.toLocaleString('en-AU')}`}</Link>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
