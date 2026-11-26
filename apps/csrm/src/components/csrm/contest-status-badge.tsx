import {
  CornerDownLeftIcon,
  MessageSquareCheckIcon,
  MessageSquareOffIcon,
  MessageSquareQuoteIcon,
  MessageSquareWarningIcon,
  type LucideIcon,
} from 'lucide-react';

import {
  StatusBadge,
  type ContestStatusFamily,
  type ContestStatusIconName,
  type StatusValue,
} from '@/components/csrm/status-badge';

/*
 * Phase 17.2's contest point and returned round badges (17.2-UI-SPEC §1; X-48; D-13; 17.2-07). The one status mapping
 * keeps each value's label and tone and names its icon; this module resolves the names (IN-506's pattern), so only a
 * route that renders a contest badge carries the five icons. The editor loads status-badge.tsx and
 * participation-status-badge.tsx statically, so these icons never go into either, and only lazily loaded bodies and the
 * participant and history pages import this module (the zod guard's editor walk proves it). Server-safe: no directive.
 */

/** §1's icon for each named contest state icon. */
export const contestStatusIcons = {
  MessageSquareWarning: MessageSquareWarningIcon,
  MessageSquareQuote: MessageSquareQuoteIcon,
  MessageSquareCheck: MessageSquareCheckIcon,
  MessageSquareOff: MessageSquareOffIcon,
  CornerDownLeft: CornerDownLeftIcon,
} as const satisfies Readonly<Record<ContestStatusIconName, LucideIcon>>;

/* §1: where a list mixes families, a contest point badge's accessible name reads `Contest point: {label}`. */
const CONTEST_POINT_NOUN = 'Contest point';

export type ContestStatusBadgeProps = {
  [F in ContestStatusFamily]: { family: F; value: StatusValue<F> };
}[ContestStatusFamily] & {
  className?: string;
  /** Announce state changes politely, for a badge that updates in place. */
  live?: boolean;
  /** In a list that mixes families: the contest point badge's accessible name names the noun. */
  withNoun?: boolean;
};

export function ContestStatusBadge(props: ContestStatusBadgeProps) {
  const shared = { icons: contestStatusIcons, live: props.live ?? false, ...(props.className ? { className: props.className } : {}) };
  switch (props.family) {
    case 'contestPoint':
      return <StatusBadge family="contestPoint" value={props.value} {...shared} {...(props.withNoun ? { noun: CONTEST_POINT_NOUN } : {})} />;
    case 'acceptanceRoundOutcome':
      return <StatusBadge family="acceptanceRoundOutcome" value={props.value} {...shared} />;
  }
}
