import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import type { LucideIcon } from 'lucide-react';
import {
  ArchiveIcon,
  ArchiveXIcon,
  BadgeAlertIcon,
  BadgeCheckIcon,
  CircleCheckBigIcon,
  FileDiffIcon,
  StampIcon,
  UserRoundSearchIcon,
  UsersRoundIcon,
  CalendarClockIcon,
  CalendarX2Icon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleGaugeIcon,
  CircleIcon,
  CircleSlashIcon,
  ClipboardListIcon,
  ClipboardPenLineIcon,
  Clock3Icon,
  ClockAlertIcon,
  EyeOffIcon,
  FilePenLineIcon,
  FileWarningIcon,
  FileXIcon,
  GavelIcon,
  FlagIcon,
  HourglassIcon,
  LockKeyholeIcon,
  MessageSquareReplyIcon,
  OctagonAlertIcon,
  ScaleIcon,
  SearchCheckIcon,
  SendIcon,
  ShieldCheckIcon,
  ShieldEllipsisIcon,
  ShieldXIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UnlinkIcon,
  HistoryIcon,
  CornerDownLeftIcon,
  MessageSquareCheckIcon,
  MessageSquareOffIcon,
  MessageSquareQuoteIcon,
  MessageSquareWarningIcon,
} from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { badgeVariants } from '@/components/ui/badge';
import { attachmentStates } from '@/features/attachments/attachments-schema';
import { assessmentStatuses } from '@/features/assessments/assessment-schema';
import { requestStatuses, type RequestStatus } from '@/features/requests/request-domain';
import { riskRegisterTreatmentStatuses } from '@/features/risks/risk-schema';
import { cn } from '@/lib/utils';

import {
  deriveQuestionnaireStatus,
  StatusBadge,
  statusLabel,
  statusPresentation,
  type StatusTone,
} from './status-badge';
import { ContestStatusBadge, contestStatusIcons } from './contest-status-badge';

type Row = readonly [value: string, label: string, tone: StatusTone, icon: LucideIcon];

/*
 * UI-SPEC section 3.3, verbatim as amended after the phase code review (WR-03), and the file states of 14-UI-SPEC
 * §3.4: one row per status value, 38 in all (the Risk's Withdrawn added by Phase 16; Phase 17's ten participation rows). The CSV import rows left this
 * shared map for the import-only features/administration/import-row-status.tsx (19-13; B4, B5), which tests them. The request draft is work in progress with the Requestor (info) and a submitted request is submitted (success), the
 * tones the direction's vocabulary gives them and the questionnaire family uses.
 */
