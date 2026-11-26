import { useRef, useState } from "react";
import { Button, Dialog, Flex, Typography } from "@strapi/design-system";
import { unstable_useDocument as useDocument, useNotification, useRBAC } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "./api";
import { APPROVE_ACTION, approvalDialogState, approvalMessage, approvalOutcome, approvalSuccessMessage, canApprove, canResendPasswordSetup, failureMessage, failureStatus, parsePasswordSetup, resendMessage, type ApprovalState, type PasswordSetupOutcome } from "./decisions";

export type ApprovalPanelProps = { model: string; documentId?: string; document?: { enrolmentStatus?: unknown } };
export default function ApprovalPanel(props: ApprovalPanelProps) {
  const { allowedActions, isLoading } = useRBAC([{ action: APPROVE_ACTION, subject: null }]);
  const features = useLmsFeatures(props.model === "api::lms-enrolment.lms-enrolment" && !isLoading && allowedActions.canApprove === true);
  const api = useLmsAdminApi();
  const [state, setState] = useState<ApprovalState>("idle");
  const inFlight = useRef(false);
  const { toggleNotification } = useNotification();
  // The same query the Edit View reads (no locale params), so a refetch replaces the form's now-stale status and
  // provisioned user instead of leaving PENDING on screen after the server approved the lead.
  const entry = useDocument({ collectionType: "collection-types", model: props.model, documentId: props.documentId, params: {} },
    { skip: !props.documentId });
  const [resend, setResend] = useState<{ busy: boolean; text?: string; tone?: "success600" | "danger600" | "neutral600" }>({ busy: false });
  const resendInFlight = useRef(false);
  if (canResendPasswordSetup(props.model, props.documentId, props.document?.enrolmentStatus, features)) {
    const send = async () => {
      if (resendInFlight.current) return;
      resendInFlight.current = true;
      setResend({ busy: true });
      try {
        const response = await api.post(`/lms/enrolments/${encodeURIComponent(props.documentId!)}/password-setup`, { data: {} });
        const outcome: PasswordSetupOutcome = parsePasswordSetup(response.data) ?? "failed";
        setResend({ busy: false, text: resendMessage(outcome), tone: outcome === "sent" ? "success600" : outcome === "failed" ? "danger600" : "neutral600" });
      } catch (error) {
        setResend({ busy: false, tone: "danger600", text: failureStatus(error) === 409 ? failureMessage(error) ?? resendMessage("failed") : resendMessage("failed") });
      } finally { resendInFlight.current = false; }
    };
    return <Flex tag="section" aria-label="Password setup email" direction="column" alignItems="stretch" gap={3} width="100%">
      <Typography role="status" variant="pi" textColor={resend.tone ?? "neutral600"}>{resend.text ?? "Enrolment approved. Resend the password setup email if the learner did not receive it."}</Typography>
      <Button fullWidth variant="secondary" disabled={resend.busy} loading={resend.busy} onClick={() => void send()}>Resend password email</Button>
    </Flex>;
  }
  if (!canApprove(props.model, props.documentId, props.document?.enrolmentStatus, features)) return null;
  const approve = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setState("saving");
    let outcome: ApprovalState;
    let passwordSetup: PasswordSetupOutcome | undefined;
    try {
      const response = await api.post(`/lms/enrolments/${encodeURIComponent(props.documentId!)}/approve`, { data: {} });
      outcome = approvalOutcome(response.status ?? 200); passwordSetup = parsePasswordSetup(response.data);
    }
    catch (error) { outcome = approvalOutcome(failureStatus(error) ?? 0); }
    finally { inFlight.current = false; }
    setState(outcome);
    // Once approved the entry is no longer pending and this panel closes, so the confirmation is a notification.
    if (outcome === "success") toggleNotification({ type: passwordSetup === "failed" ? "warning" : "success", message: approvalSuccessMessage(passwordSetup) });
    if (outcome !== "failure") entry.refetch();
  };
  const done = state === "saving" || state === "success" || state === "resolution";
  const tone = state === "success" ? "success600" : state === "resolution" || state === "failure" ? "danger600" : "neutral600";
  return <Flex tag="section" aria-label="Approve enrolment" direction="column" alignItems="stretch" gap={3} width="100%">
    <Typography role="status" variant="pi" textColor={tone}>{approvalMessage(state)}</Typography>
    <Dialog.Root open={state === "confirm"} onOpenChange={open => setState(current => approvalDialogState(current, open))}>
      <Button fullWidth disabled={done} loading={state === "saving"} onClick={() => setState("confirm")}>
        {state === "saving" ? "Approving…" : "Approve enrolment"}
      </Button>
      <Dialog.Content>
        <Dialog.Header>Confirm enrolment approval</Dialog.Header>
        <Dialog.Body>
          <Typography>Approve this enrolment? This provisions the learner identity and grants Student access.</Typography>
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Cancel><Button fullWidth variant="tertiary">Cancel</Button></Dialog.Cancel>
          <Button fullWidth disabled={state === "saving"} loading={state === "saving"} onClick={() => void approve()}>Confirm approval</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  </Flex>;
}
