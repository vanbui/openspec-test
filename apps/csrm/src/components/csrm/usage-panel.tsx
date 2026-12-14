'use client';

import { AlertTriangle, ChevronRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/*
 * Used in (20-UI-SPEC §11.1; X-65; D-24, D-29): where a reference record is used, after its fields. Groups of link rows,
 * each a label, a count and a trailing ChevronRight, opening the list whose total equals it (X-10); a zero figure stays
 * plain (11 §8.1 rule 3). Released open Risks and Risks under assessment sit apart. A control's implementation counts
 * are not lists of Risks, so they stay plain and their row headers link instead (11 §8.1 rule 5). Strapi counts every
 * figure; this only presents them.
 */
type RatingCounts = { critical: number; high: number; moderate: number; low: number; notRated: number };
type InventoryUsage = { requests: number; openRisksByResidualRating: RatingCounts; underAssessment: number };
type ControlUsage = { controlImplementationsByStatus: { existing: number; planned: number; implemented: number; retired: number }; openRisksHoldingControl: number };
type RiskTypeUsage = { openRisksByResidualRating: RatingCounts; underAssessment: number };

/*
 * Phase 22 (22-30; D-06; UI-D12; 22-UI-SPEC §4.1): `plain` is the Admin's view. The lists these figures open are the
 * Security Analysts' work, so every figure is plain text, no row links, and one caption says who opens them.
 */
export type UsagePanelProps =
  | { kind: 'information-systems' | 'information-assets'; recordId: string; usage: InventoryUsage | null; plain?: boolean }
  | { kind: 'controls'; recordId: string; usage: ControlUsage | null; plain?: boolean }
  | { kind: 'risk-types'; recordId: string; usage: RiskTypeUsage | null; plain?: boolean };

export const PLAIN_USAGE_CAPTION = 'Security Analysts open these lists.';

const rowClassName = '-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 text-sm text-foreground transition-colors duration-(--duration-micro) ease-standard hover:bg-surface-hover';
const recordKinds = { 'information-systems': 'information system', 'information-assets': 'information asset', controls: 'control', 'risk-types': 'risk type' } as const;
const ratingRows = [
  { key: 'critical', rating: 'Critical' },
  { key: 'high', rating: 'High' },
  { key: 'moderate', rating: 'Moderate' },
  { key: 'low', rating: 'Low' },
  { key: 'notRated', rating: null },
] as const;
const controlStatuses = [
  { key: 'planned', status: 'Planned' },
  { key: 'existing', status: 'Existing' },
  { key: 'implemented', status: 'Implemented' },
  { key: 'retired', status: 'Retired' },
] as const;

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function Frame({ caption, children }: { caption?: string; children: ReactNode }) {
  return (
    <section aria-labelledby="used-in" className="space-y-4">
      <h2 className="text-heading-sm text-foreground" id="used-in">Used in</h2>
      {caption ? <p className="text-xs text-foreground-secondary">{caption}</p> : null}
      {children}
    </section>
  );
}

function Group({ caption, children, title }: { caption?: string; children: ReactNode; title: string }) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <ul role="list">{children}</ul>
      {caption ? <p className="text-xs text-foreground-secondary">{caption}</p> : null}
    </div>
  );
}

/* A figure row: a link while there is a list to open, plain at zero, and always plain for the Admin (22-30). */
function FigureRow({ count, countText, href, label, name, plain = false }: { count: number; countText?: string; href: string; label: ReactNode; name?: string; plain?: boolean }) {
  const linked = count > 0 && !plain;
  const content = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2 break-words">{label}</span>
      {' '}
      <span className="shrink-0 font-medium tabular-nums">{countText ?? count}</span>
      {linked ? <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /> : null}
    </>
  );
  return (
    <li data-slot="usage-row">
      {linked ? <Link aria-label={name} className={rowClassName} href={href}>{content}</Link> : <div className={rowClassName}>{content}</div>}
    </li>
  );
}

function RatingGroup({ filter, plain, ratings, recordId }: { filter: 'system' | 'asset' | 'riskType'; plain: boolean; ratings: RatingCounts; recordId: string }) {
  const id = encodeURIComponent(recordId);
  return (
    <Group caption="Released Risks only." title="Open risks by residual rating">
      {ratingRows.map(({ key, rating }) => (
        <FigureRow
          count={ratings[key]}
          href={`/app/risks?state=open&stage=released&${filter}=${id}&residualRating=${rating ?? 'none'}`}
          key={key}
          label={rating ? <RiskRatingBadge rating={rating} /> : 'Not rated'}
          plain={plain}
        />
      ))}
    </Group>
  );
}

