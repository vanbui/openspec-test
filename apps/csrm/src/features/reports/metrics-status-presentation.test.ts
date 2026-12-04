import { render, screen } from '@testing-library/react';
import {
  CircleCheckIcon,
  ClipboardListIcon,
  InboxIcon,
  MessageSquareReplyIcon,
  PenLineIcon,
  Repeat2Icon,
  RotateCwIcon,
  ServerCrashIcon,
  StampIcon,
  Undo2Icon,
  UnplugIcon,
} from 'lucide-react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { PresentedStatusBadge, statusPresentation } from '@/components/csrm/status-badge';

import { aiRunOutcomes, requestStages } from './metrics-format';
import {
  aiRunOutcomeLabel,
  aiRunOutcomePresentation,
  requestStageLabel,
  requestStagePresentation,
  stageHolderCaption,
} from './metrics-status-presentation';

/* Phase 21 (21-04; X-70; 21-UI-SPEC §1, pilot amendment 7; G-13; F-B23; F-I5). */
describe('the request stage values', () => {
  it('words, tones and icons the eight stages as §1 does', () => {
    expect(Object.keys(requestStagePresentation)).toEqual([...requestStages]);
    expect(requestStagePresentation).toEqual({
      intake: { icon: InboxIcon, label: 'Intake', tone: 'warning' },
      questionnaire: { icon: ClipboardListIcon, label: 'Questionnaire', tone: 'info' },
      drafting: { icon: PenLineIcon, label: 'Drafting', tone: 'warning' },
      response: { icon: MessageSquareReplyIcon, label: 'Response round', tone: 'info' },
      rework: { icon: Repeat2Icon, label: 'Rework', tone: 'warning' },
      acceptance: { icon: StampIcon, label: 'Acceptance round', tone: 'info' },
      'returned-to-draft': { icon: Undo2Icon, label: 'Returned to draft', tone: 'info' },
      released: { icon: CircleCheckIcon, label: 'Released', tone: 'success' },
    });
    expect(Object.isFrozen(requestStagePresentation)).toBe(true);
  });

  it('gives each stage its label, the counterpart of statusLabel', () => {
    expect(requestStageLabel('response')).toBe('Response round');
    expect(requestStageLabel('returned-to-draft')).toBe('Returned to draft');
    expect(requestStages.map(requestStageLabel)).toEqual(['Intake', 'Questionnaire', 'Drafting', 'Response round', 'Rework', 'Acceptance round', 'Returned to draft', 'Released']);
  });

  it('names who holds each stage, and no one for Released', () => {
    expect(requestStages.map(stageHolderCaption)).toEqual([
      'With the Security Analyst',
      'With the Requestor',
      'With the Security Analyst',
      'With the Requestor and risk owners',
      'With the Security Analyst',
      'With risk owners and executive approvers',
      'With the Requestor',
      null,
    ]);
  });

  it('keeps apart from the participation family stage (F-I5)', () => {
    const participation = Object.keys(statusPresentation.stage);
    expect(participation).toEqual(['not-shared', 'released-for-response', 'with-security-analyst', 'released', 'awaiting-acceptance']);
    for (const key of ['not-shared', 'released-for-response', 'with-security-analyst', 'awaiting-acceptance']) {
      expect(Object.keys(requestStagePresentation)).not.toContain(key);
    }
    // The one shared key reads the same word, from its own family.
    expect(requestStagePresentation.released).not.toBe(statusPresentation.stage.released);
  });

  it.each(requestStages.map((stage) => [stage, requestStagePresentation[stage].label] as const))(
    'renders %s through the one tone rendering with its label and icon',
    (stage, label) => {
      render(createElement(PresentedStatusBadge, { presentation: requestStagePresentation[stage] }));
      const badge = screen.getByText(label);
      expect(badge).toHaveTextContent(new RegExp(`^${label}$`));
      expect(badge).toHaveAttribute('data-tone', requestStagePresentation[stage].tone);
      const icon = badge.querySelector('svg');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    },
  );
});

describe('the AI run outcomes', () => {
  it('words, tones and icons Failed, Interrupted and Completed on retry', () => {
    expect(Object.keys(aiRunOutcomePresentation)).toEqual([...aiRunOutcomes]);
    expect(aiRunOutcomePresentation).toEqual({
      failed: { icon: ServerCrashIcon, label: 'Failed', tone: 'warning' },
      interrupted: { icon: UnplugIcon, label: 'Interrupted', tone: 'warning' },
      'completed-on-retry': { icon: RotateCwIcon, label: 'Completed on retry', tone: 'success' },
    });
    expect(Object.isFrozen(aiRunOutcomePresentation)).toBe(true);
    expect(aiRunOutcomeLabel('completed-on-retry')).toBe('Completed on retry');
    expect(aiRunOutcomes.map(aiRunOutcomeLabel)).toEqual(['Failed', 'Interrupted', 'Completed on retry']);
  });

  it('renders an outcome through the one tone rendering', () => {
    render(createElement(PresentedStatusBadge, { presentation: aiRunOutcomePresentation.interrupted }));
    const badge = screen.getByText('Interrupted');
    expect(badge).toHaveAttribute('data-tone', 'warning');
    expect(badge.querySelector('svg.lucide-unplug')).toHaveAttribute('aria-hidden', 'true');
  });
});