const families = {
  request: [
    ['draft', 'Draft', 'info', FilePenLineIcon],
    ['submitted', 'Submitted', 'success', SendIcon],
    ['questionnaire-in-progress', 'Questionnaire in progress', 'info', ClipboardListIcon],
    ['risk-assessment-drafted', 'Risk assessment drafted', 'warning', FileWarningIcon],
    ['under-review', 'Under review', 'warning', SearchCheckIcon],
    ['approved', 'Released', 'success', CircleCheckIcon],
    ['closed', 'Closed', 'neutral', LockKeyholeIcon],
  ],
  assessment: [
    ['draft', 'Draft', 'warning', CircleDashedIcon],
    ['in-review', 'In review', 'warning', CircleDotIcon],
    ['approved', 'Released', 'success', CircleCheckIcon],
    ['closed', 'Closed', 'neutral', LockKeyholeIcon],
  ],
  questionnaire: [
    ['analyst-review', 'Analyst review', 'warning', ClipboardPenLineIcon],
    ['not-started', 'Not started', 'neutral', CircleDashedIcon],
    ['draft', 'Draft', 'info', FilePenLineIcon],
    ['submitted', 'Submitted', 'success', CircleCheckIcon],
  ],
  treatment: [
    ['Not Started', 'Not started', 'neutral', CircleDashedIcon],
    ['In Progress', 'In progress', 'info', Clock3Icon],
    ['Overdue', 'Overdue', 'danger', ClockAlertIcon],
    ['Complete', 'Complete', 'success', CircleCheckIcon],
  ],
  aiReview: [
    ['proposed', 'AI proposed', 'warning', SparklesIcon],
    ['uncited', 'No source cited', 'warning', UnlinkIcon],
    /* 15-UI-SPEC §4.4 (D-20): a proposal whose question or questionnaire has changed since the AI proposed it. */
    ['stale', 'Changed since proposed', 'warning', HistoryIcon],
  ],
  /*
   * 14-UI-SPEC §3.4 (X-21; UI-D14): a file's state. Every value is neutral, because none is work waiting on a person and
   * none is overdue; the icon and the words tell them apart. `Available` is in the mapping but never rendered as a badge.
   */
  /*
   * 16-UI-SPEC §6.4 (X-27; S-14, D-46): a Risk a Security Analyst took out of its assessment without deleting it. Neutral,
   * because it is terminal while it stays withdrawn and waits on nobody; the Archive icon and the word carry it.
   */
  risk: [
    ['withdrawn', 'Withdrawn', 'neutral', ArchiveIcon],
  ],
  // Phase 22 (22-21; X-77): a retired reference entry, neutral with the Archive icon.
  referenceEntry: [
    ['retired', 'Retired', 'neutral', ArchiveIcon],
  ],
  attachment: [
    ['available', 'Available', 'neutral', ShieldCheckIcon],
    ['pending', 'Waiting for malware check', 'neutral', ShieldEllipsisIcon],
    ['blocked', 'Blocked', 'neutral', ShieldXIcon],
    ['unavailable', 'File unavailable', 'neutral', FileXIcon],
    ['removed', 'Removed', 'neutral', ArchiveXIcon],
  ],
  /*
   * 17-UI-SPEC §1 (X-39; D-05, D-06): the assessment's derived stage, a participant's response state, an undecided
   * proposal and a residual rationale that cites no control. Phase 17.1 adds `awaiting-acceptance` to the stage.
   */
  stage: [
    ['not-shared', 'Not shared', 'neutral', EyeOffIcon],
    ['released-for-response', 'Released for response', 'info', MessageSquareReplyIcon],
    ['with-security-analyst', 'With the Security Analyst', 'warning', HourglassIcon],
    ['released', 'Released', 'success', CircleCheckIcon],
    ['awaiting-acceptance', 'Awaiting acceptance', 'info', GavelIcon],
  ],
  response: [
    ['requested', 'Not started', 'neutral', CircleDashedIcon],
    ['draft', 'Draft', 'info', FilePenLineIcon],
    ['submitted', 'Submitted', 'success', CircleCheckIcon],
    ['not-submitted', 'Not submitted', 'neutral', CircleSlashIcon],
  ],
  proposal: [
    ['undecided', 'Awaiting decision', 'warning', ScaleIcon],
  ],
  aiCitation: [
    ['uncited', 'No control cited', 'warning', UnlinkIcon],
  ],
  /*
   * Phase 17.1 (17.1-UI-SPEC §1, X-42; D-53; new decision 20): the review's currency, the peer approval, a risk's
   * decision state and the decision state as the person it waits on reads it.
   */
  review: [
    ['not-reviewed', 'Not reviewed', 'neutral', CircleDashedIcon],
    ['current', 'Reviewed', 'success', BadgeCheckIcon],
    ['withdrawn', 'Changed since review', 'warning', FileDiffIcon],
    ['reviewed-before-reassignment', 'Review needed again', 'warning', BadgeAlertIcon],
    ['reviewed-before-recall', 'Review needed again', 'warning', BadgeAlertIcon],
  ],
  peerApproval: [
    ['not-asked', 'Peer approval needed', 'warning', UserRoundSearchIcon],
    ['asked', 'Awaiting peer approval', 'warning', HourglassIcon],
    ['approved', 'Peer approved', 'success', UsersRoundIcon],
  ],
  decisionState: [
    ['awaiting-owner', 'Awaiting risk owner', 'info', CircleDotIcon],
    ['awaiting-executive', 'Awaiting executive approver', 'info', StampIcon],
    ['decided', 'Decided', 'success', CircleCheckBigIcon],
  ],
  viewerDecisionState: [
    ['awaiting-your-decision', 'Awaiting your decision', 'info', CircleDotIcon],
    ['awaiting-your-approval', 'Awaiting your approval', 'info', StampIcon],
    // Code review WL-02: a Critical risk's executive approver decides under awaiting-executive's Stamp.
    ['awaiting-your-exception-decision', 'Awaiting your decision', 'info', StampIcon],
  ],
  // Phase 17.2's contestPoint and acceptanceRoundOutcome families are proven in their own describe at the end (17.2-07).
} as const satisfies Record<Exclude<keyof typeof statusPresentation, 'contestPoint' | 'acceptanceRoundOutcome'>, readonly Row[]>;

