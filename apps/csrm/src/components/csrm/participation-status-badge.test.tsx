import { render, screen } from '@testing-library/react';
import {
  BadgeAlertIcon,
  BadgeCheckIcon,
  CircleCheckBigIcon,
  CircleCheckIcon,
  CircleDotIcon,
  FileDiffIcon,
  StampIcon,
  UserRoundSearchIcon,
  UsersRoundIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  EyeOffIcon,
  FilePenLineIcon,
  GavelIcon,
  HourglassIcon,
  MessageSquareReplyIcon,
  ScaleIcon,
  type LucideIcon,
} from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ParticipationStatusBadge, participationStatusIcons } from './participation-status-badge';
import { statusPresentation, type ParticipationStatusFamily, type StatusTone } from './status-badge';

/*
 * 17-UI-SPEC §1 (X-39; D-05, D-06) and IN-506's pattern (17-15): the stage, response and proposal badges. The one status
 * mapping keeps each value's label and tone and names its icon; this module resolves the names, so only a route that
 * renders a participation badge carries their icons.
 */
const rows = [
  ['stage', 'not-shared', 'Not shared', 'neutral', EyeOffIcon],
  ['stage', 'released-for-response', 'Released for response', 'info', MessageSquareReplyIcon],
  ['stage', 'with-security-analyst', 'With the Security Analyst', 'warning', HourglassIcon],
  ['stage', 'released', 'Released', 'success', CircleCheckIcon],
  // Phase 17.1 (D-47, D-53; new decision 19): the stage while an acceptance round is open.
  ['stage', 'awaiting-acceptance', 'Awaiting acceptance', 'info', GavelIcon],
  ['response', 'requested', 'Not started', 'neutral', CircleDashedIcon],
  ['response', 'draft', 'Draft', 'info', FilePenLineIcon],
  ['response', 'submitted', 'Submitted', 'success', CircleCheckIcon],
  ['response', 'not-submitted', 'Not submitted', 'neutral', CircleSlashIcon],
  ['proposal', 'undecided', 'Awaiting decision', 'warning', ScaleIcon],
  // Phase 17.1 (17.1-UI-SPEC §1, X-42; new decision 20): the review, peer approval and decision states.
  ['review', 'not-reviewed', 'Not reviewed', 'neutral', CircleDashedIcon],
  ['review', 'current', 'Reviewed', 'success', BadgeCheckIcon],
  ['review', 'withdrawn', 'Changed since review', 'warning', FileDiffIcon],
  ['review', 'reviewed-before-reassignment', 'Review needed again', 'warning', BadgeAlertIcon],
  ['review', 'reviewed-before-recall', 'Review needed again', 'warning', BadgeAlertIcon],
  ['peerApproval', 'not-asked', 'Peer approval needed', 'warning', UserRoundSearchIcon],
  ['peerApproval', 'asked', 'Awaiting peer approval', 'warning', HourglassIcon],
  ['peerApproval', 'approved', 'Peer approved', 'success', UsersRoundIcon],
  ['decisionState', 'awaiting-owner', 'Awaiting risk owner', 'info', CircleDotIcon],
  ['decisionState', 'awaiting-executive', 'Awaiting executive approver', 'info', StampIcon],
  ['decisionState', 'decided', 'Decided', 'success', CircleCheckBigIcon],
  ['viewerDecisionState', 'awaiting-your-decision', 'Awaiting your decision', 'info', CircleDotIcon],
  ['viewerDecisionState', 'awaiting-your-approval', 'Awaiting your approval', 'info', StampIcon],
  // Code review WL-02 (§1's awaiting-executive row): a Critical risk's executive approver decides under Stamp.
  ['viewerDecisionState', 'awaiting-your-exception-decision', 'Awaiting your decision', 'info', StampIcon],
] as const satisfies readonly (readonly [family: ParticipationStatusFamily, value: string, label: string, tone: StatusTone, icon: LucideIcon])[];

function iconMarkup(Icon: LucideIcon) {
  return renderToStaticMarkup(<Icon aria-hidden="true" />);
}

function badgeOf(family: (typeof rows)[number][0], value: string) {
  if (family === 'stage') return <ParticipationStatusBadge family="stage" value={value as never} />;
  if (family === 'response') return <ParticipationStatusBadge family="response" value={value as never} />;
  if (family === 'review') return <ParticipationStatusBadge family="review" value={value as never} />;
  if (family === 'peerApproval') return <ParticipationStatusBadge family="peerApproval" value={value as never} />;
  if (family === 'decisionState') return <ParticipationStatusBadge family="decisionState" value={value as never} />;
  if (family === 'viewerDecisionState') return <ParticipationStatusBadge family="viewerDecisionState" value={value as never} />;
  return <ParticipationStatusBadge family="proposal" value={value as never} />;
}

describe('the participation badge (17-UI-SPEC §1; IN-506’s pattern)', () => {
  it('resolves each icon the status mapping names to the icon §1 gives it', () => {
    for (const [family, value, , , icon] of rows) {
      const presentation = (statusPresentation[family] as Record<string, { iconName: keyof typeof participationStatusIcons }>)[value]!;
      expect(participationStatusIcons[presentation.iconName], `${family} ${value}`).toBe(icon);
    }
  });

  it.each(rows)('renders %s %s as %s, the %s badge with its icon', (family, value, label, tone, icon) => {
    render(badgeOf(family, value));
    const badge = screen.getByText(label, { exact: true });
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge).toHaveAttribute('data-tone', tone);
    expect(badge).toHaveAttribute('data-variant', tone === 'neutral' ? 'outline' : tone);
    expect(badge.innerHTML).toBe(`${iconMarkup(icon)}${label}`);
  });

  it('announces live changes politely and keeps a caller’s class', () => {
    render(<ParticipationStatusBadge className="shrink-0" family="response" live value="submitted" />);
    const badge = screen.getByText('Submitted', { exact: true });
    expect(badge).toHaveAttribute('aria-live', 'polite');
    expect(badge.className).toContain('shrink-0');
  });
});
