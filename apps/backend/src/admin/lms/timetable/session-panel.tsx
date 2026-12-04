import { useState } from "react";
import { Button, Dialog, Field, Flex, TextInput, Typography } from "@strapi/design-system";
import { unstable_useDocument as useDocument, useNotification } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "../api";
import { canOffer } from "../decisions";
import { CHANGE, centreInstant, failureText } from "./state";

export type SessionPanelProps = { model: string; documentId?: string; document?: { status?: unknown } };
type Kind = "cancel" | "move" | "make-up";
const TITLES: Record<Kind, string> = { cancel: "Cancel session", move: "Move session", "make-up": "Book make-up" };

/** Session changes (UI19-10): each change needs a note for the class and is confirmed; plain edits of times and status are refused by the server. */
export default function SessionPanel(props: SessionPanelProps) {
  const features = useLmsFeatures(props.model === "api::lms-session.lms-session" && !!props.documentId);
  const api = useLmsAdminApi();
  const { toggleNotification } = useNotification();
  const entry = useDocument({ collectionType: "collection-types", model: props.model, documentId: props.documentId, params: {} }, { skip: !props.documentId });
  const [kind, setKind] = useState<Kind | null>(null), [note, setNote] = useState(""), [start, setStart] = useState(""), [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (!canOffer(features, CHANGE) || !props.documentId) return null;
  const scheduled = props.document?.status === "SCHEDULED";
  const submit = async () => {
    if (!kind) return;
    const startsAt = kind === "cancel" ? null : centreInstant(start), endsAt = kind === "cancel" ? null : centreInstant(end);
    if (kind !== "cancel" && (!startsAt || !endsAt)) { setError("Give the new start and end."); return; }
    setBusy(true); setError("");
    try {
      await api.post(`/lms/sessions/${encodeURIComponent(props.documentId!)}/${kind}`, { changeNote: note, ...(kind === "cancel" ? {} : { startsAt, endsAt }) });
      toggleNotification({ type: "success", message: kind === "cancel" ? "Session cancelled." : kind === "move" ? "Session moved." : "Make-up booked." });
      setKind(null); setNote(""); setStart(""); setEnd(""); entry.refetch();
    } catch (failure) { setError(failureText(failure)); } finally { setBusy(false); }
  };
  return <Flex tag="section" aria-label="Session changes" direction="column" alignItems="stretch" gap={3} width="100%">
    <Typography variant="pi" textColor="neutral600">Changes show in the class's timetable with your note. Times are centre time (Sydney).</Typography>
    <Button fullWidth variant="danger-light" disabled={!scheduled} onClick={() => setKind("cancel")}>Cancel session</Button>
    <Button fullWidth variant="secondary" disabled={!scheduled} onClick={() => setKind("move")}>Move session</Button>
    <Button fullWidth variant="secondary" onClick={() => setKind("make-up")}>Book make-up</Button>
    <Dialog.Root open={kind !== null} onOpenChange={open => { if (!open) setKind(null); }}><Dialog.Content>
      <Dialog.Header>{kind ? TITLES[kind] : ""}</Dialog.Header>
      <Dialog.Body><Flex direction="column" alignItems="stretch" gap={3} width="100%">
        {kind !== "cancel" && <>
          <Field.Root><Field.Label>New start</Field.Label><TextInput type="datetime-local" value={start} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setStart(event.target.value)} /></Field.Root>
          <Field.Root><Field.Label>New end</Field.Label><TextInput type="datetime-local" value={end} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setEnd(event.target.value)} /></Field.Root>
        </>}
        <Field.Root required hint="Shown to the class, 200 characters at most."><Field.Label>Note for the class</Field.Label>
          <TextInput value={note} maxLength={200} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setNote(event.target.value)} /><Field.Hint /></Field.Root>
        {error && <Typography role="alert" textColor="danger600">{error}</Typography>}
      </Flex></Dialog.Body>
      <Dialog.Footer><Dialog.Cancel><Button variant="tertiary">Keep the session</Button></Dialog.Cancel>
        <Button disabled={busy || !note.trim()} loading={busy} variant={kind === "cancel" ? "danger" : "default"} onClick={() => void submit()}>{kind ? TITLES[kind] : ""}</Button></Dialog.Footer>
    </Dialog.Content></Dialog.Root>
  </Flex>;
}