type Family = keyof typeof families;

const vocabularies: Record<Family, readonly string[]> = {
  request: requestStatuses,
  assessment: assessmentStatuses,
  questionnaire: ['analyst-review', 'not-started', 'draft', 'submitted'],
  treatment: riskRegisterTreatmentStatuses,
  aiReview: ['proposed', 'uncited', 'stale'],
  risk: ['withdrawn'],
  referenceEntry: ['retired'],
  attachment: attachmentStates,
  stage: ['not-shared', 'released-for-response', 'with-security-analyst', 'released', 'awaiting-acceptance'],
  response: ['requested', 'draft', 'submitted', 'not-submitted'],
  proposal: ['undecided'],
  aiCitation: ['uncited'],
  review: ['not-reviewed', 'current', 'withdrawn', 'reviewed-before-reassignment', 'reviewed-before-recall'],
  peerApproval: ['not-asked', 'asked', 'approved'],
  decisionState: ['awaiting-owner', 'awaiting-executive', 'decided'],
  viewerDecisionState: ['awaiting-your-decision', 'awaiting-your-approval', 'awaiting-your-exception-decision'],
};

/* Severity (direction section 3.6) and urgency (section 4 Urgency) shapes: never a status icon. */
const forbiddenIcons = {
  TriangleAlert: TriangleAlertIcon,
  OctagonAlert: OctagonAlertIcon,
  CircleGauge: CircleGaugeIcon,
  CalendarX2: CalendarX2Icon,
  CalendarClock: CalendarClockIcon,
  Flag: FlagIcon,
} as const;

const neutralTint = ['border-border', 'bg-surface-muted', 'text-foreground-secondary'];

/*
 * IN-506: the file family names its icons, and the attachments feature passes the components; here the test passes the
 * icons §3.4 names, as the feature does.
 */
const attachmentIconNames = { available: 'ShieldCheck', pending: 'ShieldEllipsis', blocked: 'ShieldX', unavailable: 'FileX', removed: 'ArchiveX' } as const;
const attachmentIcons = { ShieldCheck: ShieldCheckIcon, ShieldEllipsis: ShieldEllipsisIcon, ShieldX: ShieldXIcon, FileX: FileXIcon, ArchiveX: ArchiveXIcon } as const;

/*
 * Phase 17's stage, response and proposal families name their icons too (17-15, IN-506's pattern): no product surface
 * rendered them when they were added, yet every route with a badge carried their five own icons (EyeOff,
 * MessageSquareReply, Hourglass, CircleSlash and Scale). The participation badge module resolves the names; here the
 * test passes the icons 17-UI-SPEC §1 names, as that module does.
 */
