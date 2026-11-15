'use client';

import { PlusIcon, UserRoundPenIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { SaveStatus } from '@/components/csrm/save-status';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { OwnerCombobox } from '@/features/assessments/owner-combobox';

import { formatCalendarDate } from './response-decision-domain';
import { ResponseStageDialog } from './response-dialog';
import { focusResponseField } from './round-panel';
import {
  dueDateError,
  issueMessage,
  newControlKey,
  phoneSummary,
  RESPONSE_CONTROLS_MAX,
  RESPONSE_REASON_MAX_LENGTH,
  RESPONSE_TEXT_MAX_LENGTH,
  RESPONSE_TITLE_MAX_LENGTH,
  riskHasResponse,
  type ResponseDraftControl,
  type ResponseDraftRisk,
  type ResponseIssue,
} from './response-domain';
import { useIsWide } from './use-response-layout';
import { useResponseDraft, type ResponseDraftState } from './use-response-autosave';

/*
 * `Your response` on one Risk (17-UI-SPEC §7; X-37; D-31 to D-35, D-70, D-72): from 768px an X-5 well inside the Risk's
 * card after its read-only content; below it the response's summary and `Respond on {risk number}`, opening a
 * full-screen sheet with the same fields and a pinned footer (§7.3). Loaded on demand (next/dynamic) from the
 * participant page and from the analyst-participant's editor, so a page without a response to give carries none of it.
 * The draft lives in the page's ResponseDraftScope, so closing the sheet, or the area unmounting, keeps every value;
 * the autosave sends it (use-response-autosave.ts). Participant-written text is plain text, rendered as typed (D-33;
 * T-17-50). `Ctrl`/`⌘` `Enter` in any field asks to submit (§6.3). Strapi decides every save; nothing here is
 * authorisation.
 */

export type ResponseFormProps = {
  riskId: string;
  riskNumber: string;
};

const count = (value: number) => value.toLocaleString('en-AU');
const fieldId = (riskId: string, key: string, field: string) => `response-${riskId}-${key}-${field}`;
const ownerFieldId = (riskId: string, field: 'ownerId' | 'reason') => `response-${riskId}-owner-${field}`;

/** The response area for one Risk, or nothing where the viewer may not respond on it (D-32). */
export function ResponseForm({ riskId, riskNumber }: ResponseFormProps) {
  const response = useResponseDraft();
  const wide = useIsWide();
  if (!response || !response.permittedRiskIds.includes(riskId)) return null;
  const risk = response.draft.risks.find((candidate) => candidate.riskId === riskId);
  /* §7.4: after the round closes, an unsubmitted draft reads only, with U3's line; a submitted one shows in Responses. */
  if (!response.editable) {
    if (response.mine.status === 'submitted' || !riskHasResponse(risk) || response.roundNumber === null) return null;
    return <ReadOnlyResponse response={response} risk={risk} riskId={riskId} />;
  }
  if (!wide) return <ResponseSheet response={response} risk={risk} riskId={riskId} riskNumber={riskNumber} />;
  return (
    <section aria-labelledby={`risk-${riskId}-your-response-heading`} className="grid gap-4 rounded-lg border border-border bg-surface-muted p-4" id={`risk-${riskId}-your-response`}>
      <h4 className="text-heading-sm text-foreground" id={`risk-${riskId}-your-response-heading`}>Your response</h4>
      <ResponseFields response={response} risk={risk} riskId={riskId} riskNumber={riskNumber} />
    </section>
  );
}

/**
 * §7.3: below 768px, the Risk's response as a summary and `Respond on {risk number}`, which opens a full-screen sheet
 * titled `Your response: {risk number}` with `Close your response` and a pinned footer (the save status and `Done`).
 * Closing keeps every value, and focus returns to the opener.
 */
export function ResponseSheet({ response, risk, riskId, riskNumber }: { response: ResponseDraftState; risk: ResponseDraftRisk | undefined; riskId: string; riskNumber: string }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const ownerName = risk?.proposedOwner?.ownerId ? response.nameOf(risk.proposedOwner.ownerId) : null;
  /* UR-03 (§6.4): an error summary link to a field on this Risk opens the sheet, which then focuses that field. */
  const requestedField = useRef<string | null>(null);
  const request = response.fieldRequest;
  useEffect(() => {
    if (!request || request.riskId !== riskId) return;
    requestedField.current = request.fieldId;
    setOpen(true);
  }, [request, riskId]);
  return (
    <section aria-labelledby={`risk-${riskId}-your-response-heading`} className="grid gap-3" id={`risk-${riskId}-your-response`}>
      <h4 className="text-heading-sm text-foreground" id={`risk-${riskId}-your-response-heading`}>Your response</h4>
      <p className="text-sm text-foreground-secondary">{phoneSummary(risk, ownerName)}</p>
      <Button className="min-h-11 w-full" onClick={() => setOpen(true)} ref={opener} type="button" variant="outline">Respond on {riskNumber}</Button>
      <ResponseStageDialog
        actions={(
          <>
            <SaveStatus announce={false} status={response.status} />
            <Button onClick={() => setOpen(false)} type="button" variant="outline">Done</Button>
          </>
        )}
        closeName="Close your response"
        onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus(); }}
        onOpenAutoFocus={(event) => {
          const fieldId = requestedField.current;
          requestedField.current = null;
          if (fieldId && document.getElementById(fieldId)) {
            event.preventDefault();
            focusResponseField(fieldId);
          }
        }}
        onOpenChange={(next) => { if (!next) response.flush(); setOpen(next); }}
        open={open}
        size="form"
        title={`Your response: ${riskNumber}`}
      >
        <ResponseFields response={response} risk={risk} riskId={riskId} riskNumber={riskNumber} />
      </ResponseStageDialog>
    </section>
  );
}