/* 11 §9.2's separate row: open Risks not yet released, never added to the released figures. */
function UnderAssessmentRow({ count, filter, plain, recordId }: { count: number; filter: 'system' | 'asset' | 'riskType'; plain: boolean; recordId: string }) {
  return (
    <ul className="border-t border-border pt-2" role="list">
      <FigureRow
        count={count}
        href={`/app/risks?state=open&stage=under-assessment&${filter}=${encodeURIComponent(recordId)}`}
        label="Under assessment"
        name={`Under assessment: ${counted(count, 'open Risk', 'open Risks')} not yet released`}
        plain={plain}
      />
    </ul>
  );
}

function isEmpty(props: UsagePanelProps): boolean {
  if (!props.usage) return false;
  if (props.kind === 'controls') {
    const { controlImplementationsByStatus: byStatus, openRisksHoldingControl } = props.usage;
    return openRisksHoldingControl === 0 && Object.values(byStatus).every((count) => count === 0);
  }
  const ratings = Object.values(props.usage.openRisksByResidualRating).every((count) => count === 0);
  const requests = 'requests' in props.usage ? props.usage.requests === 0 : true;
  return ratings && requests && props.usage.underAssessment === 0;
}

function UsageError() {
  const router = useRouter();
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border p-4" role="alert">
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="space-y-2">
        <p className="font-medium text-foreground">We couldn’t load where this is used</p>
        <Button onClick={() => router.refresh()} size="sm" type="button" variant="outline">Try again</Button>
      </div>
    </div>
  );
}

export function UsagePanel(props: UsagePanelProps) {
  if (!props.usage) return <Frame><UsageError /></Frame>;
  if (isEmpty(props)) {
    return (
      <Frame>
        <div className="flex items-start gap-3 rounded-lg border border-border p-4">
          <Inbox aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">No requests or risks yet</p>
            <p className="text-sm text-foreground-secondary">{`This ${recordKinds[props.kind]} appears here once a request names it or a risk uses it.`}</p>
          </div>
        </div>
      </Frame>
    );
  }
  const id = encodeURIComponent(props.recordId);
  const plain = props.plain === true;
  const caption = plain ? PLAIN_USAGE_CAPTION : undefined;
  if (props.kind === 'controls') {
    const usage = props.usage;
    return (
      <Frame caption={caption}>
        <Group title="Mitigation controls by status">
          {controlStatuses.map(({ key, status }) => (
            <li className={rowClassName} data-slot="usage-row" key={key}>
              {plain
                ? <span className="min-w-0 flex-1 break-words">{status}</span>
                : <Link className="min-w-0 flex-1 break-words text-primary underline-offset-4 hover:underline" href={`/app/risks?control=${id}&mitigationStatus=${status}&state=open`}>
                    <span aria-hidden="true">{status}</span>
                    <span className="sr-only">{`${status}: view the Risks with them`}</span>
                  </Link>}
              <span className="shrink-0 font-medium tabular-nums">{usage.controlImplementationsByStatus[key]}</span>
            </li>
          ))}
        </Group>
        <Group title="Risks holding this control">
          <FigureRow count={usage.openRisksHoldingControl} countText={counted(usage.openRisksHoldingControl, 'Risk', 'Risks')} href={`/app/risks?control=${id}&state=open`} label="Open risks" plain={plain} />
        </Group>
      </Frame>
    );
  }
  if (props.kind === 'risk-types') {
    return (
      <Frame caption={caption}>
        <RatingGroup filter="riskType" plain={plain} ratings={props.usage.openRisksByResidualRating} recordId={props.recordId} />
        <UnderAssessmentRow count={props.usage.underAssessment} filter="riskType" plain={plain} recordId={props.recordId} />
      </Frame>
    );
  }
  const filter = props.kind === 'information-systems' ? 'system' : 'asset';
  const requestParam = props.kind === 'information-systems' ? 'informationSystem' : 'informationAsset';
  return (
    <Frame caption={caption}>
      <Group caption="Drafts aren’t counted." title="Requests">
        <FigureRow count={props.usage.requests} countText="" href={`/app/review/requests?queue=all&${requestParam}=${id}`} label={counted(props.usage.requests, 'request', 'requests')} plain={plain} />
      </Group>
      <RatingGroup filter={filter} plain={plain} ratings={props.usage.openRisksByResidualRating} recordId={props.recordId} />
      <UnderAssessmentRow count={props.usage.underAssessment} filter={filter} plain={plain} recordId={props.recordId} />
    </Frame>
  );
}

/** Used in while its read loads with the page: the heading and four row skeletons (§11.1; §16). */
export function UsagePanelSkeleton() {
  return (
    <section aria-busy="true" aria-labelledby="used-in" className="space-y-4">
      <h2 className="text-heading-sm text-foreground" id="used-in">Used in</h2>
      <div className="grid gap-2">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </section>
  );
}
