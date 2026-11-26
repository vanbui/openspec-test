'use client';

import { AlertCircle, LoaderCircle, Sparkles } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetClose, SheetContent } from '@/components/ui/sheet';
import { InstructionField, ShortcutHint } from '@/features/questionnaire-ai/instruction-field';
import { writeSessionDraft } from '@/lib/session-drafts/session-drafts';
import { startResidualReassessmentAction } from './risk-curation-actions';
import { residualRiskCount, type RiskProposalJob } from './risk-curation-domain';
import { riskAiStartRefusal } from './risk-curation-refusal-copy';

/*
 * Reassess residual risk (17-UI-SPEC §10.1; D-46, UI-D19; orchestrator amendment 2): the control on an eligible Risk's
 * card, named by the Risk, and the control in the `AI proposals` section for every eligible Risk, named by their count,
 * each opening 16 §4.1's form frame: a popover from 768px and a full-screen sheet with a title row and Close below. The
 * form holds the X-25 instruction and `Reassess` and `Keep as is`. An ineligible Risk reads one line in place of the
 * control. The whole module loads on demand from its two hosts (D-72), which offer it only on an editable assessment
 * with no round open, to an analyst who neither raised the request nor owns a risk on it; Strapi decides every start
 * again (17-14). The AI's output stays a proposal the analyst confirms or rejects.
 */

const HINT = 'Say what to weigh, for example “The file-signing control is planned for March”. The AI reads each risk, its ratings, its mitigation controls and the responses on it. It never changes the inherent rating.';
const INELIGIBLE_LINE = 'Add inherent ratings and a mitigation control to reassess this risk’s residual risk.';

const wideQuery = '(min-width: 768px)';
function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia?.(wideQuery);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}
/** From 768px; without matchMedia (a test environment) the page is wide, and the server renders the wide layout. */
function useIsWide(): boolean {
  return useSyncExternalStore(subscribeToWidth, () => window.matchMedia?.(wideQuery).matches ?? true, () => true);
}

type Shared = {
  assessmentId: string;
  ownerKey: string | null;
  /** The started job: the host follows it as Phase 16's proposal jobs are followed. */
  onStarted: (job: RiskProposalJob) => void;
  /** 18-15 (18-UI-SPEC §2.2): opened at once by the risk table's `More risk actions`, which hears when it closes. */
  defaultOpen?: boolean;
  onClose?: () => void;
  /** The open round, which U5's refusal names, when the page knows one (the hosts never offer the control then). */
  roundNumber?: number;
};

export type ResidualReassessmentFormProps =
  | (Shared & { scope: 'risk'; riskId: string; riskNumber: string; eligible: boolean })
  | (Shared & { scope: 'assessment'; eligibleCount: number });

const countOf = (count: number) => count.toLocaleString('en-AU');