const participationIconNames = {
  stage: { 'not-shared': 'EyeOff', 'released-for-response': 'MessageSquareReply', 'with-security-analyst': 'Hourglass', released: 'CircleCheck', 'awaiting-acceptance': 'Gavel' },
  response: { requested: 'CircleDashed', draft: 'FilePenLine', submitted: 'CircleCheck', 'not-submitted': 'CircleSlash' },
  proposal: { undecided: 'Scale' },
  review: { 'not-reviewed': 'CircleDashed', current: 'BadgeCheck', withdrawn: 'FileDiff', 'reviewed-before-reassignment': 'BadgeAlert', 'reviewed-before-recall': 'BadgeAlert' },
  peerApproval: { 'not-asked': 'UserRoundSearch', asked: 'Hourglass', approved: 'UsersRound' },
  decisionState: { 'awaiting-owner': 'CircleDot', 'awaiting-executive': 'Stamp', decided: 'CircleCheckBig' },
  viewerDecisionState: { 'awaiting-your-decision': 'CircleDot', 'awaiting-your-approval': 'Stamp', 'awaiting-your-exception-decision': 'Stamp' },
} as const;
const participationIcons = {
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
} as const;
type ParticipationFamily = keyof typeof participationIconNames;
const participationFamilies = Object.keys(participationIconNames) as ParticipationFamily[];
const isParticipationFamily = (family: Family): family is ParticipationFamily => (participationFamilies as readonly string[]).includes(family);
const namedIcons: Readonly<Record<string, LucideIcon>> = { ...attachmentIcons, ...participationIcons };

/** The presentation the mapping holds for a row: the file and participation families name their icon. */
function expectedPresentation(family: Family, value: string, label: string, tone: StatusTone, icon: LucideIcon) {
  if (family === 'attachment') return { iconName: attachmentIconNames[value as keyof typeof attachmentIconNames], label, tone };
  if (isParticipationFamily(family)) return { iconName: (participationIconNames[family] as Record<string, string>)[value], label, tone };
  return { icon, label, tone };
}

function familyBadge(family: Family, value: string, live = false) {
  // The request family keeps its original `status` prop; every other family passes family and value.
  if (family === 'request') return <StatusBadge key={`${family}-${value}`} live={live} status={value as (typeof requestStatuses)[number]} />;
  if (family === 'attachment') return <StatusBadge family="attachment" icons={attachmentIcons} key={`${family}-${value}`} live={live} value={value as never} />;
  if (isParticipationFamily(family)) return <StatusBadge family={family} icons={participationIcons} key={`${family}-${value}`} live={live} value={value as never} />;
  return <StatusBadge family={family} key={`${family}-${value}`} live={live} value={value as never} />;
}

function renderFamilyBadge(family: Family, value: string, live = false) {
  return render(familyBadge(family, value, live));
}

function iconMarkup(Icon: LucideIcon) {
  return renderToStaticMarkup(<Icon aria-hidden="true" />);
}

const allRows = (Object.keys(families) as Family[]).flatMap((family) =>
  families[family].map((row) => [family, ...row] as const),
);

