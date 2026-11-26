import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, Field, Flex, NumberInput, SingleSelect, SingleSelectOption, TextInput, Typography } from "@strapi/design-system";
import { Layouts, Page } from "@strapi/strapi/admin";
import { useLmsFeatures } from "../api";
import { canOffer } from "../decisions";
import MathInput from "../math-input";
import { useAuthoringApi, type List, type Stats, type Imported } from "./api";
import { allQuestions, blankQuestion, blankTest, reconcilePreview, requestFailure, saveProblem, withContiguousOrder } from "./state";
import { QuestionEditor } from "./question";
import type { AuthoringTestInput, LoadedTestOutput } from "../../../lms/authoring/types";
export default function AuthoringPage() {
  const features = useLmsFeatures();
  const canAuthor = canOffer(features, "admin::lms.online-test.author");
  const canImport = canOffer(features, "admin::lms.online-test.import");
  const api = useAuthoringApi();
  const apiRef = useRef(api); apiRef.current = api;
  const [list, setList] = useState<List | null>(null), [page, setPage] = useState(1);
  const [draft, setDraft] = useState<AuthoringTestInput | null>(null), [stored, setStored] = useState<LoadedTestOutput | null>(null);
  const [imported, setImported] = useState<Imported | null>(null), [original, setOriginal] = useState<AuthoringTestInput | null>(null);
  const [reviewed, setReviewed] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState<number | null>(null), [message, setMessage] = useState("");
  const [stats, setStats] = useState<Stats | null>(null), [confirm, setConfirm] = useState<"save" | "delete" | "reset" | null>(null);
  const [dirty, setDirty] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    let current = true;
    if (canAuthor) void apiRef.current.list(page).then(value => { if (current) setList(value); }, error => { if (current) setMessage(requestFailure(error)); });
    return () => { current = false; };
  }, [canAuthor, page]);
  useEffect(() => {
    if (!dirty) return;
    const before = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", before); return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);
  if (!canAuthor) return null;
  const disabled = busy || stored?.hasSubmissions === true;
  const edit = (value: AuthoringTestInput) => { setDraft(value); setDirty(true); setReviewed(new Set()); };
  const reshape = (value: AuthoringTestInput) => edit(withContiguousOrder(value));
  const nextOrder = () => Math.max(0, ...allQuestions(draft!).map(q => q.order)) + 1;
  const resetView = (value: AuthoringTestInput | null, saved: LoadedTestOutput | null = null) => {
    generation.current++; setDraft(value); setStored(saved); setStats(null); setImported(null); setOriginal(null); setReviewed(new Set()); setDirty(false); setMessage("");
  };
  const mayLeave = () => !dirty || window.confirm("Discard the current unsaved draft?");
  const run = async (operation: () => Promise<void>) => { setBusy(true); setMessage(""); try { await operation(); } catch (error) { setMessage(requestFailure(error)); } finally { setBusy(false); } };
  const refresh = async () => setList(await api.list(page));
  const preview = draft ? reconcilePreview(stored, draft) : null;
  const save = async () => {
    if (!draft) return;
    const problem = saveProblem(draft, reviewed, !!imported);
    if (problem) { setMessage(problem); return; }
    setConfirm("save");
  };
  const execute = async () => {
    const action = confirm; setConfirm(null);
    await run(async () => {
      if (action === "delete" && stored) { await api.remove(stored.documentId); resetView(null); }
      if (action === "save" && draft) { const value = await api.save(draft, stored?.documentId); setStored(value); setDraft(value); setDirty(false); }
      if (action === "reset" && original) {
        setDraft({ ...structuredClone(original), type: draft?.type, moduleDocumentId: draft?.moduleDocumentId, subjectLevelDocumentId: draft?.subjectLevelDocumentId });
        setDirty(true);
        setReviewed(new Set());
      }
      await refresh();
    });
  };
  return <Page.Main><Page.Title>LMS online tests</Page.Title><Layouts.Header title="LMS online tests" subtitle="Author tests and review DOCX imports before saving" />
    <Layouts.Content><Flex direction="column" alignItems="stretch" gap={5}>
      {message && <Alert variant="warning" title="Authoring" closeLabel="Dismiss" onClose={() => setMessage("")}>{message}</Alert>}
      <Flex gap={3} wrap="wrap"><Button disabled={busy} onClick={() => { if (mayLeave()) resetView(blankTest()); }}>New test</Button><Button variant="secondary" disabled={busy} onClick={() => void run(refresh)}>Refresh list</Button></Flex>
      {list && <Box padding={4} background="neutral0" hasRadius><Typography variant="delta">Tests ({list.pagination.total})</Typography>
        {list.data.map(test => <Flex key={test.documentId} justifyContent="space-between" gap={3} padding={2} wrap="wrap"><Typography>{test.title} · {test.questionCount} questions {test.hasSubmissions ? "· Definition locked" : ""}</Typography><Button variant="tertiary" disabled={busy} onClick={() => { if (mayLeave()) void run(async () => { const value = await api.load(test.documentId); resetView(value, value); }); }}>Open {test.title}</Button></Flex>)}
        <Flex gap={3}><Button disabled={busy || page === 1} variant="secondary" onClick={() => setPage(page - 1)}>Previous</Button><Typography>Page {page}</Typography><Button disabled={busy || !list.pagination.hasMore} variant="secondary" onClick={() => setPage(page + 1)}>Next</Button></Flex>
      </Box>}
      {canImport && <Box padding={4} background="neutral0" hasRadius><Field.Root hint="Nothing is saved until you review every question and save. Images and unresolved equations require manual review."><Field.Label>Import DOCX (up to 20 MiB)</Field.Label><Field.Hint /><input aria-label="Import DOCX" type="file" accept=".docx" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (!file || !mayLeave()) return;
        if (file.size > 20 * 1024 * 1024) { setMessage("DOCX exceeds 20 MiB."); return; }
        const current = ++generation.current;
        void run(async () => { setProgress(0); try { const result = await api.import(file, setProgress); if (current !== generation.current) return;
          setStored(null); setDraft(result.payload); setOriginal(structuredClone(result.payload)); setImported(result); setStats(null); setReviewed(new Set()); setDirty(true);
        } finally { setProgress(null); } });
      }} /></Field.Root>{progress !== null && <Typography role="status">{progress < 100 ? "Uploading and preparing the review…" : "Parsing and preparing the review…"}</Typography>}</Box>}
      {imported && <Box padding={4} background="neutral0" hasRadius><Typography variant="delta">Import review</Typography><Typography>{imported.report.questions} questions · {imported.report.passages} passages · {imported.report.formulas.unresolved} unresolved equations · {imported.unresolvedImages} images requiring replacement</Typography>
        {imported.images.map(image => <Typography key={image.id} tag="p">Image {image.id}: {image.partName} ({image.byteSize} bytes). Upload the original image in Media Library, link its media ID below and replace the matching placeholder.</Typography>)}
        {imported.review.map(q => <Typography key={q.order} tag="p">Question {q.order}: {q.missingCorrectAnswer ? "correct answer needs review" : `answer marker: ${q.answerMarking ?? "explicit"}`} {q.knowledgePointNames.length > 0 ? `· Knowledge point labels to map: ${q.knowledgePointNames.join(", ")}` : ""}</Typography>)}
        {imported.unavailable && <Typography>Optional enrichment is unavailable. You can review and edit the parsed draft.</Typography>}
        {imported.warnings.map((warning, index) => <Typography key={index} tag="p">{warning.message}</Typography>)}
        {imported.suggestions?.suggestions.map(s => <Box key={s.order} padding={2}><Typography>Question {s.order}: {s.explanation}</Typography><Button disabled={disabled} variant="tertiary" onClick={() => { if (!draft) return; const update = (q: AuthoringTestInput["questions"][number]) => q.order === s.order ? { ...q, explanation: s.explanation } : q; edit({ ...draft, questions: draft.questions.map(update), passages: draft.passages.map(p => ({ ...p, questions: p.questions.map(update) })) }); }}>Use explanation for question {s.order}</Button></Box>)}
      </Box>}
      {draft && <Flex direction="column" alignItems="stretch" gap={4}>
        {stored?.hasSubmissions && <Typography role="status">This test has attempts. Its definition is read-only.</Typography>}
        <Field.Root><Field.Label>Title</Field.Label><TextInput disabled={disabled} value={draft.title} onChange={(e: React.ChangeEvent<HTMLInputElement>) => edit({ ...draft, title: e.target.value })} /></Field.Root>
        <Field.Root><Field.Label>Duration in minutes (blank is untimed)</Field.Label><NumberInput disabled={disabled} min={1} value={draft.durationSeconds == null ? undefined : draft.durationSeconds / 60} onValueChange={value => edit({ ...draft, durationSeconds: value == null ? null : value * 60 })} /></Field.Root>
        <Field.Root hint="Choose before adding questions; it cannot change afterwards."><Field.Label>Delivery</Field.Label><SingleSelect disabled={disabled || allQuestions(draft).length > 0} value={draft.deliveryMode ?? "online"} onChange={value => reshape({ ...draft, deliveryMode: value as "online" | "offline" })}><SingleSelectOption value="online">Online</SingleSelectOption><SingleSelectOption value="offline">Offline (paper)</SingleSelectOption></SingleSelect><Field.Hint /></Field.Root>
        <Field.Root><Field.Label>Test target</Field.Label><SingleSelect disabled={disabled || !!stored} value={draft.type ?? "module"} onChange={value => edit({ ...draft, type: value as "module" | "entrance", moduleDocumentId: null, subjectLevelDocumentId: null })}><SingleSelectOption value="module">Module</SingleSelectOption><SingleSelectOption value="entrance">Entrance</SingleSelectOption></SingleSelect></Field.Root>
        <Field.Root><Field.Label>{draft.type === "entrance" ? "Subject level" : "Module"}</Field.Label><SingleSelect disabled={disabled || !list} placeholder="Choose a target" value={(draft.type === "entrance" ? draft.subjectLevelDocumentId : draft.moduleDocumentId) ?? ""} onChange={value => edit({ ...draft, [draft.type === "entrance" ? "subjectLevelDocumentId" : "moduleDocumentId"]: value })}>{(draft.type === "entrance" ? list?.targets.subjectLevels : list?.targets.modules)?.map(target => <SingleSelectOption key={target.documentId} value={target.documentId}>{target.label}</SingleSelectOption>)}</SingleSelect></Field.Root>
        {draft.questions.map((q, i) => <QuestionEditor key={q.documentId ?? q.order} question={q} disabled={disabled} onChange={value => edit({ ...draft, questions: draft.questions.map((q, n) => n === i ? value : q) })} onRemove={() => reshape({ ...draft, questions: draft.questions.filter((_, n) => n !== i) })} />)}
        {draft.passages.map((p, i) => <Box key={p.documentId ?? i} padding={4} borderColor="neutral200" hasRadius><Flex direction="column" alignItems="stretch" gap={3}>
          <MathInput name={`passage-${i}`} label={`Passage ${i + 1}`} value={p.body} disabled={disabled} onChange={e => edit({ ...draft, passages: draft.passages.map((p, n) => n === i ? { ...p, body: e.target.value } : p) })} />
          <Field.Root><Field.Label>Passage {i + 1} image media IDs (comma separated)</Field.Label><TextInput disabled={disabled} value={p.imageIds.join(",")} onChange={(e: React.ChangeEvent<HTMLInputElement>) => edit({ ...draft, passages: draft.passages.map((p, n) => n === i ? { ...p, imageIds: e.target.value.split(",").filter(x => x.trim()).map(Number) } : p) })} /></Field.Root>
          {p.questions.map((q, j) => <QuestionEditor key={q.documentId ?? q.order} question={q} disabled={disabled} onChange={value => edit({ ...draft, passages: draft.passages.map((p, n) => n === i ? { ...p, questions: p.questions.map((q, m) => m === j ? value : q) } : p) })} onRemove={() => reshape({ ...draft, passages: draft.passages.map((p, n) => n === i ? { ...p, questions: p.questions.filter((_, m) => m !== j) } : p) })} />)}
          <Button disabled={disabled} variant="secondary" onClick={() => reshape({ ...draft, passages: draft.passages.map((p, n) => n === i ? { ...p, questions: [...p.questions, blankQuestion(nextOrder())] } : p) })}>Add question to passage {i + 1}</Button>
          <Button disabled={disabled} variant="danger-light" onClick={() => reshape({ ...draft, passages: draft.passages.filter((_, n) => n !== i) })}>Remove passage {i + 1}</Button>
        </Flex></Box>)}
        <Flex gap={3} wrap="wrap"><Button disabled={disabled} variant="secondary" onClick={() => reshape({ ...draft, questions: [...draft.questions, blankQuestion(nextOrder())] })}>Add question</Button><Button disabled={disabled} variant="secondary" onClick={() => edit({ ...draft, passages: [...draft.passages, { body: "", imageIds: [], questions: [] }] })}>Add passage</Button></Flex>
        {imported && allQuestions(draft).map(q => <Checkbox key={q.order} disabled={disabled} checked={reviewed.has(q.order)} onCheckedChange={checked => setReviewed(previous => { const next = new Set(previous); if (checked === true) next.add(q.order); else next.delete(q.order); return next; })}>I reviewed question {q.order}, its options and correct answer</Checkbox>)}
        <Typography>Reconcile preview: {preview?.questionsToDelete.length ?? 0} questions and {preview?.passagesToDelete.length ?? 0} passages will be removed.</Typography>
        <Flex gap={3} wrap="wrap"><Button disabled={disabled} onClick={() => void save()}>Review and save</Button>
          {original && <Button disabled={disabled} variant="secondary" onClick={() => setConfirm("reset")}>Reset to imported draft</Button>}
          {stored && <><Button disabled={busy} variant="secondary" onClick={() => void run(async () => setStats(await api.stats(stored.documentId)))}>View statistics</Button><Button disabled={disabled || dirty} variant="secondary" onClick={() => void run(async () => { const value = await api.confirm(stored.documentId); setStored(value); setDraft(value); })}>Confirm saved answer key</Button><Button disabled={disabled} variant="danger-light" onClick={() => setConfirm("delete")}>Delete test</Button></>}
        </Flex>
      </Flex>}
      {stats && <Box padding={4} background="neutral0" hasRadius><Typography variant="delta">Statistics</Typography><Typography>{stats.attempts} attempts · {stats.submitted} submitted</Typography>{stats.questions.map(q => <Typography key={q.documentId} tag="p">Question {q.order}: {q.correct} correct / {q.answered} answered</Typography>)}</Box>}
    </Flex></Layouts.Content>
    <Dialog.Root open={confirm !== null} onOpenChange={open => { if (!open) setConfirm(null); }}><Dialog.Content><Dialog.Header>{confirm === "delete" ? "Delete this test?" : confirm === "reset" ? "Restore the imported draft?" : "Save the reviewed definition?"}</Dialog.Header><Dialog.Body><Typography>{confirm === "delete" ? "This removes the test, questions and passages. Tests with attempts cannot be deleted." : confirm === "reset" ? "This replaces your edits with the imported snapshot from this session. Review the questions again before saving." : `Save ${draft ? allQuestions(draft).length : 0} questions. Removed questions: ${preview?.questionsToDelete.length ?? 0}. Removed passages: ${preview?.passagesToDelete.length ?? 0}.`}</Typography></Dialog.Body><Dialog.Footer><Dialog.Cancel><Button variant="tertiary">Cancel</Button></Dialog.Cancel><Button disabled={busy} onClick={() => void execute()}>Confirm</Button></Dialog.Footer></Dialog.Content></Dialog.Root>
  </Page.Main>;
}
