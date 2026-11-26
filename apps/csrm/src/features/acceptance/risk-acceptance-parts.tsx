import { RotateCcwIcon } from 'lucide-react';
import dynamic from 'next/dynamic';

import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { exemptionReviewDateFormValue } from '@/features/assessments/assessment-domain';

import { decisionOutlookLine, type DecisionOutlook } from './acceptance-domain';
import { DecisionRecord } from './decision-record';
import type { DecisionBlock } from './decision-record-model';

/*
 * A Risk card's acceptance parts that render only in some states (17.1-UI-SPEC §2.2, §2.6, §5.2; D-23, D-31, D-40,
 * D-44; X-45, X-47): the in-round Decision group, the between-rounds outlook and the released exemption. risk-editor.tsx
 * loads this module with next/dynamic (17.1-14, ruling 30; D-65), so the editor's first load carries none of it and an
 * editable assessment's cards never fetch it. Zod-free.
 */

/* 17.2-13 (§8; F-W2): the outlook's `Show what changed` loads the one decision comparison body on demand. */
const ShowWhatChanged = dynamic(() => import('./decision-comparison').then((module) => module.ShowWhatChanged), {
  loading: () => null,
});

/**
 * §5.2: a Risk card's read-only h4 `Decision` while an acceptance round is open: the decision-state badge (§1, through
 * ParticipationStatusBadge, which resolves its named icon), `Waits on {name}` under it, then the risk's decision through
 * the one decision record. No decision control renders here for any analyst: a named Security Analyst decides from the
 * participant panel (17.1-15), and Strapi refuses everyone else.
 */
export function RiskDecisionGroup({ acceptanceState, block, waitsOn }: {
  acceptanceState: 'awaiting-owner' | 'awaiting-executive' | 'decided' | null;
  block: DecisionBlock;
  waitsOn: string | null;
}) {
  return (
    <DecisionRecord
      block={block}
      headingLevel={4}
      status={acceptanceState ? <ParticipationStatusBadge family="decisionState" live value={acceptanceState} /> : null}
      variant="in-round"
      waitsOn={waitsOn ? <p className="text-xs text-foreground-secondary">Waits on {waitsOn}</p> : null}
    />
  );
}

/**
 * §2.2 (X-47): between acceptance rounds, one line under a Risk card's h3 for a risk with a recorded decision: it stands
 * if the analyst submits again, or a `Will be decided again` badge (warning, RotateCcw) with why, from the served
 * decision outlook. Analyst-only; it renders nowhere else.
 */
export function RiskDecisionOutlook({ assessmentId = null, outlook, riskId = null }: { outlook: DecisionOutlook | null; assessmentId?: string | null; riskId?: string | null }) {
  const line = decisionOutlookLine(outlook);
  if (!line) return null;
  if (!line.again) return <p className="text-xs text-foreground-secondary">{line.text}</p>;
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <PresentedStatusBadge presentation={{ icon: RotateCcwIcon, label: line.badge, tone: 'warning' }} />
        <p className="text-xs text-foreground-secondary">{line.text}</p>
      </div>
      {/* 17.2-13 (§8; F-W2): the server's comparison of the standing act with the risk now, on demand. */}
      {assessmentId && riskId ? <ShowWhatChanged assessmentId={assessmentId} caption={line.badge} riskId={riskId} /> : null}
    </div>
  );
}

/** X-3: a calendar date formats as the stored day. */
const exemptionDateFormatter = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });

/**
 * §2.6 (D-44; UI-D17): a released risk's exemption, read-only. The exemption is recorded from the executive approver's
 * decision at release, so the Risk form no longer offers it on an unreleased assessment.
 */
export function RiskExemptionFacts({ isExempted, exemptionReviewDate }: { isExempted: boolean | null; exemptionReviewDate: string | null }) {
  const reviewDate = exemptionReviewDateFormValue(exemptionReviewDate);
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="grid min-w-0 gap-1">
        <dt className="micro-label text-muted-foreground">Exempted</dt>
        <dd className="text-sm text-foreground">{isExempted === null ? 'Not recorded' : isExempted ? 'Yes' : 'No'}</dd>
      </div>
      <div className="grid min-w-0 gap-1">
        <dt className="micro-label text-muted-foreground">Exemption review date</dt>
        <dd className="text-sm text-foreground">{reviewDate ? exemptionDateFormatter.format(new Date(reviewDate)) : 'Not recorded'}</dd>
      </div>
    </dl>
  );
}
