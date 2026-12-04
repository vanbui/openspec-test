import { useState } from "react";
import { Alert, Badge, Box, Button, Dialog, Field, Flex, NumberInput, SingleSelect, SingleSelectOption, TextInput, Typography } from "@strapi/design-system";
import { Layouts, Page } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "../api";
import { canOffer } from "../decisions";
import { GENERATE, WEEKDAYS, centreText, failureText, isDocumentId, type Plan } from "./state";

/** Generate sessions (UI19-10): a weekly pattern inside the class's term, previewed first, created once. */
export default function TimetablePage() {
  const features = useLmsFeatures();
  const client = useLmsAdminApi();
  const [classId, setClassId] = useState(""), [weekday, setWeekday] = useState("6"), [startTime, setStartTime] = useState("09:00");
  const [duration, setDuration] = useState<number | undefined>(60), [campusId, setCampusId] = useState(""), [room, setRoom] = useState(""), [onlineLink, setOnlineLink] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null), [busy, setBusy] = useState(false), [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ variant: "success" | "danger"; text: string } | null>(null);
  if (!canOffer(features, GENERATE)) return null;
  const body = (preview: boolean) => ({ weekday: Number(weekday), startTime, durationMinutes: duration, ...(campusId.trim() ? { campusId: campusId.trim() } : {}),
    ...(room.trim() ? { room: room.trim() } : {}), ...(onlineLink.trim() ? { onlineLink: onlineLink.trim() } : {}), preview });
  const send = async (preview: boolean) => {
    setBusy(true); setMessage(null);
    try {
      const response = await client.post<{ data: Plan }>(`/lms/classes/${encodeURIComponent(classId.trim())}/sessions/generate`, body(preview));
      setPlan(response.data.data);
      if (!preview) setMessage({ variant: "success", text: `Created ${response.data.data.created} session${response.data.data.created === 1 ? "" : "s"} for ${response.data.data.className}.` });
    } catch (error) { setMessage({ variant: "danger", text: failureText(error) }); } finally { setBusy(false); setConfirming(false); }
  };
  const fresh = plan ? plan.dates.filter(date => !date.existing).length : 0;
  const ready = isDocumentId(classId) && !!duration && /^\d{2}:\d{2}$/.test(startTime) && (!!campusId.trim() || !!onlineLink.trim());
  return <Page.Main><Page.Title>LMS timetable</Page.Title>
    <Layouts.Header title="Generate sessions" subtitle="Create a class's dated sessions for its term from a weekly pattern. Times are centre time (Sydney)." />
    <Layouts.Content><Flex direction="column" alignItems="stretch" gap={5}>
      {message && <Alert variant={message.variant} title="Generate sessions" closeLabel="Dismiss" onClose={() => setMessage(null)}>{message.text}</Alert>}
      <Box padding={4} background="neutral0" hasRadius><Flex direction="column" alignItems="stretch" gap={4}>
        <Field.Root hint="The class's document ID, from LMS Class."><Field.Label>Class document ID</Field.Label>
          <TextInput disabled={busy} value={classId} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setClassId(event.target.value); setPlan(null); }} /><Field.Hint /></Field.Root>
        <Flex gap={3} wrap="wrap" alignItems="flex-end">
          <Field.Root><Field.Label>Weekday</Field.Label><SingleSelect disabled={busy} value={weekday} onChange={value => { setWeekday(String(value)); setPlan(null); }}>
            {WEEKDAYS.map((name, index) => <SingleSelectOption key={name} value={String(index + 1)}>{name}</SingleSelectOption>)}</SingleSelect></Field.Root>
          <Field.Root hint="24-hour, for example 16:30"><Field.Label>Start time</Field.Label>
            <TextInput disabled={busy} value={startTime} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setStartTime(event.target.value); setPlan(null); }} /><Field.Hint /></Field.Root>
          <Field.Root><Field.Label>Length (minutes)</Field.Label><NumberInput disabled={busy} value={duration} onValueChange={(value?: number) => { setDuration(value); setPlan(null); }} /></Field.Root>
        </Flex>
        <Flex gap={3} wrap="wrap" alignItems="flex-end">
          <Field.Root hint="The LMS Campus document ID; leave empty for an online class."><Field.Label>Campus document ID</Field.Label>
            <TextInput disabled={busy} value={campusId} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setCampusId(event.target.value); setPlan(null); }} /><Field.Hint /></Field.Root>
          <Field.Root><Field.Label>Room</Field.Label><TextInput disabled={busy} value={room} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setRoom(event.target.value); setPlan(null); }} /></Field.Root>
          <Field.Root hint="https:// only"><Field.Label>Online link</Field.Label>
            <TextInput disabled={busy} value={onlineLink} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setOnlineLink(event.target.value); setPlan(null); }} /><Field.Hint /></Field.Root>
        </Flex>
        <Flex gap={3}><Button disabled={busy || !ready} onClick={() => void send(true)}>Preview dates</Button>
          <Button variant="secondary" disabled={busy || !plan || fresh === 0} onClick={() => setConfirming(true)}>Create {fresh} session{fresh === 1 ? "" : "s"}</Button></Flex>
      </Flex></Box>
      {busy && <Typography role="status">Working…</Typography>}
      {plan && <Box padding={4} background="neutral0" hasRadius><Flex direction="column" alignItems="stretch" gap={2}>
        <Typography variant="delta">{plan.className}: {plan.dates.length} date{plan.dates.length === 1 ? "" : "s"} in the term</Typography>
        {plan.dates.map(date => <Flex key={date.startsAt} gap={2} justifyContent="space-between"><Typography>{centreText(date.startsAt)} to {centreText(date.endsAt).split(", ").pop()}</Typography>
          {date.existing && <Badge>Already scheduled</Badge>}</Flex>)}
      </Flex></Box>}
    </Flex></Layouts.Content>
    <Dialog.Root open={confirming} onOpenChange={open => { if (!open) setConfirming(false); }}><Dialog.Content>
      <Dialog.Header>Create sessions</Dialog.Header>
      <Dialog.Body><Typography>Create {fresh} session{fresh === 1 ? "" : "s"} for {plan?.className}? Students and Tutors of the class see them in their timetable.</Typography></Dialog.Body>
      <Dialog.Footer><Dialog.Cancel><Button variant="tertiary">Cancel</Button></Dialog.Cancel><Button disabled={busy} onClick={() => void send(false)}>Create sessions</Button></Dialog.Footer>
    </Dialog.Content></Dialog.Root>
  </Page.Main>;
}