export function ResidualReassessmentForm(props: ResidualReassessmentFormProps) {
  const wide = useIsWide();
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpenState] = useState(props.defaultOpen ?? false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    if (!next) props.onClose?.();
  };

  if (props.scope === 'risk' && !props.eligible) return <p className="text-xs text-foreground-secondary" data-print="hidden">{INELIGIBLE_LINE}</p>;
  if (props.scope === 'assessment' && props.eligibleCount <= 0) return null;

  const title = props.scope === 'risk' ? `Reassess residual risk: ${props.riskNumber}` : `Reassess residual risk for ${residualRiskCount(props.eligibleCount)}`;

  function closeAutoFocus(event: Event) {
    event.preventDefault();
    const control = trigger.current;
    if (control && (control.checkVisibility?.() ?? true)) control.focus();
  }

  function started(job: RiskProposalJob) {
    setOpen(false);
    props.onStarted(job);
  }

  const body = open ? <ResidualFormBody {...props} onCancel={() => setOpen(false)} onStarted={started} phone={!wide} titleId={titleId} /> : null;
  const triggerButton = props.scope === 'risk' ? (
    <Button aria-haspopup="dialog" aria-label={title} className="max-md:min-h-11" data-print="hidden" onClick={() => setOpen(true)} ref={trigger} size="sm" type="button" variant="outline">
      <Sparkles aria-hidden="true" />Reassess residual risk
    </Button>
  ) : (
    <Button aria-haspopup="dialog" aria-label={title} className="w-full max-md:min-h-11 md:w-fit" data-print="hidden" onClick={() => setOpen(true)} ref={trigger} type="button" variant="outline">
      <Sparkles aria-hidden="true" />Reassess residual risk
    </Button>
  );
  const caption = props.scope === 'assessment'
    ? <p className="text-xs text-foreground-secondary">{`For every risk with inherent ratings and a mitigation control (${countOf(props.eligibleCount)}).`}</p>
    : null;

  if (!wide) {
    return (
      <div className="grid gap-1" data-print="hidden">
        {triggerButton}
        {caption}
        <Sheet onOpenChange={setOpen} open={open}>
          <SheetContent aria-describedby={undefined} aria-labelledby={titleId} className="h-dvh max-h-dvh gap-0 border-0 bg-surface outline-none" data-residual-form="sheet" onCloseAutoFocus={closeAutoFocus} onOpenAutoFocus={(event) => event.preventDefault()} showCloseButton={false} side="bottom">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
              <SheetPrimitive.Title asChild><h2 className="min-w-0 text-heading-sm break-words text-foreground" id={titleId}>{title}</h2></SheetPrimitive.Title>
              <SheetClose asChild><Button className="h-11 shrink-0" type="button" variant="outline">Close</Button></SheetClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{body}</div>
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="grid gap-1" data-print="hidden">
      <Popover onOpenChange={setOpen} open={open}>
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
        <PopoverContent align="end" aria-labelledby={titleId} className="grid max-h-(--radix-popover-content-available-height) w-[min(480px,calc(100vw-2rem))] gap-3 overflow-y-auto border-border bg-surface text-foreground outline-none" collisionPadding={16} data-residual-form="popover" onCloseAutoFocus={closeAutoFocus} onOpenAutoFocus={(event) => event.preventDefault()} role="dialog">
          <h2 className="text-heading-sm text-foreground" id={titleId}>{title}</h2>
          {body}
        </PopoverContent>
      </Popover>
      {caption}
    </div>
  );
}

function ResidualFormBody(props: ResidualReassessmentFormProps & { onCancel: () => void; phone: boolean; titleId: string }) {
  const { assessmentId, onCancel, onStarted, ownerKey, phone, titleId } = props;
  const [instruction, setInstruction] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const recordId = props.scope === 'risk' ? props.riskId : assessmentId;
  const fieldId = `residual-instruction-${recordId}`;
  useEffect(() => { field.current?.focus(); }, []);

  async function submit() {
    if (pending) return;
    setFieldError(null);
    setFormError(null);
    setPending(true);
    try {
      const target = props.scope === 'risk' ? { riskIds: [props.riskId], riskNumber: props.riskNumber } : {};
      const result = await startResidualReassessmentAction({
        assessmentId,
        ...target,
        instruction,
        ...(props.roundNumber === undefined ? {} : { roundNumber: props.roundNumber }),
      });
      if (!result.ok) {
        if (result.kind === 'field') {
          setFieldError(result.message);
          field.current?.focus();
        } else setFormError(result.message);
        return;
      }
      if (ownerKey) writeSessionDraft('risk-residual-instruction', ownerKey, recordId, '');
      onStarted(result.data);
    } catch {
      setFormError(riskAiStartRefusal({}).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form aria-labelledby={titleId} className="grid gap-4" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <InstructionField draft={{ kind: 'risk-residual-instruction', recordId, ownerKey }} error={fieldError} fieldRef={field} hint={HINT} id={fieldId} onChange={setInstruction} onSubmitShortcut={() => void submit()} value={instruction} />
      {formError ? <p className="flex items-start gap-1.5 text-sm text-destructive" role="alert"><AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{formError}</p> : null}
      <div className={phone ? 'grid gap-2' : 'flex flex-wrap items-center gap-2'}>
        <Button aria-disabled={pending ? true : undefined} className={phone ? 'min-h-11 w-full' : undefined} size="sm" type="submit">
          {pending ? <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : null}{pending ? 'Asking the AI…' : 'Reassess'}
        </Button>
        <Button className={phone ? 'min-h-11 w-full' : undefined} onClick={onCancel} size="sm" type="button" variant="ghost">Keep as is</Button>
        {phone ? null : <ShortcutHint />}
      </div>
    </form>
  );
}