/** The issue on a field, once a submission was asked for: the error under it. */
function issueFor(issues: readonly ResponseIssue[] | null, riskId: string, key: string | undefined, field: ResponseIssue['field']): ResponseIssue | undefined {
  return issues?.find((issue) => issue.riskId === riskId && issue.field === field && (key === undefined || issue.key === key));
}

function ResponseFields({ response, risk, riskId, riskNumber }: { response: ResponseDraftState; risk: ResponseDraftRisk | undefined; riskId: string; riskNumber: string }) {
  const controls = risk?.controls ?? [];
  const addButton = useRef<HTMLButtonElement>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [proposing, setProposing] = useState(Boolean(risk?.proposedOwner));
  /*
   * §7.1: adding moves focus to the new control's title; removing to the next control or the add button. The response's
   * state reaches this area just after the change (UR-21's store), so a new control is waited for until it renders.
   */
  useEffect(() => {
    if (focusKey === null) return;
    const target = focusKey === 'add' ? addButton.current : document.getElementById(fieldId(riskId, focusKey, 'title'));
    if (!target) return;
    target.focus();
    setFocusKey(null);
  }, [controls, focusKey, riskId]);

  const update = (change: (current: ResponseDraftRisk) => ResponseDraftRisk) => response.updateRisk(riskId, change);
  const updateControl = (key: string, values: Partial<ResponseDraftControl>) => update((current) => ({
    ...current,
    controls: current.controls.map((control) => (control.key === key ? { ...control, ...values } : control)),
  }));

  function addControl() {
    if (controls.length >= RESPONSE_CONTROLS_MAX) return;
    const key = newControlKey();
    update((current) => ({ ...current, controls: [...current.controls, { key, status: 'Existing' }] }));
    setFocusKey(key);
  }

  function removeControl(index: number) {
    const removed = controls[index];
    if (!removed) return;
    update((current) => ({ ...current, controls: current.controls.filter((control) => control.key !== removed.key) }));
    const next = controls[index + 1] ?? controls[index - 1];
    setFocusKey(next ? next.key : 'add');
    /* §7.1, G-4: removing applies at once, with Undo to put it back in its place (UR-16: X-14's paused success toast). */
    successToast('Control removed from your response.', {
      action: toastAction('Undo', () => {
        update((current) => {
          if (current.controls.some((control) => control.key === removed.key)) return current;
          const restored = [...current.controls];
          restored.splice(Math.min(index, restored.length), 0, removed);
          return { ...current, controls: restored };
        });
        setFocusKey(removed.key);
        successToast('Control restored.');
      }),
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    /* §6.3 (UI-D26): Ctrl or ⌘ Enter in any response field asks to submit. */
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey) {
      event.preventDefault();
      response.flush();
      response.requestSubmit();
    }
  }

  const proposal = risk?.proposedOwner;
  const reasonIssue = issueFor(response.issues, riskId, undefined, 'reason');
  /* UR-07: the proposal's person, asked for when it has a reason and no person (an issue with no control key). */
  const proposedOwnerIssue = response.issues?.find((issue) => issue.riskId === riskId && issue.field === 'ownerId' && issue.key === undefined);
  const proposedOwnerErrorId = `${ownerFieldId(riskId, 'ownerId')}-error`;
  const reasonHintId = `${ownerFieldId(riskId, 'reason')}-hint`;
  const reasonErrorId = `${ownerFieldId(riskId, 'reason')}-error`;
  const commentHintId = `response-${riskId}-comment-hint`;

  return (
    <div className="grid gap-4" onBlur={() => response.flush()} onKeyDown={onKeyDown}>
      {!riskHasResponse(risk) ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium text-foreground">No response on {riskNumber} yet</p>
          <p className="text-sm text-foreground-secondary">Add the controls you have or plan for this risk, propose a different risk owner, or leave a comment.</p>
        </div>
      ) : null}
      {controls.length > 0 ? (
        <div className="grid gap-3">
          {controls.map((control, index) => (
            <ControlFieldset
              control={control}
              index={index}
              key={control.key}
              onChange={(values) => updateControl(control.key, values)}
              onRemove={() => removeControl(index)}
              response={response}
              riskId={riskId}
              riskNumber={riskNumber}
            />
          ))}
        </div>
      ) : null}
      {controls.length < RESPONSE_CONTROLS_MAX ? (
        <Button className="justify-self-start max-md:min-h-11" onClick={addControl} ref={addButton} size="sm" type="button" variant="outline">
          <PlusIcon aria-hidden="true" />Add a mitigation control
        </Button>
      ) : (
        <p className="text-sm text-foreground-secondary">You’ve added the most controls a response can hold on this risk.</p>
      )}
      {proposing || proposal ? (
        <fieldset className="grid gap-3 rounded-md border border-border p-3">
          <legend className="px-1 text-sm font-medium">Proposed risk owner</legend>
          <div className="grid gap-1" id={ownerFieldId(riskId, 'ownerId')}>
            <OwnerCombobox
              clearable
              errorId={proposedOwnerErrorId}
              invalid={Boolean(proposedOwnerIssue)}
              label="Proposed risk owner"
              notEligible={response.riskOwnerNotEligible}
              onValueChange={(person) => {
                if (person) response.rememberName(person);
                update((current) => ({ ...current, proposedOwner: { ownerId: person?.documentId ?? '', ...(current.proposedOwner?.reason ? { reason: current.proposedOwner.reason } : {}) } }));
              }}
              searchOwners={response.searchOwners}
              selectedLabel="proposed risk owner"
              value={proposal?.ownerId ? { documentId: proposal.ownerId, displayName: response.nameOf(proposal.ownerId) } : null}
            />
            {proposedOwnerIssue ? <p className="text-sm text-destructive" id={proposedOwnerErrorId}>{issueMessage(proposedOwnerIssue, response.draft, response.today)}</p> : null}
          </div>
          <div className="grid gap-1">
            <label className="text-sm font-medium" htmlFor={ownerFieldId(riskId, 'reason')}>Reason</label>
            <Textarea
              aria-describedby={[reasonHintId, reasonIssue ? reasonErrorId : null].filter(Boolean).join(' ')}
              aria-invalid={reasonIssue ? true : undefined}
              aria-required="true"
              className="[overflow-wrap:anywhere]"
              id={ownerFieldId(riskId, 'reason')}
              maxLength={RESPONSE_REASON_MAX_LENGTH}
              onChange={(event) => {
                const reason = event.target.value;
                update((current) => ({ ...current, proposedOwner: { ownerId: current.proposedOwner?.ownerId ?? '', reason } }));
              }}
              value={proposal?.reason ?? ''}
            />
            <p className="text-xs text-muted-foreground" id={reasonHintId}>Why they should own this risk. The Security Analyst decides.</p>
            {reasonIssue ? <p className="text-sm text-destructive" id={reasonErrorId}>{issueMessage(reasonIssue, response.draft, response.today)}</p> : null}
          </div>
          <Button
            className="justify-self-start max-md:min-h-11"
            onClick={() => {
              setProposing(false);
              update((current) => {
                const { proposedOwner: _removed, ...rest } = current;
                return rest;
              });
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            Remove proposal
          </Button>
        </fieldset>
      ) : (
        <Button className="justify-self-start max-md:min-h-11" onClick={() => { setProposing(true); update((current) => ({ ...current, proposedOwner: { ownerId: '' } })); }} size="sm" type="button" variant="ghost">
          <UserRoundPenIcon aria-hidden="true" />Propose a different risk owner
        </Button>
      )}
      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor={`response-${riskId}-comment`}>Comment for the Security Analyst (optional)</label>
        <Textarea
          aria-describedby={commentHintId}
          className="[overflow-wrap:anywhere]"
          id={`response-${riskId}-comment`}
          maxLength={RESPONSE_TEXT_MAX_LENGTH}
          onChange={(event) => {
            const comment = event.target.value;
            update((current) => ({ ...current, comment }));
          }}
          value={risk?.comment ?? ''}
        />
        <p className="text-xs text-muted-foreground" id={commentHintId}>Plain text, up to 2,000 characters. Everyone taking part sees it once you submit.</p>
      </div>
    </div>
  );
}

/** One proposed mitigation control (§7.2): a fieldset with its fields, their hints and their errors. */
function ControlFieldset({ control, index, onChange, onRemove, response, riskId, riskNumber }: {
  control: ResponseDraftControl;
  index: number;
  onChange: (values: Partial<ResponseDraftControl>) => void;
  onRemove: () => void;
  response: ResponseDraftState;
  riskId: string;
  riskNumber: string;
}) {
  const position = count(index + 1);
  const [dueTouched, setDueTouched] = useState(false);
  const statusHintId = useId();
  const id = (field: string) => fieldId(riskId, control.key, field);
  const issue = (field: ResponseIssue['field']) => issueFor(response.issues, riskId, control.key, field);
  const planned = control.status === 'Planned';
  const dueIssue = issue('dueDate');
  /* §7.2: a due date's range is checked as the field is left; its absence only at submission. */
  const dueMessage = dueIssue
    ? issueMessage(dueIssue, response.draft, response.today)
    : dueTouched && control.dueDate ? dueDateError(control.dueDate, response.today) : null;
  const errorText = (field: ResponseIssue['field']) => {
    const found = issue(field);
    return found ? issueMessage(found, response.draft, response.today) : null;
  };
  const titleError = errorText('title');
  const ownerError = errorText('ownerId');
  const evidenceError = errorText('evidence');
  const describedBy = (...ids: (string | null | false)[]) => ids.filter(Boolean).join(' ') || undefined;

  return (
    <fieldset className="grid gap-3 rounded-md border border-border bg-surface p-3">
      <legend className="px-1 text-sm font-medium">Proposed mitigation control {position}</legend>
      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor={id('title')}>Control title</label>
        <Input
          aria-describedby={describedBy(titleError && `${id('title')}-error`)}
          aria-invalid={titleError ? true : undefined}
          aria-required="true"
          id={id('title')}
          maxLength={RESPONSE_TITLE_MAX_LENGTH}
          onChange={(event) => onChange({ title: event.target.value })}
          value={control.title ?? ''}
        />
        {titleError ? <p className="text-sm text-destructive" id={`${id('title')}-error`}>{titleError}</p> : null}
      </div>
      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor={id('description')}>Description (optional)</label>
        <Textarea className="[overflow-wrap:anywhere]" id={id('description')} maxLength={RESPONSE_TEXT_MAX_LENGTH} onChange={(event) => onChange({ description: event.target.value })} value={control.description ?? ''} />
      </div>
      <div className="grid gap-1">
        <SegmentedControl
          describedBy={statusHintId}
          label="Status"
          onValueChange={(status) => onChange({ status })}
          options={[{ value: 'Existing', label: 'Existing' }, { value: 'Planned', label: 'Planned' }]}
          value={control.status}
        />
        <p className="text-xs text-muted-foreground" id={statusHintId}>{planned ? 'Not in place yet. Give the date it will be.' : 'In place now. Say what shows it works.'}</p>
      </div>
      <div className="grid gap-1" id={id('ownerId')}>
        <OwnerCombobox
          clearable
          errorId={`${id('ownerId')}-error`}
          invalid={Boolean(ownerError)}
          label="Control owner"
          onValueChange={(person) => {
            if (person) response.rememberName(person);
            onChange({ ownerId: person?.documentId ?? '' });
          }}
          searchOwners={response.searchOwners}
          selectedLabel="control owner"
          value={control.ownerId ? { documentId: control.ownerId, displayName: response.nameOf(control.ownerId) } : null}
        />
        {ownerError ? <p className="text-sm text-destructive" id={`${id('ownerId')}-error`}>{ownerError}</p> : null}
      </div>
      {planned ? (
        <div className="grid gap-1">
          <label className="text-sm font-medium" htmlFor={id('dueDate')}>Due date</label>
          <Input
            aria-describedby={describedBy(`${id('dueDate')}-hint`, dueMessage && `${id('dueDate')}-error`)}
            aria-invalid={dueMessage ? true : undefined}
            aria-required="true"
            className="max-w-48"
            id={id('dueDate')}
            onBlur={() => setDueTouched(true)}
            onChange={(event) => onChange({ dueDate: event.target.value })}
            type="date"
            value={control.dueDate ?? ''}
          />
          <p className="text-xs text-muted-foreground" id={`${id('dueDate')}-hint`}>When the control will be in place.</p>
          {dueMessage ? <p className="text-sm text-destructive" id={`${id('dueDate')}-error`}>{dueMessage}</p> : null}
        </div>
      ) : null}
      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor={id('evidence')}>{planned ? 'Evidence (optional)' : 'Evidence'}</label>
        <Textarea
          aria-describedby={describedBy(`${id('evidence')}-hint`, evidenceError && `${id('evidence')}-error`)}
          aria-invalid={evidenceError ? true : undefined}
          aria-required={planned ? undefined : 'true'}
          className="[overflow-wrap:anywhere]"
          id={id('evidence')}
          maxLength={RESPONSE_TEXT_MAX_LENGTH}
          onChange={(event) => onChange({ evidence: event.target.value })}
          value={control.evidence ?? ''}
        />
        <p className="text-xs text-muted-foreground" id={`${id('evidence')}-hint`}>What shows this control works, such as a report, a log or a review.</p>
        {evidenceError ? <p className="text-sm text-destructive" id={`${id('evidence')}-error`}>{evidenceError}</p> : null}
      </div>
      <Button
        aria-label={`Remove proposed mitigation control ${position} on ${riskNumber}`}
        className="justify-self-start max-md:min-h-11"
        onClick={onRemove}
        size="sm"
        type="button"
        variant="ghost"
      >
        Remove control
      </Button>
    </fieldset>
  );
}

/** §7.4: an unsubmitted draft after its round closed, read only, with U3's line; kept for another round. */
function ReadOnlyResponse({ response, risk, riskId }: { response: ResponseDraftState; risk: ResponseDraftRisk | undefined; riskId: string }) {
  if (!risk) return null;
  const line = (label: string, value: ReactNode) => <div className="grid gap-0.5"><dt className="micro-label text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{value}</dd></div>;
  return (
    <section aria-labelledby={`risk-${riskId}-your-response-heading`} className="grid gap-3 rounded-lg border border-border bg-surface-muted p-4" id={`risk-${riskId}-your-response`}>
      <h4 className="text-heading-sm text-foreground" id={`risk-${riskId}-your-response-heading`}>Your response</h4>
      <p className="text-sm text-foreground-secondary">Round {count(response.roundNumber ?? 1)} has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.</p>
      {/* UR-15: each control's label sits before its description list, which holds only its dt and dd groups. */}
      {risk.controls.map((control, index) => (
        <div className="grid gap-2 rounded-md border border-border bg-surface p-3" key={control.key}>
          <p className="text-sm font-medium">Proposed mitigation control {count(index + 1)}</p>
          <dl className="grid gap-2">
            {control.title ? line('Control title', control.title) : null}
            {line('Status', control.status)}
            {control.ownerId ? line('Control owner', response.nameOf(control.ownerId)) : null}
            {/* UR-24: the due date as a calendar date, as Responses show it (controlLine). */}
            {control.dueDate ? line('Due date', formatCalendarDate(control.dueDate)) : null}
            {control.description ? line('Description (optional)', control.description) : null}
            {control.evidence ? line('Evidence', control.evidence) : null}
          </dl>
        </div>
      ))}
      {risk.proposedOwner?.ownerId ? <dl className="grid gap-2">{line('Proposed risk owner', response.nameOf(risk.proposedOwner.ownerId))}{risk.proposedOwner.reason ? line('Reason', risk.proposedOwner.reason) : null}</dl> : null}
      {risk.comment?.trim() ? <dl className="grid gap-2">{line('Comment for the Security Analyst (optional)', risk.comment)}</dl> : null}
    </section>
  );
}

