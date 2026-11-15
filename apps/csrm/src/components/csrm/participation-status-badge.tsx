import {
  BadgeAlertIcon,
  BadgeCheckIcon,
  CircleCheckBigIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleSlashIcon,
  EyeOffIcon,
  FileDiffIcon,
  FilePenLineIcon,
  GavelIcon,
  HourglassIcon,
  MessageSquareReplyIcon,
  ScaleIcon,
  StampIcon,
  UserRoundSearchIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react';

import {
  StatusBadge,
  type ParticipationStatusFamily,
  type ParticipationStatusIconName,
  type StatusValue,
} from '@/components/csrm/status-badge';

/*
 * The stage, response and proposal badges (17-UI-SPEC §1; X-39; D-05, D-06). The one status mapping keeps each value's
 * label and tone and names its icon; this module resolves the names (17-15, IN-506's pattern), so only a route that
 * renders a participation badge carries the icons only these families use (EyeOff, MessageSquareReply, Hourglass,
 * CircleSlash, Scale and, from Phase 17.1, Gavel, and the review, peer approval and decision states' BadgeCheck, FileDiff,
 * BadgeAlert, UserRoundSearch, UsersRound, CircleDot, Stamp and CircleCheckBig; new decision 20). Server-safe: no
 * directive, so a client or a server component can render it.
 */

/** §1's icon for each named participation state icon. */
export const participationStatusIcons = {
  EyeOff: EyeOffIcon,
  MessageSquareReply: MessageSquareReplyIcon,
  Hourglass: HourglassIcon,
  CircleCheck: CircleCheckIcon,
  CircleDashed: CircleDashedIcon,
  FilePenLine: FilePenLineIcon,
  CircleSlash: CircleSlashIcon,
  Scale: ScaleIcon,
  Gavel: GavelIcon,
  BadgeCheck: BadgeCheckIcon,
  FileDiff: FileDiffIcon,
  BadgeAlert: BadgeAlertIcon,
  UserRoundSearch: UserRoundSearchIcon,
  UsersRound: UsersRoundIcon,
  CircleDot: CircleDotIcon,
  Stamp: StampIcon,
  CircleCheckBig: CircleCheckBigIcon,
} as const satisfies Readonly<Record<ParticipationStatusIconName, LucideIcon>>;

export type ParticipationStatusBadgeProps = {
  [F in ParticipationStatusFamily]: { family: F; value: StatusValue<F> };
}[ParticipationStatusFamily] & {
  className?: string;
  /** Announce state changes politely, for a badge that updates in place. */
  live?: boolean;
};

export function ParticipationStatusBadge(props: ParticipationStatusBadgeProps) {
  const shared = { icons: participationStatusIcons, live: props.live ?? false, ...(props.className ? { className: props.className } : {}) };
  switch (props.family) {
    case 'stage':
      return <StatusBadge family="stage" value={props.value} {...shared} />;
    case 'response':
      return <StatusBadge family="response" value={props.value} {...shared} />;
    case 'proposal':
      return <StatusBadge family="proposal" value={props.value} {...shared} />;
    case 'review':
      return <StatusBadge family="review" value={props.value} {...shared} />;
    case 'peerApproval':
      return <StatusBadge family="peerApproval" value={props.value} {...shared} />;
    case 'decisionState':
      return <StatusBadge family="decisionState" value={props.value} {...shared} />;
    case 'viewerDecisionState':
      return <StatusBadge family="viewerDecisionState" value={props.value} {...shared} />;
  }
}
