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

import type { StatusPresentation } from '@/components/csrm/status-badge';

import type { AiRunOutcome, RequestStage } from './metrics-format';

/*
 * Phase 21 (21-04; X-70; D-06, D-21; G-13; F-B23; form 15; 21-UI-SPEC §1 and pilot amendment 7): a request's process
 * stage and an AI run's outcome, outside the one status mapping. status-badge.tsx loads on routes with fixed byte
 * budgets (the editor and the Risks route among them), so these families live here, in 20-UI-SPEC amendment 9's form
 * for treatment-status-presentation.ts, and render through its one tone rendering, PresentedStatusBadge. Only report
 * modules, the review queue's stage column, the Requestor's time line and modules loaded on demand import this module.
 * The stage family is not the participation family `stage` (F-I5): its keys are the request's eight stages. Every
 * family is closed: a value it does not name has no presentation.
 */

/** §1's stages, with their labels, tones and icons. */
export const requestStagePresentation: Readonly<Record<RequestStage, StatusPresentation>> = Object.freeze({
  intake: { icon: InboxIcon, label: 'Intake', tone: 'warning' },
  questionnaire: { icon: ClipboardListIcon, label: 'Questionnaire', tone: 'info' },
  drafting: { icon: PenLineIcon, label: 'Drafting', tone: 'warning' },
  response: { icon: MessageSquareReplyIcon, label: 'Response round', tone: 'info' },
  rework: { icon: Repeat2Icon, label: 'Rework', tone: 'warning' },
  acceptance: { icon: StampIcon, label: 'Acceptance round', tone: 'info' },
  'returned-to-draft': { icon: Undo2Icon, label: 'Returned to draft', tone: 'info' },
  released: { icon: CircleCheckIcon, label: 'Released', tone: 'success' },
});

/** §1's run outcomes: a failed or interrupted run waits on the Security Analyst, so it is a warning (UI-D16). */
export const aiRunOutcomePresentation: Readonly<Record<AiRunOutcome, StatusPresentation>> = Object.freeze({
  failed: { icon: ServerCrashIcon, label: 'Failed', tone: 'warning' },
  interrupted: { icon: UnplugIcon, label: 'Interrupted', tone: 'warning' },
  'completed-on-retry': { icon: RotateCwIcon, label: 'Completed on retry', tone: 'success' },
});

/** A stage's label, this family's counterpart of `statusLabel(family, value)`. */
export function requestStageLabel(stage: RequestStage): string {
  return requestStagePresentation[stage].label;
}

/** A run outcome's label, this family's counterpart of `statusLabel(family, value)`. */
export function aiRunOutcomeLabel(outcome: AiRunOutcome): string {
  return aiRunOutcomePresentation[outcome].label;
}

const stageHolderCaptions: Readonly<Record<RequestStage, string | null>> = Object.freeze({
  intake: 'With the Security Analyst',
  questionnaire: 'With the Requestor',
  drafting: 'With the Security Analyst',
  response: 'With the Requestor and risk owners',
  rework: 'With the Security Analyst',
  acceptance: 'With risk owners and executive approvers',
  'returned-to-draft': 'With the Requestor',
  released: null,
});

/** §1's "Held by" caption where a stage is shown with it; a released request is held by no one. */
export function stageHolderCaption(stage: RequestStage): string | null {
  return stageHolderCaptions[stage];
}
