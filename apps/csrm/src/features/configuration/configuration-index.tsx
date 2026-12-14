import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Skeleton } from '@/components/ui/skeleton';

import {
  ACTIVE_RISK_TYPES,
  CONFIGURATION_PERMISSION_DESCRIPTION,
  CONFIGURATION_PERMISSION_TITLE,
  DIVISIONS_DESCRIPTION,
  DIVISIONS_HEADING,
  NEVER_CHANGED,
  SETTING_DESCRIPTIONS,
  SETTING_LABELS,
  changedByName,
  settingSummaryLine,
  type SettingSummary,
} from './configuration-domain';
import { AiPolicySourceLine } from './policy-editors';

/*
 * The configuration index (22-20; D-24; 22-UI-SPEC §5): a grid of block-link cards, two columns from 1024px, the five
 * settings in order, then Active Risk Types and Divisions and business units. Each setting card states its description,
 * its served summary and who changed it when. Server-rendered; its only client pieces are the instants.
 */

export function ConfigurationPermissionState() {
  return <PermissionDeniedState description={CONFIGURATION_PERMISSION_DESCRIPTION} title={CONFIGURATION_PERMISSION_TITLE} />;
}

const cardClass = 'flex h-full items-start gap-3 rounded-lg border border-border bg-surface p-4 text-left transition-[border-color] duration-(--duration-fast) ease-out-expo hover:border-line-ink-20';

function Card({ href, title, children }: { href: string; title: string; children?: ReactNode }) {
  return (
    <li>
      <Link className={cardClass} href={href}>
        <div className="grid min-w-0 flex-1 gap-2">
          <h2 className="text-heading-sm text-foreground">{title}</h2>
          {children}
        </div>
        <ChevronRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-foreground-secondary" />
      </Link>
    </li>
  );
}

function ChangedLine({ setting }: { setting: SettingSummary }) {
  const name = changedByName(setting);
  if (name === null) return <p className="text-xs text-foreground-secondary">{NEVER_CHANGED}</p>;
  return <p className="text-xs tabular-nums text-foreground-secondary">Changed <LocalInstant style="date-time" value={setting.changedAt} /> by {name}</p>;
}

export function ConfigurationIndex({ settings }: { settings: readonly SettingSummary[] }) {
  return (
    <ul className="grid gap-6 lg:grid-cols-2" role="list">
      {settings.map((setting) => (
        <Card href={`/app/admin/configuration/${setting.key}`} key={setting.key} title={SETTING_LABELS[setting.key]}>
          <p className="text-sm text-foreground-secondary">{SETTING_DESCRIPTIONS[setting.key]}</p>
          <p className="text-sm text-foreground tabular-nums">{settingSummaryLine(setting)}</p>
          {setting.key === 'ai-data-policy' ? <AiPolicySourceLine compact setting={setting} /> : null}
          <ChangedLine setting={setting} />
        </Card>
      ))}
      <Card href="/app/admin/risk-types?show=retired" title={ACTIVE_RISK_TYPES} />
      <Card href="/app/admin/divisions" title={DIVISIONS_HEADING}>
        <p className="text-sm text-foreground-secondary">{DIVISIONS_DESCRIPTION}</p>
      </Card>
    </ul>
  );
}

/** §5's loading state: seven card skeletons in the final grid. */
export function ConfigurationIndexLoading() {
  return (
    <ul aria-busy="true" className="grid gap-6 lg:grid-cols-2" role="list">
      {Array.from({ length: 7 }, (_, index) => <li key={index}><Skeleton className="h-32 w-full" /></li>)}
    </ul>
  );
}

export function ConfigurationIndexError() {
  return <ErrorState action={{ label: 'Try again', href: '/app/admin/configuration' }} noun="the configuration" />;
}
