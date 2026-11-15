import { useState } from "react";
import { Button, Dialog, Flex, Typography } from "@strapi/design-system";
import { unstable_useDocument as useDocument, useNotification, useRBAC } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "./api";
import { APPROVE_ACTION, approvalMessage, approvalOutcome, canApprove, type ApprovalState } from "./decisions";

export type ApprovalPanelProps = { model: string; documentId?: string; document?: { enrolmentStatus?: unknown } };
export default function ApprovalPanel(props: ApprovalPanelProps) {
  const { allowedActions, isLoading } = useRBAC([{ action: APPROVE_ACTION, subject: null }]);
  const features = useLmsFeatures(props.model === "api::lms-enrolment.lms-enrolment" && !isLoading && allowedActions.canApprove === true);
  const api = useLmsAdminApi();
  const [state, setState] = useState<ApprovalState>("idle");
  const { toggleNotification } = useNotification();
  // The same query the Edit View reads (no locale params), so a refetch replaces the form's now-stale status and
  // provisioned user instead of leaving PENDING on screen after the server approved the lead.
  const entry = useDocument({ collectionType: "collection-types", model: props.model, documentId: props.documentId, params: {} },
    { skip: !props.documentId });
  if (!canApprove(props.model, props.documentId, props.document?.enrolmentStatus, features)) return null;
  const approve = async () => {
    setState("saving");
    let outcome: ApprovalState;
    try { const response = await api.post(`/lms/enrolments/${encodeURIComponent(props.documentId!)}/approve`, { data: {} }); outcome = approvalOutcome(response.status ?? 200); }
    catch (error) {
      const status = error && typeof error === "object" && "response" in error ? (error.response as { status?: number })?.status : undefined;
      outcome = approvalOutcome(status ?? 0);
    }
    setState(outcome);
    // Once approved the entry is no longer pending and this panel closes, so the confirmation is a notification.
    if (outcome === "success") toggleNotification({ type: "success", message: approvalMessage("success") });
    if (outcome !== "failure") entry.refetch();
  };
  const done = state === "saving" || state === "success" || state === "resolution";
  const tone = state === "success" ? "success600" : state === "resolution" || state === "failure" ? "danger600" : "neutral600";
  return <Flex tag="section" aria-label="Approve enrolment" direction="column" alignItems="stretch" gap={3} width="100%">
    <Typography role="status" variant="pi" textColor={tone}>{approvalMessage(state)}</Typography>
    <Dialog.Root open={state === "confirm"} onOpenChange={open => { if (!open) setState("idle"); }}>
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
          <Dialog.Action><Button fullWidth onClick={() => void approve()}>Confirm approval</Button></Dialog.Action>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  </Flex>;
}