describe('statusPresentation', () => {
  it('owns exactly the 54 status values of the workflow, review, risk, reference entry, file and participation families, and no import row family', () => {
    // Phase 17.1 (17.1-09): 39 and the 13 review, peer approval and decision state values; code review WL-02 adds one;
    // Phase 22 (22-21; X-77) adds the retired reference entry.
    expect(allRows).toHaveLength(54);
    expect(Object.keys(statusPresentation)).not.toContain('importRow');
    for (const family of Object.keys(families) as Family[]) {
      expect(Object.keys(statusPresentation[family]).sort(), family).toEqual([...vocabularies[family]].sort());
    }
  });

  it.each(allRows)('maps %s %s to %s, the %s tone and its icon', (family, value, label, tone, icon) => {
    const presentation = (statusPresentation[family] as Record<string, unknown>)[value];
    expect(presentation).toEqual(expectedPresentation(family, value, label, tone, icon));
    expect(statusLabel(family, value as never)).toBe(label);
  });

  /*
   * IN-506 (D-27, R-08-34): the file family holds its icons by name, so StatusBadge's module, which every route with a
   * badge loads (the assessment editor's included), carries none of the five file icons; the attachments feature resolves
   * the names.
   */
  it('names the file states’ icons rather than holding them, so a route with a badge ships no file icon (IN-506)', () => {
    for (const value of attachmentStates) {
      const presentation = statusPresentation.attachment[value] as Record<string, unknown>;
      expect(presentation, value).not.toHaveProperty('icon');
      expect(presentation.iconName, value).toBe(attachmentIconNames[value]);
    }
  });

  /*
   * 17-15 (IN-506's pattern; the pilot's batch B route-budget ruling): the stage, response and proposal families hold
   * their icons by name, so StatusBadge's module imports none of the five icons only they use, and a route that renders
   * no participation badge ships none of them; the participation badge module resolves the names.
   */
  it('names the stage, response and proposal states’ icons rather than holding them, so a route with a badge ships none of their own icons (17-15; IN-506)', () => {
    for (const family of participationFamilies) {
      for (const [value, iconName] of Object.entries(participationIconNames[family])) {
        const presentation = (statusPresentation[family] as Record<string, Record<string, unknown>>)[value];
        expect(presentation, `${family} ${value}`).not.toHaveProperty('icon');
        expect(presentation?.iconName, `${family} ${value}`).toBe(iconName);
        expect(statusLabel(family, value as never), `${family} ${value}`).toBe(presentation?.label);
      }
    }
    const source = readFileSync(resolve(process.cwd(), 'src/components/csrm/status-badge.tsx'), 'utf8');
    const lucideImports = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/g)].map((match) => match[1]).join(',');
    for (const held of ['EyeOffIcon', 'MessageSquareReplyIcon', 'HourglassIcon', 'CircleSlashIcon', 'ScaleIcon', 'GavelIcon',
      // Phase 17.1 (new decision 20): the review, peer approval and decision states' own icons.
      'BadgeCheckIcon', 'FileDiffIcon', 'BadgeAlertIcon', 'UserRoundSearchIcon', 'UsersRoundIcon', 'StampIcon', 'CircleCheckBigIcon']) {
      expect(lucideImports, held).not.toMatch(new RegExp(`\\b${held}\\b`));
    }
  });

  /* Phase 17.1 (D-53; UI-D1; 17.1-UI-SPEC §1): the stage 17.1-08 added and the request's Closed stay as they are. */
  it('keeps the stage awaiting acceptance and the request Closed beside the new review and acceptance values (17.1-09)', () => {
    expect(statusPresentation.stage['awaiting-acceptance']).toEqual({ iconName: 'Gavel', label: 'Awaiting acceptance', tone: 'info' });
    expect(statusPresentation.request.closed).toEqual({ icon: LockKeyholeIcon, label: 'Closed', tone: 'neutral' });
    expect(Object.keys(statusPresentation.peerApproval)).not.toContain('not-required');
  });

  it('never gives a status a severity or urgency icon', () => {
    const icons = allRows.map(([family, value]) => {
      const presentation = (statusPresentation[family] as Record<string, { icon?: LucideIcon; iconName?: string }>)[value]!;
      return presentation.iconName ? namedIcons[presentation.iconName] : presentation.icon;
    });
    for (const [name, forbidden] of Object.entries(forbiddenIcons)) {
      expect(icons, name).not.toContain(forbidden);
    }
    // Overdue is a clock, never the High severity triangle it used to share.
    expect(statusPresentation.treatment.Overdue.icon).toBe(ClockAlertIcon);
  });
});

/*
 * D-46 (UAT-065): a released request reads Released, as its assessment does; only the label changes, so the stored
 * value stays approved. Every request and assessment status has its own entry in the one mapping, and a value
 * added to a vocabulary before its label renders through a safe fallback instead of throwing (the G-13 seam).
 */
