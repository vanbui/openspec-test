'use client';

import { LockIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useId, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { noteFilesCopy } from '@/features/request-notes/notes-domain';
import { treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import type { EvidenceChip } from './evidence-file-chips';
import { sendEvidenceFiles } from './evidence-uploads';
import { NotAddedFiles, type NotAddedFile } from './not-added-files';
import { addProgressNoteAction } from './treatment-actions';
import type { ProgressNote } from './treatment-schema';
import { partLabel } from './treatment-status-presentation';

/*
 * Phase 20 (20-17; D-11; X-16; 20-UI-SPEC §3.4): the treatment's progress notes. Each note names its author's part, and
 * none is ever editable. A note added here shows at once and rolls back with family Y's reason if Strapi refuses it;
 * `Ctrl`/`⌘` `Enter` adds it. After the risk closes the composer gives way to the lock line, and the notes stay.
 */
const NOTE_LIMIT = 2000;

/* WT-11 (§3.4; 14 §4.1): `Attach files` and its chips load on demand, only where the viewer may add evidence. */
const NoteFiles = dynamic(() => import('./evidence-file-chips').then((module) => module.NoteFiles), { ssr: false });

export function ProgressNotes({ accepting, attach = null, closedLine = true, notes: initial, riskId, riskNumber, viewer }: {
  notes: readonly ProgressNote[];
  riskId: string;
  riskNumber: string;
  /** Whether the viewer may add a note now (the server's add-note act, on an open risk); false after closure. */
  accepting: boolean;
  /**
   * Whether a composer the viewer may not use gives way to the lock line, as it does once the risk closes (default). 20-22:
   * false where acts are withheld from an analyst on an open risk (§7.5), which the lock line would misstate.
   */
  closedLine?: boolean;
  /**
   * WT-11 (§3.4): where the viewer may add evidence, how many more files the risk may hold; the composer then attaches
   * files, each sent with the note's id once Strapi has recorded the note. Null, it offers none.
   */
  attach?: { remaining: number } | null;
  /** The viewer's name and part, for the note shown at once. */
  viewer: { documentId: string; displayName: string | null; part: ProgressNote['authorPart'] } | null;
}) {
  const [notes, setNotes] = useState<readonly ProgressNote[]>(initial);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [chips, setChips] = useState<readonly EvidenceChip[]>([]);
  const [notAdded, setNotAdded] = useState<readonly NotAddedFile[]>([]);
  const [pending, startTransition] = useTransition();
  const ids = { field: useId(), hint: useId(), error: useId() };
  useLeaveGuard((text.trim().length > 0 || chips.length > 0) && !pending);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    /* 14 §4.1 (UI-D7): only the files that passed their checks go with the note, which must say what they are. */
    const sending = attach ? chips.filter((chip) => chip.stage === 'chosen') : [];
    if (trimmed.length === 0) return setError(sending.length > 0 ? noteFilesCopy.needsText : 'Write a note before adding it.');
    if (trimmed.length > NOTE_LIMIT) return setError('Keep this to 2,000 characters or fewer.');
    setError(null);
    setRefusal(null);
    setNotAdded([]);
    const kept = chips;
    setChips(chips.filter((chip) => chip.stage !== 'chosen'));
    const pendingNote: ProgressNote = {
      id: `pending-${Date.now()}`, text: trimmed, author: viewer ? { documentId: viewer.documentId, displayName: viewer.displayName } : null,
      authorPart: viewer?.part ?? 'treatment-owner', notedAt: new Date().toISOString(),
    };
    const before = notes;
    setNotes([...before, pendingNote]);
    setText('');
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof addProgressNoteAction>>;
      try {
        result = await addProgressNoteAction({ riskId, text: trimmed });
      } catch {
        /* WT-07 (§15 Y1): a note that fails on the way rolls back with the retryable sentence, and its text is kept. */
        setNotes(before);
        setText(trimmed);
        setChips(kept);
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        /* 14 §4.2 step 3: a note that is not added gives its files back with its text; none is sent. */
        setNotes(before);
        setText(trimmed);
        setChips(kept);
        setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber }));
        return;
      }
      setNotes([...before, result.data]);
      /* WT-11: each file goes with the note's id, one at a time; one not added is named with why. */
      if (sending.length > 0) setNotAdded(await sendEvidenceFiles(riskId, sending.map((chip) => chip.file), { noteId: result.data.id }));
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="grid gap-4">
      {notes.length === 0 ? (
        <div className="grid gap-1"><p className="text-body font-medium text-foreground">No progress notes yet</p><p className="text-body text-foreground-secondary">Add a note when work on the treatment moves on.</p></div>
      ) : (
        <ol className="grid gap-4" data-slot="progress-notes">
          {notes.map((note) => (
            <li className="grid gap-1 scroll-mt-24" id={`note-${note.id}`} key={note.id}>
              <p className="text-caption text-foreground-secondary">
                {[note.author?.displayName?.trim(), partLabel(note.authorPart)].filter(Boolean).join(' · ')} · <LocalInstant style="date-time" value={note.notedAt} />
              </p>
              <p className="whitespace-pre-wrap break-words text-body text-foreground">{note.text}</p>
            </li>
          ))}
        </ol>
      )}
      {accepting ? (
        <form className="grid gap-2" noValidate onSubmit={submit}>
          <Label htmlFor={ids.field}>Add a progress note</Label>
          <p className="text-caption text-foreground-secondary" id={ids.hint}>Everyone who works on this risk can read progress notes. A note can’t be changed once added.</p>
          <Textarea aria-describedby={error ? `${ids.hint} ${ids.error}` : ids.hint} aria-invalid={error ? true : undefined} id={ids.field} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown} rows={3} value={text} />
          {error ? <p className="text-sm text-destructive" id={ids.error}>{error}</p> : null}
          {refusal ? <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}><AlertDescription>{refusal.body}</AlertDescription></Alert> : null}
          {attach ? <NoteFiles chips={chips} disabled={pending} onChange={setChips} remaining={attach.remaining} /> : null}
          <NotAddedFiles files={notAdded} />
          <div><Button disabled={pending} type="submit" variant="outline">Add note</Button></div>
        </form>
      ) : closedLine ? (
        <p className="flex items-center gap-2 text-caption text-foreground-secondary"><LockIcon aria-hidden="true" className="size-4" />Notes closed when this risk was closed.</p>
      ) : null}
    </div>
  );
}
