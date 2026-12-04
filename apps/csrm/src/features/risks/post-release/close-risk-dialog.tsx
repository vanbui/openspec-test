'use client';

import { Loader2Icon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import {
  CLOSING_REASON_REQUIRED_FIELD,
  REOPENING_REASON_REQUIRED_FIELD,
  TREATMENT_REASON_TOO_LONG_FIELD,
  treatmentRefusal,
  type TreatmentRefusal,
} from '@/lib/api/treatment-refusal-copy';

import { closeRiskAction, reopenRiskAction, type RiskReviewActionResult } from '../risk-actions';

/*
 * Phase 20 (20-22; D-15; T-20-49; 20-UI-SPEC §7.2, §15 Y2): closing a released risk is a governance step, confirmed at the
 * form size (640px) with a required reason, and reopening one asks for a reason too. Both are composed from the same
 * shadcn AlertDialog primitives as ConfirmDialog, whose one size is the 480px confirm and whose reason field is generic.
 * A refusal keeps the typed reason and words Strapi's reason with family Y2; success toasts with no Undo, because the act
 * and its reason are recorded. Loaded on demand by the risk detail, so none of it is in the route's first load.
 */
const REASON_LIMIT = 500;

type Kind = 'close' | 'reopen';

const COPY: Readonly<Record<Kind, { title: (riskNumber: string) => string; field: string; required: string; confirm: string; pending: string; keep: string; toast: (riskNumber: string) => string }>> = {
  close: {
    title: (riskNumber) => `Close ${riskNumber}?`,
    field: 'Reason for closing',
    required: CLOSING_REASON_REQUIRED_FIELD,
    confirm: 'Close risk',
    pending: 'Closing…',
    keep: 'Keep open',
    toast: (riskNumber) => `${riskNumber} closed.`,
  },
  reopen: {
    title: (riskNumber) => `Reopen ${riskNumber}`,
    field: 'Reason for reopening',
    required: REOPENING_REASON_REQUIRED_FIELD,
    confirm: 'Reopen risk',
    pending: 'Reopen risk',
    keep: 'Keep closed',
    toast: (riskNumber) => `${riskNumber} reopened. Tracking resumes.`,
  },
};

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  riskId: string;
  riskNumber: string;
};

function ReasonDialog({ kind, onOpenChange, open, riskNumber, submit, children }: DialogProps & {
  kind: Kind;
  submit: (reason: string) => Promise<RiskReviewActionResult>;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const copy = COPY[kind];
  const ids = { field: useId(), error: useId() };
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setReason('');
      setFieldError(null);
      setRefusal(null);
    }
  }

  function check(): string | null {
    const trimmed = reason.trim();
    if (trimmed.length === 0) return copy.required;
    if (trimmed.length > REASON_LIMIT) return TREATMENT_REASON_TOO_LONG_FIELD;
    return null;
  }

  async function confirm() {
    if (pendingRef.current) return;
    const error = check();
    setFieldError(error);
    if (error) return;
    pendingRef.current = true;
    setPending(true);
    setRefusal(null);
    try {
      const result = await submit(reason.trim());
      if (!result.ok) {
        setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber }));
        return;
      }
      successToast(copy.toast(riskNumber));
      onOpenChange(false);
      router.refresh();
    } catch {
      setRefusal(treatmentRefusal({}, { riskNumber }));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <AlertDialog onOpenChange={(next) => { if (!pendingRef.current) onOpenChange(next); }} open={open}>
      <AlertDialogContent className="w-[min(640px,calc(100vw-32px))] max-w-none" {...(children ? {} : { 'aria-describedby': undefined })}>
        <AlertDialogHeader className="w-full">
          <AlertDialogTitle className="tabular-nums">{copy.title(riskNumber)}</AlertDialogTitle>
          {children}
          <div className="grid w-full gap-1.5 text-left">
            <Label htmlFor={ids.field}>{copy.field}</Label>
            <Textarea
              aria-describedby={fieldError ? ids.error : undefined}
              aria-invalid={fieldError ? true : undefined}
              id={ids.field}
              onChange={(event) => { setReason(event.target.value); if (fieldError) setFieldError(null); }}
              rows={4}
              value={reason}
            />
            {fieldError ? <p className="text-sm text-destructive" id={ids.error}>{fieldError}</p> : null}
          </div>
          {refusal ? (
            <Alert className="text-left" role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
              {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
              <AlertDescription>{refusal.body}</AlertDescription>
            </Alert>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter className="w-full">
          <AlertDialogCancel disabled={pending}>{copy.keep}</AlertDialogCancel>
          <Button disabled={pending} onClick={confirm} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />{copy.pending}</> : copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** §7.2: `Close {risk number}?`, what closing does and, when the treatment is not complete, that closing doesn't complete it. */
export function CloseRiskDialog({ incomplete, ...props }: DialogProps & { incomplete: boolean }) {
  return (
    <ReasonDialog {...props} kind="close" submit={(reason) => closeRiskAction({ riskId: props.riskId, reason, base: { closureDate: null } })}>
      <AlertDialogDescription>It leaves the open register and the exposure figures. Tracking, reminders and any decision review stop. You can reopen it with a reason.</AlertDialogDescription>
      {incomplete ? <p className="text-sm text-foreground">Its treatment isn’t complete. Closing doesn’t complete it.</p> : null}
    </ReasonDialog>
  );
}

/** §7.2: `Reopen {risk number}` with its reason; the base is the closure the analyst read. */
export function ReopenRiskDialog({ closureDate, ...props }: DialogProps & { closureDate: string }) {
  return <ReasonDialog {...props} kind="reopen" submit={(reason) => reopenRiskAction({ riskId: props.riskId, reason, base: { closureDate } })} />;
}