describe('the request and assessment labels', () => {
  it('labels a released request Released, as a released assessment, and keeps Closed', () => {
    expect(statusLabel('request', 'approved')).toBe('Released');
    expect(statusLabel('assessment', 'approved')).toBe('Released');
    expect(statusLabel('request', 'closed')).toBe('Closed');
  });

  it('gives every request and assessment status its own entry, in vocabulary order', () => {
    expect(Object.keys(statusPresentation.request)).toEqual([...requestStatuses]);
    for (const value of requestStatuses) expect(Object.hasOwn(statusPresentation.request, value), value).toBe(true);
    for (const value of assessmentStatuses) expect(Object.hasOwn(statusPresentation.assessment, value), value).toBe(true);
  });

  it('labels a status outside the vocabulary in sentence case instead of throwing', () => {
    const unknown = 'awaiting-acceptance' as RequestStatus;
    expect(() => statusLabel('request', unknown)).not.toThrow();
    expect(statusLabel('request', unknown)).toBe('Awaiting acceptance');
  });

  it('renders a status outside the vocabulary as the neutral badge with an icon and its label', () => {
    expect(() => render(<StatusBadge status={'awaiting-acceptance' as RequestStatus} />)).not.toThrow();

    const badge = screen.getByText('Awaiting acceptance', { exact: true });
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge).toHaveAttribute('data-tone', 'neutral');
    expect(badge).toHaveAttribute('data-variant', 'outline');
    for (const tint of neutralTint) expect(badge.className).toContain(tint);
    expect(badge.innerHTML).toBe(`${iconMarkup(CircleIcon)}Awaiting acceptance`);
  });
});

describe('deriveQuestionnaireStatus', () => {
  const release = { releasedAt: '2026-09-25T09:00:00.000Z', releasedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' } };

  it('reads an explicitly unreleased questionnaire as analyst review', () => {
    expect(deriveQuestionnaireStatus('draft', null)).toBe('analyst-review');
    expect(deriveQuestionnaireStatus('not-started', null)).toBe('analyst-review');
  });

  it('reads a released questionnaire as its served state', () => {
    expect(deriveQuestionnaireStatus('draft', release)).toBe('draft');
    expect(deriveQuestionnaireStatus('not-started', release)).toBe('not-started');
    expect(deriveQuestionnaireStatus('submitted', release)).toBe('submitted');
  });

  it('never reads an absent release field as unreleased', () => {
    expect(deriveQuestionnaireStatus('submitted', undefined)).toBe('submitted');
    expect(deriveQuestionnaireStatus('not-started', undefined)).toBe('not-started');
  });
});

describe('StatusBadge', () => {
  it.each(allRows)('renders %s %s as the tinted %s badge with icon and label', (family, value, label, tone, icon) => {
    renderFamilyBadge(family, value);

    const badge = screen.getByText(label, { exact: true });
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge).toHaveAttribute('data-tone', tone);
    expect(badge).toHaveAttribute('data-variant', tone === 'neutral' ? 'outline' : tone);
    expect(badge).not.toHaveAttribute('aria-label');
    expect(badge).not.toHaveAttribute('aria-live');

    const icons = badge.querySelectorAll('svg');
    expect(icons).toHaveLength(1);
    expect(icons[0].outerHTML).toBe(iconMarkup(icon));
  });

  it('renders a request draft exactly as a questionnaire draft: one word, one icon, one tint', () => {
    const request = render(<StatusBadge status="draft" />);
    const requestBadge = screen.getByText('Draft', { exact: true });
    expect(requestBadge.tagName).toBe('SPAN');
    expect(requestBadge.getAttributeNames().sort()).toEqual(['class', 'data-slot', 'data-tone', 'data-variant']);
    expect(requestBadge).toHaveAttribute('data-variant', 'info');
    expect(requestBadge).toHaveAttribute('data-tone', 'info');
    expect(requestBadge.className).toBe(cn(badgeVariants({ variant: 'info' })));
    expect(requestBadge.innerHTML).toBe(`${iconMarkup(FilePenLineIcon)}Draft`);
    const requestMarkup = requestBadge.outerHTML;
    request.unmount();

    render(<StatusBadge family="questionnaire" value="draft" />);
    expect(screen.getByText('Draft', { exact: true }).outerHTML).toBe(requestMarkup);
  });

  it('renders a submitted request as the success badge a submitted questionnaire carries, keeping its own icon', () => {
    render(<StatusBadge status="submitted" />);

    const badge = screen.getByText('Submitted', { exact: true });
    expect(badge).toHaveAttribute('data-tone', 'success');
    expect(badge).toHaveAttribute('data-variant', 'success');
    expect(badge.innerHTML).toBe(`${iconMarkup(SendIcon)}Submitted`);
  });

  it('renders Overdue as the danger badge with one clock icon and no triangle', () => {
    render(<StatusBadge family="treatment" value="Overdue" />);

    const badge = screen.getByText('Overdue', { exact: true });
    expect(badge).toHaveAttribute('data-tone', 'danger');
    expect(badge).toHaveAttribute('data-variant', 'danger');
    expect(badge.querySelectorAll('svg')).toHaveLength(1);
    expect(badge.querySelector('svg')?.outerHTML).toBe(iconMarkup(ClockAlertIcon));
    expect(badge.querySelector('svg')?.outerHTML).not.toBe(iconMarkup(TriangleAlertIcon));
  });

  it('labels the released assessment Released and announces live changes politely', () => {
    render(<StatusBadge family="assessment" live value="approved" />);

    const badge = screen.getByText('Released', { exact: true });
    expect(badge).toHaveAttribute('aria-live', 'polite');
    expect(badge).toHaveAttribute('data-tone', 'success');
    expect(screen.queryByText('Approved')).not.toBeInTheDocument();
  });

  it('never renders an untinted outline chip or a severity or urgency icon, in any family', () => {
    const { container } = render(
      <>
        {allRows.map(([family, value]) => familyBadge(family, value))}
      </>,
    );

    const badges = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="badge"]'));
    expect(badges).toHaveLength(54);
    for (const badge of badges) {
      expect(badge.dataset.tone, badge.textContent ?? '').toMatch(/^(neutral|info|warning|success|danger)$/);
      if (badge.dataset.variant === 'outline') {
        expect(badge.dataset.tone).toBe('neutral');
        for (const tint of neutralTint) expect(badge.className, badge.textContent ?? '').toContain(tint);
      }
    }

    const rendered = badges.map((badge) => badge.querySelector('svg')?.outerHTML);
    for (const [name, forbidden] of Object.entries(forbiddenIcons)) {
      expect(rendered, name).not.toContain(iconMarkup(forbidden));
    }
  });
});

