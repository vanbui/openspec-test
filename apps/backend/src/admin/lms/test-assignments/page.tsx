/* Ported by intent from the EdBright Portal source (apps/backend/src/admin/pages/test-assignments/TestAssignmentsPage.tsx); retargeted to the lms-* model (Phase 8, D-20). */
import { useState } from "react";
import { Alert, Badge, Box, Button, Checkbox, Dialog, Field, Flex, SingleSelect, SingleSelectOption, TextInput, Typography } from "@strapi/design-system";
import { Layouts, Page } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "../api";
import { canOffer } from "../decisions";
import { requestFailure } from "../offline-exams/state";
import {
  canRevoke, canSend, confirmationText, deliveryStatus, formatDate, isDocumentId, listPath, recipient, type AssignmentList, type Filter, type PendingAction,
} from "./state";

const MANAGE = "admin::lms.test-assignment.manage", SEND = "admin::lms.exam-link.send";
const failureText = (error: unknown) => (error as { response?: { status?: number } })?.response?.status === 503
  ? "The exam link email could not be sent. Check the mail settings, then resend; resending replaces the earlier link."
  : requestFailure(error);

export default function TestAssignmentsPage() {
  const features = useLmsFeatures();
  const client = useLmsAdminApi();
  const [kind, setKind] = useState<Filter["kind"]>("test"), [documentId, setDocumentId] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null), [page, setPage] = useState(1), [list, setList] = useState<AssignmentList | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set()), [pending, setPending] = useState<PendingAction>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState<{ variant: "success" | "danger"; text: string } | null>(null);
  if (!canOffer(features, MANAGE)) return null;
  const maySend = canOffer(features, SEND);

  const load = async (next: Filter, nextPage = 1) => {
    const response = await client.get<AssignmentList>(listPath(next, nextPage));
    setFilter(next); setPage(nextPage); setList(response.data); setSelected(new Set());
  };
  const run = async (operation: () => Promise<void>) => {
    setBusy(true); setMessage(null);
    try { await operation(); } catch (error) { setMessage({ variant: "danger", text: failureText(error) }); } finally { setBusy(false); }
  };
  const execute = () => run(async () => {
    const action = pending; setPending(null);
    if (!action || !filter || !list) return;
    // Refresh whatever happened: a failed send may still have committed a new link and its bookkeeping (record: 503 after commit).
    try { await perform(action); } finally { await load(filter, action.kind === "assign" ? 1 : page).catch(() => undefined); }
  });
  const perform = async (action: Exclude<PendingAction, null>) => {
    if (!list) return;
    if (action.kind === "assign" && "test" in list.context) {
      await client.post("/lms/test-assignments", { data: { testDocumentId: list.context.test.documentId, studentDocumentIds: [...selected] } });
      setMessage({ variant: "success", text: `Assigned to ${action.count} Student${action.count === 1 ? "" : "s"}.` });
    } else if (action.kind === "send") {
      const result = (await client.post<{ data: { sendCount: number } }>(`/lms/test-assignments/${action.row.documentId}/exam-link`, {})).data.data;
      setMessage({ variant: "success", text: `Link sent to ${recipient(action.row.student)} (send ${result.sendCount}).` });
    } else if (action.kind === "revoke") {
      await client.post(`/lms/test-assignments/${action.row.documentId}/revoke`, {});
      setMessage({ variant: "success", text: `Assignment revoked for ${recipient(action.row.student)}.` });
    }
  };
  const candidates = list && "test" in list.context ? list.context.candidates : [];
  const dialog = pending ? confirmationText(pending) : null;

  return <Page.Main><Page.Title>LMS test assignments</Page.Title>
    <Layouts.Header title="LMS test assignments" subtitle="Assign online tests to Students and send their exam links" />
    <Layouts.Content><Flex direction="column" alignItems="stretch" gap={5}>
      {message && <Alert variant={message.variant} title="Test assignments" closeLabel="Dismiss" onClose={() => setMessage(null)}>{message.text}</Alert>}
      <Box padding={4} background="neutral0" hasRadius><Flex gap={3} alignItems="flex-end" wrap="wrap">
        <Field.Root><Field.Label>Show assignments for</Field.Label>
          <SingleSelect disabled={busy} value={kind} onChange={value => setKind(value as Filter["kind"])}>
            <SingleSelectOption value="test">A test</SingleSelectOption><SingleSelectOption value="student">A Student</SingleSelectOption>
          </SingleSelect></Field.Root>
        <Field.Root hint={kind === "test" ? "The online test's document ID, from LMS online tests." : "The Student's IdamBox User document ID."}>
          <Field.Label>{kind === "test" ? "Test document ID" : "Student document ID"}</Field.Label>
          <TextInput disabled={busy} value={documentId} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setDocumentId(event.target.value)} /><Field.Hint /></Field.Root>
        <Button disabled={busy || !isDocumentId(documentId)} onClick={() => void run(() => load({ kind, documentId: documentId.trim() }))}>Show assignments</Button>
      </Flex></Box>
      {busy && <Typography role="status">Working…</Typography>}
      {list && <Box padding={4} background="neutral0" hasRadius><Flex direction="column" alignItems="stretch" gap={3}>
        <Typography variant="delta">{"test" in list.context ? `${list.context.test.title} · ${list.context.test.target}` : recipient(list.context.student)}</Typography>
        <Typography textColor="neutral600">{list.pagination.total} assignment{list.pagination.total === 1 ? "" : "s"}. Sent dates and counts are kept by the server and are read-only.</Typography>
        {list.data.length === 0 && <Typography>No assignments yet.</Typography>}
        {list.data.map(row => <Box key={row.documentId} padding={3} borderColor="neutral200" hasRadius><Flex direction="column" alignItems="stretch" gap={2}>
          <Flex gap={2} wrap="wrap" justifyContent="space-between">
            <Typography fontWeight="bold">{"test" in list.context ? recipient(row.student) : `${row.test.title} · ${row.test.target}`}</Typography>
            <Badge>{deliveryStatus(row)}</Badge>
          </Flex>
          <Typography textColor="neutral600">Assigned {formatDate(row.assignedAt)} · Last sent {formatDate(row.sentAt)} · Sent {row.sendCount} time{row.sendCount === 1 ? "" : "s"}{row.revokedAt ? ` · Revoked ${formatDate(row.revokedAt)}` : ""}</Typography>
          <Flex gap={2} wrap="wrap">
            {maySend && <Button size="S" variant="secondary" disabled={busy || !canSend(row)} onClick={() => setPending({ kind: "send", row })}>{row.sendCount > 0 ? "Resend link" : "Send link"}</Button>}
            <Button size="S" variant="danger-light" disabled={busy || !canRevoke(row)} onClick={() => setPending({ kind: "revoke", row })}>Revoke</Button>
          </Flex>
        </Flex></Box>)}
        {(page > 1 || list.pagination.hasMore) && <Flex gap={3}>
          <Button variant="secondary" disabled={busy || page === 1} onClick={() => filter && void run(() => load(filter, page - 1))}>Previous</Button>
          <Typography>Page {page}</Typography>
          <Button variant="secondary" disabled={busy || !list.pagination.hasMore} onClick={() => filter && void run(() => load(filter, page + 1))}>Next</Button>
        </Flex>}
      </Flex></Box>}
      {list && "test" in list.context && <Box padding={4} background="neutral0" hasRadius><Flex direction="column" alignItems="stretch" gap={3}>
        <Typography variant="delta">Assign Students</Typography>
        {candidates.length === 0
          ? <Typography textColor="neutral600">{list.context.test.testType === "MODULE" ? "Every Student in this class is assigned, or this test cannot be assigned." : "No unassigned Student from an approved enrolment, or this test cannot be assigned."}</Typography>
          : candidates.map(person => <Checkbox key={person.documentId} disabled={busy} checked={selected.has(person.documentId)} onCheckedChange={checked => setSelected(current => {
            const next = new Set(current); if (checked === true) next.add(person.documentId); else next.delete(person.documentId); return next; })}>{recipient(person)}</Checkbox>)}
        <Flex><Button disabled={busy || selected.size === 0} onClick={() => setPending({ kind: "assign", count: selected.size })}>Assign selected</Button></Flex>
      </Flex></Box>}
    </Flex></Layouts.Content>
    <Dialog.Root open={!!pending} onOpenChange={open => { if (!open) setPending(null); }}><Dialog.Content>
      <Dialog.Header>{dialog?.title}</Dialog.Header>
      <Dialog.Body><Typography>{dialog?.body}</Typography></Dialog.Body>
      <Dialog.Footer><Dialog.Cancel><Button variant="tertiary">Cancel</Button></Dialog.Cancel>
        <Button variant={pending?.kind === "revoke" ? "danger" : "default"} disabled={busy} onClick={() => void execute()}>Confirm</Button></Dialog.Footer>
    </Dialog.Content></Dialog.Root>
  </Page.Main>;
}
