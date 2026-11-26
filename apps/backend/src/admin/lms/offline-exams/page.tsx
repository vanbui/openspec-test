/* Ported by intent from the EdBright Portal source (apps/backend/src/admin/pages/offline-exam-import/OfflineExamImportPanel.tsx and SheetReviewCard.tsx); retargeted to the lms-* model (Phase 8, D-20). */
import { useState } from "react";
import { Alert, Badge, Box, Button, Checkbox, Dialog, Field, Flex, SingleSelect, SingleSelectOption, TextInput, Typography } from "@strapi/design-system";
import { Layouts, Page } from "@strapi/strapi/admin";
import { useLmsAdminApi, useLmsFeatures } from "../api";
import { canOffer } from "../decisions";
import type { ConfirmResult, RecognitionBatch } from "../../../lms/omr/types";
import {
  OPTION_LETTERS, acknowledge, confirmBody, duplicateStudents, initialSheets, isAcknowledged, requestFailure, sheetProblems, toggleOption,
  type AssignmentState, type SheetReview, localCalendarDate,
} from "./state";

const IMPORT = "admin::lms.offline-exam.import";
const today = () => localCalendarDate(new Date());

export default function OfflineExamsPage() {
  const features = useLmsFeatures();
  const client = useLmsAdminApi();
  const [testId, setTestId] = useState(""), [state, setState] = useState<AssignmentState | null>(null);
  const [batch, setBatch] = useState<RecognitionBatch | null>(null), [unavailable, setUnavailable] = useState(false);
  const [sheets, setSheets] = useState<SheetReview[]>([]), [examDate, setExamDate] = useState(today());
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [result, setResult] = useState<ConfirmResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (!canOffer(features, IMPORT)) return null;

  const run = async (operation: () => Promise<void>) => { setBusy(true); setMessage(""); try { await operation(); } catch (error) { setMessage(requestFailure(error)); } finally { setBusy(false); } };
  const loadState = async (id: string) => (await client.get<{ data: AssignmentState }>(`/lms/offline-exams/assignment-state?testDocumentId=${encodeURIComponent(id)}`)).data.data;
  const load = () => run(async () => { setBatch(null); setSheets([]); setResult(null); setState(await loadState(testId.trim())); });
  const upload = (file: File) => run(async () => {
    if (!state) return;
    if (file.size > 50 * 1024 * 1024) { setMessage("The PDF exceeds 50 MiB."); return; }
    const body = new FormData(); body.append("testDocumentId", state.target.documentId); body.append("file", file);
    const data = (await client.post<{ data: { unavailable: boolean; batch: RecognitionBatch } }>("/lms/offline-exams/recognize", body)).data.data;
    setBatch(data.batch); setUnavailable(data.unavailable); setSheets(initialSheets(data.batch)); setResult(null);
  });
  const update = (index: number, change: (sheet: SheetReview) => SheetReview) => setSheets(current => current.map((sheet, n) => n === index ? change(sheet) : sheet));
  const duplicates = duplicateStudents(sheets);
  const problems = state ? sheets.map(sheet => [...sheetProblems(sheet, state), ...(sheet.include && duplicates.has(sheet.studentNumber) ? ["This Student is on more than one sheet."] : [])]) : [];
  const included = sheets.filter(sheet => sheet.include).length;
  const ready = !!batch && included > 0 && problems.every(list => list.length === 0) && /^\d{4}-\d{2}-\d{2}$/.test(examDate);
  const submit = () => run(async () => {
    if (!batch || !state) return;
    setConfirming(false);
    const data = (await client.post<{ data: ConfirmResult }>("/lms/offline-exams/confirm", confirmBody(batch, examDate, sheets, state.questions))).data.data;
    setResult(data); setBatch(null); setSheets([]); setState(await loadState(state.target.documentId));
  });
  const eligible = state?.roster.filter(entry => entry.studentNumber !== null) ?? [];

  return <Page.Main><Page.Title>LMS offline exams</Page.Title>
    <Layouts.Header title="LMS offline exams" subtitle="Import scanned answer sheets, review each one, and record paper results" />
    <Layouts.Content><Flex direction="column" alignItems="stretch" gap={5}>
      {message && <Alert variant="danger" title="Offline exam import" closeLabel="Dismiss" onClose={() => setMessage("")}>{message}</Alert>}
      {result && <Alert variant="success" title="Paper results recorded" closeLabel="Dismiss" onClose={() => setResult(null)}>
        {result.submittedCount} recorded{result.correctedExistingOmrCount ? `, ${result.correctedExistingOmrCount} of them corrections to an earlier paper result` : ""}{result.excludedPages.length ? `. Excluded sheets: ${result.excludedPages.map(page => page + 1).join(", ")}` : ""}.
      </Alert>}
      <Box padding={4} background="neutral0" hasRadius><Flex gap={3} alignItems="flex-end" wrap="wrap">
        <Field.Root hint="The offline module test, from LMS online tests. Its answer key must be confirmed."><Field.Label>Test document ID</Field.Label>
          <TextInput disabled={busy} value={testId} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setTestId(event.target.value)} /><Field.Hint /></Field.Root>
        <Button disabled={busy || !/^[a-z0-9]{24}$/.test(testId.trim())} onClick={() => void load()}>Load test</Button>
      </Flex></Box>
      {busy && <Typography role="status">Working…</Typography>}
      {state && <Box padding={4} background="neutral0" hasRadius><Flex direction="column" alignItems="stretch" gap={3}>
        <Typography variant="delta">{state.target.title}</Typography>
        <Typography>{state.target.classLabel} · {state.target.questionCount} questions · {state.target.existingSubmissionCount === 1 ? "1 Student already has an attempt" : `${state.target.existingSubmissionCount} Students already have an attempt`}</Typography>
        {eligible.length < state.roster.length && <Typography textColor="neutral600">{state.roster.length - eligible.length} Students in this class have no eight-digit student number and cannot be matched to a paper sheet.</Typography>}
        <Field.Root hint="One PDF, up to 50 MiB and ten sheets. Nothing is saved until you confirm."><Field.Label>Scanned answer sheets (PDF)</Field.Label>
          <input aria-label="Scanned answer sheets (PDF)" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => {
            const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file);
          }} /><Field.Hint /></Field.Root>
      </Flex></Box>}
      {batch && unavailable && <Alert variant="default" title="Automatic recognition is unavailable" closeLabel="Dismiss">
        No configured provider can read sheet images. Enter each sheet by hand from the paper: choose the Student and mark their answers.
      </Alert>}
      {batch && state && sheets.map((sheet, index) => <Box key={sheet.pageIndex} padding={4} background="neutral0" hasRadius borderColor={problems[index].length ? "warning200" : "success200"}>
        <Flex direction="column" alignItems="stretch" gap={3}>
          <Flex gap={2} wrap="wrap"><Typography variant="delta">Sheet {sheet.pageIndex + 1}</Typography>
            <Badge>{!sheet.include ? "Excluded" : problems[index].length ? "Needs review" : "Ready"}</Badge></Flex>
          <Checkbox disabled={busy} checked={sheet.include} onCheckedChange={checked => update(index, current => ({ ...current, include: checked === true }))}>Include sheet {sheet.pageIndex + 1}</Checkbox>
          {!sheet.include && <Field.Root><Field.Label>Reason for excluding sheet {sheet.pageIndex + 1}</Field.Label>
            <TextInput disabled={busy} value={sheet.excludeReason} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update(index, current => ({ ...current, excludeReason: event.target.value }))} /></Field.Root>}
          {sheet.include && <>
            <Field.Root><Field.Label>Student on sheet {sheet.pageIndex + 1}</Field.Label>
              <SingleSelect disabled={busy} placeholder="Choose a Student" value={sheet.studentNumber || undefined} onChange={value => update(index, current => ({ ...current, studentNumber: String(value), idVerified: false }))}>
                {eligible.map(entry => <SingleSelectOption key={entry.documentId} value={entry.studentNumber!}>{`${entry.displayName} · ${entry.studentNumber}${entry.attempt !== "NONE" ? ` · ${entry.attempt === "OMR" ? "paper result recorded" : "online attempt"}` : ""}`}</SingleSelectOption>)}
              </SingleSelect></Field.Root>
            <Checkbox disabled={busy} checked={sheet.idVerified} onCheckedChange={checked => update(index, current => ({ ...current, idVerified: checked === true }))}>I checked this Student against the paper sheet</Checkbox>
            <Box tag="fieldset" padding={0} style={{ border: 0 }}><Typography tag="legend" variant="sigma">Answers on sheet {sheet.pageIndex + 1}</Typography>
              <Flex direction="column" alignItems="stretch" gap={1}>
                {state.questions.map(question => <Flex key={question.order} gap={2} wrap="wrap" role="group" aria-label={`Question ${question.order}, ${question.questionType === "single" ? "one answer" : "one or more answers"}`}>
                  <Typography style={{ minWidth: "6rem" }}>Question {question.order}</Typography>
                  {OPTION_LETTERS.slice(0, question.optionCount).map((letter, option) => {
                    const selected = (sheet.selections[String(question.order)] ?? []).includes(option);
                    return <Button key={letter} size="S" variant={selected ? "default" : "tertiary"} aria-pressed={selected} disabled={busy}
                      aria-label={`Question ${question.order} option ${letter}${selected ? ", marked" : ""}`} onClick={() => update(index, current => toggleOption(current, question, option))}>{letter}</Button>;
                  })}
                </Flex>)}
              </Flex></Box>
            {state.questions.every(question => (sheet.selections[String(question.order)] ?? []).length === 0) && <Checkbox disabled={busy} checked={sheet.blankAnswersAcknowledged}
              onCheckedChange={checked => update(index, current => ({ ...current, blankAnswersAcknowledged: checked === true }))}>This sheet has no answers, and I want to record it</Checkbox>}
            {sheet.flags.map(flag => <Checkbox key={`${flag.code}:${flag.question ?? ""}`} disabled={busy} checked={isAcknowledged(sheet, flag)}
              onCheckedChange={checked => update(index, current => acknowledge(current, flag, checked === true))}>{`${flag.severity === "red" ? "Check required" : "Note"}: ${flag.message}`}</Checkbox>)}
          </>}
          {problems[index].length > 0 && <Box tag="ul" paddingLeft={4}>{problems[index].map(problem => <li key={problem}><Typography textColor="warning700">{problem}</Typography></li>)}</Box>}
        </Flex></Box>)}
      {batch && <Box padding={4} background="neutral0" hasRadius><Flex gap={3} alignItems="flex-end" wrap="wrap">
        <Field.Root><Field.Label>Exam date</Field.Label><TextInput type="date" disabled={busy} value={examDate} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setExamDate(event.target.value)} /></Field.Root>
        <Button disabled={busy || !ready} onClick={() => setConfirming(true)}>Review and confirm</Button>
        {!ready && <Typography textColor="neutral600">Resolve every sheet marked Needs review, or exclude it with a reason.</Typography>}
      </Flex></Box>}
      {state && !batch && !result && <Typography textColor="neutral600">Upload the scanned sheets to start the review.</Typography>}
    </Flex></Layouts.Content>
    <Dialog.Root open={confirming} onOpenChange={open => { if (!open) setConfirming(false); }}><Dialog.Content><Dialog.Header>Record these paper results?</Dialog.Header>
      <Dialog.Body><Typography>{`Record ${included} sheet${included === 1 ? "" : "s"} for ${examDate}. Each is graded against the confirmed answer key. A Student who already has a paper result is corrected in place.`}</Typography></Dialog.Body>
      <Dialog.Footer><Dialog.Cancel><Button variant="tertiary">Cancel</Button></Dialog.Cancel><Button disabled={busy} onClick={() => void submit()}>Confirm</Button></Dialog.Footer></Dialog.Content></Dialog.Root>
  </Page.Main>;
}