/* 14-UI-SPEC §3.4 (UI-D14): every file state is neutral and named by its icon and words, never by colour. */
describe('the attachment family (§3.4)', () => {
  it('gives every file state the neutral tone', () => {
    for (const value of attachmentStates) expect(statusPresentation.attachment[value].tone, value).toBe('neutral');
  });

  it('renders Blocked as the neutral badge with its shield, never a danger badge', () => {
    render(<StatusBadge family="attachment" icons={attachmentIcons} value="blocked" />);
    const badge = screen.getByText('Blocked', { exact: true });
    expect(badge).toHaveAttribute('data-tone', 'neutral');
    expect(badge).toHaveAttribute('data-variant', 'outline');
    expect(badge.innerHTML).toBe(`${iconMarkup(ShieldXIcon)}Blocked`);
  });
});

/*
 * 16-UI-SPEC §6.4 (X-27; S-14, D-46): the Risk family's one value. A withdrawn Risk is never shown by colour alone and
 * never styled as a danger: the neutral tint, the Archive icon and the word Withdrawn.
 */
describe('the risk family (X-27)', () => {
  it('renders Withdrawn with the Archive icon and the neutral tone, the other families unchanged', () => {
    render(<StatusBadge family="risk" value="withdrawn" />);
    const badge = screen.getByText('Withdrawn', { exact: true });
    expect(badge).toHaveAttribute('data-tone', 'neutral');
    expect(badge).toHaveAttribute('data-variant', 'outline');
    for (const tint of neutralTint) expect(badge.className).toContain(tint);
    expect(badge.innerHTML).toBe(`${iconMarkup(ArchiveIcon)}Withdrawn`);
    expect(statusLabel('risk', 'withdrawn')).toBe('Withdrawn');
    expect(Object.keys(statusPresentation.risk)).toEqual(['withdrawn']);
  });
});

