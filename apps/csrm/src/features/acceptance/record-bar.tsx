'use client';

import { Loader2Icon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { Button, buttonVariants } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { cn } from '@/lib/utils';

import { recordRiskDecisionsAction } from './acceptance-actions';
import {
  allowedActOf,
  buildDecisionItem,
  preparedCountLine,
  recordConfirmationFacts,
  recordedToast,
  YOUR_DECISIONS_HEADING_ID,
  type DecisionFormValues,
  type DecisionRisk,
} from './acceptance-domain';
import { RECORD_DECISIONS_EVENT, usePreparedDecisions, type PreparedDecisionsScope } from './use-prepared-decisions';

/*
 * The record bar and its governance confirmation (X-44; 17.1-UI-SPEC §7.2; D-34, D-63; T-17.1-57). From the first prepared
 * decision a bar fixed to the viewport foot, in the DataTable bulk bar's treatment, counts them and offers `Record
 * decisions`; `Ctrl`/`⌘` `Enter` from any decision field opens the same confirmation. The confirmation lists each risk's
 * choice, authority and review date, and recording sends the whole batch once with the round number the page shows
 * (recordRiskDecisionsAction). Loaded with next/dynamic (D-65), so zod-free. Strapi decides every item.
 */

export type RecordBarProps = PreparedDecisionsScope & {
  assessmentNumber: string;
  requestId: string;
  /** Every risk on the page the viewer may act on; the bar records the prepared ones. */
  risks: readonly DecisionRisk[];
};

type PreparedItem = { risk: DecisionRisk; act: NonNullable<ReturnType<typeof allowedActOf>>; values: DecisionFormValues };

/** The prepared decisions the bar would record, in the page's order. */
function preparedItems(risks: readonly DecisionRisk[], entries: ReturnType<typeof usePreparedDecisions>['entries']): PreparedItem[] {
  return risks.flatMap((risk) => {
    const act = allowedActOf(risk);
    const entry = entries[risk.documentId];
    return act && entry?.prepared ? [{ risk, act, values: entry.values }] : [];
  });
}

export function RecordBar(props: RecordBarProps) {
  const { assessmentId, ownerKey, risks, roundNumber } = props;
  const store = usePreparedDecisions({ assessmentId, ownerKey, roundNumber });
  const items = preparedItems(risks, store.entries);
  const [open, setOpen] = useState(false);
  const count = items.length;

  useEffect(() => {
    const onRequest = () => { if (count > 0) setOpen(true); };
    window.addEventListener(RECORD_DECISIONS_EVENT, onRequest);
    return () => window.removeEventListener(RECORD_DECISIONS_EVENT, onRequest);
  }, [count]);

  /* WCAG 2.4.11: while the bar shows, the page keeps room under its content, so the bar never hides a focused field. */
  useEffect(() => {
    if (count === 0) return undefined;
    const previous = document.body.style.paddingBottom;
    document.body.style.paddingBottom = '6rem';
    return () => { document.body.style.paddingBottom = previous; };
  }, [count]);

  if (count === 0 && !open) return null;
  return (
    <>
      {count > 0 ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface shadow-overlay motion-safe:animate-in motion-safe:slide-in-from-bottom motion-safe:duration-(--duration-slow) motion-safe:ease-out-expo motion-reduce:animate-in motion-reduce:fade-in"
          data-record-bar=""
        >
          <div className="mx-auto flex max-w-screen-xl flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between">
            <p aria-atomic="true" aria-live="polite" className="text-sm font-medium tabular-nums text-foreground">{preparedCountLine(count)}</p>
            <Button className="w-full min-h-11 md:w-auto md:min-h-9" onClick={() => setOpen(true)} type="button">Record decisions</Button>
          </div>
        </div>
      ) : null}
      <RecordDecisionsDialog {...props} items={items} onOpenChange={setOpen} onRecorded={(riskIds) => store.clear(riskIds)} open={open && count > 0} />
    </>
  );
}

/*
 * §7.2: the confirmation (640px; a full-screen sheet below 768px; it scrolls inside with twenty items). Recording waits for
 * the server; V4's refusal shows above the actions and the prepared input stays. No Undo: revisions replace (D-35).
 * V4's 404 pairs its sentence with `Go to My risk assessments` (17.1-PLAN-CHECK ruling 36).
 */
export function RecordDecisionsDialog({ assessmentId, assessmentNumber, items, onOpenChange, onRecorded, open, requestId, roundNumber }: RecordBarProps & {
  items: readonly PreparedItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRecorded: (riskIds: readonly string[]) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; gone: boolean } | null>(null);
  const recordedRef = useRef(false);
  const facts = recordConfirmationFacts({ assessmentNumber, items });

  async function confirm() {
    if (pending || items.length === 0) return;
    setRefusal(null);
    setPending(true);
    const result = await recordRiskDecisionsAction({
      assessmentId,
      requestId,
      roundNumber,
      items: items.map((item) => buildDecisionItem({ ...item, roundNumber })),
      riskNumbers: Object.fromEntries(items.map(({ risk }) => [risk.documentId, risk.riskNumber])),
      treatmentOwnerNames: Object.fromEntries(items.flatMap(({ risk, values }) => (values.choice === 'Treat' && values.treatmentOwner ? [[risk.documentId, values.treatmentOwner.displayName]] : []))),
    }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      setRefusal({ message: result?.message ?? 'We couldn’t record your decisions. They’re kept here. Try again.', gone: result?.status === 404 });
      return;
    }
    const recorded = items.length;
    recordedRef.current = true;
    onRecorded(items.map(({ risk }) => risk.documentId));
    onOpenChange(false);
    successToast(recordedToast(recorded));
    router.refresh();
  }

  return (
    <ResponseStageDialog
      actions={(
        <>
          <Button disabled={pending} onClick={() => onOpenChange(false)} type="button" variant="outline">Keep editing</Button>
          <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Recording…</> : facts.confirm}
          </Button>
        </>
      )}
      onCloseAutoFocus={(event) => {
        /* §7.2: once recorded, focus moves to the round panel's heading. */
        if (!recordedRef.current) return;
        recordedRef.current = false;
        const heading = document.getElementById(YOUR_DECISIONS_HEADING_ID);
        if (heading) {
          event.preventDefault();
          heading.focus();
        }
      }}
      onOpenChange={(next) => { if (!pending) onOpenChange(next); }}
      open={open}
      size="form"
      title={facts.title}
    >
      <ul className="grid min-w-0 gap-3 overflow-y-auto text-sm">
        {facts.items.map((item) => (
          <li className="grid min-w-0 gap-1 border-l-2 border-border pl-3" key={item.riskId}>
            <p className="font-medium text-foreground [overflow-wrap:anywhere]">{item.heading}</p>
            {item.lines.map((line) => <p className="text-foreground [overflow-wrap:anywhere]" key={line}>{line}</p>)}
            {item.replacesAt ? <p className="text-foreground">Replaces your decision from <LocalInstant style="date-time" value={item.replacesAt} />.</p> : null}
          </li>
        ))}
      </ul>
      <p className="text-sm text-foreground-secondary">{facts.closing}</p>
      {refusal ? <p className="text-sm text-destructive" role="alert">{refusal.message}</p> : null}
      {refusal?.gone ? <Link className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'justify-self-start max-md:min-h-11')} href="/app/assessments">Go to My risk assessments</Link> : null}
    </ResponseStageDialog>
  );
}