/*
 * 17.2-UI-SPEC §1 (D-13; X-48; 17.2-07): the contest point family and the round outcome Returned, in the one mapping with
 * their icons named, so the editor, which loads this module statically, ships none of the five; ContestStatusBadge
 * (contest-status-badge.tsx) resolves the names. The contest Withdrawn never takes X-27's withdrawn-risk icon.
 */
describe('the contest point family and the returned round (17.2-UI-SPEC §1)', () => {
  const contestRows = [
    ['open', 'Open', 'warning', 'MessageSquareWarning', MessageSquareWarningIcon],
    ['answered', 'Answered', 'info', 'MessageSquareQuote', MessageSquareQuoteIcon],
    ['resolved', 'Resolved', 'neutral', 'MessageSquareCheck', MessageSquareCheckIcon],
    ['withdrawn', 'Withdrawn', 'neutral', 'MessageSquareOff', MessageSquareOffIcon],
  ] as const;

  it('maps each contest status to its label, tone and named icon, and the round outcome returned to Returned', () => {
    expect(Object.keys(statusPresentation.contestPoint)).toEqual(['open', 'answered', 'resolved', 'withdrawn']);
    for (const [value, label, tone, iconName] of contestRows) {
      expect(statusPresentation.contestPoint[value], value).toEqual({ iconName, label, tone });
      expect(statusLabel('contestPoint', value)).toBe(label);
    }
    // Only returned has a badge (§1); recalled and completed keep 17.1's unbadged lines.
    expect(statusPresentation.acceptanceRoundOutcome).toEqual({ returned: { iconName: 'CornerDownLeft', label: 'Returned', tone: 'warning' } });
  });

  it('resolves every named icon to its lucide icon, and the contest Withdrawn never to the withdrawn-risk icon', () => {
    for (const [, , , iconName, icon] of contestRows) expect(contestStatusIcons[iconName]).toBe(icon);
    expect(contestStatusIcons.CornerDownLeft).toBe(CornerDownLeftIcon);
    expect(contestStatusIcons.MessageSquareOff).not.toBe(ArchiveIcon);
    expect(statusPresentation.contestPoint.withdrawn.iconName).not.toBe('Archive');
    expect(Object.keys(contestStatusIcons).sort()).toEqual(['CornerDownLeft', 'MessageSquareCheck', 'MessageSquareOff', 'MessageSquareQuote', 'MessageSquareWarning']);
  });

  it('renders each through ContestStatusBadge with its tone and icon, and names the noun where lists mix families', () => {
    for (const [value, label, tone, , icon] of contestRows) {
      const { unmount } = render(<ContestStatusBadge family="contestPoint" value={value} />);
      const badge = screen.getByText(label, { exact: true });
      expect(badge, value).toHaveAttribute('data-tone', tone);
      expect(badge.innerHTML, value).toBe(`${iconMarkup(icon)}${label}`);
      unmount();
    }
    const { container } = render(<ContestStatusBadge family="contestPoint" value="withdrawn" withNoun />);
    const named = container.querySelector<HTMLElement>('[data-slot="badge"]');
    expect(named?.textContent).toBe('Contest point: Withdrawn');
    expect(named?.querySelector('.sr-only')?.textContent).toBe('Contest point: ');
    render(<ContestStatusBadge family="acceptanceRoundOutcome" value="returned" />);
    const returned = screen.getByText('Returned', { exact: true });
    expect(returned).toHaveAttribute('data-tone', 'warning');
    expect(returned.innerHTML).toBe(`${iconMarkup(CornerDownLeftIcon)}Returned`);
  });

  it('keeps the five contest icons out of the mapping and out of the participation resolver, which the editor loads', () => {
    for (const file of ['status-badge.tsx', 'participation-status-badge.tsx']) {
      const source = readFileSync(resolve(process.cwd(), 'src/components/csrm', file), 'utf8');
      for (const held of ['MessageSquareWarningIcon', 'MessageSquareQuoteIcon', 'MessageSquareCheckIcon', 'MessageSquareOffIcon', 'CornerDownLeftIcon']) {
        expect(source, `${file} ${held}`).not.toContain(held);
      }
    }
  });
});
